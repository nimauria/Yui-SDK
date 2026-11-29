import { schemaProblems } from './config-schema.ts';
import {
  MANIFEST_VERSION,
  modulePermissions,
  type CommandDefinition,
  type ModuleManifest,
} from './module.ts';
import {
  capabilities,
  platformEventTypes,
  platformKinds,
  staffPermissions,
} from './platform.ts';
import { isValidRange, isValidVersion, satisfies } from './semver.ts';

export const MODULE_ID = /^[a-z][a-z0-9]*(\.[a-z][a-z0-9-]*){1,3}$/;
export const COMMAND_NAME = /^[a-z][a-z0-9-]{0,31}$/;
const OPTION_NAME = /^[a-z][a-z0-9_-]{0,31}$/;
const FEATURE = /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/;

const optionTypes = new Set([
  'string',
  'integer',
  'number',
  'boolean',
  'user',
  'channel',
  'role',
  'duration',
]);

function commandProblems(command: CommandDefinition, prefix: string): string[] {
  const problems: string[] = [];
  if (!COMMAND_NAME.test(command.name)) problems.push(`${prefix}: invalid name "${command.name}".`);
  if (typeof command.description !== 'string' || !command.description || command.description.length > 100)
    problems.push(`${prefix}: description must be 1–100 characters.`);
  if (command.requires && !staffPermissions.includes(command.requires))
    problems.push(`${prefix}: unknown staff permission "${command.requires}".`);
  if (command.entitlement && !FEATURE.test(command.entitlement))
    problems.push(`${prefix}: invalid entitlement key.`);
  const options = command.options ?? [];
  if (options.length > 25) problems.push(`${prefix}: at most 25 options.`);
  let seenOptional = false;
  const names = new Set<string>();
  options.forEach((o, i) => {
    const p = `${prefix}.options[${i}]`;
    if (!OPTION_NAME.test(o.name)) problems.push(`${p}: invalid name.`);
    if (names.has(o.name)) problems.push(`${p}: duplicate name.`);
    names.add(o.name);
    if (!optionTypes.has(o.type)) problems.push(`${p}: unknown type.`);
    if (!o.description || o.description.length > 100) problems.push(`${p}: description must be 1–100 characters.`);
    if (o.required && seenOptional) problems.push(`${p}: required options must come before optional ones.`);
    if (!o.required) seenOptional = true;
    if (o.rest && (o.type !== 'string' || i !== options.length - 1))
      problems.push(`${p}: only the last string option may consume the rest of the line.`);
  });
  if (command.cooldownSeconds !== undefined && (!Number.isInteger(command.cooldownSeconds) || command.cooldownSeconds < 0 || command.cooldownSeconds > 86_400))
    problems.push(`${prefix}: cooldownSeconds must be 0–86400.`);
  return problems;
}

