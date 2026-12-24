import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import type { Order, Principal } from "@tessellatepos/sdk";
import { defineTender, type TenderAuthorizeResult } from "./tender.ts";

// The host owns dispatch. Its registry imports only types, so a source
// checkout suffices without installing backend dependencies or starting it.
const backend = process.env.TESSELLATE_BACKEND;
const order = { id: "o1", locationId: "l1" } as Order;
const principal = { kind: "user", id: "cashier" } as Principal;

async function register() {
    const { PluginTenderRegistry } = await import(
        resolve(backend!, "src/services/tenders/registry.ts")
    );
    const registry = new PluginTenderRegistry();
    const ledger = new Map<string, string>();
    const tender = defineTender({
        id: "tab-house",
        label: "House tab",
        type: "ACCOUNT",
        async authorize({ customerId, input, ctx }) {
            assert.equal(ctx.principal, principal);
            assert.deepEqual(ctx.session, {
                deviceId: "till",
                locationId: "l1",
            });
            if (!customerId) return { ok: false, reason: "No customer" };
            if (input === "bad-pin") return { ok: false, reason: "Wrong PIN" };
            const reference = randomUUID();
            ledger.set(reference, customerId);
            return { ok: true, reference };
        },
        reverse({ reference, ctx }) {
            assert.equal(ctx.principal, null);
            ledger.delete(reference);
        },
    });
    registry.register(
        "tab",
        tender,
        (principal: Principal | null, session: unknown) => ({
            principal,
            session,
        }),
    );
    const registered = registry.get("tab-house");
    assert.ok(registered);
    return { ledger, registered };
}

describe(
    "registered tender dispatch",
    { skip: !backend && "Set TESSELLATE_BACKEND to a backend checkout" },
    () => {
        const request = { order, principal, deviceId: "till", input: "pin" };
        it("reverses the returned reference and leaves other charges intact", async () => {
            const { registered, ledger } = await register();
            const approval: TenderAuthorizeResult = await registered.authorize({
                ...request,
                customerId: "c1",
            });
            assert.ok(approval.ok);
            assert.equal(ledger.get(approval.reference), "c1");
            const second: TenderAuthorizeResult = await registered.authorize({
                ...request,
                order: { ...order, id: "o2" },
                customerId: "c2",
            });
            assert.ok(second.ok);
            await registered.reverse({ order, reference: approval.reference });
            assert.deepEqual([...ledger], [[second.reference, "c2"]]);
        });
        it("returns declines without charging the customer", async () => {
            const { registered, ledger } = await register();
            assert.deepEqual(await registered.authorize(request), {
                ok: false,
                reason: "No customer",
            });
            assert.deepEqual(
                await registered.authorize({
                    ...request,
                    customerId: "c1",
                    input: "bad-pin",
                }),
                { ok: false, reason: "Wrong PIN" },
            );
            assert.equal(ledger.size, 0);
        });
    },
);
