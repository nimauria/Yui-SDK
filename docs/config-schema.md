# Configuration schema

Module settings are declared with a small, closed schema language (`ConfigSchema`), not arbitrary JSON Schema. The
dashboard renders every field type, and the core validates every value **without running module code**. Modules
receive the validated, effective configuration as `ctx.config`.

```ts
interface ConfigSchema {
  fields: Readonly<Record<string, ConfigField>>;
  sections?: readonly { title: string; description?: string; fields: readonly string[] }[];
}
```

- Field keys match `^[a-zA-Z][a-zA-Z0-9]{0,47}$` (camelCase recommended).
- Every field has a `label`, an optional `description`, a `default`, and an optional `entitlement` (Pro feature key).
- Every default must pass its own field's rules (`schemaProblems` checks this).
- `sections` group fields in the dashboard; every name listed must be a field.

## Field types

| `type` | Value | Extra properties | Validation |
| --- | --- | --- | --- |
| `boolean` | `boolean` | — | Must be `true` or `false`. |
| `integer` | `number` | `min`, `max` | Whole number within bounds. |
| `number` | `number` | `min`, `max` | Finite number within bounds. |
| `duration` | `number` (seconds) | `min`, `max` | Whole number of seconds within bounds. The dashboard shows a duration picker. |
| `string` | `string` | `maxLength`, `multiline`, `enum`, `template` | At most `maxLength` characters (hard cap 4000). With `enum`, must be one of the listed values (renders as a select). `template: true` marks text rendered with `{placeholders}` (see [Templates](templates.md)). |
| `string-list` | `string[]` | `maxItems`, `maxLength` | At most `maxItems` entries (default and hard cap 500); each entry at most `maxLength` characters (default 200, cap 4000). |
| `id` | `string \| null` | `idKind`: `channel`, `role` or `user` | `null` or a platform identifier (`^[A-Za-z0-9+/=_:.-]{1,128}$`). The dashboard shows a picker for the connection's channels, roles / server groups or members. |
| `id-list` | `string[]` | `idKind`, `maxItems` | List of identifiers (cap 500). Duplicates are removed. |
| `object-list` | `object[]` | `fields` (nested schema), `maxItems` | At most `maxItems` items (default 100, cap 500). Each item is validated against `fields`; missing item fields are filled with their defaults. Nested fields follow the same rules. |

Platform identifiers are opaque strings: Discord snowflakes, TeamSpeak channel or server group ids. A setting that
refers to a channel or role is only meaningful on the connection it was picked from.

## Validation

```ts
validateConfig(schema, input): { ok: true; value } | { ok: false; issues: { path, message }[] }
```

- Unknown keys are rejected (`Unknown setting.`), including inside `object-list` items.
- Missing keys are filled with defaults (deep copies).
- Issue paths look like `escalation[1].duration`.

`defaultConfig(schema)` returns all defaults. `schemaProblems(schema)` checks the schema itself and is part of
`manifestProblems`.

## Effective configuration

```ts
effectiveConfig(schema, stored, entitled): { value; gated: string[] }
```

This is the configuration a module actually runs with:

1. Stored values are merged over defaults.
2. A stored value that no longer validates (for example after a schema change) is replaced by the default rather
   than failing the module.
3. A field with an `entitlement` the workspace lacks falls back to its default. The stored value is **kept** and takes
   effect again when the workspace regains the feature. `gated` lists such fields whose stored value differs from the
   default, so the dashboard can explain why a setting is inactive.

After this, the hosted core also applies plan limits to list fields declared in the manifest's `limits` (extra items
are kept but inactive).

Because invalid stored values silently fall back to defaults, **choose safe defaults**: a module must behave sensibly
when every field has its default value.

## Example

```ts
import type { ConfigSchema } from '@nimauria/yui-sdk';

export const config: ConfigSchema = {
  fields: {
    enabled: { type: 'boolean', label: 'Enabled', default: true },
    channelId: { type: 'id', idKind: 'channel', label: 'Channel', default: null },
    greeting: { type: 'string', label: 'Greeting', default: 'Hello {user}!', template: true, maxLength: 500 },
    cooldown: { type: 'duration', label: 'Cooldown', default: 60, min: 10, max: 3600 },
    rewards: {
      type: 'object-list',
      label: 'Rewards',
      default: [],
      maxItems: 50,
      fields: {
        level: { type: 'integer', label: 'Level', default: 5, min: 1, max: 1000 },
        roleId: { type: 'id', idKind: 'role', label: 'Role', default: null },
      },
    },
    multipliers: {
      type: 'object-list',
      label: 'XP multipliers',
      entitlement: 'leveling.multipliers', // Pro: stays at the default ([]) without the feature
      default: [],
      fields: {
        roleId: { type: 'id', idKind: 'role', label: 'Role', default: null },
        multiplier: { type: 'number', label: 'Multiplier', default: 1.5, min: 0, max: 5 },
      },
    },
  },
  sections: [
    { title: 'General', fields: ['enabled', 'channelId', 'greeting', 'cooldown'] },
    { title: 'Rewards', fields: ['rewards', 'multipliers'] },
  ],
};
```

Note that the schema module above imports only a **type** from the SDK, as every module must.
