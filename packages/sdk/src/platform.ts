/**
 * Platform adapter contract, version 1.
 *
 * Adapters translate a platform (Discord, TeamSpeak, Twitch, YouTube, …) into normalised
 * events and authorised actions. Anything a platform cannot do is absent
 * from its capability set; callers check `capabilities` instead of assuming
 * parity. Platform-specific detail that has no normalised form travels in
 * `platformData`, which modules must treat as optional.
 */
export const ADAPTER_CONTRACT_VERSION = '1.4.0';

export type PlatformKind = 'discord' | 'teamspeak' | 'twitch' | 'youtube';
export const platformKinds: readonly PlatformKind[] = ['discord', 'teamspeak', 'twitch', 'youtube'];

export const capabilities = [
  // events
  'events.member.join',
  'events.member.leave',
  'events.message.create',
  'events.message.delete',
  'events.voice.state',
  'events.channel',
  'events.role',
  'events.moderation',
  'events.stream',
  // messaging
  'actions.message.send',
  'actions.message.embed',
  'actions.message.components',
  'actions.message.delete',
  'actions.message.direct',
  'actions.message.poke',
  // members
  'actions.member.kick',
  'actions.member.ban',
  'actions.member.ban.temporary',
  'actions.member.unban',
  'actions.member.timeout',
  'actions.member.roles',
  'actions.member.move',
  'actions.member.lookup',
  // structure
  'actions.channel.manage',
  'actions.channel.private-thread',
  'actions.roles.list',
  'actions.channels.list',
  // commands and interaction
  'commands.slash',
  'commands.text',
  'interactions.components',
  // live chat controls
  'actions.chat.modes',
  'actions.chat.shield',
  // presence
  'presence.voice-snapshot',
  // commerce
  'monetization.native',
] as const;
export type Capability = (typeof capabilities)[number];

/** Normalised staff permissions an actor holds on the platform. */
export const staffPermissions = [
  'moderate', // warn, timeout, view cases
  'kick',
  'ban',
  'manage_messages',
  'manage_roles',
  'manage_channels',
  'manage_server',
] as const;
export type StaffPermission = (typeof staffPermissions)[number];

export interface MemberRef {
  /** Platform-stable identifier: Discord user id, TeamSpeak client unique identifier, Twitch user id, YouTube channel id. */
  externalId: string;
  displayName?: string;
  isBot?: boolean;
  /** Role / server group identifiers held on this platform. Live chats use `broadcaster`, `moderator`, `vip`, `subscriber`, `member`. */
  roleIds?: readonly string[];
}

export type ChannelKind = 'text' | 'voice' | 'category' | 'thread' | 'other';

export interface ChannelRef {
  externalId: string;
  name?: string;
  kind?: ChannelKind;
}

interface EventBase {
  /** Unique per event per connection; used for de-duplication. */
  id: string;
  connectionId: string;
  platform: PlatformKind;
  occurredAt: string;
  /** Optional, platform-specific detail with no normalised form. */
  platformData?: Readonly<Record<string, unknown>>;
}

export interface MemberJoinEvent extends EventBase {
  type: 'member.join';
  member: MemberRef;
}

export type LeaveReason = 'left' | 'kicked' | 'banned' | 'timeout' | 'unknown';

export interface MemberLeaveEvent extends EventBase {
  type: 'member.leave';
  member: MemberRef;
  reason: LeaveReason;
}

export interface IncomingMessage {
  externalId: string | null;
  channel: ChannelRef;
  author: MemberRef;
  content: string;
  /** Direct/private message to Yui rather than a server channel. */
  isDirect: boolean;
  mentions: { users: number; roles: number; everyone: boolean };
  attachments: number;
}

export interface MessageCreateEvent extends EventBase {
  type: 'message.create';
  message: IncomingMessage;
}

export interface MessageDeleteEvent extends EventBase {
  type: 'message.delete';
  channel: ChannelRef;
  messageId: string;
}

export interface VoiceStateEvent extends EventBase {
  type: 'voice.state';
  member: MemberRef;
  channel: ChannelRef | null;
  previousChannel: ChannelRef | null;
  selfMuted: boolean | null;
  selfDeafened: boolean | null;
}

export type ConnectionState =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'failed';

export interface ConnectionStateEvent extends EventBase {
  type: 'connection.state';
  state: ConnectionState;
  detail?: string;
}

export const streamEventKinds = [
  'online',
  'offline',
  'follow',
  'subscription',
  'gift',
  'tip',
  'raid',
  'redemption',
] as const;
export type StreamEventKind = (typeof streamEventKinds)[number];

