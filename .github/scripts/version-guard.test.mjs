import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const cwd = mkdtempSync(join(tmpdir(), "version-guard-"));
after(() => rmSync(cwd, { recursive: true, force: true }));
const script = fileURLToPath(new URL("./version-guard.mjs", import.meta.url));
const git = (...args) =>
    execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

git("init", "--quiet", "--initial-branch=fixture");
git("config", "user.name", "Version guard test");
git("config", "user.email", "test@example.invalid");

function commit(manifest) {
    if (manifest !== undefined) {
        writeFileSync(join(cwd, "package.json"), manifest);
        git("add", "package.json");
    }
    git("commit", "--quiet", "--no-gpg-sign", "--allow-empty", "-m", "fixture");
    return git("rev-parse", "HEAD");
}

const empty = commit();
const base = commit('{"version":"0.0.4-alpha"}');
const metadata = commit('{"name":"example","version":"0.0.4-alpha"}');
const bump = commit('{"version":"0.0.5-alpha"}');
const malformed = commit("{");

function check(from, to, branch = "feat/example") {
    const result = spawnSync(process.execPath, [script], {
        cwd,
        encoding: "utf8",
        env: {
            ...process.env,
            BASE_SHA: from,
            HEAD_SHA: to,
            GITHUB_HEAD_REF: branch,
        },
    });
    assert.ifError(result.error);
    return { status: result.status, output: result.stdout + result.stderr };
}

test("a feature branch cannot change the version", () => {
    const result = check(base, bump);
    assert.equal(result.status, 1);
    assert.match(result.output, /release workflow/);
});

test("a release branch can change the version", () => {
    assert.equal(check(base, bump, "release/0.0.5-alpha").status, 0);
});

test("a branch containing release/ elsewhere has no exception", () => {
    assert.equal(check(base, bump, "fix/release/typo").status, 1);
});

test("other fields can change, regardless of the working copy", () => {
    assert.equal(check(base, metadata).status, 0);
});

test("the first package.json passes with a note", () => {
    const result = check(empty, base);
    assert.equal(result.status, 0);
    assert.match(result.output, /no package.json on base/i);
});

test("a missing base commit is an error", () => {
    assert.equal(check("0".repeat(40), base).status, 1);
});

test("a missing head manifest is an error", () => {
    assert.equal(check(base, empty).status, 1);
});

test("malformed JSON fails on either side, even for a release", () => {
    for (const [from, to] of [
        [base, malformed],
        [malformed, bump],
    ]) {
        const result = check(from, to, "release/0.0.5-alpha");
        assert.equal(result.status, 1);
        assert.match(
            result.output,
            /invalid JSON in (base|head) package.json/i,
        );
    }
});

test("removing the version also counts as a change", () => {
    const result = check(base, commit('{"name":"example"}'));
    assert.equal(result.status, 1);
    assert.match(result.output, /release workflow/);
});

test("JSON null cannot stand in for an absent base manifest", () => {
    const result = check(commit("null"), bump);
    assert.equal(result.status, 1);
    assert.match(result.output, /Expected an object in base/);
});

test("missing event metadata reports the affected revision", () => {
    const result = check(base, "");
    assert.equal(result.status, 1);
    assert.match(result.output, /invalid head commit SHA/);
});
