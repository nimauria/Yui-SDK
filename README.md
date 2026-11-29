# Yui-SDK

Public contracts for building on **Yui — Yokoso System Assistant**, the community-management platform for Discord and
TeamSpeak by Nimauria.

`@nimauria/yui-sdk` defines what modules and platform adapters agree on:

- **Modules**: manifest format (version 1), the `ModuleContext` passed to every handler, and the core services (moderation,
  leveling, tickets, storage, scheduling).
- **Platform adapter contract** (version 1.0.0): capabilities, normalised events, `PlatformActions` and `PlatformError`.
- **Declarative configuration**: field types the dashboard renders and the core validates, including Pro-gated
  settings (`validateConfig`, `effectiveConfig`).
- **Validation helpers**: `manifestProblems`, `resolveDependencies`, `checkCompatibility`, a small semver
  implementation.
- **Safe text helpers**: `{placeholder}` templates with no code execution, duration parsing, link matching.

The SDK has no runtime dependencies.

> **Status: in development (0.x).** Yui has not launched yet. While the SDK is at 0.x, contracts may change between minor
> versions. See [Versioning and compatibility](docs/versioning.md).

## Who this is for

Yui is a **hosted service operated only by Nimauria**. Customers cannot self-host it and cannot upload code. This SDK
is for:

- contributors proposing modules to [Yui-Modules](https://github.com/nimauria/Yui-Modules), which Nimauria reviews and
  deploys;
- anyone who wants to understand exactly what a module can and cannot do.

Only reviewed and approved modules run on Nimauria infrastructure. A manifest declares what a module does. The core
enforces it, but it is not a sandbox. See the [trust model](docs/module-authoring.md#trust-model).

## Installing

The package is **not published to npm yet** (it is marked `private` to prevent accidental publishing). It ships
TypeScript sources (`src/*.ts`) with no build step and needs Node.js 24 or later.

**Recommended: sibling checkout.** This is how Yui-Modules consumes the SDK.

```sh
git clone https://github.com/nimauria/Yui-SDK.git
git clone https://github.com/nimauria/Yui-Modules.git
```

```json
{
  "devDependencies": {
    "@nimauria/yui-sdk": "link:../Yui-SDK/packages/sdk"
  }
}
```

**From GitHub with pnpm.** pnpm can install a subdirectory of a Git repository:

```sh
corepack pnpm add -D "github:nimauria/Yui-SDK#dev&path:/packages/sdk"
```

Pin a commit instead of `dev` for reproducible builds.

Modules import **types only** from the SDK, so the TypeScript sources only need to be readable by `tsc`. Tools that
execute the SDK's runtime helpers, such as tests calling `manifestProblems`, must be able to load TypeScript. Node's
built-in type stripping does not apply to files inside `node_modules`, so prefer the sibling `link:` layout, which
resolves outside `node_modules`.

## Quick example

```ts
import type { MemberRef, ModuleContext, YuiModule } from '@nimauria/yui-sdk';

interface GreeterConfig {
  greeting: string;
  channelId: string | null;
}

function variables(ctx: ModuleContext<GreeterConfig>, member: MemberRef) {
  const name = member.displayName ?? member.externalId;
  return {
    user: { display: ctx.connection.platform === 'discord' ? `<@${member.externalId}>` : name, name, id: member.externalId },
    server: { display: ctx.connection.name, name: ctx.connection.name },
  };
}

export const greeterModule: YuiModule<GreeterConfig> = {
  manifest: {
    manifestVersion: 1,
    id: 'example.greeter',
    name: 'Greeter',
    description: 'Greets new members and answers /hello.',
    version: '0.1.0',
    author: 'Example Author',
    license: 'MIT',
    compatibility: { sdk: '^0.1.0', yui: '>=0.1.0 <0.2.0' },
    platforms: ['discord', 'teamspeak'],
    permissions: ['platform.message.send'],
    events: ['member.join'],
    commands: [{ name: 'hello', description: 'Say hello', cooldownSeconds: 5 }],
    config: {
      fields: {
        greeting: { type: 'string', label: 'Greeting', default: 'Welcome to {server}, {user}!', template: true, maxLength: 500 },
        channelId: { type: 'id', idKind: 'channel', label: 'Greeting channel', default: null },
      },
    },
    tier: 'free',
  },
  events: {
    'member.join': async (ctx, event) => {
      if (event.member.isBot || !ctx.config.channelId) return;
      const content = ctx.render(ctx.config.greeting, variables(ctx, event.member));
      await ctx.platform
        .sendMessage({ channelId: ctx.config.channelId }, { content, allowedMentions: { users: [event.member.externalId] } })
        .catch((error: unknown) => ctx.log.warn('Greeting failed.', { error: String(error) }));
    },
  },
  commands: {
    hello: async (ctx, invocation) => {
      await invocation.reply({ content: ctx.render('Hello, {user}!', variables(ctx, invocation.actor)), ephemeral: true });
    },
  },
};
```

This example is compiled and checked by the SDK's tests (`packages/sdk/test/docs-example.test.ts`).

## Documentation

| Guide | Contents |
| --- | --- |
| [Module authoring](docs/module-authoring.md) | Trust model, anatomy of a module, the module context, storage, scheduling, rules, testing. |
| [Manifest reference](docs/manifest-reference.md) | Every manifest field, commands and options, permissions, events, validation. |
| [Configuration schema](docs/config-schema.md) | Field types, validation, effective configuration and Pro-gated settings. |
| [Platform capabilities](docs/platform-capabilities.md) | What Discord and TeamSpeak support, platform notes, error codes. |
| [Templates](docs/templates.md) | `{placeholder}` syntax, variables, text helpers. |
| [Versioning and compatibility](docs/versioning.md) | 0.x policy, compatibility ranges, module versioning. |

User documentation for Yui itself lives in [Yui-Docs](https://github.com/nimauria/Yui-Docs).

## Development

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm run check            # TypeScript
corepack pnpm run lint             # ESLint
corepack pnpm test                 # Vitest
corepack pnpm run docs:check       # generated reference tables are up to date
corepack pnpm run docs:reference   # regenerate them
```

See [CONTRIBUTING.md](CONTRIBUTING.md). To report a vulnerability, follow [SECURITY.md](SECURITY.md) and do not open a
public issue.

## Licence

MIT. See [LICENSE](LICENSE).