/**
 * Something that happened on a live stream, normalised across platforms. A
 * platform only reports the kinds it supports. All viewer-written text is
 * untrusted.
 */
export interface StreamEvent extends EventBase {
  type: 'stream.event';
  kind: StreamEventKind;
  /** Null when anonymous, or not about a person (online, offline). */
  member: MemberRef | null;
  /** tip: value in `unit`; raid: viewers; gift: number given; subscription: months. */
  amount: number | null;
  /** `bits` or an ISO 4217 currency for tips; otherwise null. */
  unit: string | null;
  /** Subscription or membership level as the platform names it. */
  tier: string | null;
  /** Message the viewer attached. */
  message: string | null;
  /** Channel-point style redemption. */
  reward: { id: string; title: string } | null;
  /** online: the stream's title, when the platform gave it. */
  title?: string | null;
  /** online: the public address to watch at, when known. */
  url?: string | null;
}

/** Live chat restrictions. Omitted fields are left as they are; null turns a timed mode off. */
export interface ChatModes {
  /** Minimum seconds between a viewer's messages. */
  slowSeconds?: number | null;
  /** Only followers of at least this many minutes may chat. */
  followersOnlyMinutes?: number | null;
  subscribersOnly?: boolean;
  emoteOnly?: boolean;
  uniqueMessages?: boolean;
  /** The platform's emergency protection preset. Requires `actions.chat.shield`. */
  shield?: boolean;
}

export type PlatformEvent =
  | MemberJoinEvent
  | MemberLeaveEvent
  | MessageCreateEvent
  | MessageDeleteEvent
  | VoiceStateEvent
  | StreamEvent
  | ConnectionStateEvent;

export type PlatformEventType = PlatformEvent['type'];
export const platformEventTypes: readonly PlatformEventType[] = [
  'member.join',
  'member.leave',
  'message.create',
  'message.delete',
  'voice.state',
  'stream.event',
  'connection.state',
];

export type EventOf<T extends PlatformEventType> = Extract<
  PlatformEvent,
  { type: T }
>;

// ------------------------------------------------------------ outgoing

export interface EmbedField {
  name: string;
  value: string;
  inline?: boolean;
}

export interface Embed {
  title?: string;
  description?: string;
  /** 0xRRGGBB */
  color?: number;
  fields?: readonly EmbedField[];
  footer?: string;
  url?: string;
  thumbnailUrl?: string;
  timestamp?: string;
}

export type ButtonStyle = 'primary' | 'secondary' | 'success' | 'danger';

export type Component =
  | {
      type: 'button';
      /** Handler id within the sending module, plus an optional payload (≤ 60 chars). */
      action: string;
      payload?: string;
      label: string;
      style?: ButtonStyle;
      disabled?: boolean;
    }
  | { type: 'link'; url: string; label: string }
  | {
      type: 'select';
      action: string;
      payload?: string;
      placeholder?: string;
      minValues?: number;
      maxValues?: number;
      options: readonly { label: string; value: string; description?: string }[];
    };

export interface OutgoingMessage {
  content?: string;
  embeds?: readonly Embed[];
  /** Rows of components. Requires `interactions.components`. */
  components?: readonly (readonly Component[])[];
  /** Only visible to the invoking user (slash command replies only). */
  ephemeral?: boolean;
  /**
   * Mentions are inert unless listed. Platforms that cannot suppress
   * mentions ignore this.
   */
  allowedMentions?: { users?: readonly string[]; roles?: readonly string[] };
}

export type MessageTarget =
  | { channelId: string }
  | { userId: string }
  | { server: true };

export interface BanOptions {
  reason: string;
  /** Temporary ban length; requires `actions.member.ban.temporary`. */
  durationSeconds?: number;
  /** Discord: delete recent messages (0–604800 s). */
  deleteMessageSeconds?: number;
}

export interface MemberInfo extends MemberRef {
  joinedAt?: string | null;
  createdAt?: string | null;
  /** Highest role position (Discord) for hierarchy checks; null where not applicable. */
  hierarchyPosition?: number | null;
  /** Connected voice channel, where observable. */
  voiceChannelId?: string | null;
}

export interface RoleInfo {
  externalId: string;
  name: string;
  position?: number;
  managed?: boolean;
  /** Whether Yui itself can assign it (hierarchy, managed roles). */
  assignable: boolean;
}

export interface ChannelInfo {
  externalId: string;
  name: string;
  kind: ChannelKind;
  parentId?: string | null;
}

