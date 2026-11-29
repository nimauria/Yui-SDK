/**
 * Minimal semantic versioning for compatibility checks. Supports exact
 * versions and the range operators modules need: `*`, `^`, `~`, `>=`, `>`,
 * `<=`, `<`, `=`, space-separated conjunctions and `||` alternatives.
 * Pre-release versions only satisfy ranges that name the same
 * major.minor.patch with a pre-release (as npm does).
 */
export interface SemVer {
  major: number;
  minor: number;
  patch: number;
  prerelease: readonly string[];
}

const SEMVER =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+[0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*)?$/;

export function parseVersion(version: string): SemVer | null {
  const m = SEMVER.exec(version.trim());
  if (!m) return null;
  return {
    major: Number(m[1]),
    minor: Number(m[2]),
    patch: Number(m[3]),
    prerelease: m[4] ? m[4].split('.') : [],
  };
}

export function isValidVersion(version: string): boolean {
  return parseVersion(version) !== null;
}

function compareIdentifiers(a: string, b: string): number {
  const na = /^\d+$/.test(a);
  const nb = /^\d+$/.test(b);
  if (na && nb) return Number(a) - Number(b);
  if (na) return -1;
  if (nb) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

export function compare(a: SemVer, b: SemVer): number {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  if (a.patch !== b.patch) return a.patch - b.patch;
  if (!a.prerelease.length && !b.prerelease.length) return 0;
  if (!a.prerelease.length) return 1;
  if (!b.prerelease.length) return -1;
  for (let i = 0; i < Math.max(a.prerelease.length, b.prerelease.length); i++) {
    const x = a.prerelease[i];
    const y = b.prerelease[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    const c = compareIdentifiers(x, y);
    if (c !== 0) return c;
  }
  return 0;
}

export function compareVersions(a: string, b: string): number {
  const x = parseVersion(a);
  const y = parseVersion(b);
  if (!x || !y) throw new Error(`Invalid version: ${!x ? a : b}`);
  return compare(x, y);
}

type Comparator = { op: '<' | '<=' | '>' | '>=' | '='; version: SemVer };

function expand(token: string): Comparator[] | null {
  if (token === '*' || token === 'x') return [];
  const m = /^(\^|~|>=|<=|>|<|=)?(.+)$/.exec(token);
  if (!m) return null;
  const op = m[1] ?? '=';
  const v = parseVersion(m[2]!);
  if (!v) return null;
  if (op === '^') {
    const upper: SemVer =
      v.major > 0
        ? { major: v.major + 1, minor: 0, patch: 0, prerelease: ['0'] }
        : v.minor > 0
          ? { major: 0, minor: v.minor + 1, patch: 0, prerelease: ['0'] }
          : { major: 0, minor: 0, patch: v.patch + 1, prerelease: ['0'] };
    return [
      { op: '>=', version: v },
      { op: '<', version: upper },
    ];
  }
  if (op === '~')
    return [
      { op: '>=', version: v },
      { op: '<', version: { major: v.major, minor: v.minor + 1, patch: 0, prerelease: ['0'] } },
    ];
  return [{ op: op as Comparator['op'], version: v }];
}

function test(c: Comparator, v: SemVer): boolean {
  const r = compare(v, c.version);
  switch (c.op) {
    case '<':
      return r < 0;
    case '<=':
      return r <= 0;
    case '>':
      return r > 0;
    case '>=':
      return r >= 0;
    case '=':
      return r === 0;
  }
}

/** Whether a range string is well-formed. */
export function isValidRange(range: string): boolean {
  return range
    .split('||')
    .every((alt) => alt.trim().split(/\s+/).filter(Boolean).every((t) => expand(t) !== null));
}

export function satisfies(version: string, range: string): boolean {
  const v = parseVersion(version);
  if (!v) return false;
  return range.split('||').some((alternative) => {
    const tokens = alternative.trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) return false;
    const comparators: Comparator[] = [];
    for (const t of tokens) {
      const e = expand(t);
      if (!e) return false;
      comparators.push(...e);
    }
    if (v.prerelease.length) {
      // A pre-release only matches a comparator naming the same tuple with a pre-release.
      const allowed = comparators.some(
        (c) =>
          c.version.prerelease.length > 0 &&
          !(c.op === '<' && c.version.prerelease[0] === '0' && c.version.prerelease.length === 1) &&
          c.version.major === v.major &&
          c.version.minor === v.minor &&
          c.version.patch === v.patch,
      );
      if (!allowed) return false;
    }
    return comparators.every((c) => test(c, v));
  });
}
