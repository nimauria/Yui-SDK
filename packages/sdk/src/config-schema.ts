/**
 * Declarative module configuration. A deliberately small, closed schema
 * language (not arbitrary JSON Schema) so that the dashboard can render
 * every field and the core can validate every value without executing
 * module code.
 *
 * Fields may name an `entitlement`. Stored values for such fields are kept
 * when a workspace loses the entitlement (downgrade never destroys data),
 * but the effective configuration falls back to the field default.
 */

interface FieldBase {
  label: string;
  description?: string;
  /** Feature key required for a non-default value to take effect. */
  entitlement?: string;
}

export type IdKind = 'channel' | 'role' | 'user' | 'connection';

export type ConfigField =
  | (FieldBase & { type: 'boolean'; default: boolean })
  | (FieldBase & {
      type: 'integer';
      default: number;
      min?: number;
      max?: number;
    })
  | (FieldBase & {
      type: 'number';
      default: number;
      min?: number;
      max?: number;
    })
  | (FieldBase & {
      type: 'string';
      default: string;
      maxLength?: number;
      multiline?: boolean;
      /** Allowed values; renders as a select. */
      enum?: readonly string[];
      /** Text with `{placeholders}` rendered by the core template engine. */
      template?: boolean;
    })
  | (FieldBase & {
      type: 'string-list';
      default: readonly string[];
      maxItems?: number;
      maxLength?: number;
    })
  | (FieldBase & { type: 'duration'; default: number; min?: number; max?: number })
  | (FieldBase & { type: 'id'; idKind: IdKind; default: string | null })
  | (FieldBase & {
      type: 'id-list';
      idKind: IdKind;
      default: readonly string[];
      maxItems?: number;
    })
  | (FieldBase & {
      type: 'object-list';
      fields: Readonly<Record<string, ConfigField>>;
      default: readonly Record<string, unknown>[];
      maxItems?: number;
    });

export interface ConfigSection {
  title: string;
  description?: string;
  fields: readonly string[];
}

export interface ConfigSchema {
  fields: Readonly<Record<string, ConfigField>>;
  sections?: readonly ConfigSection[];
}

export interface ConfigIssue {
  path: string;
  message: string;
}

export type ConfigValidation =
  | { ok: true; value: Record<string, unknown> }
  | { ok: false; issues: ConfigIssue[] };

const ID_PATTERN = /^[A-Za-z0-9+/=_:.-]{1,128}$/;
const MAX_LIST = 500;
const MAX_STRING = 4000;

function checkField(
  field: ConfigField,
  value: unknown,
  path: string,
  issues: ConfigIssue[],
): unknown {
  switch (field.type) {
    case 'boolean':
      if (typeof value !== 'boolean') issues.push({ path, message: 'Must be true or false.' });
      return value;
    case 'integer':
    case 'number':
    case 'duration': {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        issues.push({ path, message: 'Must be a number.' });
        return value;
      }
      if ((field.type === 'integer' || field.type === 'duration') && !Number.isInteger(value))
        issues.push({ path, message: 'Must be a whole number.' });
      if (field.min !== undefined && value < field.min)
        issues.push({ path, message: `Must be at least ${field.min}.` });
      if (field.max !== undefined && value > field.max)
        issues.push({ path, message: `Must be at most ${field.max}.` });
      return value;
    }
    case 'string': {
      if (typeof value !== 'string') {
        issues.push({ path, message: 'Must be text.' });
        return value;
      }
      const max = Math.min(field.maxLength ?? MAX_STRING, MAX_STRING);
      if (value.length > max) issues.push({ path, message: `Must be at most ${max} characters.` });
      if (field.enum && !field.enum.includes(value))
        issues.push({ path, message: `Must be one of: ${field.enum.join(', ')}.` });
      return value;
    }
    case 'string-list': {
      if (!Array.isArray(value) || value.some((v) => typeof v !== 'string')) {
        issues.push({ path, message: 'Must be a list of text values.' });
        return value;
      }
      const maxItems = Math.min(field.maxItems ?? MAX_LIST, MAX_LIST);
      if (value.length > maxItems) issues.push({ path, message: `At most ${maxItems} entries.` });
      const maxLength = Math.min(field.maxLength ?? 200, MAX_STRING);
      if ((value as string[]).some((v) => v.length > maxLength))
        issues.push({ path, message: `Entries must be at most ${maxLength} characters.` });
      return value;
    }
    case 'id':
      if (value !== null && (typeof value !== 'string' || !ID_PATTERN.test(value)))
        issues.push({ path, message: `Must be a ${field.idKind} identifier.` });
      return value;
    case 'id-list': {
      if (
        !Array.isArray(value) ||
        value.some((v) => typeof v !== 'string' || !ID_PATTERN.test(v))
      ) {
        issues.push({ path, message: `Must be a list of ${field.idKind} identifiers.` });
        return value;
      }
      const maxItems = Math.min(field.maxItems ?? MAX_LIST, MAX_LIST);
      if (value.length > maxItems) issues.push({ path, message: `At most ${maxItems} entries.` });
      return [...new Set(value as string[])];
    }
    case 'object-list': {
      if (!Array.isArray(value)) {
        issues.push({ path, message: 'Must be a list.' });
        return value;
      }
      const maxItems = Math.min(field.maxItems ?? 100, MAX_LIST);
      if (value.length > maxItems) issues.push({ path, message: `At most ${maxItems} entries.` });
      return value.map((item, index) => {
        const itemPath = `${path}[${index}]`;
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
          issues.push({ path: itemPath, message: 'Must be an object.' });
          return item;
        }
        return checkObject(field.fields, item as Record<string, unknown>, itemPath, issues, true);
      });
    }
  }
}