export interface VoiceChannelOptions {
  /** Longer names are cut to the platform limit (Discord 100, TeamSpeak 40 characters). */
  name: string;
  /** Category (Discord) or parent channel (TeamSpeak); null or omitted creates at the top level. */
  parentId?: string | null;
  /** Largest number of members; 0 or omitted means no limit. Platforms cap it (Discord 99). */
  userLimit?: number;
  reason: string;
}

export interface MoveOptions {
  reason: string;
  /** Only move the member if they are still connected to this channel. */
  fromChannelId?: string;
}

export interface VoiceParticipant {
  userId: string;
  channelId: string;
  selfMuted: boolean | null;
  selfDeafened: boolean | null;
  /** Seconds since last input where observable (TeamSpeak), else null. */
  idleSeconds: number | null;
  isBot: boolean;
}

/**
 * Actions on one connection. Methods for capabilities the connection lacks
 * reject with `PlatformErrorCode` `unsupported`.
 */
export interface PlatformActions {
  sendMessage(
    target: MessageTarget,
    message: OutgoingMessage,
  ): Promise<{ messageId: string | null }>;
  deleteMessage(channelId: string, messageId: string, reason?: string): Promise<void>;
  kick(userId: string, reason: string): Promise<void>;
  ban(userId: string, options: BanOptions): Promise<void>;
  unban(userId: string, reason: string): Promise<void>;
  /** `until` null clears the timeout. */
  timeout(userId: string, until: Date | null, reason: string): Promise<void>;
  addRole(userId: string, roleId: string, reason: string): Promise<void>;
  removeRole(userId: string, roleId: string, reason: string): Promise<void>;
  getMember(userId: string): Promise<MemberInfo | null>;
  listRoles(): Promise<RoleInfo[]>;
  listChannels(): Promise<ChannelInfo[]>;
  /** Creates a private ticket space; returns its channel/thread id. */
  createPrivateThread(
    parentChannelId: string,
    name: string,
    memberIds: readonly string[],
  ): Promise<{ channelId: string }>;
  voiceSnapshot(): Promise<VoiceParticipant[]>;
  /**
   * Creates a voice channel that stays until it is deleted, even while empty.
   * Requires `actions.channel.manage`.
   */
  createVoiceChannel(options: VoiceChannelOptions): Promise<{ channelId: string }>;
  /**
   * Deletes an empty voice channel. Never removes people: rejects with
   * `invalid` while anyone is connected, or when the channel is not a voice
   * channel. Requires `actions.channel.manage`.
   */
  deleteChannel(channelId: string, reason: string): Promise<void>;
  /**
   * Moves a connected member to another voice channel. Rejects with
   * `not_found` when they are not connected (or not in `fromChannelId`).
   * Requires `actions.member.move`.
   */
  moveMember(userId: string, channelId: string, options: MoveOptions): Promise<void>;
  /** Live chat restrictions. Requires `actions.chat.modes` (and `actions.chat.shield` for `shield`). */
  setChatModes(modes: ChatModes): Promise<void>;
}

export type PlatformErrorCode =
  | 'unsupported'
  | 'missing_permission'
  | 'hierarchy'
  | 'not_found'
  | 'rate_limited'
  | 'unavailable'
  | 'invalid'
  | 'internal';

/** Structured error thrown by adapters (and by the core on their behalf). */
export class PlatformError extends Error {
  readonly code: PlatformErrorCode;
  readonly retryable: boolean;
  readonly retryAfterMs: number | null;
  constructor(
    code: PlatformErrorCode,
    message: string,
    options: { retryable?: boolean; retryAfterMs?: number | null; cause?: unknown } = {},
  ) {
    super(message, { cause: options.cause });
    this.name = 'PlatformError';
    this.code = code;
    this.retryable =
      options.retryable ?? (code === 'rate_limited' || code === 'unavailable');
    this.retryAfterMs = options.retryAfterMs ?? null;
  }
}

export function isPlatformError(error: unknown): error is PlatformError {
  return (
    error instanceof Error &&
    (error as { name?: string }).name === 'PlatformError' &&
    typeof (error as { code?: unknown }).code === 'string'
  );
}

export interface AdapterHealth {
  state: ConnectionState;
  /** Round-trip latency where measurable. */
  latencyMs: number | null;
  lastEventAt: string | null;
  reconnects: number;
  detail?: string;
}

export interface AdapterDescriptor {
  platform: PlatformKind;
  /** Adapter implementation version (semver). */
  version: string;
  /** Contract version implemented (semver). */
  contract: string;
}
