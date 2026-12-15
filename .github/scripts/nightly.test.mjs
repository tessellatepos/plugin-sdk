import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveNightlies } from "./nightly.mjs";

const names = ["sdk", "plugin-sdk"];
const pr = "pull_request";
const sdk = "0.0.3-alpha.nightly.12.g1234567";
const plugin = "1.0.0-nightly.4.gabcdef0";

function registry(t, ...responses) {
    t.mock.method(globalThis, "fetch", async () => {
        const next = responses.shift();
        return typeof next === "number"
            ? new Response(null, { status: next })
            : Response.json({ "dist-tags": next });
    });
}

test("resolve each tag once and return exact package specs", async (t) => {
    registry(t, { nightly: sdk }, { nightly: plugin });
    assert.equal(
        await resolveNightlies(names, "push", "test"),
        "@tessellatepos/sdk@0.0.3-alpha.nightly.12.g1234567 @tessellatepos/plugin-sdk@1.0.0-nightly.4.gabcdef0",
    );
    assert.equal(fetch.mock.callCount(), 2);
});

test("one missing tag keeps both PR pins but blocks main", async (t) => {
    registry(t, { nightly: sdk }, {}, {});
    assert.equal(await resolveNightlies(names, pr, "test"), "");
    await assert.rejects(resolveNightlies(["sdk"], "push", "test"), /missing/);
});

test("a missing tag cannot mask registry failures", async (t) => {
    registry(t, {}, 403, 401, 404, 500);
    await assert.rejects(resolveNightlies(names, pr, "test"), /403/);
    for (const status of [401, 404, 500]) {
        await assert.rejects(
            resolveNightlies(["sdk"], pr, "test"),
            new RegExp(String(status)),
        );
    }
    await assert.rejects(resolveNightlies(names, pr, ""), /token/);
});

test("reject incomplete metadata and a nightly pointing at a release", async (t) => {
    registry(t, null, { nightly: "1.0.0" });
    await assert.rejects(resolveNightlies(names, pr, "test"), /dist-tags/);
    await assert.rejects(resolveNightlies(names, pr, "test"), /version/);
});
