import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { FrontendPlugin } from "./frontendPlugin.ts";
import { createPluginApiClient, PluginApiError } from "./pluginApiClient.ts";
import { PluginPermission } from "../types/pluginPermissions.ts";
import {
    PluginUIMountPoint,
    type PluginUIMountBase,
} from "../types/pluginUIMounts.ts";
import type { PluginManifest } from "../types/pluginManifest.ts";

const manifest: PluginManifest = {
    name: "loyalty",
    version: "1.0.0",
    main: "index.js",
    tessellate: { permissions: [] },
};

describe("FrontendPlugin PAGE registration", () => {
    it("logs and drops duplicate paths after normalizing slashes", () => {
        const plugin = new FrontendPlugin(manifest);
        const warn = mock.method(console, "warn");
        const component = () => null;
        try {
            plugin.register("ui", {
                mount: PluginUIMountPoint.PAGE,
                path: "customers",
                component,
            });
            plugin.register("ui", {
                mount: PluginUIMountPoint.PAGE,
                path: "/customers/",
                label: "Duplicate",
                component,
            });
            plugin.register("ui", {
                mount: PluginUIMountPoint.PAGE,
                path: "",
                component,
            });

            assert.deepEqual(
                plugin.get("ui").map((mount) => mount.path),
                ["customers", ""],
            );
            assert.equal(warn.mock.callCount(), 1);
        } finally {
            mock.restoreAll();
        }
    });

    it("reserves the api subpath for API mounts", () => {
        const plugin = new FrontendPlugin(manifest);
        const warn = mock.method(console, "warn");
        try {
            plugin.register("ui", {
                mount: PluginUIMountPoint.PAGE,
                path: "api/customers",
                component: () => null,
            });

            assert.deepEqual(plugin.get("ui"), []);
            assert.equal(warn.mock.callCount(), 1);
        } finally {
            mock.restoreAll();
        }
    });

    it("reserves the assets subpath for static plugin bundles", () => {
        const plugin = new FrontendPlugin(manifest);
        const warn = mock.method(console, "warn");
        try {
            plugin.register("ui", {
                mount: PluginUIMountPoint.PAGE,
                path: "assets",
                component: () => null,
            });
            plugin.register("ui", {
                mount: PluginUIMountPoint.PAGE,
                path: "/Assets/icons",
                component: () => null,
            });

            assert.deepEqual(plugin.get("ui"), []);
            assert.equal(warn.mock.callCount(), 2);
        } finally {
            mock.restoreAll();
        }
    });
});

describe("FrontendPlugin TENDER registration", () => {
    const tenderMount = {
        mount: PluginUIMountPoint.TENDER as const,
        tenderId: "loyalty",
        component: () => null,
    };
    const withTender = {
        ...manifest,
        tessellate: { permissions: [PluginPermission.TENDER] },
    };

    it("refuses a TENDER mount without the TENDER permission", () => {
        const plugin = new FrontendPlugin(manifest);
        assert.throws(
            () => plugin.register("ui", tenderMount),
            /does not declare the TENDER permission/,
        );
    });

    it("accepts a TENDER mount with the permission", () => {
        const plugin = new FrontendPlugin(withTender);
        plugin.register("ui", tenderMount);
        assert.equal(plugin.get("ui").length, 1);
    });

    it("refuses a TENDER mount without a tenderId", () => {
        const plugin = new FrontendPlugin(withTender);
        assert.throws(
            () => plugin.register("ui", { ...tenderMount, tenderId: "" }),
            /without a tenderId/,
        );
    });

    it("refuses a TENDER mount whose tenderId is only whitespace", () => {
        const plugin = new FrontendPlugin(withTender);
        assert.throws(
            () => plugin.register("ui", { ...tenderMount, tenderId: "  " }),
            /without a tenderId/,
        );
        assert.equal(plugin.get("ui").length, 0);
    });
});

describe("FrontendPlugin mount ordering", () => {
    it("sorts mounts by order, keeping registration order for ties", () => {
        const plugin = new FrontendPlugin(manifest);
        const component = () => null;
        const side = PluginUIMountPoint.CART_SIDEBAR;
        plugin.register("ui", { mount: side, label: "a", component });
        plugin.register("ui", {
            mount: side,
            label: "b",
            order: -1,
            component,
        });
        plugin.register("ui", { mount: side, label: "c", component });
        assert.deepEqual(
            plugin.get("ui").map((m) => m.label),
            ["b", "a", "c"],
        );
    });

    it("does not reorder the registered list in place", () => {
        const plugin = new FrontendPlugin(manifest);
        const component = () => null;
        const side = PluginUIMountPoint.CART_SIDEBAR;
        plugin.register("ui", { mount: side, label: "a", order: 5, component });
        plugin.register("ui", { mount: side, label: "b", order: 1, component });
        const first = plugin.get("ui");
        plugin.register("ui", { mount: side, label: "c", order: 1, component });
        // An earlier result is a snapshot, not a view of the stored list.
        assert.deepEqual(
            first.map((m) => m.label),
            ["b", "a"],
        );
        assert.deepEqual(
            plugin.get("ui").map((m) => m.label),
            ["b", "c", "a"],
        );
    });

    it("keeps registration order once orders become equal", () => {
        const plugin = new FrontendPlugin(manifest);
        const component = () => null;
        const side = PluginUIMountPoint.CART_SIDEBAR;
        const a: PluginUIMountBase = {
            mount: side,
            label: "a",
            order: 5,
            component,
        };
        const b: PluginUIMountBase = {
            mount: side,
            label: "b",
            order: 1,
            component,
        };
        plugin.register("ui", a);
        plugin.register("ui", b);
        plugin.get("ui");
        // If get() had sorted the stored list in place, b would now come first.
        a.order = 0;
        b.order = 0;
        assert.deepEqual(
            plugin.get("ui").map((m) => m.label),
            ["a", "b"],
        );
    });
});

describe("PluginApiError", () => {
    const stubFetch = (res: () => Response) => {
        const realFetch = globalThis.fetch;
        globalThis.fetch = (async () => res()) as typeof fetch;
        return () => {
            globalThis.fetch = realFetch;
        };
    };
    const call = () =>
        createPluginApiClient("http://x.test", "loyalty").call(
            "/api/charge",
            "POST" as never,
        );

    it("exposes status and the parsed body", async () => {
        const restore = stubFetch(
            () =>
                new Response(JSON.stringify({ error: "insufficient" }), {
                    status: 409,
                }),
        );
        try {
            await assert.rejects(call(), (err: unknown) => {
                assert.ok(err instanceof PluginApiError);
                assert.equal(err.status, 409);
                assert.deepEqual(err.body, { error: "insufficient" });
                assert.match(err.message, /→ 409/);
                return true;
            });
        } finally {
            restore();
        }
    });

    it("keeps a non-JSON body as text and an empty body as undefined", async () => {
        let restore = stubFetch(
            () => new Response("gateway down", { status: 502 }),
        );
        try {
            await assert.rejects(
                call(),
                (err: unknown) =>
                    err instanceof PluginApiError &&
                    err.body === "gateway down",
            );
        } finally {
            restore();
        }
        restore = stubFetch(() => new Response(null, { status: 500 }));
        try {
            await assert.rejects(
                call(),
                (err: unknown) =>
                    err instanceof PluginApiError &&
                    err.status === 500 &&
                    err.body === undefined,
            );
        } finally {
            restore();
        }
    });
});
