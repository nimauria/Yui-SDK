# Versioning and compatibility

## Status: 0.x, in development

Yui is in development (version 0.1) and has not launched. The SDK is at **0.1.0**. While the major version is `0`,
**contracts may change between minor versions** (0.1 → 0.2). We try to keep changes small and document every one,
but we do not guarantee source compatibility until 1.0.

## What is versioned

| Version | Where | Meaning |
| --- | --- | --- |
| SDK version | `SDK_VERSION`, `packages/sdk/package.json` | The contracts and helpers in this repository. |
| Manifest version | `MANIFEST_VERSION`, `manifest.manifestVersion` | The manifest format. A new format gets a new number. The core states which formats it accepts. |
| Adapter contract | `ADAPTER_CONTRACT_VERSION` | Normalised events, actions, capabilities and errors between the core and platform adapters. |
| Module version | `manifest.version` | Each module's own semantic version. |
| Yui core version | — | The hosted service. Modules declare the core versions they support in `compatibility.yui`. |

## SDK version rules

Before 1.0:

- **Patch** (0.1.0 → 0.1.1): bug fixes, documentation, and new optional helpers. No breaking change to types or
  validation.
- **Minor** (0.1 → 0.2): may add, change or remove contract members. Breaking changes are listed in the release notes
  with migration steps.

From 1.0 the usual semantic versioning rules apply: breaking changes only in major versions.

Additions that are *not* considered breaking even after 1.0:

- new capability, event type, module permission or staff permission values (modules must ignore what they do not
  know, and must check capabilities instead of assuming them);
- new optional manifest fields, new optional properties on events, `platformData` contents;
- new `PlatformErrorCode` values (treat unknown codes like `internal`).

## Module compatibility ranges

Every manifest declares two ranges:

```ts
compatibility: {
  sdk: '^0.1.0',            // built against SDK 0.1.x
  yui: '>=0.1.0 <0.2.0',    // runs on Yui core 0.1.x
}
```

The core checks both when it loads a module (`checkCompatibility`). An incompatible module is not loaded, and the
dashboard shows the reason. Note that `^0.1.0` means `>=0.1.0 <0.2.0`, following the npm convention for 0.x versions.

Supported range syntax (`satisfies`, `isValidRange`): exact versions, `*`, `^`, `~`, `>=`, `>`, `<=`, `<`, `=`,
space-separated conjunctions and `||` alternatives. A pre-release version (for example `0.2.0-beta.1`) only satisfies
a range that names the same `major.minor.patch` with a pre-release, as in npm.

## Module version rules

Module authors follow semantic versioning for their own modules too. Treat the **configuration schema as public API**:

- Adding a field with a safe default is a minor change.
- Renaming or removing a field, narrowing its bounds, or changing its meaning is a breaking change. Stored values that
  no longer validate fall back to defaults, which can silently change a community's behaviour.
- Removing a command or an event handler is a breaking change.

Dependencies between modules use ranges (`dependencies: { 'yui.moderation': '^0.1.0' }`). `resolveDependencies`
reports missing dependencies, version mismatches and cycles.

## Deprecation

Before 1.0, deprecated contract members are marked with `@deprecated` in the source and kept for at least one minor
release where practical. Release notes list every deprecation and removal.
