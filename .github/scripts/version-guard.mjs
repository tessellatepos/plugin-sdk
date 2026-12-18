import { execFileSync } from "node:child_process";

const { BASE_SHA, HEAD_SHA, GITHUB_HEAD_REF } = process.env;

function manifest(sha, side) {
    if (!/^[0-9a-f]{40}$/.test(sha)) {
        throw new Error(`Missing or invalid ${side} commit SHA.`);
    }
    const git = (...args) =>
        execFileSync("git", args, {
            encoding: "utf8",
            stdio: ["ignore", "pipe", "pipe"],
        });

    let text;
    try {
        // An absent file is different from a commit missing from the checkout.
        if (!git("ls-tree", "--name-only", sha, "--", "package.json"))
            return null;
        text = git("show", `${sha}:package.json`);
    } catch {
        throw new Error(
            `Cannot read ${side} commit. Check the checkout depth.`,
        );
    }

    let data;
    try {
        data = JSON.parse(text);
    } catch {
        throw new Error(`Invalid JSON in ${side} package.json.`);
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw new Error(`Expected an object in ${side} package.json.`);
    }
    return data;
}

function checkVersion() {
    const base = manifest(BASE_SHA, "base");
    const head = manifest(HEAD_SHA, "head");
    if (!head) throw new Error("Missing package.json on head.");
    if (!base) return "No package.json on base. Allowing the initial manifest.";
    if (base.version === head.version)
        return "package.json version is unchanged.";
    if (GITHUB_HEAD_REF?.startsWith("release/")) {
        return "Release branch may change the package.json version.";
    }
    throw new Error(
        "Only the release workflow may change the package.json version. Revert the version edit.",
    );
}

try {
    console.log(checkVersion());
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
