import { describe, expect, it } from 'vitest';
import {
  checkCompatibility,
  compareVersions,
  effectiveConfig,
  extractLinks,
  hostMatches,
  linkHost,
  manifestProblems,
  normaliseForMatching,
  parseDuration,
  renderTemplate,
  resolveDependencies,
  satisfies,
  validateConfig,
  type ConfigSchema,
  type ModuleManifest,
} from '../src/index.ts';

const schema: ConfigSchema = {
  fields: {
    enabled: { type: 'boolean', label: 'Enabled', default: true },
    threshold: { type: 'integer', label: 'Threshold', default: 5, min: 1, max: 20 },
    message: { type: 'string', label: 'Message', default: 'Hi {user}', template: true, maxLength: 50 },
    roles: { type: 'id-list', idKind: 'role', label: 'Roles', default: [], maxItems: 3 },
    multiplier: { type: 'number', label: 'Multiplier', default: 1, min: 0, max: 5, entitlement: 'leveling.multipliers' },
    rewards: {
      type: 'object-list',
      label: 'Rewards',
      default: [],
      fields: {
        level: { type: 'integer', label: 'Level', default: 1, min: 1 },
        roleId: { type: 'id', idKind: 'role', label: 'Role', default: null },
      },
    },
  },
};

function manifest(overrides: Partial<ModuleManifest> = {}): ModuleManifest {
  return {
    manifestVersion: 1,
    id: 'yui.example',
    name: 'Example',
    description: 'Example module',
    version: '1.0.0',
    author: 'Nimauria',
    license: 'MIT',
    compatibility: { sdk: '^0.1.0', yui: '>=0.1.0 <1.0.0' },
    platforms: ['discord', 'teamspeak'],
    permissions: ['platform.message.send'],
    events: ['member.join'],
    commands: [{ name: 'hello', description: 'Says hello', options: [{ name: 'who', type: 'user', description: 'Target', required: true }] }],
    config: schema,
    tier: 'free',
    ...overrides,
  };
}

describe('config validation', () => {
  it('fills defaults and accepts valid values', () => {
    const r = validateConfig(schema, { threshold: 3, roles: ['1', '1', '2'] });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.enabled).toBe(true);
      expect(r.value.roles).toEqual(['1', '2']);
      expect(r.value.rewards).toEqual([]);
    }
  });

  it('rejects unknown keys, out-of-range values and bad ids', () => {
    const r = validateConfig(schema, { threshold: 50, bogus: 1, roles: ['bad id!'], message: 'x'.repeat(60) });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      const paths = r.issues.map((i) => i.path);
      expect(paths).toEqual(expect.arrayContaining(['threshold', 'bogus', 'roles', 'message']));
    }
  });

  it('validates nested object lists', () => {
    const r = validateConfig(schema, { rewards: [{ level: 0 }] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues[0]!.path).toBe('rewards[0].level');
  });

  it('gates entitlement fields to defaults without discarding stored values', () => {
    const stored = { multiplier: 3, threshold: 7 };
    const free = effectiveConfig(schema, stored, () => false);
    expect(free.value.multiplier).toBe(1);
    expect(free.value.threshold).toBe(7);
    expect(free.gated).toEqual(['multiplier']);
    const pro = effectiveConfig(schema, stored, () => true);
    expect(pro.value.multiplier).toBe(3);
    expect(stored.multiplier).toBe(3);
  });

  it('replaces invalid stored values with defaults', () => {
    expect(effectiveConfig(schema, { threshold: 'x' }, () => true).value.threshold).toBe(5);
  });
});