/** Structural validation of a module manifest. Returns problems; empty means valid. */
export function manifestProblems(value: unknown): string[] {
  const m = value as ModuleManifest;
  if (!m || typeof m !== 'object') return ['Manifest must be an object.'];
  const problems: string[] = [];
  if (m.manifestVersion !== MANIFEST_VERSION) problems.push(`manifestVersion must be ${MANIFEST_VERSION}.`);
  if (typeof m.id !== 'string' || !MODULE_ID.test(m.id)) problems.push('id must look like "vendor.name".');
  for (const key of ['name', 'description', 'author', 'license'] as const)
    if (typeof m[key] !== 'string' || !m[key].trim()) problems.push(`${key} is required.`);
  if (typeof m.version !== 'string' || !isValidVersion(m.version)) problems.push('version must be semver.');
  if (!m.compatibility || !isValidRange(m.compatibility.sdk ?? '') || !isValidRange(m.compatibility.yui ?? ''))
    problems.push('compatibility.sdk and compatibility.yui must be version ranges.');
  if (!Array.isArray(m.platforms) || !m.platforms.length || m.platforms.some((p) => !platformKinds.includes(p)))
    problems.push('platforms must list supported platforms.');
  if (!Array.isArray(m.permissions) || m.permissions.some((p) => !modulePermissions.includes(p)))
    problems.push('permissions contains an unknown permission.');
  if (!Array.isArray(m.events) || m.events.some((e) => !platformEventTypes.includes(e)))
    problems.push('events contains an unknown event type.');
  if (!Array.isArray(m.commands)) problems.push('commands must be a list.');
  else {
    const seen = new Set<string>();
    m.commands.forEach((c, i) => {
      problems.push(...commandProblems(c, `commands[${i}]`));
      if (seen.has(c.name)) problems.push(`commands[${i}]: duplicate command "${c.name}".`);
      seen.add(c.name);
    });
  }
  if (!m.config) problems.push('config is required (use { fields: {} }).');
  else problems.push(...schemaProblems(m.config).map((p) => `config.${p}`));
  for (const [dep, range] of Object.entries(m.dependencies ?? {})) {
    if (!MODULE_ID.test(dep)) problems.push(`dependencies: invalid module id "${dep}".`);
    if (!isValidRange(range)) problems.push(`dependencies.${dep}: invalid range.`);
    if (dep === m.id) problems.push('A module cannot depend on itself.');
  }
  for (const e of m.entitlements ?? [])
    if (!FEATURE.test(e.feature)) problems.push(`entitlements: invalid feature "${e.feature}".`);
  for (const [platform, caps] of Object.entries(m.requiredCapabilities ?? {})) {
    if (!platformKinds.includes(platform as never)) problems.push(`requiredCapabilities: unknown platform ${platform}.`);
    for (const c of caps ?? [])
      if (!capabilities.includes(c)) problems.push(`requiredCapabilities.${platform}: unknown capability ${c}.`);
  }
  for (const l of m.limits ?? []) {
    const f = m.config?.fields?.[l.field];
    if (!f || (f.type !== 'object-list' && f.type !== 'string-list' && f.type !== 'id-list'))
      problems.push(`limits: ${l.field} must be a list field.`);
    if (!FEATURE.test(l.limit)) problems.push(`limits: invalid limit name "${l.limit}".`);
  }
  if (m.tickIntervalSeconds !== undefined && (!Number.isInteger(m.tickIntervalSeconds) || m.tickIntervalSeconds < 60 || m.tickIntervalSeconds > 3600))
    problems.push('tickIntervalSeconds must be 60–3600.');
  if (!['free', 'pro', 'mixed'].includes(m.tier)) problems.push('tier must be free, pro or mixed.');
  return problems;
}

export interface CompatibilityResult {
  compatible: boolean;
  reasons: string[];
}

export function checkCompatibility(
  manifest: ModuleManifest,
  versions: { sdk: string; yui: string },
): CompatibilityResult {
  const reasons: string[] = [];
  if (!satisfies(versions.sdk, manifest.compatibility.sdk))
    reasons.push(`Requires SDK ${manifest.compatibility.sdk}; running ${versions.sdk}.`);
  if (!satisfies(versions.yui, manifest.compatibility.yui))
    reasons.push(`Requires Yui ${manifest.compatibility.yui}; running ${versions.yui}.`);
  return { compatible: reasons.length === 0, reasons };
}

/**
 * Orders modules so dependencies come first. Reports missing dependencies,
 * version mismatches and cycles instead of throwing.
 */
export function resolveDependencies(manifests: readonly ModuleManifest[]): {
  order: string[];
  problems: { moduleId: string; message: string }[];
} {
  const byId = new Map(manifests.map((m) => [m.id, m]));
  const problems: { moduleId: string; message: string }[] = [];
  const order: string[] = [];
  const state = new Map<string, 'visiting' | 'done' | 'broken'>();
  const visit = (id: string, stack: string[]): boolean => {
    const s = state.get(id);
    if (s === 'done') return true;
    if (s === 'broken') return false;
    if (s === 'visiting') {
      problems.push({ moduleId: id, message: `Dependency cycle: ${[...stack, id].join(' → ')}.` });
      return false;
    }
    state.set(id, 'visiting');
    const m = byId.get(id)!;
    let ok = true;
    for (const [dep, range] of Object.entries(m.dependencies ?? {})) {
      const d = byId.get(dep);
      if (!d) {
        problems.push({ moduleId: id, message: `Missing dependency ${dep}.` });
        ok = false;
        continue;
      }
      if (!satisfies(d.version, range)) {
        problems.push({ moduleId: id, message: `Dependency ${dep}@${d.version} does not satisfy ${range}.` });
        ok = false;
        continue;
      }
      if (!visit(dep, [...stack, id])) ok = false;
    }
    state.set(id, ok ? 'done' : 'broken');
    if (ok) order.push(id);
    return ok;
  };
  for (const m of [...manifests].sort((a, b) => a.id.localeCompare(b.id))) visit(m.id, []);
  return { order, problems };
}
