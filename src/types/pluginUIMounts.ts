import type React from "react";
import type { PluginContext } from "@/client/context.ts";

export interface PluginUIMountDefinition {
    mount: PluginUIMountPoint;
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
}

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
}
