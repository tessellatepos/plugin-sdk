# @tessellatepos/plugin-sdk

Everything a plugin needs to extend Tessellate, an open source point-of-sale
platform. A plugin can add screens and cart panels, API routes, database
tables, tenders, payment processors and sign-in methods, and can run code
before or after orders and payments.

The package holds the types, mount points, hooks and events, the Vite plugin
that builds a plugin, and a client for the store's API gateway.

## Install

```sh
npm install @tessellatepos/plugin-sdk @tessellatepos/sdk
npm install --save-dev vite@7 react@19 @types/react@19 typescript
```

The package is ESM only and in alpha: any release can change the API, so pin an
exact version, and match it to the Tessellate version you run.

## Quick start

This plugin shows a note under the cart and logs each completed payment. It is
four files.

`package.json` is also the plugin's manifest. The backend skips a plugin
without `name`, `version`, `main`, `engines.tessellate` and
`tessellate.permissions`:

```json
{
    "name": "hello-tessellate",
    "version": "0.1.0",
    "type": "module",
    "main": "dist/index.js",
    "engines": { "tessellate": "0.0.3-alpha" },
    "tessellate": { "permissions": ["CART"] },
    "scripts": { "build": "vite build" }
}
```

`vite.config.ts` builds both halves of the plugin:

```ts
import { defineConfig } from "vite";
import { tessellatePlugin } from "@tessellatepos/plugin-sdk/vite";

export default defineConfig({ plugins: [tessellatePlugin()] });
```

`index.ts` runs in the backend:

```ts
import { events, type ServerPlugin } from "@tessellatepos/plugin-sdk/server";

export default function register(plugin: ServerPlugin) {
    plugin.on(events.paymentCompleted, (order, method) => {
        console.log(`Order ${order.id} was paid by ${method}`);
    });
}
```

`src/client.tsx` runs in the till:

```tsx
import {
    PluginUIMountPoint,
    type FrontendPlugin,
    type PluginContext,
} from "@tessellatepos/plugin-sdk";
import { convertCentsToDollars } from "@tessellatepos/sdk";

function CartNote({ context }: { context: PluginContext }) {
    return <p>Subtotal: ${convertCentsToDollars(context.cart.getTotal())}</p>;
}

export default function register(plugin: FrontendPlugin) {
    plugin.register("ui", {
        mount: PluginUIMountPoint.CART_SIDEBAR,
        component: CartNote,
    });
}
```

Run `npm run build`, then copy `package.json` and `dist/` to
`plugins/hello-tessellate/` in the backend's working directory
(`/app/plugins/hello-tessellate/` in the Docker image) and restart the backend.
The folder name must match `name`. The log says
`Activated plugin "hello-tessellate"`.

