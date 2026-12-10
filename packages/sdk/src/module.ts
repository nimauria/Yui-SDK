/**
 * Module contract, manifest version 1.
 *
 * A module is a plain object: a manifest plus handlers. Modules import only
 * *types* from this SDK; everything they can do at runtime arrives through
 * the context the Yui core passes to each handler. The core enforces the
 * manifest (declared permissions, events, commands, entitlements) on every
 * call. A manifest is a declaration, not a sandbox: only reviewed and
 * approved modules run on Nimauria infrastructure.
 */
import type { ConfigSchema } from './config-schema.ts';
import type {
  Capability,
  ChannelRef,
  EventOf,
  MemberInfo,
  MemberRef,
  OutgoingMessage,
  PlatformActions,
  PlatformEventType,
  PlatformKind,
  StaffPermission,
  ChatModes,
} from './platform.ts';
import type { TemplateVariables } from './text.ts';

export const MANIFEST_VERSION = 1;
export const SDK_VERSION = '0.1.0';

/** Runtime permissions a module may request. */
export const modulePermissions = [
  'platform.message.send',
  'platform.message.delete',
  'platform.member.read',
  'platform.member.kick',
  'platform.member.ban',
  'platform.member.timeout',
  'platform.member.roles',
  'platform.member.move',
  'platform.channel.manage',
  'platform.structure.read',
  'platform.voice.read',
  'platform.chat.modes',
  /** Post to, and restrict, other connections of the same workspace. */
  'core.connections',
  /** Ping chosen Discord roles in messages posted through `core.connections`. */
  'core.connections.mention',
  /** Read recent live-chat messages held for moderation. */
  'core.feed',
  /** Read the newest items of public feeds (new videos, clips and posts). */
  'core.feeds',
  'core.moderation',
  'core.leveling',
  'core.tickets',
  'core.storage',
  'core.schedule',
  'core.identity.link',
] as const;
export type ModulePermission = (typeof modulePermissions)[number];

export type CommandOptionType =
  | 'string'
  | 'integer'
  | 'number'
  | 'boolean'
  | 'user'
  | 'channel'
  | 'role'
  | 'duration';

export interface CommandOption {
  name: string;
  description: string;
  type: CommandOptionType;
  required?: boolean;
  choices?: readonly { name: string; value: string | number }[];
  min?: number;
  max?: number;
  maxLength?: number;
  /** For TeamSpeak text commands: consumes the rest of the line. Only valid on the last string option. */
  rest?: boolean;
}

export interface CommandDefinition {
  /** Lower-case, 1–32 characters. */
  name: string;
  description: string;
  options?: readonly CommandOption[];
  /** Restrict to platforms; defaults to the module's platforms. */
  platforms?: readonly PlatformKind[];
  /** Staff permission the invoking member must hold on the platform. */
  requires?: StaffPermission;
  /** Feature key required in the workspace's entitlements. */
  entitlement?: string;
  /** Per-member cooldown. */
  cooldownSeconds?: number;
}

export interface ModuleManifest {
  manifestVersion: 1;
  /** Reverse-DNS style: `yui.moderation`, `example.polls`. */
  id: string;
  name: string;
  description: string;
  version: string;
  author: string;
  license: string;
  homepage?: string;
  compatibility: {
    /** SDK range, e.g. `^0.1.0`. */
    sdk: string;
    /** Yui core range. */
    yui: string;
  };
  platforms: readonly PlatformKind[];
  /** Other module ids and version ranges required to be enabled first. */
  dependencies?: Readonly<Record<string, string>>;
  permissions: readonly ModulePermission[];
  events: readonly PlatformEventType[];
  commands: readonly CommandDefinition[];
  config: ConfigSchema;
  /** Feature keys this module gates (documented for the dashboard). */
  entitlements?: readonly { feature: string; description: string }[];
  /** Capabilities required on a connection for the module to run there. */
  requiredCapabilities?: Partial<Record<PlatformKind, readonly Capability[]>>;
  resources?: {
    /** Max keys in core storage per workspace. */
    storageKeys?: number;
    /** Max pending scheduled jobs per workspace. */
    scheduledJobs?: number;
  };
  /**
   * List-type config fields whose length is capped by a plan limit. Items
   * beyond the limit are kept (never deleted) but not active.
   */
  limits?: readonly { field: string; limit: string }[];
  /** Interval for `onTick`, 60–3600 seconds. */
  tickIntervalSeconds?: number;
  /** Free, Pro or mixed (some Pro features). Informational; enforcement is by entitlement. */
  tier: 'free' | 'pro' | 'mixed';
  /** Essential security modules stay available on every plan. */
  essential?: boolean;
}

