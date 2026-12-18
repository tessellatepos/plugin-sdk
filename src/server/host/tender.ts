import type { Order, Principal } from "@tessellatepos/sdk";
import type { PluginManifest } from "@/types/pluginManifest.ts";
import { assertTenderPermission } from "../../shared/tender.ts";
import type { PluginServerContext } from "./context.ts";

/** How the host records a tender's payments. Neither type is cash. */
export type PluginTenderType = "ACCOUNT" | "OTHER";

/** What `Tender.authorize` receives. */
export interface TenderAuthorizeRequest {
    order: Order;
    /** The signed-in staff member or till taking the payment. */
    principal: Principal;
    /** Whatever the tender's `TENDER` mount passed to `submit(input)`. */
    input: unknown;
    /** The customer attached to the order, when it has one. */
    customerId?: string;
    /** The registering plugin's server context, with the same principal as above. */
    ctx: PluginServerContext;
}

/**
 * The outcome of `Tender.authorize`. A decline carries a reason the host
 * shows to the cashier. A throw or a timeout counts as a decline.
 *
 * `reference` names the settlement. For one order, a retried `authorize`
 * that returns the same `reference` is the same settlement: the host does
 * not count it as a second payment or reverse it as a duplicate. Hook
 * delivery is at-least-once, so `reverse` must also be idempotent. A
 * distinct `reference` is a distinct settlement. Derive it from stable
 * data (the order id and your ledger entry) so a retry returns the same one.
 */
export type TenderAuthorizeResult =
    { ok: true; reference: string } | { ok: false; reason: string };

/** What `Tender.reverse` receives. */
export interface TenderReverseRequest {
    order: Order;
    /** The `reference` that `authorize` returned. */
    reference: string;
    /** The registering plugin's context. Automatic reversals have a null principal. */
    ctx: PluginServerContext;
}

/**
 * A way to pay at the till that is not cash, card or gift card, contributed
 * with `plugin.register("tender", tender)` (TENDER permission). Think of a
 * house account: no money moves, the plugin keeps the ledger.
 *
 * The host completes the order with `type` as the tender's type when
 * `authorize` succeeds, and calls `reverse` on cancel or refund.
 */
export interface Tender {
    /** The plugin's name, or "<plugin name>-<suffix>". Lowercase, `a-z0-9_-`. */
    id: string;
    /** Shown in "Select payment method". */
    label: string;
    type: PluginTenderType;
    /**
     * May be async. Return a decline rather than throwing when you can.
     * Make it idempotent per order: see `TenderAuthorizeResult.reference`.
     */
    authorize(
        req: TenderAuthorizeRequest,
    ): TenderAuthorizeResult | Promise<TenderAuthorizeResult>;
    /** Undo an authorization. Throw if it cannot be undone. */
    reverse(req: TenderReverseRequest): void | Promise<void>;
}

/** Identity helper that gives a `Tender` literal full type checking. */
export function defineTender<T extends Tender>(tender: T): T {
    return tender;
}

const TENDER_ID = /^[a-z0-9_-]+$/;

/**
 * Checks a tender at registration: the manifest must declare `TENDER`, the
 * id must be the plugin's name or start with "<plugin name>-", and the type
 * must be "ACCOUNT" or "OTHER". Throws a descriptive error, so a plugin that
 * fails any check fails to load.
 */
export function validateTender(manifest: PluginManifest, tender: Tender): void {
    assertTenderPermission(manifest);
    const name = manifest.name;
    if (
        !TENDER_ID.test(tender.id) ||
        (tender.id !== name && !tender.id.startsWith(`${name}-`))
    ) {
        throw new Error(
            `Plugin "${name}" tender id "${tender.id}" must be "${name}" or start with "${name}-" (lowercase a-z, 0-9, _ and -).`,
        );
    }
    if (tender.type !== "ACCOUNT" && tender.type !== "OTHER") {
        throw new Error(
            `Plugin "${name}" tender "${tender.id}" has type "${String(tender.type)}"; it must be "ACCOUNT" or "OTHER".`,
        );
    }
}
