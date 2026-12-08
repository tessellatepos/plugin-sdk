import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { FrontendPlugin } from "./frontendPlugin.ts";
import { PluginUIMountPoint } from "../types/pluginUIMounts.ts";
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
