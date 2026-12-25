import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { defineTender, validateTender } from "./tender.ts";
import { PluginPermission } from "../../types/pluginPermissions.ts";
import type { PluginManifest } from "../../types/pluginManifest.ts";

const manifest = (permissions: PluginPermission[]): PluginManifest => ({
    name: "tab",
    version: "1.0.0",
    main: "index.js",
    tessellate: { permissions },
});

// Registration validation must never run a payment.
const tender = defineTender({
    id: "tab",
    label: "House tab",
    type: "ACCOUNT",
    authorize: () => assert.fail("unexpected authorization"),
    reverse: () => assert.fail("unexpected reversal"),
});

describe("validateTender", () => {
    it("fails with a clear message without the TENDER permission", () => {
        assert.throws(
            () => validateTender(manifest([PluginPermission.PAYMENT]), tender),
            /does not declare the TENDER permission/,
        );
    });

    it("accepts a tender with the permission", () => {
        validateTender(manifest([PluginPermission.TENDER]), tender);
    });

    describe("id namespace", () => {
        const m = manifest([PluginPermission.TENDER]);
        const idError = /must be "tab" or start with "tab-"/;

        it("accepts the plugin name and a name-prefixed id", () => {
            validateTender(m, { ...tender, id: "tab" });
            validateTender(m, { ...tender, id: "tab-house" });
        });

        it("rejects an id outside the plugin's namespace", () => {
            assert.throws(
                () => validateTender(m, { ...tender, id: "other" }),
                idError,
            );
        });

        it("rejects an uppercase character in an otherwise valid id", () => {
            assert.throws(
                () => validateTender(m, { ...tender, id: "tab-House" }),
                idError,
            );
        });

        it("rejects a character outside a-z, 0-9, _ and -", () => {
            assert.throws(
                () => validateTender(m, { ...tender, id: "tab.house" }),
                idError,
            );
        });

        it("rejects a stray character after the plugin prefix", () => {
            assert.throws(
                () => validateTender(m, { ...tender, id: "tab-house.v2" }),
                idError,
            );
        });
    });

    it("rejects tender types other than ACCOUNT and OTHER", () => {
        assert.throws(
            () =>
                validateTender(manifest([PluginPermission.TENDER]), {
                    ...tender,
                    type: "CASH" as never,
                }),
            /must be "ACCOUNT" or "OTHER"/,
        );
    });
});