function checkObject(
  fields: Readonly<Record<string, ConfigField>>,
  input: Record<string, unknown>,
  prefix: string,
  issues: ConfigIssue[],
  fillDefaults: boolean,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(input))
    if (!Object.hasOwn(fields, key))
      issues.push({ path: prefix ? `${prefix}.${key}` : key, message: 'Unknown setting.' });
  for (const [key, field] of Object.entries(fields)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (!Object.hasOwn(input, key) || input[key] === undefined) {
      if (fillDefaults) out[key] = structuredClone(field.default);
      continue;
    }
    out[key] = checkField(field, input[key], path, issues);
  }
  return out;
}

/** Validates a complete or partial configuration, filling defaults. */
export function validateConfig(schema: ConfigSchema, input: unknown): ConfigValidation {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    return { ok: false, issues: [{ path: '', message: 'Configuration must be an object.' }] };
  const issues: ConfigIssue[] = [];
  const value = checkObject(schema.fields, input as Record<string, unknown>, '', issues, true);
  return issues.length ? { ok: false, issues } : { ok: true, value };
}

/** All defaults. */
export function defaultConfig(schema: ConfigSchema): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(schema.fields)) out[key] = structuredClone(field.default);
  return out;
}

/**
 * The configuration a module actually runs with: stored values merged over
 * defaults, invalid values replaced by defaults, and entitlement-gated
 * fields reset to defaults when the workspace lacks the entitlement.
 */
export function effectiveConfig(
  schema: ConfigSchema,
  stored: unknown,
  entitled: (feature: string) => boolean,
): { value: Record<string, unknown>; gated: string[] } {
  const base = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  const value: Record<string, unknown> = {};
  const gated: string[] = [];
  for (const [key, field] of Object.entries(schema.fields)) {
    const raw = (base as Record<string, unknown>)[key];
    if (raw === undefined) {
      value[key] = structuredClone(field.default);
      continue;
    }
    const issues: ConfigIssue[] = [];
    const checked = checkField(field, raw, key, issues);
    if (issues.length) {
      value[key] = structuredClone(field.default);
      continue;
    }
    if (field.entitlement && !entitled(field.entitlement)) {
      if (JSON.stringify(checked) !== JSON.stringify(field.default)) gated.push(key);
      value[key] = structuredClone(field.default);
      continue;
    }
    value[key] = checked;
  }
  return { value, gated };
}

/** Problems in the schema itself (used when validating manifests). */
export function schemaProblems(schema: ConfigSchema, prefix = ''): string[] {
  const problems: string[] = [];
  if (!schema || typeof schema !== 'object' || !schema.fields || typeof schema.fields !== 'object')
    return [`${prefix || 'config'}: fields must be an object.`];
  for (const [key, field] of Object.entries(schema.fields)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (!/^[a-zA-Z][a-zA-Z0-9]{0,47}$/.test(key)) problems.push(`${path}: invalid key.`);
    if (!field || typeof field !== 'object' || typeof field.label !== 'string') {
      problems.push(`${path}: label required.`);
      continue;
    }
    if (field.type === 'object-list') {
      problems.push(...schemaProblems({ fields: field.fields }, path));
      continue;
    }
    const issues: ConfigIssue[] = [];
    checkField(field, field.default, path, issues);
    for (const issue of issues) problems.push(`${issue.path}: default invalid (${issue.message})`);
  }
  for (const section of schema.sections ?? [])
    for (const f of section.fields)
      if (!Object.hasOwn(schema.fields, f)) problems.push(`section "${section.title}": unknown field ${f}.`);
  return problems;
}
