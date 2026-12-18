// Resolve all tags before deciding on fallback. A missing tag must never
// mask a permission failure on the other package.
export async function resolveNightlies(names, event, token) {
    if (!token) throw new Error("Missing GitHub Packages token");
    const packages = [];
    for (const name of names) {
        const response = await fetch(
            `https://npm.pkg.github.com/@tessellatepos%2F${name}`,
            { headers: { authorization: `Bearer ${token}` } },
        );
        if (!response.ok) {
            throw new Error(
                `Cannot read ${name} metadata (HTTP ${response.status})`,
            );
        }
        const tags = (await response.json())["dist-tags"];
        if (!tags || typeof tags !== "object" || Array.isArray(tags)) {
            throw new Error(`Invalid dist-tags for ${name}`);
        }
        if (!Object.hasOwn(tags, "nightly")) continue;
        const version = tags.nightly;
        if (
            typeof version !== "string" ||
            !/^\d+\.\d+\.\d+(?:-[\w.-]+\.|-)nightly\.\d+\.g[0-9a-f]{7}$/.test(
                version,
            )
        ) {
            throw new Error(`Invalid nightly version for ${name}`);
        }
        packages.push(`@tessellatepos/${name}@${version}`);
    }
    if (packages.length === names.length) return packages.join(" ");
    if (event !== "pull_request")
        throw new Error("Required nightly tag missing");
    console.log(
        "::notice::Nightly tag missing. Using pinned releases for this PR.",
    );
    return "";
}
