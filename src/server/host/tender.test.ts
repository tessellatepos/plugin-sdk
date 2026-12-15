import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Order, Principal } from "@tessellatepos/sdk";
import type { PluginServerContext } from "./context.ts";
import { defineTender, validateTender } from "./tender.ts";
import { PluginPermission } from "../../types/pluginPermissions.ts";
import type { PluginManifest } from "../../types/pluginManifest.ts";

const manifest = (permissions: PluginPermission[]): PluginManifest => ({
    name: "tab",
    version: "1.0.0",
    main: "index.js",
    tessellate: { permissions },
});

const order = { id: "o1" } as unknown as Order;
const principal = { id: "p1" } as unknown as Principal;

const ctx = { principal } as PluginServerContext;
const ledger = new Map<string, number>();

const tender = defineTender({
    id: "tab",
    label: "House tab",
    type: "ACCOUNT",
    authorize({ order, input }) {
        if (input === "bad-pin") return { ok: false, reason: "Wrong PIN" };
        const reference = `ref-${order.id}`;
        ledger.set(reference, 1);
        return { ok: true, reference };
    },
    reverse({ reference }) {
        ledger.delete(reference);
    },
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

describe("Tender contract", () => {
    it("authorizes and returns a reference", async () => {
        const result = await tender.authorize({
            order,
            principal,
            ctx,
            input: "1",
        });
        assert.deepEqual(result, { ok: true, reference: "ref-o1" });
    });

    it("declines with a reason", async () => {
        const result = await tender.authorize({
            order,
            principal,
            ctx,
            input: "bad-pin",
        });
        assert.deepEqual(result, { ok: false, reason: "Wrong PIN" });
    });

    it("supports async authorize and a customer id", async () => {
        const asyncTender = defineTender({
            ...tender,
            async authorize({ customerId }) {
                await new Promise((r) => setTimeout(r, 5));
                return customerId
                    ? { ok: true, reference: `acct-${customerId}` }
                    : { ok: false, reason: "No customer" };
            },
        });
        assert.deepEqual(
            await asyncTender.authorize({
                order,
                principal,
                ctx,
                input: null,
                customerId: "c1",
            }),
            { ok: true, reference: "acct-c1" },
        );
        assert.deepEqual(
            await asyncTender.authorize({ order, principal, ctx, input: null }),
            { ok: false, reason: "No customer" },
        );
    });

    it("reverses an authorization by reference", async () => {
        await tender.authorize({ order, principal, ctx, input: "1" });
        assert.ok(ledger.has("ref-o1"));
        await tender.reverse({ order, ctx, reference: "ref-o1" });
        assert.ok(!ledger.has("ref-o1"));
    });
});
