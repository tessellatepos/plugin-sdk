import assert from "node:assert/strict";
import { test } from "node:test";
import { release } from "./release.mjs";

test("only stable versions select latest", () => {
    assert.equal(release("1.0.0").tag, "latest");
    assert.equal(release("0.0.4-alpha").tag, "alpha");
    assert.equal(release("1.0.0-beta.10").tag, "beta");
});

test("reject malformed versions, reserved channels and npm normalization", () => {
    for (const input of [
        "9007199254740992.0.0",
        "v1.0.0",
        "01.0.0",
        "1.00.0",
        "1.2.03",
        "1.0",
        "1.0.0-alpha.01",
        "1.0.0-beta..2",
        "1.0.0-alpha.",
        "1.0.0-alpha.1\n",
        "1.0.0+build",
        "1.0.0-nightly.1",
        "1.0.0-alpha.nightly.2.g1234567",
        "1.0.0-latest",
    ])
        assert.throws(() => release(input), /Expected/, input);
});
