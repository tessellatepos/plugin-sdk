import { it } from "node:test";
import assert from "node:assert/strict";
import { events, type EventContext } from "./hooks.ts";

// The registry spreads Parameters<THandler> at each emit site.
type WithoutContext = {
    [K in keyof typeof events]: Parameters<
        (typeof events)[K]["_handler"]
    > extends [...unknown[], EventContext]
        ? never
        : K;
}[keyof typeof events];

type RequireNone<T extends never> = T;
export type EventsMissingContext = RequireNone<WithoutContext>;

it("registers every event under its public dispatch name", () => {
    for (const [name, definition] of Object.entries(events)) {
        assert.equal(definition.name, name);
    }
});