// ------------------------------------------------------------ core services

export type ModerationAction =
  | 'note'
  | 'warn'
  | 'timeout'
  | 'untimeout'
  | 'kick'
  | 'ban'
  | 'unban'
  | 'delete_message';

export interface RuleTrace {
  /** Rule identifier within the module configuration. */
  ruleId: string;
  ruleType: string;
  /** Human-readable explanation of why the rule fired. */
  explanation: string;
  threshold?: number;
  observed?: number;
  windowSeconds?: number;
  matched?: string;
}

export interface ModerationRequest {
  action: ModerationAction;
  subject: MemberRef;
  reason: string;
  durationSeconds?: number;
  /** Who performed it; omitted for automated actions. */
  moderator?: MemberRef;
  /** Required for automated actions: what triggered it. */
  rule?: RuleTrace;
  evidence?: readonly { kind: 'message' | 'link' | 'note'; value: string }[];
  /** For delete_message. */
  message?: { channelId: string; messageId: string };
  /**
   * Private notice for the subject, sent (best effort) before the action is
   * applied so it still arrives after a kick or ban.
   */
  notice?: string;
}

export interface ModerationCase {
  id: string;
  number: number;
  action: ModerationAction;
  subjectId: string;
  subjectName: string | null;
  reason: string;
  moderatorId: string | null;
  automated: boolean;
  status: 'pending' | 'applied' | 'failed' | 'expired' | 'revoked';
  expiresAt: string | null;
  createdAt: string;
  error: string | null;
}

export interface ModerationService {
  /** Records a case and applies it on the platform (with permission and hierarchy checks). */
  act(request: ModerationRequest): Promise<ModerationCase>;
  history(
    subjectId: string,
    options?: { limit?: number; sinceSeconds?: number },
  ): Promise<ModerationCase[]>;
  getCase(number: number): Promise<ModerationCase | null>;
  /** Count of active warnings within a window, for escalation. */
  activeWarnings(subjectId: string, windowSeconds: number): Promise<number>;
}

export interface RankInfo {
  userId: string;
  xp: number;
  level: number;
  rank: number | null;
  xpIntoLevel: number;
  xpForNextLevel: number;
  messages: number;
  voiceSeconds: number;
}

export interface XpAward {
  awarded: number;
  levelBefore: number;
  levelAfter: number;
  xp: number;
}

export interface LevelingService {
  awardText(
    member: MemberRef,
    amount: number,
    cooldownSeconds: number,
  ): Promise<XpAward | null>;
  getRank(userId: string): Promise<RankInfo>;
  leaderboard(options?: {
    limit?: number;
    offset?: number;
  }): Promise<(RankInfo & { displayName: string | null })[]>;
  /** Awards voice XP for observed eligible time (the core rate-limits per member). */
  awardVoice(
    member: MemberRef,
    amount: number,
    seconds: number,
  ): Promise<XpAward | null>;
  /** Manual, audited adjustment (positive or negative). */
  adjust(
    member: MemberRef,
    amount: number,
    reason: string,
    by: MemberRef,
  ): Promise<XpAward>;
  levelForXp(xp: number): number;
}

