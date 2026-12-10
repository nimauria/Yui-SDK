# Manifest reference (manifest version 1)

Every module exports a `manifest` object of type `ModuleManifest`. The manifest is a **declaration**: it tells the
Yui core what the module needs (permissions, events, commands, settings, plan features). The hosted core enforces it on
every call, and reviewers check that the code matches it. It is **not a security sandbox**; see
[Trust model](module-authoring.md#trust-model).

Validate a manifest with `manifestProblems(manifest)`. It returns a list of human-readable problems; an empty list
means the manifest is structurally valid.

The tables marked *generated* are produced from the SDK source by `corepack pnpm run docs:reference`, and CI fails if
they are out of date.

<!-- BEGIN GENERATED: versions -->
| Constant | Value |
| --- | --- |
| `SDK_VERSION` | `0.1.0` |
| `MANIFEST_VERSION` | `1` |
| `ADAPTER_CONTRACT_VERSION` | `1.4.0` |
<!-- END GENERATED: versions -->

## Top-level fields

| Field | Type | Required | Rules |
| --- | --- | :-: | --- |
| `manifestVersion` | `1` | yes | Must equal `MANIFEST_VERSION` (currently `1`). |
| `id` | `string` | yes | Reverse-DNS style, 2–4 dot-separated parts: `^[a-z][a-z0-9]*(\.[a-z][a-z0-9-]*){1,3}$`. Official modules use `yui.*`, e.g. `yui.moderation`; community modules use their own vendor prefix, e.g. `example.polls`. |
| `name` | `string` | yes | Non-empty. Shown in the dashboard. |
| `description` | `string` | yes | Non-empty. One or two sentences. |
| `version` | `string` | yes | Semantic version, e.g. `1.2.0`. See [Versioning](versioning.md). |
| `author` | `string` | yes | Non-empty. |
| `license` | `string` | yes | Non-empty SPDX identifier, e.g. `MIT`. |
| `homepage` | `string` | no | Source or documentation URL. |
| `compatibility.sdk` | range | yes | SDK versions the module was built against, e.g. `^0.1.0`. |
| `compatibility.yui` | range | yes | Yui core versions the module supports, e.g. `>=0.1.0 <0.2.0`. |
| `platforms` | `PlatformKind[]` | yes | Non-empty; each `discord` or `teamspeak`. |
| `dependencies` | `Record<moduleId, range>` | no | Other modules that must be enabled first, with version ranges. A module cannot depend on itself; cycles are reported. |
| `permissions` | `ModulePermission[]` | yes | Every runtime permission the module uses (may be empty). See [Module permissions](#module-permissions). |
| `events` | `PlatformEventType[]` | yes | Events the module handles (may be empty). See [Events](#events). |
| `commands` | `CommandDefinition[]` | yes | Commands the module provides (may be empty). Names must be unique within the module. |
| `config` | `ConfigSchema` | yes | Settings schema. Use `{ fields: {} }` for none. See [Configuration schema](config-schema.md). |
| `entitlements` | `{ feature, description }[]` | no | Pro feature keys this module gates, documented for the dashboard. Feature keys look like `area.feature-name`. |
| `requiredCapabilities` | `Partial<Record<PlatformKind, Capability[]>>` | no | Capabilities a connection must have for the module to run there. See [Platform capabilities](platform-capabilities.md). |
| `resources.storageKeys` | `number` | no | Maximum storage keys per workspace this module expects to need. |
| `resources.scheduledJobs` | `number` | no | Maximum pending scheduled jobs per workspace this module expects to need. |
| `limits` | `{ field, limit }[]` | no | List-type config fields (`object-list`, `string-list`, `id-list`) whose length is capped by a plan limit, e.g. `{ field: 'rewards', limit: 'leveling.rewards' }`. |
| `tickIntervalSeconds` | `integer` | no | 60–3600. Required for `onTick` to be called. |
| `tier` | `'free' \| 'pro' \| 'mixed'` | yes | Informational. Enforcement is by entitlement keys, not by this field. |
| `essential` | `boolean` | no | Essential security modules stay available on every plan. Reserved for official modules. |

### Plan limits on list fields

When a workspace's plan allows fewer items than are stored in a limited list field, the stored items are **kept**
(never deleted). The module receives only the first *limit* items, and the dashboard shows the rest as inactive.
Upgrading again reactivates them. Adding items beyond the limit is refused.

### Entitlement-gated settings

A config field with `entitlement: 'feature.key'` only takes effect when the workspace has that feature. Without it,
the module sees the field's **default** while the stored value is kept for later. See
[`effectiveConfig`](config-schema.md#effective-configuration).

## Commands

```ts
interface CommandDefinition {
  name: string;                         // ^[a-z][a-z0-9-]{0,31}$
  description: string;                  // 1–100 characters
  options?: readonly CommandOption[];   // at most 25
  platforms?: readonly PlatformKind[];  // defaults to the module's platforms
  requires?: StaffPermission;           // staff permission the invoker must hold
  entitlement?: string;                 // feature key required in the workspace
  cooldownSeconds?: number;             // per member, integer 0–86400
}
```

- `help` and `link` are reserved by the core and cannot be provided by modules.
- If two enabled modules declare the same command name, only one of them receives it. Official modules use unique
  names; community modules should choose specific names.
- On Discord commands are registered as slash commands. On TeamSpeak they are text commands with the connection's
  prefix (default `!`), parsed against the declared options in order.

### Command options

```ts
interface CommandOption {
  name: string;          // ^[a-z][a-z0-9_-]{0,31}$, unique within the command
  description: string;   // 1–100 characters
  type: CommandOptionType;
  required?: boolean;    // required options must come before optional ones
  choices?: readonly { name: string; value: string | number }[];
  min?: number;
  max?: number;
  maxLength?: number;
  rest?: boolean;        // last string option only: consumes the rest of the line (TeamSpeak)
}
```

| Option type | Value received by the handler | TeamSpeak text form |
| --- | --- | --- |
| `string` | `string` | One word, a `"quoted phrase"`, or the rest of the line with `rest: true`. |
| `integer` | `number` (whole) | `42` |
| `number` | `number` | `1.5` |
| `boolean` | `boolean` | `yes`/`no`, `true`/`false`, `on`/`off` |
| `user` | `MemberInfo` | Client unique identifier, or nickname (exact, then prefix match among online clients). |
| `channel` | Discord: `ChannelRef`; TeamSpeak: channel id `string` | Channel id |
| `role` | Role / server group id `string` | Server group id |
| `duration` | `number` (seconds) | `30s`, `10m`, `1h30m`, `2d`, `1w` |

Option values are typed `CommandOptionValue`, so check their shape at runtime. Be defensive with `channel` and `role`:
accept both a plain id string and an object with `externalId`.

<!-- BEGIN GENERATED: staff-permissions -->
| Staff permission | Meaning |
| --- | --- |
| `moderate` | Warn, time out, view cases. Discord: *Moderate Members*. |
| `kick` | Kick members. Discord: *Kick Members*. |
| `ban` | Ban and unban. Discord: *Ban Members*. |
| `manage_messages` | Discord: *Manage Messages*. |
| `manage_roles` | Discord: *Manage Roles*. |
| `manage_channels` | Discord: *Manage Channels*. |
| `manage_server` | Discord: *Manage Server*. |
<!-- END GENERATED: staff-permissions -->

On TeamSpeak, staff permissions come from server groups that the workspace maps to each staff permission in the
dashboard.

## Module permissions

Declare every permission the module uses. Calling a platform action or core service whose permission is not declared
rejects with a `PlatformError` with code `missing_permission`. Calling an action the connection does not support
rejects with code `unsupported`.

<!-- BEGIN GENERATED: module-permissions -->
| Permission | Grants |
| --- | --- |
| `platform.message.send` | `ctx.platform.sendMessage` (channel, direct or server-wide messages). |
| `platform.message.delete` | `ctx.platform.deleteMessage`. |
| `platform.member.read` | `ctx.platform.getMember`. |
| `platform.member.kick` | `ctx.platform.kick`. |
| `platform.member.ban` | `ctx.platform.ban` and `ctx.platform.unban`. |
| `platform.member.timeout` | `ctx.platform.timeout`. |
| `platform.member.roles` | `ctx.platform.addRole` and `ctx.platform.removeRole` (Discord roles, TeamSpeak server groups). |
| `platform.member.move` | `ctx.platform.moveMember` (move connected members between voice channels). |
| `platform.channel.manage` | `ctx.platform.createPrivateThread`, `ctx.platform.createVoiceChannel` and `ctx.platform.deleteChannel` (empty voice channels only). |
| `platform.structure.read` | `ctx.platform.listRoles` and `ctx.platform.listChannels`. |
| `platform.voice.read` | `ctx.platform.voiceSnapshot`. |
| `platform.chat.modes` | `ctx.platform.setChatModes` (live chat restrictions). |
| `core.connections` | `ctx.connections`: list, post to and restrict other connections of the same workspace. |
| `core.connections.mention` | Ping up to two staff-chosen Discord roles in `ctx.connections.send`. |
| `core.feed` | `ctx.chat`: search recent live-chat messages held for moderation. |
| `core.feeds` | `ctx.feeds`: read the newest items of public feeds (videos, clips and posts). |
| `core.moderation` | `ctx.moderation` (numbered cases, history, warnings). Prefer this over raw kick/ban calls. |
| `core.leveling` | `ctx.leveling` (XP awards, ranks, leaderboards). |
| `core.tickets` | `ctx.tickets` (platform-independent support tickets). |
| `core.storage` | `ctx.storage` (per-workspace key/value storage). Declare it whenever the module stores data. |
| `core.schedule` | `ctx.schedule` (durable one-off jobs handled by the module's `jobs`). |
| `core.identity.link` | Reserved for account-linking features. Not exposed through `ModuleContext` in SDK 0.1. |
<!-- END GENERATED: module-permissions -->

## Events

Declare an event in `events` **and** provide a handler in the module's `events` map. Handlers for events that are not
declared are never called.

<!-- BEGIN GENERATED: event-types -->
| Event | Capability | Description |
| --- | --- | --- |
| `member.join` | `events.member.join` | A member joined the server. |
| `member.leave` | `events.member.leave` | A member left, was kicked or was banned (`reason`). |
| `message.create` | `events.message.create` | A message in a channel Yui can read, or a direct message to Yui (`isDirect`). |
| `message.delete` | `events.message.delete` | A message was deleted. Content is not included. |
| `voice.state` | `events.voice.state` | A member joined, left or moved between voice channels. |
| `stream.event` | `events.stream` | Live stream activity: online, offline, follow, subscription, gift, tip, raid, redemption. |
| `connection.state` | (core only) | Connection lifecycle. Used by the core; **not delivered to modules** in Yui 0.1. |
<!-- END GENERATED: event-types -->

## Validation summary

`manifestProblems` reports, among others:

- wrong `manifestVersion`, malformed `id` or `version`, missing `name`/`description`/`author`/`license`;
- malformed `compatibility` ranges;
- empty or unknown `platforms`, unknown `permissions` or `events`;
- invalid command or option names, descriptions longer than 100 characters, more than 25 options, a required option
  after an optional one, `rest` on anything but the last string option, duplicate command or option names, unknown
  staff permissions, invalid entitlement keys, `cooldownSeconds` outside 0–86400;
- invalid config schemas (bad keys, missing labels, defaults that fail their own field rules, sections naming unknown
  fields);
- invalid dependency ids or ranges, self-dependencies;
- invalid entitlement feature keys, unknown platforms or capabilities in `requiredCapabilities`;
- `limits` on fields that are not list fields;
- `tickIntervalSeconds` outside 60–3600;
- `tier` not one of `free`, `pro`, `mixed`.

`resolveDependencies(manifests)` additionally reports missing dependencies, version mismatches and cycles, and returns
a load order. `checkCompatibility(manifest, { sdk, yui })` reports whether a module is compatible with a given SDK and
core version.
