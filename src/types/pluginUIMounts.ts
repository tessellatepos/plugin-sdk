import type React from "react";
import type { Order } from "@tessellatepos/sdk";
import type { PluginContext } from "@/client/context.ts";

export interface PluginUIMountBase {
    mount: Exclude<PluginUIMountPoint, PluginUIMountPoint.TENDER>;
    component: React.ComponentType<{ context: PluginContext }>;
    /**
     * Label shown in navigation for this mount. For PAGE mounts, this is the
     * page's navigation label; it falls back to the plugin name.
     */
    label?: string;
    /**
     * PAGE mounts only: the custom URL path under
     * `/plugins/<pluginName>/<path>` where this page is served (for example,
     * `"ledger"` gives `/plugins/<pluginName>/ledger`). Omit or use `""` for
     * the plugin index page at `/plugins/<pluginName>`. Paths are unique per
     * plugin and may not start with the reserved `api/` namespace.
     */
    path?: string;
    /**
     * Sort position among mounts at the same place, lowest first (for
     * example in the cart sidebar). Defaults to 0; ties keep registration
     * order. Use it instead of CSS `order`.
     */
    order?: number;
}

/** Props the host passes to a `TENDER` mount's component. */
export interface TenderMountProps {
    context: PluginContext;
    /** The order being paid. */
    order: Order;
    /**
     * Hand the cashier's or customer's input (a PIN, a token) to the host,
     * which passes it as `input` to the tender's `authorize`. Resolves once
     * the host has an answer; a decline rejects with the plugin's reason.
     */
    submit(input: unknown): Promise<void>;
}

/** Props the host passes to a `TENDER` mount's component. */
export interface TenderMountProps {
    context: PluginContext;
    /** The order being paid. */
    order: Order;
    /**
     * Hand the cashier's or customer's input (a PIN, a token) to the host,
     * which passes it as `input` to the tender's `authorize`. Resolves once
     * the host has an answer; a decline rejects with the plugin's reason.
     */
    submit(input: unknown): Promise<void>;
}

/** A tender's payment-selector UI. Needs the TENDER permission. */
export interface TenderMountDefinition {
    mount: PluginUIMountPoint.TENDER;
    /** The `id` of the tender (registered on the server) this UI belongs to. */
    tenderId: string;
    component: React.ComponentType<TenderMountProps>;
    label?: string;
    path?: undefined;
    order?: number;
}

export type PluginUIMountDefinition = PluginUIMountBase | TenderMountDefinition;

export enum PluginUIMountPoint {
    PAGE = "page",
    CART_SIDEBAR = "cart-sidebar",
    CHECKOUT_FOOTER = "checkout-footer",
    SETTINGS_TAB = "settings-tab",
    RECEIPT_EXTRA = "receipt-extra",
    /** Login screen UI for sign-in methods needing their own UI (PIN pad). */
    AUTH_METHOD = "auth-method",
    /** Panel beside the customer attached to the cart (loyalty, notes). */
    CUSTOMER_PANEL = "customer-panel",
    /** A card on the dashboard, shown to users who can read it. */
    DASHBOARD_WIDGET = "dashboard-widget",
    /** A tender's UI in "Select payment method". Needs the TENDER permission. */
    TENDER = "tender",
}
