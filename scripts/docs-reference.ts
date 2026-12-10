/**
 * Regenerates the reference tables in `docs/` from the SDK's runtime
 * constants, so the documentation cannot silently drift from the code.
 *
 *   node scripts/docs-reference.ts          rewrite the generated blocks
 *   node scripts/docs-reference.ts --check  fail if any block is out of date
 *
 * Generated blocks sit between `<!-- BEGIN GENERATED: name -->` and
 * `<!-- END GENERATED: name -->` markers. Everything outside the markers is
 * hand-written. Adding a permission, capability, event or staff permission
 * to the SDK without describing it here fails the script (and CI).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  ADAPTER_CONTRACT_VERSION,
  capabilities,
  MANIFEST_VERSION,
  modulePermissions,
  platformEventTypes,
  SDK_VERSION,
  staffPermissions,
  type Capability,
  type ModulePermission,
  type PlatformEventType,
  type StaffPermission,
} from '../packages/sdk/src/index.ts';

const docsDir = path.join(import.meta.dirname, '..', 'docs');
const problems: string[] = [];

function describe<K extends string, V>(keys: readonly K[], table: Partial<Record<K, V>>, what: string): Record<K, V> {
  for (const k of keys) if (!table[k]) problems.push(`No description for ${what} "${k}" in scripts/docs-reference.ts.`);
  for (const k of Object.keys(table)) if (!keys.includes(k as K)) problems.push(`Described ${what} "${k}" no longer exists in the SDK.`);
  return table as Record<K, V>;
}

const permissionText = describe<ModulePermission, string>(
  modulePermissions,
  {
    'platform.message.send': '`ctx.platform.sendMessage` (channel, direct or server-wide messages).',
    'platform.message.delete': '`ctx.platform.deleteMessage`.',
    'platform.member.read': '`ctx.platform.getMember`.',
    'platform.member.kick': '`ctx.platform.kick`.',
    'platform.member.ban': '`ctx.platform.ban` and `ctx.platform.unban`.',
    'platform.member.timeout': '`ctx.platform.timeout`.',
    'platform.member.roles': '`ctx.platform.addRole` and `ctx.platform.removeRole` (Discord roles, TeamSpeak server groups).',
    'platform.member.move': '`ctx.platform.moveMember` (move connected members between voice channels).',
    'platform.channel.manage': '`ctx.platform.createPrivateThread`, `ctx.platform.createVoiceChannel` and `ctx.platform.deleteChannel` (empty voice channels only).',
    'platform.structure.read': '`ctx.platform.listRoles` and `ctx.platform.listChannels`.',
    'platform.voice.read': '`ctx.platform.voiceSnapshot`.',
    'platform.chat.modes': '`ctx.platform.setChatModes` (live chat restrictions).',
    'core.connections': '`ctx.connections`: list, post to and restrict other connections of the same workspace.',
    'core.connections.mention': 'Ping up to two staff-chosen Discord roles in `ctx.connections.send`.',
    'core.feed': '`ctx.chat`: search recent live-chat messages held for moderation.',
    'core.feeds': '`ctx.feeds`: read the newest items of public feeds (videos, clips and posts).',
    'core.moderation': '`ctx.moderation` (numbered cases, history, warnings). Prefer this over raw kick/ban calls.',
    'core.leveling': '`ctx.leveling` (XP awards, ranks, leaderboards).',
    'core.tickets': '`ctx.tickets` (platform-independent support tickets).',
    'core.storage': '`ctx.storage` (per-workspace key/value storage). Declare it whenever the module stores data.',
    'core.schedule': '`ctx.schedule` (durable one-off jobs handled by the module\'s `jobs`).',
    'core.identity.link': 'Reserved for account-linking features. Not exposed through `ModuleContext` in SDK 0.1.',
  },
  'module permission',
);

const staffText = describe<StaffPermission, string>(
  staffPermissions,
  {
    moderate: 'Warn, time out, view cases. Discord: *Moderate Members*.',
    kick: 'Kick members. Discord: *Kick Members*.',
    ban: 'Ban and unban. Discord: *Ban Members*.',
    manage_messages: 'Discord: *Manage Messages*.',
    manage_roles: 'Discord: *Manage Roles*.',
    manage_channels: 'Discord: *Manage Channels*.',
    manage_server: 'Discord: *Manage Server*.',
  },
  'staff permission',
);

const eventText = describe<PlatformEventType, string>(
  platformEventTypes,
  {
    'member.join': '`events.member.join` | A member joined the server.',
    'member.leave': '`events.member.leave` | A member left, was kicked or was banned (`reason`).',
    'message.create': '`events.message.create` | A message in a channel Yui can read, or a direct message to Yui (`isDirect`).',
    'message.delete': '`events.message.delete` | A message was deleted. Content is not included.',
    'voice.state': '`events.voice.state` | A member joined, left or moved between voice channels.',
    'stream.event': '`events.stream` | Live stream activity: online, offline, follow, subscription, gift, tip, raid, redemption.',
    'connection.state': '(core only) | Connection lifecycle. Used by the core; **not delivered to modules** in Yui 0.1.',
  },
  'event type',
);

interface CapabilityDoc {
  discord: string;
  teamspeak: string;
  text: string;
}
const Y = 'yes';
const N = '—';
const capabilityText = describe<Capability, CapabilityDoc>(capabilities, {
  'events.stream': { discord: N, teamspeak: N, text: 'Live stream events. Each platform reports only the kinds it has.' },
  'actions.chat.modes': { discord: N, teamspeak: N, text: 'Slow, followers-only, subscribers-only, emote-only and unique-message modes.' },
  'actions.chat.shield': { discord: N, teamspeak: N, text: 'Emergency protection preset (Twitch Shield Mode).' },
  'events.member.join': { discord: `${Y}¹`, teamspeak: Y, text: 'Join events.' },
  'events.member.leave': { discord: `${Y}¹`, teamspeak: Y, text: 'Leave, kick and ban events.' },
  'events.message.create': { discord: `${Y}¹`, teamspeak: Y, text: 'Message events. TeamSpeak: private messages, server chat and the channel Yui sits in.' },
  'events.message.delete': { discord: Y, teamspeak: N, text: 'Message deletion events.' },
  'events.voice.state': { discord: Y, teamspeak: Y, text: 'Voice join, leave and move events.' },
  'events.channel': { discord: N, teamspeak: N, text: 'Reserved: channel events.' },
  'events.role': { discord: N, teamspeak: N, text: 'Reserved: role / server group events.' },
  'events.moderation': { discord: N, teamspeak: N, text: 'Reserved: platform-native moderation events.' },
  'actions.message.send': { discord: `${Y}²`, teamspeak: Y, text: 'Send messages. TeamSpeak channel messages only reach the channel Yui sits in (its home channel).' },
  'actions.message.embed': { discord: `${Y}²`, teamspeak: N, text: 'Rich embeds. On TeamSpeak embeds are flattened to text.' },
  'actions.message.components': { discord: Y, teamspeak: N, text: 'Buttons, link buttons and select menus.' },
  'actions.message.delete': { discord: `${Y}²`, teamspeak: N, text: 'Delete messages. TeamSpeak messages have no ids and cannot be deleted.' },
  'actions.message.direct': { discord: Y, teamspeak: Y, text: 'Private messages to a member (may be refused by the member\'s privacy settings).' },
  'actions.message.poke': { discord: N, teamspeak: Y, text: 'TeamSpeak poke.' },
  'actions.member.kick': { discord: `${Y}²`, teamspeak: Y, text: 'Kick from the server.' },
  'actions.member.ban': { discord: `${Y}²`, teamspeak: Y, text: 'Ban.' },
  'actions.member.ban.temporary': { discord: N, teamspeak: Y, text: 'Platform-native temporary bans. Where absent, the core lifts temporary bans itself when they expire.' },
  'actions.member.unban': { discord: `${Y}²`, teamspeak: Y, text: 'Lift a ban.' },
  'actions.member.timeout': { discord: `${Y}²`, teamspeak: N, text: 'Native timeout (Discord, up to 28 days). TeamSpeak has no timeout.' },
  'actions.member.roles': { discord: `${Y}²`, teamspeak: Y, text: 'Add or remove Discord roles / TeamSpeak server groups.' },
  'actions.member.move': { discord: `${Y}²`, teamspeak: Y, text: 'Move a connected member to another voice channel (`moveMember`).' },
  'actions.member.lookup': { discord: Y, teamspeak: Y, text: 'Look up a member (`getMember`).' },
  'actions.channel.manage': { discord: `${Y}²`, teamspeak: Y, text: 'Create voice channels and delete empty ones (`createVoiceChannel`, `deleteChannel`).' },
  'actions.channel.private-thread': { discord: `${Y}²`, teamspeak: N, text: 'Private threads (used for tickets).' },
  'actions.roles.list': { discord: Y, teamspeak: Y, text: 'List roles / server groups.' },
  'actions.channels.list': { discord: Y, teamspeak: Y, text: 'List channels.' },
  'commands.slash': { discord: Y, teamspeak: N, text: 'Native slash commands.' },
  'commands.text': { discord: N, teamspeak: Y, text: 'Prefix text commands (default prefix `!`).' },
  'interactions.components': { discord: Y, teamspeak: N, text: 'Component interactions (button clicks, selections).' },
  'presence.voice-snapshot': { discord: Y, teamspeak: Y, text: 'Who is in which voice channel (`voiceSnapshot`). TeamSpeak also reports idle time.' },
  'monetization.native': { discord: Y, teamspeak: N, text: 'Platform-native purchases (handled by the core, not modules).' },
}, 'capability');

/** What the live-chat adapters offer. */
const LIVE_SHARED: readonly Capability[] = [
  'events.message.create',
  'events.message.delete',
  'events.stream',
  'actions.message.send',
  'actions.message.delete',
  'actions.member.ban',
  'actions.member.ban.temporary',
  'actions.member.unban',
  'actions.member.timeout',
  'actions.member.lookup',
  'actions.roles.list',
  'actions.channels.list',
  'commands.text',
];
const TWITCH: readonly Capability[] = [...LIVE_SHARED, 'actions.chat.modes', 'actions.chat.shield'];