export interface TicketSummary {
  id: string;
  number: number;
  subject: string;
  status: 'open' | 'pending' | 'closed';
  priority: 'low' | 'normal' | 'high' | 'urgent';
  category: string | null;
  openerId: string | null;
  channelId: string | null;
  createdAt: string;
  url: string;
}

export interface TicketService {
  open(input: {
    subject: string;
    opener: MemberRef;
    category?: string;
    firstMessage?: string;
    channelId?: string | null;
  }): Promise<TicketSummary>;
  /** Records the platform channel/thread holding the ticket conversation. */
  attachChannel(ticketId: string, channelId: string): Promise<void>;
  findByChannel(channelId: string): Promise<TicketSummary | null>;
  addMessage(
    ticketId: string,
    author: MemberRef,
    body: string,
    attachments?: number,
  ): Promise<void>;
  close(
    ticketId: string,
    by: MemberRef,
    reason?: string,
  ): Promise<TicketSummary>;
  openCount(openerId: string): Promise<number>;
}

export interface ModuleStorage {
  get<T = unknown>(key: string): Promise<T | null>;
  set(
    key: string,
    value: unknown,
    options?: { ttlSeconds?: number },
  ): Promise<void>;
  delete(key: string): Promise<void>;
  list(
    prefix: string,
    limit?: number,
  ): Promise<{ key: string; value: unknown }[]>;
  /**
   * Atomically creates `key` if absent. Returns true for exactly one caller
   * across all Yui instances: use it to make scheduled work run once.
   */
  claim(key: string, options?: { ttlSeconds?: number }): Promise<boolean>;
}

/** Fast, process-local counters for rate rules (lost on restart by design). */
export interface EphemeralCounters {
  /** Increments `key` and returns the count within the trailing window. */
  hit(key: string, windowSeconds: number): number;
  /** Records a value and returns how many identical values were seen in the window. */
  repeat(key: string, value: string, windowSeconds: number): number;
}

export interface Scheduler {
  /** Schedules this module's job handler; same idempotency key = scheduled once. */
  at(
    when: Date,
    job: string,
    payload: Readonly<Record<string, unknown>>,
    idempotencyKey: string,
  ): Promise<void>;
}

export interface ModuleLogger {
  info(message: string, data?: Readonly<Record<string, unknown>>): void;
  warn(message: string, data?: Readonly<Record<string, unknown>>): void;
  error(message: string, data?: Readonly<Record<string, unknown>>): void;
}

export interface ConnectionInfo {
  id: string;
  platform: PlatformKind;
  name: string;
  capabilities: readonly Capability[];
  /** Text command prefix (TeamSpeak). */
  commandPrefix: string;
}

/** Another connection of the same workspace. */
export interface PeerConnection {
  id: string;
  platform: PlatformKind;
  name: string;
  isCurrent: boolean;
  capabilities: readonly Capability[];
}

/** Acting across a workspace's connections. Requires `core.connections`. */
export interface ConnectionDirectory {
  list(): Promise<PeerConnection[]>;
  /**
   * Without `channelId`, posts to the connection's main chat. Mentions stay inert, except
   * the Discord roles in `pingRoleIds` (at most two, never @everyone), which also needs
   * `core.connections.mention`. Only pass ids that staff chose in settings.
   */
  send(
    connectionId: string,
    message: OutgoingMessage,
    options?: { channelId?: string; pingRoleIds?: readonly string[] },
  ): Promise<void>;
  setChatModes(connectionId: string, modes: ChatModes): Promise<void>;
}

export interface RecentMessage {
  messageId: string;
  channelId: string;
  author: MemberRef;
  content: string;
  at: string;
}

/** Recent live-chat messages on this connection, kept briefly. Requires `core.feed`. */
export interface RecentChat {
  /** Newest first, excluding removed messages. `containing` is case-insensitive. */
  search(query: {
    containing?: string;
    authorId?: string;
    withinSeconds: number;
    limit?: number;
  }): Promise<RecentMessage[]>;
}

