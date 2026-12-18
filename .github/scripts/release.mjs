// npm strips build metadata. Only accept versions that round-trip unchanged.
export function release(version) {
    const numeric = "(?:0|[1-9][0-9]*)";
    const identifier = "(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][A-Za-z0-9-]*)";
    const pattern = new RegExp(
        `^${numeric}[.]${numeric}[.]${numeric}(?:-(alpha|beta)(?:[.]${identifier})*)?$`,
    );
    const match = pattern.exec(version);
    if (
        !match ||
        version
            .split("-")[0]
            .split(".")
            .some((n) => !Number.isSafeInteger(Number(n))) ||
        version.length > 256 ||
        /nightly/i.test(version)
    ) {
        throw new Error(
            "Expected a stable, alpha or beta version without build metadata or nightly identifiers",
        );
    }
    return { version, tag: match[1] ?? "latest" };
}
