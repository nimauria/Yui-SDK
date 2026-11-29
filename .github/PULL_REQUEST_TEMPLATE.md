<!--
Thank you for contributing! Please do not report security vulnerabilities in pull requests: see SECURITY.md.
-->

## What and why

<!-- What does this change, and what problem does it solve? Link the issue if there is one. -->

## Type of change

- [ ] Bug fix (no contract change)
- [ ] Documentation only
- [ ] New helper or optional addition (non-breaking)
- [ ] Contract change (types, permissions, capabilities, events, manifest fields, validation rules)

## Contract changes

<!-- Only for contract changes. Delete this section otherwise. -->

- Affected contract(s): <!-- module manifest v1 / ModuleContext / adapter contract / config schema -->
- Breaking for existing modules? <!-- yes/no; if yes, describe the migration -->
- Version bump: <!-- SDK_VERSION / MANIFEST_VERSION / ADAPTER_CONTRACT_VERSION -->

## Checklist

- [ ] `corepack pnpm run check`, `corepack pnpm run lint` and `corepack pnpm test` pass locally
- [ ] Tests cover the change
- [ ] `docs/` is updated, and `corepack pnpm run docs:reference` has been run if permissions, capabilities, events or staff permissions changed
- [ ] No runtime dependencies added; no I/O, environment access or timers in SDK code
- [ ] No secrets, internal hostnames/addresses or private implementation details
