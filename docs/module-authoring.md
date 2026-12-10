# Module authoring guide

A Yui **module** adds a feature, such as moderation, welcome messages or leveling, that works on every platform Yui
supports. This guide covers how modules are built, what they can do, and the rules they must follow to be accepted.

> **Status.** Yui is in development (0.1) and has not launched. The contracts in this SDK are 0.x and may change. See
> [Versioning](versioning.md).

## Trust model

Read this before you start:

- **Yui is a hosted service operated only by Nimauria.** Customers cannot self-host Yui and cannot upload code to it.
- **Only reviewed and approved modules run on Nimauria infrastructure.** Modules are contributed as pull requests to
  [Yui-Modules](https://github.com/nimauria/Yui-Modules), reviewed by Nimauria, and deployed by Nimauria.
- **A manifest is a declaration, not a sandbox.** The core enforces what the manifest declares: permissions, events,
  commands, entitlements and capabilities. Reviewers also check that the code does nothing else. Approved modules run as
  trusted code, so a module that could cause harm without its manifest showing it will be rejected.
- **Running untrusted third-party code is not supported.** A sandboxed runtime for community-hosted modules may be
  considered in the future. It is not planned for any particular release.

## Setting up

The SDK is not published to npm yet. Check it out next to your module repository:

```text
workspace/
├── Yui-SDK/        git clone https://github.com/nimauria/Yui-SDK
└── Yui-Modules/    git clone https://github.com/nimauria/Yui-Modules
```

`Yui-Modules` depends on the SDK with `"@nimauria/yui-sdk": "link:../Yui-SDK/packages/sdk"`. Requirements: Node.js
24 or later, and pnpm through Corepack (`corepack pnpm install`). See the [README](../README.md#installing) for other
ways to install the SDK.

## Anatomy of a module

A module is a plain object of type `YuiModule<Config>`: a manifest plus handlers.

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

The same example is compiled and validated by the SDK's own tests, so it stays correct as the contracts change.

### Handlers

| Member | Called |
| --- | --- |
| `manifest` | Required. See [Manifest reference](manifest-reference.md). |
| `onEnable(ctx)` / `onDisable(ctx)` | When the module is enabled or disabled for a workspace. |
| `onTick(ctx)` | Every `manifest.tickIntervalSeconds` (60–3600), **per connection**, while enabled. |
| `events[type](ctx, event)` | For each declared event on each connection the module runs on. |
| `commands[name](ctx, invocation)` | When a member runs a declared command. |
| `components[action](ctx, interaction)` | When a member clicks a button or picks from a select menu this module sent. |
| `jobs[name](ctx, payload)` | When a job scheduled with `ctx.schedule.at` becomes due. |

Every declared command and event must have a handler. Yui-Modules CI checks this.

Handlers are `async`. Finish quickly: the hosted core gives each handler a time limit (currently 15 seconds), and slow
handlers are abandoned and logged. Errors thrown by a handler are caught and logged. A failing command tells the member
that something went wrong. Catch expected failures yourself and give a useful reply.

## The module context

Every handler receives a `ModuleContext<Config>`, which is the only way a module affects the world. Modules import
nothing at runtime.

| Member | Purpose | Requires |
| --- | --- | --- |
| `workspaceId`, `module`, `connection` | Where the module is running: workspace, module id/version, connection id, platform, name, capabilities and command prefix. | — |
| `config` | The effective configuration (validated, Pro-gated fields at defaults, list fields capped to plan limits). | — |
| `has(capability)` | Whether the connection supports a capability. | — |
| `entitled(feature)` / `limit(name)` | Whether the workspace has a Pro feature, and numeric plan limits (`Infinity` when unlimited). | — |
| `platform` | `PlatformActions` on the current connection. | `platform.*` permissions |
| `moderation` | Numbered cases, history, warnings, escalation data. | `core.moderation` |
| `leveling` | XP awards, ranks, leaderboards. | `core.leveling` |
| `tickets` | Support tickets. | `core.tickets` |
| `storage` | Per-workspace, per-module key/value storage. | `core.storage` |
| `counters` | Fast in-memory rate counters. | — |
| `schedule` | Durable one-off jobs. | `core.schedule` |
| `log` | Structured logs (`info`, `warn`, `error`). Visible to Nimauria operations. Never log secrets or message content you do not need. | — |
| `render(template, vars)` | Safe template rendering. See [Templates](templates.md). | — |
| `now()` | Current time. Use it instead of `new Date()` so tests can control time. | — |
| `dashboardUrl(path)` | Public dashboard link for a page in this workspace. | — |

Using an undeclared permission rejects with `PlatformError` code `missing_permission`. Using an action the connection
cannot perform rejects with code `unsupported`. See [Platform capabilities](platform-capabilities.md).

### Platform actions

```ts
sendMessage(target, message)   // target: { channelId } | { userId } | { server: true }
deleteMessage(channelId, messageId, reason?)
kick(userId, reason) · ban(userId, { reason, durationSeconds?, deleteMessageSeconds? }) · unban(userId, reason)
timeout(userId, until | null, reason)
addRole(userId, roleId, reason) · removeRole(userId, roleId, reason)
getMember(userId) · listRoles() · listChannels()
createPrivateThread(parentChannelId, name, memberIds)
voiceSnapshot()
createVoiceChannel({ name, parentId?, userLimit?, reason }) · deleteChannel(channelId, reason)
moveMember(userId, channelId, { reason, fromChannelId? })
```

`deleteChannel` only removes empty voice channels. A module that creates channels should record their ids and delete
only those.

For moderation, **prefer `ctx.moderation.act(...)` over raw `kick`/`ban`/`timeout`**. The core then records a numbered
case and an audit entry, applies permission, hierarchy and safety checks, delivers the optional private `notice` before
the action, and handles expiry of temporary actions.

Automated actions, meaning those not triggered by a moderator, **must** include a `rule` (`RuleTrace`) that explains
which rule fired, with the threshold and the observed value. Communities can then see why Yui acted.

### Messages

```ts
await ctx.platform.sendMessage({ channelId }, {
  content: 'Plain text',
  embeds: [{ title: 'Title', description: 'Body', color: 0xe38396 }],   // needs actions.message.embed
  components: [[{ type: 'button', action: 'confirm', payload: 'abc', label: 'Confirm' }]], // needs interactions.components
  allowedMentions: { users: [memberId] },                                // mentions are inert unless listed
});
```

- Embeds are flattened to text on platforms without embeds. Check `ctx.has('actions.message.embed')` if layout
  matters.
- Components: `action` names a handler in the module's `components`, and `payload` (≤ 60 characters) is passed back.
  The module id, action and payload together must fit the platform's limit (100 characters on Discord). Keep payloads
  to short ids and look the rest up in storage.
- Component handlers receive the actor at the time of the click. Re-check permissions there, because anyone who can see
  the message can click it.

### Commands

```ts
commands: {
  remind: async (ctx, inv) => {
    inv.command;          // 'remind'
    inv.options;          // values by option name (see the option type table)
    inv.actor;            // MemberRef + the actor's staff permissions on the platform
    inv.channel;          // where it was invoked, or null
    await inv.reply({ content: 'Done.', ephemeral: true });
  },
},
```

The core checks `requires` (staff permission), `entitlement` and `cooldownSeconds` before your handler runs.

### Storage

- Keys: `^[A-Za-z0-9:._/-]{1,200}$`. Values: JSON, at most 16 KiB each.
- Optional `ttlSeconds` (at most 366 days). Expired keys are not returned.
- Scope: per workspace and per module. Modules cannot read each other's data.
- `claim(key)` atomically creates a key and returns `true` for exactly one caller across all Yui instances. Use it to
  make scheduled or tick-driven work run once (see the official announcements module).
- Declare `resources.storageKeys` if you expect to need many keys.

Store as little personal data as possible, and set a TTL where you can. Member ids are personal data, so treat storage
that holds them with the same care as the core's own records.

### Counters

`ctx.counters.hit(key, windowSeconds)` and `ctx.counters.repeat(key, value, windowSeconds)` are fast, in-memory
sliding-window counters for rate rules such as spam detection and cooldowns. They are per connection and per module,
and they are **lost on restart by design**. Never use them for anything that must persist.

### Scheduling

```ts
await ctx.schedule.at(when, 'remove-role', { userId, roleId }, `temprole:${userId}:${roleId}:${when.getTime()}`);
```

- Jobs run the module's `jobs[name]` handler with the payload, on the same connection.
- The idempotency key makes scheduling safe to repeat: the same key is scheduled once.
- Jobs can be scheduled at most a year ahead. Pending jobs per workspace are capped (`resources.scheduledJobs`).
- Jobs may be **retried** after a failure. Make job handlers idempotent: removing a role twice must be harmless.

### Ticks

`onTick` runs per connection every `tickIntervalSeconds`. Yui may run several instances, so use `ctx.storage.claim`
when a piece of work must happen only once per slot.

## Rules for module code

These rules are checked automatically by `verify-modules` in Yui-Modules CI. Reviewers check them as well.

1. **Type-only SDK imports.** `import type { … } from '@nimauria/yui-sdk'`. The module receives everything at runtime
   through its context.
2. **No other external imports.** Only relative imports of files in the same module set (`./shared.ts`). No npm
   dependencies and no Node.js built-ins.
3. **No dynamic code or ambient access.** No `eval`, `Function`/`new Function`, dynamic `import()`, `require`,
   `globalThis`, `process.env`/`exit`/`kill`/`binding`, or `fetch`. Modules have no network or file-system access.
4. **Valid manifest.** `manifestProblems` returns nothing, dependencies resolve, every declared command and event has a
   handler, and defaults validate against their own schema.
5. **Declare honestly.** Permissions, events and commands match what the code does. The manifest is what communities
   and reviewers rely on.

In addition, reviewers expect:

- Capability checks instead of platform assumptions, with sensible behaviour on both Discord and TeamSpeak (or a
  narrower `platforms` list).
- Safe defaults. A newly enabled module must not punish, ping everyone or post in unexpected places.
- No mass actions without a safeguard. Automated punishments need a rate limit (see the official automod module).
- Mentions only through `allowedMentions`, and never `@everyone`.
- Short, clear, translatable user-facing text, with no internal details in error messages.
- Tests for rule logic. Keep decision logic in pure functions so it can be tested without a context.

## Testing

Keep logic pure and test it directly. For handlers, pass a small fake context that implements only what the module
uses:

```ts
import { defaultConfig, manifestProblems } from '@nimauria/yui-sdk';
import { expect, it, vi } from 'vitest';
import { greeterModule } from '../src/greeter.ts';

it('has a valid manifest', () => {
  expect(manifestProblems(greeterModule.manifest)).toEqual([]);
});

it('greets new members', async () => {
  const sendMessage = vi.fn(async () => ({ messageId: '1' }));
  const ctx = {
    config: { ...defaultConfig(greeterModule.manifest.config), channelId: '123' },
    connection: { platform: 'discord', name: 'Test server' },
    platform: { sendMessage },
    render: (t: string) => t,
    log: { warn: vi.fn() },
  } as never;
  await greeterModule.events!['member.join']!(ctx, { member: { externalId: '42' } } as never);
  expect(sendMessage).toHaveBeenCalledOnce();
});
```

Tests may import SDK runtime helpers such as `defaultConfig`, `manifestProblems` and `renderTemplate`. Module
**sources** may not.

## Submitting a module

See [CONTRIBUTING in Yui-Modules](https://github.com/nimauria/Yui-Modules/blob/dev/CONTRIBUTING.md) for the review and
approval process. In short: open an issue describing the module first, then a pull request with the module, its tests
and a passing CI. Nimauria reviews, may request changes, and decides whether and when an approved module is deployed.
