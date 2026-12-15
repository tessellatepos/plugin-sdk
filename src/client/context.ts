import type { CartItem, Customer, Discount, Order } from "@tessellatepos/sdk";
import type { PluginApiMethod } from "@/types/pluginApiMounts.ts";

export interface CartApi {
    getItems(): CartItem[];
    getTotal(): bigint;
    addQuantity(item: CartItem): void;
    removeQuantity(item: CartItem): void;
    removeItem(item: CartItem): void;
    clearCart(): void;
}

export interface OrderApi {
    readonly discounts: readonly Discount[];
    completedOrder: Order | null;
}

export interface SettingsApi {
    locationId: string;
    deviceId: string;
}

export interface PluginApiClient {
    call<T>(
        route: string,
        method: PluginApiMethod,
        params?: Record<string, string>,
        body?: unknown,
    ): Promise<T>;
}

export interface PluginContext {
    cart: CartApi;
    order: OrderApi;
    settings: SettingsApi;
    navigate: (path: string) => void;
    api: PluginApiClient;
    /** The customer attached to the current cart, if any. */
    customer?: Customer | null;
    /**
     * The id of the order being paid. Set for `CHECKOUT_FOOTER` mounts, and
     * undefined elsewhere.
     */
    orderId?: string | null;
}