/**
 * What a feed is read from. `youtube` takes a channel id (empty: the community's connected
 * channel), `twitch-clips` reads the community's connected Twitch channel, `bluesky` takes a
 * handle and `rss` an https RSS or Atom address.
 */
export type FeedKind = 'youtube' | 'twitch-clips' | 'bluesky' | 'rss';

export interface FeedSource {
  kind: FeedKind;
  ref: string;
}

/** A public item, linking to where it is hosted. Titles and names are other people's text. */
export interface FeedItem {
  id: string;
  url: string;
  title: string;
  author: string;
  publishedAt: string;
}

/**
 * Public feeds, fetched and cached by Yui. Requires `core.feeds`. Modules cannot reach the
 * network themselves, and nothing from a feed is downloaded or stored beyond these fields.
 */
export interface FeedReader {
  /** Newest first. May be up to a few minutes old. */
  latest(source: FeedSource): Promise<FeedItem[]>;
}

export interface ModuleContext<C = Record<string, unknown>> {
  readonly workspaceId: string;
  readonly module: { readonly id: string; readonly version: string };
  readonly connection: ConnectionInfo;
  /** Effective configuration (entitlement-gated fields at defaults). */
  readonly config: Readonly<C>;
  has(capability: Capability): boolean;
  entitled(feature: string): boolean;
  /** Numeric plan limit (e.g. `custom-commands.count`); Infinity when unlimited. */
  limit(name: string): number;
  readonly platform: PlatformActions;
  readonly moderation: ModerationService;
  readonly leveling: LevelingService;
  readonly tickets: TicketService;
  readonly storage: ModuleStorage;
  readonly counters: EphemeralCounters;
  readonly schedule: Scheduler;
  readonly connections: ConnectionDirectory;
  readonly chat: RecentChat;
  readonly feeds: FeedReader;
  readonly log: ModuleLogger;
  render(template: string, variables: TemplateVariables): string;
  now(): Date;
  /** Public dashboard URL for a path within this workspace. */
  dashboardUrl(path: string): string;
}

export interface CommandActor extends MemberRef {
  permissions: readonly StaffPermission[];
}

export type CommandOptionValue =
  string | number | boolean | MemberInfo | ChannelRef | null;

export interface CommandInvocation {
  command: string;
  options: Readonly<Record<string, CommandOptionValue | undefined>>;
  actor: CommandActor;
  channel: ChannelRef | null;
  /** Reply to the invocation (ephemeral where supported). */
  reply(message: OutgoingMessage): Promise<void>;
}

export interface ComponentInteraction {
  action: string;
  payload: string;
  values: readonly string[];
  actor: CommandActor;
  channel: ChannelRef | null;
  reply(message: OutgoingMessage): Promise<void>;
}

type EventHandlers<C> = {
  [K in PlatformEventType]?: (
    ctx: ModuleContext<C>,
    event: EventOf<K>,
  ) => Promise<void>;
};

export interface YuiModule<C = Record<string, unknown>> {
  manifest: ModuleManifest;
  onEnable?(ctx: ModuleContext<C>): Promise<void>;
  onDisable?(ctx: ModuleContext<C>): Promise<void>;
  /** Called every `manifest.tickIntervalSeconds` per connection while enabled. */
  onTick?(ctx: ModuleContext<C>): Promise<void>;
  events?: EventHandlers<C>;
  commands?: Readonly<
    Record<
      string,
      (ctx: ModuleContext<C>, invocation: CommandInvocation) => Promise<void>
    >
  >;
  components?: Readonly<
    Record<
      string,
      (
        ctx: ModuleContext<C>,
        interaction: ComponentInteraction,
      ) => Promise<void>
    >
  >;
  jobs?: Readonly<
    Record<
      string,
      (
        ctx: ModuleContext<C>,
        payload: Readonly<Record<string, unknown>>,
      ) => Promise<void>
    >
  >;
}
