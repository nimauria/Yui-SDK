# Platform capabilities

Discord and TeamSpeak do not offer the same features. Instead of pretending they do, every platform connection
reports a **capability set**, and modules check it:

```ts
if (ctx.has('actions.message.embed')) {
  await ctx.platform.sendMessage(target, { embeds: [{ description: text }] });
} else {
  await ctx.platform.sendMessage(target, { content: text });
}
```

- `ctx.has(capability)` tells you whether the current connection supports something right now.
- `ctx.connection.capabilities` lists all of them.
- A `PlatformActions` method whose capability is missing rejects with a `PlatformError` with code `unsupported`.
- A module can declare `requiredCapabilities` per platform in its manifest. It is then not run at all on connections
  that lack them (for example, a module that only makes sense with buttons).

The adapter contract version is `ADAPTER_CONTRACT_VERSION` (currently `1.3.0`).

## Capability table

This table is *generated* from the SDK's `capabilities` list (`corepack pnpm run docs:reference`). The Discord and
TeamSpeak columns describe the adapters in the current Yui development release (0.1). They have been tested against
platform simulators. Yui has not launched yet, and adapter behaviour may change before launch.

<!-- BEGIN GENERATED: capabilities -->
| Capability | Discord | TeamSpeak | Twitch | YouTube | Notes |
| --- | :-: | :-: | :-: | :-: | --- |
| `events.member.join` | yes¹ | yes | — | — | Join events. |
| `events.member.leave` | yes¹ | yes | — | — | Leave, kick and ban events. |
| `events.message.create` | yes¹ | yes | yes | yes | Message events. TeamSpeak: private messages, server chat and the channel Yui sits in. |
| `events.message.delete` | yes | — | yes | yes | Message deletion events. |
| `events.voice.state` | yes | yes | — | — | Voice join, leave and move events. |
| `events.channel` | — | — | — | — | Reserved: channel events. |
| `events.role` | — | — | — | — | Reserved: role / server group events. |
| `events.moderation` | — | — | — | — | Reserved: platform-native moderation events. |
| `events.stream` | — | — | yes | yes | Live stream events. Each platform reports only the kinds it has. |
| `actions.message.send` | yes² | yes | yes | yes | Send messages. TeamSpeak channel messages only reach the channel Yui sits in (its home channel). |
| `actions.message.embed` | yes² | — | — | — | Rich embeds. On TeamSpeak embeds are flattened to text. |
| `actions.message.components` | yes | — | — | — | Buttons, link buttons and select menus. |
| `actions.message.delete` | yes² | — | yes | yes | Delete messages. TeamSpeak messages have no ids and cannot be deleted. |
| `actions.message.direct` | yes | yes | — | — | Private messages to a member (may be refused by the member's privacy settings). |
| `actions.message.poke` | — | yes | — | — | TeamSpeak poke. |
| `actions.member.kick` | yes² | yes | — | — | Kick from the server. |
| `actions.member.ban` | yes² | yes | yes | yes | Ban. |
| `actions.member.ban.temporary` | — | yes | yes | yes | Platform-native temporary bans. Where absent, the core lifts temporary bans itself when they expire. |
| `actions.member.unban` | yes² | yes | yes | yes | Lift a ban. |
| `actions.member.timeout` | yes² | — | yes | yes | Native timeout (Discord, up to 28 days). TeamSpeak has no timeout. |
| `actions.member.roles` | yes² | yes | — | — | Add or remove Discord roles / TeamSpeak server groups. |
| `actions.member.move` | yes² | yes | — | — | Move a connected member to another voice channel (`moveMember`). |
| `actions.member.lookup` | yes | yes | yes | yes | Look up a member (`getMember`). |
| `actions.channel.manage` | yes² | yes | — | — | Create voice channels and delete empty ones (`createVoiceChannel`, `deleteChannel`). |
| `actions.channel.private-thread` | yes² | — | — | — | Private threads (used for tickets). |
| `actions.roles.list` | yes | yes | yes | yes | List roles / server groups. |
| `actions.channels.list` | yes | yes | yes | yes | List channels. |
| `commands.slash` | yes | — | — | — | Native slash commands. |
| `commands.text` | — | yes | yes | yes | Prefix text commands (default prefix `!`). |
| `interactions.components` | yes | — | — | — | Component interactions (button clicks, selections). |
| `actions.chat.modes` | — | — | yes | — | Slow, followers-only, subscribers-only, emote-only and unique-message modes. |
| `actions.chat.shield` | — | — | yes | — | Emergency protection preset (Twitch Shield Mode). |
| `presence.voice-snapshot` | yes | yes | — | — | Who is in which voice channel (`voiceSnapshot`). TeamSpeak also reports idle time. |
| `monetization.native` | yes | — | — | — | Platform-native purchases (handled by the core, not modules). |
<!-- END GENERATED: capabilities -->

¹ Discord member and message-content events depend on privileged gateway intents. Nimauria configures these for the Yui
application. When one is not available, the capability is absent and the dashboard says so.

² Discord capabilities that need a bot permission (send messages, embed links, manage messages, kick, ban, moderate
members, manage roles, create private threads, manage channels, move members) are removed from a server's capability
set while Yui lacks that permission there. Yui never requests the Administrator permission.

## Platform notes for module authors

### Discord

- Commands are slash commands, registered per server for the modules that server's workspace has enabled.
- Replies to commands can be `ephemeral` (visible only to the invoker).
- Mentions in outgoing messages are **inert by default**. List the user or role ids that may be pinged in
  `allowedMentions`.
- Role hierarchy applies. Yui cannot act on members whose highest role is at or above its own, and the core refuses
  moderation where the moderator's highest role is not above the subject's (`PlatformError` code `hierarchy`).
- Native timeouts are limited to 28 days.
- Idle time is not reported: `voiceSnapshot` returns `idleSeconds: null`.
- `moveMember` also needs Yui to be able to connect to the destination channel.

### TeamSpeak (TS3 and TS6, ServerQuery)

- Commands are text commands with the connection's prefix (default `!`, configurable per connection). Arguments are
  matched to declared options in order. `"double quotes"` group words, and a `rest` option takes the rest of the line.
- There are no embeds (flattened to text with BBCode bold), no buttons, no threads, no message ids (no deletion) and no
  native timeout. Use a temporary ban or a server group without talk power instead.
- Channel messages only reach the channel Yui's query client is sitting in (its home channel). For other channels,
  send a private message to members or a server-wide message (`{ server: true }`).
- Member identity (`externalId`) is the client **unique identifier**, which is stable. It is not the per-session client
  id.
- Roles are server groups. `getMember` and `voiceSnapshot` include idle time where TeamSpeak reports it.
- `ephemeral` replies are delivered as private messages.

## Errors

Adapters and the core report failures as `PlatformError`:

| Code | Meaning | Retryable by default |
| --- | --- | :-: |
| `unsupported` | The platform or connection cannot do this. | no |
| `missing_permission` | Yui lacks a platform permission, or the module did not declare a module permission. | no |
| `hierarchy` | Role hierarchy prevents the action. | no |
| `not_found` | Member, message, channel or ban not found. | no |
| `rate_limited` | Platform rate limit; see `retryAfterMs`. | yes |
| `unavailable` | The connection is down or not held by this instance. | yes |
| `invalid` | Invalid input (for example an over-long component id). | no |
| `internal` | Unexpected failure. | no |

Use `isPlatformError(error)` to check for these errors, because `instanceof` can fail across package copies. Show
a short, human-readable message to users. Never show stack traces or internal details.
