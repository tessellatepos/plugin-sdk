import type { PluginManifest } from "@/types/pluginManifest.ts";
import { assertTenderPermission } from "../shared/tender.ts";
import {
    PluginUIMountPoint,
    type PluginUIMountDefinition,
} from "../types/pluginUIMounts.ts";

/**
 * Client-side plugin instance, mirroring the server-side Plugin class but
 * scoped to UI mount registration only. The plugin's client entry's default
 * export receives one of these and calls `register("ui", ...)` to declare
 * which mount points its React components should render at.
 */
export class FrontendPlugin {
    private manifest: PluginManifest;
    private uiMounts: PluginUIMountDefinition[] = [];

    constructor(manifest: PluginManifest) {
        this.manifest = manifest;
    }

    public register(kind: "ui", mount: PluginUIMountDefinition): void {
        if (kind !== "ui") return;
        if (mount.mount === PluginUIMountPoint.TENDER) {
            assertTenderPermission(this.manifest);
            if (!mount.tenderId?.trim()) {
                throw new Error(
                    `Plugin "${this.manifest.name}" registers a TENDER mount without a tenderId.`,
                );
            }
        }
        if (mount.mount === PluginUIMountPoint.PAGE) {
            const path = normalizePagePath(mount.path);
            const lower = path.toLowerCase();
            if (lower === "api" || lower.startsWith("api/")) {
                console.warn(
                    `[tessellate] Plugin "${this.manifest.name}" PAGE path "${path}" uses the reserved API namespace; ignoring mount.`,
                );
                return;
            }
            if (lower === "assets" || lower.startsWith("assets/")) {
                console.warn(
                    `[tessellate] Plugin "${this.manifest.name}" PAGE path "${path}" uses the reserved assets namespace; ignoring mount.`,
                );
                return;
            }
            const duplicate = this.uiMounts.some(
                (registered) =>
                    registered.mount === PluginUIMountPoint.PAGE &&
                    normalizePagePath(registered.path) === path,
            );
            if (duplicate) {
                console.warn(
                    `[tessellate] Plugin "${this.manifest.name}" registered duplicate PAGE path "${path}"; ignoring mount.`,
                );
                return;
            }
        }
        this.uiMounts.push(mount);
    }

    /** Mounts sorted by `order` (default 0); ties keep registration order. */
    public get(kind: "ui"): PluginUIMountDefinition[] {
        if (kind !== "ui") return [];
        return [...this.uiMounts].sort(
            (a, b) => (a.order ?? 0) - (b.order ?? 0),
        );
    }

    public getManifest(): PluginManifest {
        return this.manifest;
    }
}

function normalizePagePath(path?: string): string {
    return (path ?? "").replace(/^\/+|\/+$/g, "");
}
