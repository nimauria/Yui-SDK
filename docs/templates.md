# Templates

Community-editable text, such as welcome messages, level-up announcements and custom command responses, uses a
deliberately tiny template language. It substitutes values from a fixed variable map. **There are no expressions,
no code and no access to anything outside the variables supplied.**

Modules render templates with `ctx.render(template, variables)`, which applies the same rules as the SDK's
`renderTemplate`.

## Syntax

| Placeholder | Renders |
| --- | --- |
| `{name}` | The variable `name`. If the variable is an object, its `display` entry (for example a mention). |
| `{name.key}` | Entry `key` of an object variable. |

- Names and keys match `[a-zA-Z][a-zA-Z0-9_]{0,31}`.
- **Unknown placeholders are left unchanged**, so authors can see their mistakes (`{usr}` stays `{usr}`).
- `null` and `undefined` entries inside an object render as empty text. An object with no `display` entry used as
  `{name}` is left unchanged.
- Substituted values are not scanned again, so a member called `{server}` cannot inject other variables.
- Output is truncated to 4000 characters (`TEMPLATE_MAX_LENGTH`) and ends with `…` when cut.

`templatePlaceholders(template)` lists the placeholders a template uses, for example to warn about unknown ones.

## Variable conventions

Use these shapes so templates behave the same across modules:

| Variable | Shape | Notes |
| --- | --- | --- |
| `user` | `{ display, name, id }` | `display` is a mention on Discord (`<@id>`) and the nickname on TeamSpeak. `name` is the display name. `id` is the platform id. |
| `server` | `{ display, name }` | Name of the Discord server or TeamSpeak virtual server. |
| others | `string`, `number`, `boolean` | For example `level`, `number`, `reason`, `args`. |

Mentions only ping people listed in the message's `allowedMentions`. Rendering `{user}` produces mention text. It
notifies the member only if the module also allows that mention.

## Variables in the official modules

| Module | Setting | Variables |
| --- | --- | --- |
| `yui.welcome` | Welcome, private welcome and leave text | `{user}`, `{user.name}`, `{user.id}`, `{server}`, `{server.name}` |
| `yui.moderation` | Notification text | `{action}`, `{reason}`, `{server}` (plain text), `{user}`, `{user.name}` (name, not a mention) |
| `yui.leveling` | Level-up text | `{user}`, `{user.name}`, `{level}` |
| `yui.tickets` | Opening message | `{user}`, `{user.name}`, `{number}` |
| `yui.custom-commands` | Response | `{user}`, `{user.name}`, `{user.id}`, `{server}`, `{server.name}`, `{args}` |
| `yui.announcements` | Message | `{server}`, `{server.name}` |

## Example

```ts
const text = ctx.render('Welcome to {server}, {user}! You are member {count}.', {
  user: { display: `<@${member.externalId}>`, name: member.displayName ?? member.externalId, id: member.externalId },
  server: { display: ctx.connection.name, name: ctx.connection.name },
  count: 1234,
});
await ctx.platform.sendMessage({ channelId }, { content: text, allowedMentions: { users: [member.externalId] } });
```

## Other text helpers

The SDK also exports small, dependency-free helpers that the core and official modules share:

| Helper | Purpose |
| --- | --- |
| `parseDuration(text, max?)` | `30s`, `10m`, `1h30m`, `7d`, `2w` → seconds. A bare number is minutes. Returns `null` when invalid or above `max` (default 366 days). |
| `formatDuration(seconds)` | `5400` → `1h 30m`. |
| `normaliseForMatching(text)` | Lower case, NFKC, zero-width characters removed, common look-alike substitutions (`0→o`, `1→i`, `3→e`, `4→a`, `5→s`, `7→t`, `8→b`, `@→a`, `$→s`), collapsed whitespace. |
| `extractLinks(text)` | URLs and bare Discord invite links. |
| `linkHost(link)` | Lower-case host without `www.`, or `null`. |
| `hostMatches(host, domain)` | Whether `host` is `domain` or a subdomain of it. |

Modules that must import nothing at runtime (see [Module authoring](module-authoring.md#rules-for-module-code)) copy
the small helpers they need instead of importing them.

Text commands parse durations in the core: there a bare number means **seconds**, not minutes. Always use units (`10m`)
in documentation and help text.
