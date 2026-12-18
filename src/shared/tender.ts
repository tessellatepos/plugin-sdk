import type { PluginManifest } from "@/types/pluginManifest.ts";
import { PluginPermission } from "../types/pluginPermissions.ts";

/**
 * Throws unless the manifest declares the `TENDER` permission. Hosts call it
 * when a plugin registers a tender, so the plugin fails to load with a clear
 * message. `FrontendPlugin` calls it for `TENDER` mounts.
 */
export function assertTenderPermission(manifest: PluginManifest): void {
    if (!manifest.tessellate.permissions.includes(PluginPermission.TENDER)) {
        throw new Error(
            `Plugin "${manifest.name}" registers a tender but does not declare the TENDER permission. Add "TENDER" to tessellate.permissions in its package.json.`,
        );
    }
}