[plugin-example](https://github.com/tessellatepos/plugin-example) is a complete
plugin that uses almost every mount point, with a Docker setup to run it in and
a release workflow.

## Entry points

| Entry                               | Used by                                     | Contents                                                                                                                     |
| ----------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `@tessellatepos/plugin-sdk`         | Plugin client code                          | `PluginContext`, `PluginUIMountPoint`, `PluginApiMethod`, `FrontendPlugin`, database column types                            |
| `@tessellatepos/plugin-sdk/server`  | Plugin server entry                         | `ServerPlugin`, `PluginServerContext`, `hooks`, `events`, `defineAuthProvider`, `PaymentProcessor`, `Tender`, `defineTender` |
| `@tessellatepos/plugin-sdk/vite`    | Plugin `vite.config.ts`                     | `tessellatePlugin()`                                                                                                         |
| `@tessellatepos/plugin-sdk/host`    | Tessellate frontend                         | `exposeSharedModules()`                                                                                                      |
| `@tessellatepos/plugin-sdk/gateway` | Stores and integrations calling the gateway | `createGatewayClient`, `verifyWebhook`, `GatewayError`, the `tessellate-gateway` codegen CLI                                 |

## Permissions, mounts and extension points

Permissions are declared in the manifest (`tessellate.permissions`). A plugin
that uses a surface without its permission fails to load or is refused the
call.

| Permission                                       | Unlocks                                                                                                        |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| `AUTH`                                           | `plugin.register("auth", provider)`: sign-in methods. Roles it may grant are listed in `tessellate.authRoles`  |
| `CUSTOMER`                                       | `ctx.getCustomer`, `ctx.findCustomers`, the customer hook and events, and `beforeInvoiceCreate` (all hold PII) |
| `MEMBER_AUTH`                                    | `plugin.register("memberAuth", provider)`, `access: "member"` routes, `ctx.members` and the member events      |
| `PAYMENT`                                        | `plugin.register("paymentProcessor", processor)`                                                               |
| `TENDER`                                         | `plugin.register("tender", tender)` and the `TENDER` UI mount: a till tender such as a house account           |
| `CART`, `CATALOG`, `CHECKOUT`, `DEVICE`, `ORDER` | The existing cart, catalog, checkout, device and order surfaces                                                |

UI mount points (`PluginUIMountPoint`):

| Mount                                                                      | Where it renders                                                     |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `PAGE`, `CART_SIDEBAR`, `CHECKOUT_FOOTER`, `SETTINGS_TAB`, `RECEIPT_EXTRA` | The existing places                                                  |
| `AUTH_METHOD`                                                              | Login screen, for a sign-in method that needs its own UI (a PIN pad) |
| `CUSTOMER_PANEL`                                                           | Panel beside the customer attached to the cart                       |
| `DASHBOARD_WIDGET`                                                         | A card on the dashboard, for users who can read it                   |
| `TENDER`                                                                   | A tender's input UI in "Select payment method" (see Tenders)         |

A mount may set `order` (a number, lowest first, default 0; ties keep
registration order) to control its position, for example in `CART_SIDEBAR`.
Use it instead of CSS `order`. `order` sorts one plugin's own registrations;
placing mounts from several plugins together is up to the host. A host that
knows the order passes `context.orderId` to `CHECKOUT_FOOTER` mounts; it is
optional, so handle `null` or a missing value.

Register each page separately to give it a URL and navigation label. The empty
path is the plugin index; other paths are below `/plugins/<name>/`. The
`api/` and `assets/` subpaths are reserved. Staff API routes must start with
`/api/` (served at `/plugins/<name>/api/...`); the host refuses to load a
plugin whose route does not, or that collides with `assets/` or a declared
`tessellate.pagePaths` entry. Member routes (`access: "member"`) are served at
`/member/<name>/...` and are exempt.

Declare the same page paths in `package.json` under `tessellate.pagePaths`
(e.g. `["", "customers"]`) so the backend can check for API route collisions at
startup.

```ts
plugin.register("ui", {
    mount: PluginUIMountPoint.PAGE,
    path: "",
    label: "Ledger",
    component: LedgerPage,
});
plugin.register("ui", {
    mount: PluginUIMountPoint.PAGE,
    path: "customers",
    label: "Customers",
    component: CustomersPage,
});
```

PAGE paths must be unique within a plugin; duplicate registrations are logged
and ignored.

Hooks run before an action and may change its input or block it; events run
after and are fire-and-forget. Both receive a context as their last argument
(see [Gateway](#gateway-principal-source-scopes-and-operations)).

The hooks are `beforeOrderCreate`, `beforeCheckout`, `beforePayment`,
`beforeCustomerSave` and `beforeInvoiceCreate`.

| Event                                                                                                                   | Listener arguments in order                                 |
| ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `orderCreated`                                                                                                          | `order: Order, ctx: EventContext`                           |
| `paymentCompleted`                                                                                                      | `order: Order, method: TenderType, ctx: EventContext`       |
| `orderCancelled`                                                                                                        | `order: Order, ctx: EventContext`                           |
| `invoiceCreated`, `invoiceSent`, `invoiceViewed`, `invoicePaid`, `invoiceOverdue`, `invoiceCanceled`, `invoiceRefunded` | `invoice: OnlinePayment, order: Order, ctx: EventContext`   |
| `customerCreated`                                                                                                       | `customer: Customer, ctx: EventContext`                     |
| `customerUpdated`                                                                                                       | `customer: Customer, previous: Customer, ctx: EventContext` |
| `customerDeleted`                                                                                                       | `customerId: string, ctx: EventContext`                     |
| `memberCreated`                                                                                                         | `member: Member, ctx: EventContext`                         |
| `memberUpdated`                                                                                                         | `member: Member, previous: Member, ctx: EventContext`       |
| `memberDeleted`                                                                                                         | `memberId: string, ctx: EventContext`                       |

Listeners may omit trailing arguments. `ctx.principal` is the caller or
`null` for an unauthenticated action. `ctx.source` uses the order's source
name, then the calling gateway credential's name, then `null`. Customer
and member events have no order, so a staff edit has a null source.

Server context (`ctx` in API handlers): `ctx.principal` (the caller, `null`
only when unresolved: treat as unauthenticated), `ctx.db`, `ctx.session`,
`ctx.getOrder`, `ctx.lookupItem`, and the `CUSTOMER`-gated customer lookups.

## Customers

Customers are PII, so access is gated by the `CUSTOMER` permission
(`PluginPermission.CUSTOMER`).

| Surface        | Name                                  | Notes                                                                                                                       |
| -------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Hook           | `hooks.beforeCustomerSave`            | Input `{ customer, existingId? }`; return the (possibly modified) `CustomerInput` or block. `existingId` is set for updates |
| Event          | `events.customerCreated`              | `(customer)`                                                                                                                |
| Event          | `events.customerUpdated`              | `(customer, previous)`                                                                                                      |
| Event          | `events.customerDeleted`              | `(customerId)` only                                                                                                         |
| Server context | `ctx.getCustomer(id)`                 | `Customer \| null`                                                                                                          |
| Server context | `ctx.findCustomers(query)`            | `CustomerPage`                                                                                                              |
| UI mount       | `PluginUIMountPoint.CUSTOMER_PANEL`   | Panel beside the customer on the cart                                                                                       |
| UI mount       | `PluginUIMountPoint.DASHBOARD_WIDGET` | Card on the dashboard for users who can read it                                                                             |
| Client context | `context.customer`                    | The customer attached to the current cart, if any                                                                           |

The host rejects `getCustomer` and `findCustomers` calls from plugins without
the `CUSTOMER` permission.

```ts
hooks.beforeCustomerSave; // handler returns { ok: true, value } or { ok: false, reason }
```

Don't log or persist customer fields beyond what the plugin needs; store the
customer id and look the rest up when required.

## Building a plugin

With the `vite.config.ts` from the [quick start](#quick-start), `vite build`
produces:

- `dist/client.js` from `src/client.tsx`, which the frontend imports. It
  doesn't bundle `react`, `react/jsx-runtime`, `@tessellatepos/sdk` or
  `@tessellatepos/plugin-sdk`; imports of those use the frontend's copies at
  runtime.
- `dist/index.js` from `index.ts`, which the backend loads. Point `main` in
  `package.json` at it.

An entry whose file doesn't exist is skipped. Change the paths, or turn one
off, with `tessellatePlugin({ client: "src/ui.tsx", server: false })`.
`vite build --watch` rebuilds both. `vite` is an optional peer dependency;
install it in the plugin.

## Auth providers

A plugin can add a sign-in method, not its own session system. Declare the
`AUTH` permission, list the roles it may grant in `tessellate.authRoles`, and
register an `AuthProvider` from the server entry:

```ts
import { defineAuthProvider } from "@tessellatepos/plugin-sdk/server";

plugin.register(
    "auth",
    defineAuthProvider({
        id: "acme-sso",
        label: "Sign in with Acme",
        oidc: { discoveryUrl, clientId, clientSecret },
        resolveAccess: (profile) =>
            profile.email_verified
                ? { roles: ["cashier"] }
                : { deny: "Email not verified" },
    }),
);
```

A provider can use one of `oidc`, `oauth` or `social` (the host wires them
into its auth system), or `betterAuthPlugin` for methods the host does not
ship, such as a PIN. The latter runs arbitrary code in the host. Methods that
need their own login UI mount a component at `PluginUIMountPoint.AUTH_METHOD`.

The host guarantees that:

- Without the `AUTH` permission the plugin fails to load.
- Only roles in `authRoles`, further capped by the owner's settings, are
  granted. A plugin can never grant `owner`.
- `resolveAccess` returning `deny`, or throwing, blocks the login.
- Handlers receive the caller as `ctx.principal`. It is `null` only when the
  host has no resolved caller; treat that as unauthenticated.

## Member logins

Members are people who sign in through a plugin but are not staff: a club
member, a ticket buyer. They never get a staff session, so they cannot reach
the till or Settings. The host runs the sign-in, keeps the member record and
shows every member under Settings -> Members. The plugin picks its own UI;
the host provides the API only.

Declare the `MEMBER_AUTH` permission and register a provider:

```ts
import { defineMemberAuth } from "@tessellatepos/plugin-sdk/server";

plugin.register(
    "memberAuth",
    defineMemberAuth({
        id: "discord",
        label: "Sign in with Discord",
        signup: "approval", // or "open"; the owner may override it
        oauth: {
            authorizationUrl: "https://discord.com/oauth2/authorize",
            tokenUrl: "https://discord.com/api/oauth2/token",
            userInfoUrl: "https://discord.com/api/users/@me",
            clientId: "",
            clientSecret: "",
            scopes: ["identify", "email"],
        },
        resolveMember: (profile) =>
            profile.email ? { display_name: profile.name } : { deny: true },
    }),
);
```

Routes that need a signed-in member set `access: "member"` on the API mount.
They are served under `/member/<plugin>/...`, never take staff credentials,
and a member of one plugin cannot call another plugin's routes. Member routes
need the permission, cannot use the gateway, and cannot start with `/auth`.

The host serves these under `/member/<plugin>/auth/`:

| Route                      | Purpose                                             |
| -------------------------- | --------------------------------------------------- |
| `GET providers`            | Enabled logins, for the plugin's own sign-in screen |
| `GET <id>/start?returnTo=` | Begins OAuth2 with PKCE; `returnTo` must be local   |
| `GET <id>/callback`        | Register this URL with the identity provider        |
| `GET me`, `POST logout`    | The current member; end the session                 |

The host guarantees that:

- A login is inactive until the owner enables it and enters the client ID and
  secret in Settings -> Members. The secret is stored encrypted and never
  returned.
- Signup defaults to `approval`. New members wait as `pending` until staff
  approve them, unless the owner or plugin chose `open`.
- `resolveMember` returning `deny`, or throwing, blocks the sign-in.
- Disabling or deleting a member ends their sessions at once.
- Sessions last 30 days, are stored hashed, and use the
  `tessellate_member` cookie scoped to `/member/<plugin>`.
- `ctx.members.get(id)` and `ctx.members.find(query)` only see the plugin's
  own members. Member events go only to the plugin that owns the member.

When the plugin's UI is on another origin, the owner lists it in the
`MEMBER_ORIGINS` environment variable so credentialed requests are allowed.

## Payment processors

A plugin can take payment online (PayPal, Adyen, a regional processor).
Declare the `PAYMENT` permission and register a `PaymentProcessor` from the
server entry. A processor serves online orders only; it cannot serve till
orders (use a tender for those, see Tenders):

```ts
plugin.register("paymentProcessor", {
    id: "acme-pay", // the plugin's name, or "<plugin name>-<suffix>"
    label: "Acme Pay",
    capabilities: { checkout: true, invoice: false },
    async createCheckout({ order, successUrl, cancelUrl }) {
        const session = await acme.createSession(/* ... */);
        return { externalId: session.id, url: session.hostedUrl };
    },
    async handleWebhook({ headers, rawBody, url }) {
        if (!acme.verify(rawBody, headers["acme-signature"])) {
            throw new Error("bad signature");
        }
        const event = JSON.parse(rawBody.toString("utf8"));
        return [
            {
                id: event.id,
                type: "payment.updated",
                kind: "checkout",
                external_id: event.session,
                status: "paid",
            },
        ];
    },
});
```

The host guarantees that:

- Without the `PAYMENT` permission the plugin fails to load.
- The id must be the plugin's name or start with `<plugin name>-`, and can
  never be one the host ships (`square`). A second processor with the same id
  is refused and the plugin fails to load.
- The processor is removed again if its plugin is unloaded.
- `POST /webhooks/<id>` hands the request to `handleWebhook` with the raw body
  and the public URL, before any parsing. Throw for anything unsigned: the
  host answers a bare 401 and never shows or logs the error to the caller.
  Event ids must be stable across redeliveries; the host drops repeats.
- Only the operations that `capabilities` lists are called. Whatever a
  processor returns from `handleWebhook` is validated before it is used.
- Card data never passes through the host. A processor sends the shopper to a
  hosted page or invoice and reports the result by webhook.

## Tenders

A plugin can offer a way to pay at the till that moves no money, such as a
house account. Declare the `TENDER` permission and register a `Tender` from
the server entry:

```ts
import { defineTender } from "@tessellatepos/plugin-sdk/server";

plugin.register(
    "tender",
    defineTender({
        id: "acme-tab", // the plugin's name, or "<plugin name>-<suffix>"
        label: "House tab",
        type: "ACCOUNT", // or "OTHER"; never cash
        async authorize({ order, input, customerId, ctx }) {
            const tab = await ledger.charge(
                ctx.db,
                customerId,
                order.id,
                input,
            );
            return tab.ok
                ? { ok: true, reference: tab.id }
                : { ok: false, reason: "Tab limit reached" };
        },
        async reverse({ reference, ctx }) {
            await ledger.refund(ctx.db, reference);
        },
    }),
);
```

Both callbacks receive `ctx: PluginServerContext`, just like the plugin's API
routes. The example passes `ctx.db` to the plugin's ledger helpers. They can
use `ctx.db.table("charges")` to access a table the plugin registered, even
before the first API request. The plugin's existing permissions still apply.

During authorization, `ctx.principal` matches the request's `principal`.
For a staff refund or cancellation it identifies the caller. When the host
automatically reverses an approval, `ctx.principal` is null.

Add a `TENDER` UI mount so the tender has an input screen (a PIN pad, a
sign-in). It receives `{ context, order, submit }`; `submit(input)` hands the
input to `authorize`:

```tsx
plugin.register("ui", {
    mount: PluginUIMountPoint.TENDER,
    tenderId: "acme-tab",
    component: ({ order, submit }) => <PinPad onDone={(pin) => submit(pin)} />,
});
```

The host guarantees that:

- Without the `TENDER` permission the plugin fails to load. Hosts check with
  `validateTender(manifest, tender)`, which also checks the id and `type`.
- A successful `authorize` completes the order with the tender's `type`. A
  decline leaves the order open and shows `reason`. A throw or a timeout is a
  decline.
- `authorize` may be sync or async. `customerId` is set when the order has a
  customer.
- `reverse({ order, reference, ctx })` runs on cancel or refund, with the
  `reference` that `authorize` returned. The host deduplicates settlements
  (one per order and `reference`), but hook delivery is at-least-once: after
  a timeout or a crash the same `reverse` can arrive again. Make `reverse`
  idempotent, just like `authorize`.

`TENDER` is separate from `PAYMENT`. A payment processor takes payment online
and cannot serve till orders; use a tender for those.

### The `reference` and retries

`authorize` returns a `reference` that names the settlement. For one order,
a retried `authorize` that returns the same `reference` means the same
settlement: the host does not count it as a second payment and does not
reverse it as a duplicate. Deduplication is the host's job; hook delivery
can still repeat, so keep both hooks idempotent. A different `reference` is
a distinct settlement. So derive the reference from something stable (the
order id, plus a ledger entry id) and make `authorize` idempotent: if the
order was already charged, return the existing reference instead of
charging again.

## Failed API calls

Calls through `context.api` that get a non-2xx HTTP response throw
`PluginApiError`, with `status` and the parsed response `body` (the raw text
when it is not JSON, `undefined` when the body is empty or unreadable).
Network failures and invalid JSON in a successful response throw their
original errors.

## Gateway: principal, source, scopes and operations

Orders created through a gateway credential reach the same hooks and events as
staff orders. Every hook handler gets `(input, ctx)` and every event listener
gets `ctx` as its last argument, with `ctx.principal` (the caller, or `null`
when nothing authenticated caused it, such as a processor webhook) and
`ctx.source` (the credential's name for an online order, `null` at a till).

```ts
plugin.hook(hooks.beforeOrderCreate, (order, ctx) =>
    ctx.source !== null && total(order) < MINIMUM
        ? { ok: false, reason: "Online orders start at 10.00" }
        : { ok: true, value: order },
);
```

| Surface | Name                                                                                                                           | Notes                                                                                                                                                       |
| ------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hook    | `hooks.beforeInvoiceCreate`                                                                                                    | Input `InvoiceCreateRequest`; may change `dueDate`, `delivery`, `message` or block. Holds customer contact details: only called for plugins with `CUSTOMER` |
| Event   | `events.invoiceCreated`, `invoiceSent`, `invoiceViewed`, `invoicePaid`, `invoiceOverdue`, `invoiceCanceled`, `invoiceRefunded` | `(invoice, order, ctx)`                                                                                                                                     |

Plugin API handlers receive the caller as `ctx.principal`: a staff user, or a
gateway credential when the route is exposed through the gateway. A handler
that throws gets a generic 500; its message is never returned.

### Exposing a route through the gateway

A plugin API route stays internal unless its mount carries a `gateway`
descriptor. The descriptor names the operation, the scope, where the location
travels, and zod schemas for the request and response (wire form: amounts and
quantities are strings). `zod` is an **optional peer dependency** of the SDK;
install it in the plugin only if it declares gateway operations.

```ts
plugin.register("api", {
    route: "/customers/:customerId/summary",
    method: PluginApiMethod.GET,
    gateway: {
        operationId: "loyalty-sidebar.customerSummary",
        scope: "plugin:loyalty-sidebar:read",
        summary: "Loyalty points earned by one customer",
        location: "none", // "path" | "query" | "body" | "none"
        response: z.object({ orders: z.number(), points: z.number() }),
    },
    handler: async (req, ctx) => ({
        body: await summaryFor(req.params.customerId, ctx),
    }),
});
```

The route is then served at
`/gateway/v1/plugins/<plugin name>/<route>`, appears in the credential's
OpenAPI document and generated client, and gets the gateway's location and
rate-limit enforcement.

Manifest and naming rules, enforced when the plugin loads:

- List every scope the plugin uses in `tessellate.gatewayScopes`, each written
  `plugin:<plugin name>:<verb>` (verb: lowercase letters, digits, dashes). A
  plugin cannot declare or use a core scope, `*`, or another plugin's scope.
- An operation may use only scopes listed there, and its `operationId` must
  start with `<plugin name>.`.
- Owners grant these scopes to credentials like any other.

```json
{
    "tessellate": {
        "permissions": ["CUSTOMER"],
        "gatewayScopes": ["plugin:loyalty-sidebar:read"]
    }
}
```

### Calling the gateway (`@tessellatepos/plugin-sdk/gateway`)

For stores and integrations, not plugins. The subpath imports no React or Vite.

| Export                                                          | Purpose                                                                                                                   |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `createGatewayClient({ baseUrl, clientId, clientSecret? })`     | Sends the credential as HTTP Basic; throws `GatewayError` on non-2xx                                                      |
| `verifyWebhook(rawBody, header, secret, options?)`              | Verifies `Tessellate-Signature` against the raw body and returns the event; throws `WebhookVerificationError`             |
| `tessellate-gateway generate --url … --client-id … [--out dir]` | Writes a typed client from the credential's OpenAPI document (secret via `--client-secret` or `TESSELLATE_CLIENT_SECRET`) |

See the Gateway page of the Tessellate docs for credentials, scopes and webhooks.

## Hosting plugins

The frontend hands its own module instances to plugins so that the host and plugins only have one copy of the modules, before it imports any plugin bundle:

```ts
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import * as sdk from "@tessellatepos/sdk";
import * as pluginSdk from "@tessellatepos/plugin-sdk";
import { exposeSharedModules } from "@tessellatepos/plugin-sdk/host";

exposeSharedModules({
    react: React,
    "react/jsx-runtime": jsxRuntime,
    "@tessellatepos/sdk": sdk,
    "@tessellatepos/plugin-sdk": pluginSdk,
});
```

If the host's copy lacks an export the plugin was built against (an older
SDK), the plugin logs a warning naming it.

## License

[Apache-2.0](https://github.com/tessellatepos/plugin-sdk/blob/main/LICENSE)