const blocks: Record<string, string> = {
  versions: [
    '| Constant | Value |',
    '| --- | --- |',
    `| \`SDK_VERSION\` | \`${SDK_VERSION}\` |`,
    `| \`MANIFEST_VERSION\` | \`${MANIFEST_VERSION}\` |`,
    `| \`ADAPTER_CONTRACT_VERSION\` | \`${ADAPTER_CONTRACT_VERSION}\` |`,
  ].join('\n'),
  'module-permissions': [
    '| Permission | Grants |',
    '| --- | --- |',
    ...modulePermissions.map((p) => `| \`${p}\` | ${permissionText[p]} |`),
  ].join('\n'),
  'staff-permissions': [
    '| Staff permission | Meaning |',
    '| --- | --- |',
    ...staffPermissions.map((p) => `| \`${p}\` | ${staffText[p]} |`),
  ].join('\n'),
  'event-types': [
    '| Event | Capability | Description |',
    '| --- | --- | --- |',
    ...platformEventTypes.map((e) => `| \`${e}\` | ${eventText[e]} |`),
  ].join('\n'),
  capabilities: [
    '| Capability | Discord | TeamSpeak | Twitch | YouTube | Notes |',
    '| --- | :-: | :-: | :-: | :-: | --- |',
    ...capabilities.map((c) => {
      const d = capabilityText[c];
      const live = (list: readonly Capability[]) => (list.includes(c) ? Y : N);
      return `| \`${c}\` | ${d.discord} | ${d.teamspeak} | ${live(TWITCH)} | ${live(LIVE_SHARED)} | ${d.text} |`;
    }),
  ].join('\n'),
};

const files = ['manifest-reference.md', 'platform-capabilities.md'];
const check = process.argv.includes('--check');
const MARKER = /<!-- BEGIN GENERATED: ([a-z-]+) -->\n[\s\S]*?<!-- END GENERATED: \1 -->/g;
const used = new Set<string>();

for (const file of files) {
  const full = path.join(docsDir, file);
  const before = readFileSync(full, 'utf8').replace(/\r\n/g, '\n');
  const after = before.replace(MARKER, (_match, name: string) => {
    const body = blocks[name];
    if (body === undefined) {
      problems.push(`${file}: unknown generated block "${name}".`);
      return _match;
    }
    used.add(name);
    return `<!-- BEGIN GENERATED: ${name} -->\n${body}\n<!-- END GENERATED: ${name} -->`;
  });
  if (after === before) continue;
  if (check) problems.push(`docs/${file} is out of date: run \`corepack pnpm run docs:reference\`.`);
  else writeFileSync(full, after);
}
for (const name of Object.keys(blocks)) if (!used.has(name)) problems.push(`Generated block "${name}" is not used in any document.`);

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(check ? 'Reference documentation is up to date.' : 'Reference documentation regenerated.');
