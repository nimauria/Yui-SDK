/**
 * Safe text utilities shared by the core and modules (through the module
 * context). Templates substitute `{name}` / `{name.path}` placeholders from
 * a fixed variable map; there is no expression evaluation, no code and no
 * access to anything outside the supplied variables.
 */

export type TemplateValue = string | number | boolean | null | undefined;
export type TemplateVariables = Readonly<
  Record<string, TemplateValue | Readonly<Record<string, TemplateValue>>>
>;

const PLACEHOLDER = /\{([a-zA-Z][a-zA-Z0-9_]{0,31})(?:\.([a-zA-Z][a-zA-Z0-9_]{0,31}))?\}/g;

export const TEMPLATE_MAX_LENGTH = 4000;

/**
 * Renders a template. Unknown placeholders are left unchanged so authors can
 * see mistakes. Substituted values are not re-scanned (no recursive
 * expansion), and output is truncated to `maxLength`.
 */
export function renderTemplate(
  template: string,
  variables: TemplateVariables,
  maxLength = TEMPLATE_MAX_LENGTH,
): string {
  const out = template.replace(PLACEHOLDER, (match, name: string, key?: string) => {
    const value = Object.hasOwn(variables, name) ? variables[name] : undefined;
    if (value === undefined) return match;
    if (key === undefined) {
      if (value !== null && typeof value === 'object') {
        // `{user}` renders the object's `display` entry (e.g. a mention).
        const display = Object.hasOwn(value, 'display')
          ? (value as Record<string, TemplateValue>).display
          : undefined;
        return typeof display === 'string' ? display : match;
      }
      return String(value ?? '');
    }
    if (value === null || typeof value !== 'object') return match;
    if (!Object.hasOwn(value, key)) return match;
    return String((value as Record<string, TemplateValue>)[key] ?? '');
  });
  return out.length > maxLength ? `${out.slice(0, maxLength - 1)}…` : out;
}

/** Placeholders used in a template (for validation hints in the dashboard). */
export function templatePlaceholders(template: string): string[] {
  return [...template.matchAll(PLACEHOLDER)].map((m) => (m[2] ? `${m[1]}.${m[2]}` : m[1]!));
}

const UNIT_SECONDS: Record<string, number> = {
  s: 1,
  m: 60,
  h: 3600,
  d: 86_400,
  w: 604_800,
};

/**
 * Parses durations like `30s`, `10m`, `1h30m`, `7d`, `2w`. A bare number is
 * minutes. Returns seconds, or null when invalid or above `max` seconds.
 */
export function parseDuration(text: string, max = 366 * 86_400): number | null {
  const trimmed = text.trim().toLowerCase();
  if (!trimmed) return null;
  if (/^\d{1,6}$/.test(trimmed)) {
    const seconds = Number(trimmed) * 60;
    return seconds > 0 && seconds <= max ? seconds : null;
  }
  if (!/^(\d{1,6}[smhdw])+$/.test(trimmed)) return null;
  let total = 0;
  for (const m of trimmed.matchAll(/(\d{1,6})([smhdw])/g)) total += Number(m[1]) * UNIT_SECONDS[m[2]!]!;
  return total > 0 && total <= max ? total : null;
}

export function formatDuration(seconds: number): string {
  if (seconds <= 0) return '0s';
  const parts: string[] = [];
  let rest = Math.floor(seconds);
  for (const [unit, size] of [
    ['w', 604_800],
    ['d', 86_400],
    ['h', 3600],
    ['m', 60],
    ['s', 1],
  ] as const) {
    if (rest >= size) {
      parts.push(`${Math.floor(rest / size)}${unit}`);
      rest %= size;
    }
  }
  return parts.join(' ');
}

/** Normalises text for comparison: lower case, NFKC, collapsed whitespace, common confusables. */
export function normaliseForMatching(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u200B-\u200F\u2060\uFEFF]/g, '')
    .replace(/[0134578@$]/g, (c) => ({ '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', $: 's' })[c]!)
    .replace(/\s+/g, ' ')
    .trim();
}

const URL_PATTERN = /\bhttps?:\/\/[^\s<>()]+|\b(?:discord\.gg|discord(?:app)?\.com\/invite)\/[A-Za-z0-9-]+/gi;

/** Extracts URLs (and bare Discord invite links). */
export function extractLinks(text: string): string[] {
  return [...text.matchAll(URL_PATTERN)].map((m) => m[0]);
}

/** Host name of a link, lower case, without `www.`; null if unparsable. */
export function linkHost(link: string): string | null {
  try {
    const url = new URL(/^https?:\/\//i.test(link) ? link : `https://${link}`);
    return url.hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
  } catch {
    return null;
  }
}

/** Whether `host` equals `domain` or is a subdomain of it. */
export function hostMatches(host: string, domain: string): boolean {
  const d = domain.toLowerCase().replace(/^\*\./, '').replace(/^www\./, '');
  return host === d || host.endsWith(`.${d}`);
}
