import { it } from "node:test";
import assert from "node:assert/strict";
import type { Order, Principal } from "@tessellatepos/sdk";
import type {
    PluginServerContext,
    TenderAuthorizeRequest,
    TenderReverseRequest,
} from "../index.ts";
import { defineTender } from "./tender.ts";

const order = { id: "o1" } as unknown as Order;
const principal = { id: "p1" } as unknown as Principal;

// @ts-expect-error Hosts must provide context even without a customer.
void ({ order, principal, input: null } satisfies TenderAuthorizeRequest);
// @ts-expect-error A host-initiated reversal still needs the plugin repository.
void ({ order, reference: "ref-o1" } satisfies TenderReverseRequest);

const tender = defineTender({
    id: "tab",
    label: "House tab",
    type: "ACCOUNT",
    async authorize({ order, ctx }) {
        const reference = `ref-${order.id}`;
        const ledger = ctx.db.table("charges");
        if (!(await ledger.findOne(reference)))
            await ledger.insert({ id: reference });
        return { ok: true, reference };
    },
    async reverse({ reference, ctx }) {
        const ledger = ctx.db.table("charges");
        if (await ledger.findOne(reference)) await ledger.delete(reference);
    },
});

it("uses the supplied plugin ledger before any API call and on repeated reversals", async () => {
    const ctx = ledgerContext(principal);
    const request = { order, principal, ctx, input: "1" };
    const approval = await tender.authorize(request);
    assert.deepEqual(approval, { ok: true, reference: "ref-o1" });
    assert.deepEqual(await tender.authorize(request), approval);
    const ledger = ctx.db.table("charges");
    assert.deepEqual(await ledger.findOne("ref-o1"), { id: "ref-o1" });

    const refund = {
        order,
        reference: approval.reference,
        ctx: { ...ctx, principal: null },
    };
    await tender.reverse(refund);
    await tender.reverse(refund);
    assert.equal(await ledger.findOne("ref-o1"), null);
});

function ledgerContext(principal: Principal): PluginServerContext {
    const rows = new Map<string | number, Record<string, unknown>>();
    const db: PluginServerContext["db"] = {
        table(name) {
            assert.equal(name, "charges");
            return {
                async findOne(id) {
                    return rows.get(id) ?? null;
                },
                async insert(row) {
                    const id = String(row.id);
                    assert.equal(rows.has(id), false);
                    rows.set(id, row);
                    return row;
                },
                async delete(id) {
                    assert.ok(rows.delete(id));
                },
                async find() {
                    return [...rows.values()];
                },
                async update() {
                    throw new Error("Unexpected update");
                },
            };
        },
    };
    return { db, principal } as PluginServerContext;
}