describe('manifests', () => {
  it('accepts a valid manifest', () => {
    expect(manifestProblems(manifest())).toEqual([]);
  });

  it('reports structural problems', () => {
    const problems = manifestProblems(
      manifest({
        id: 'Bad',
        version: '1',
        permissions: ['platform.nuke' as never],
        commands: [
          { name: 'Bad Name', description: '' },
          { name: 'x', description: 'ok', options: [{ name: 'a', type: 'string', description: 'a' }, { name: 'b', type: 'string', description: 'b', required: true }] },
        ],
      }),
    );
    expect(problems.join('\n')).toMatch(/id must/);
    expect(problems.join('\n')).toMatch(/version must be semver/);
    expect(problems.join('\n')).toMatch(/unknown permission/);
    expect(problems.join('\n')).toMatch(/invalid name/);
    expect(problems.join('\n')).toMatch(/required options must come before/);
  });

  it('checks compatibility', () => {
    expect(checkCompatibility(manifest(), { sdk: '0.1.4', yui: '0.1.0' }).compatible).toBe(true);
    const r = checkCompatibility(manifest(), { sdk: '0.2.0', yui: '1.0.0' });
    expect(r.compatible).toBe(false);
    expect(r.reasons).toHaveLength(2);
  });

  it('orders dependencies and reports missing, mismatched and cyclic ones', () => {
    const a = manifest({ id: 'yui.a', dependencies: { 'yui.b': '^1.0.0' } });
    const b = manifest({ id: 'yui.b' });
    const c = manifest({ id: 'yui.c', dependencies: { 'yui.missing': '*' } });
    const d = manifest({ id: 'yui.d', dependencies: { 'yui.e': '*' } });
    const e = manifest({ id: 'yui.e', dependencies: { 'yui.d': '*' } });
    const f = manifest({ id: 'yui.f', dependencies: { 'yui.b': '^2.0.0' } });
    const r = resolveDependencies([a, b, c, d, e, f]);
    expect(r.order.indexOf('yui.b')).toBeLessThan(r.order.indexOf('yui.a'));
    expect(r.order).not.toContain('yui.c');
    expect(r.order).not.toContain('yui.d');
    expect(r.order).not.toContain('yui.f');
    expect(r.problems.map((p) => p.message).join('\n')).toMatch(/Missing dependency yui.missing/);
    expect(r.problems.map((p) => p.message).join('\n')).toMatch(/cycle/);
    expect(r.problems.map((p) => p.message).join('\n')).toMatch(/does not satisfy/);
  });
});

describe('semver', () => {
  it('compares and matches ranges', () => {
    expect(compareVersions('1.2.3', '1.10.0')).toBeLessThan(0);
    expect(compareVersions('1.0.0-beta.2', '1.0.0-beta.10')).toBeLessThan(0);
    expect(compareVersions('1.0.0', '1.0.0-rc.1')).toBeGreaterThan(0);
    expect(satisfies('0.1.9', '^0.1.0')).toBe(true);
    expect(satisfies('0.2.0', '^0.1.0')).toBe(false);
    expect(satisfies('1.4.0', '^1.2.0')).toBe(true);
    expect(satisfies('2.0.0', '^1.2.0')).toBe(false);
    expect(satisfies('1.2.9', '~1.2.0')).toBe(true);
    expect(satisfies('1.3.0', '~1.2.0')).toBe(false);
    expect(satisfies('3.0.0', '^1.0.0 || ^3.0.0')).toBe(true);
    expect(satisfies('1.0.0-beta.1', '^1.0.0')).toBe(false);
    expect(satisfies('1.0.0-beta.2', '>=1.0.0-beta.1')).toBe(true);
    expect(satisfies('5.0.0', '*')).toBe(true);
  });
});

describe('text utilities', () => {
  it('renders templates without evaluating anything', () => {
    const out = renderTemplate('Welcome {user}, to {server.name}! {missing} {user.constructor} {server.toString}', {
      user: { display: '<@1>', name: 'Ann' },
      server: { name: 'Sakura' },
    });
    expect(out).toBe('Welcome <@1>, to Sakura! {missing} {user.constructor} {server.toString}');
  });

  it('does not expand substituted values recursively and truncates', () => {
    expect(renderTemplate('{a}', { a: '{b}', b: 'x' })).toBe('{b}');
    expect(renderTemplate('{a}', { a: 'x'.repeat(50) }, 10)).toHaveLength(10);
  });

  it('parses durations', () => {
    expect(parseDuration('1h30m')).toBe(5400);
    expect(parseDuration('10')).toBe(600);
    expect(parseDuration('2w')).toBe(1_209_600);
    expect(parseDuration('0s')).toBeNull();
    expect(parseDuration('1y')).toBeNull();
    expect(parseDuration('9999w')).toBeNull();
  });

  it('extracts and matches links', () => {
    const links = extractLinks('see https://www.Example.com/a and discord.gg/abc plus http://evil.test');
    expect(links).toHaveLength(3);
    expect(linkHost(links[0]!)).toBe('example.com');
    expect(linkHost('discord.gg/abc')).toBe('discord.gg');
    expect(hostMatches('cdn.example.com', '*.example.com')).toBe(true);
    expect(hostMatches('badexample.com', 'example.com')).toBe(false);
  });

  it('normalises text for matching', () => {
    expect(normaliseForMatching('Fr33  M0NEY​')).toBe('free money');
  });
});
