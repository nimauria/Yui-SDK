# Contributing to Yui-SDK

Thank you for helping improve Yui. This repository holds the **public contracts** between the Yui core, platform
adapters and modules. Changes here affect every module, so we review them carefully.

## Before you start

- **Bugs, documentation fixes and small improvements**: open a pull request directly.
- **Contract changes** (new or changed types, permissions, capabilities, events, manifest fields, validation rules):
  open an issue first in [Yui-Community](https://github.com/nimauria/Yui-Community/issues) describing the use case.
  The hosted Yui core has to implement every contract change, so Nimauria decides whether and when one lands.
- **Security problems**: do **not** open an issue or pull request. Follow [SECURITY.md](SECURITY.md).

## Development

Requirements: Node.js 24 or later and pnpm through Corepack.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm run check        # TypeScript, strict mode
corepack pnpm run lint         # ESLint, zero warnings
corepack pnpm test             # Vitest
corepack pnpm run docs:check   # generated documentation tables are current
```

CI runs all of these on every pull request.

## Guidelines

- **Branches.** Work happens on `dev`. Open pull requests against `dev`.
- **No runtime dependencies.** The SDK must stay dependency-free and must not execute I/O, read the environment or use
  timers. It holds contracts and pure helpers only.
- **Erasable TypeScript only** (`erasableSyntaxOnly`). Do not use enums, namespaces or parameter properties. Sources must
  run under Node's built-in type stripping.
- **Type-only imports** between modules of the SDK where possible (`consistent-type-imports` is enforced).
- **Tests** for every behaviour change, especially validation rules (`manifestProblems`, `validateConfig`,
  `effectiveConfig`) and semver handling.
- **Documentation** in `docs/` for every contract change. If you add a permission, capability, event type or staff
  permission, describe it in [`scripts/docs-reference.ts`](scripts/docs-reference.ts) and run
  `corepack pnpm run docs:reference`. CI fails until you do.
- **Versioning.** Follow [docs/versioning.md](docs/versioning.md). Contract changes need a version bump and an entry in
  the pull request description explaining the migration.
- **Public repository.** Never include secrets, tokens, internal hostnames or addresses, or details of the private Yui
  core implementation. Describe behaviour and contracts, not internal code.
- **Style.** Prettier (`corepack pnpm run format`) with the repository settings. Keep code short and readable, and add
  comments where the reason is not obvious.

## Pull requests

Fill in the pull request template. A maintainer from Nimauria reviews every pull request. We may ask for changes,
split a change, or decline a change that does not fit the roadmap. When that happens we explain why.

By contributing you agree that your contribution is licensed under the repository's [MIT licence](LICENSE).

## Code of conduct

Participation in Yui projects is governed by the
[Code of Conduct](https://github.com/nimauria/Yui-Community/blob/dev/CODE_OF_CONDUCT.md).
