/**
 * Keeps the example module in README.md and docs/module-authoring.md honest:
 * the same code must type-check against the SDK and pass manifest validation.
 * If you change one, change the other.
 */
import { describe, expect, it, vi } from 'vitest';
import { defaultConfig, manifestProblems, renderTemplate } from '../src/index.ts';
import type { MemberRef, ModuleContext, YuiModule } from '../src/index.ts';

interface GreeterConfig {
  greeting: string;
  channelId: string | null;
}

function variables(ctx: ModuleContext<GreeterConfig>, member: MemberRef) {
  const name = member.displayName ?? member.externalId;
  return {
    user: { display: ctx.connection.platform === 'discord' ? `<@${member.externalId}>` : name, name, id: member.externalId },
    server: { display: ctx.connection.name, name: ctx.connection.name },
  };
}

const greeterModule: YuiModule<GreeterConfig> = {
  manifest: {
    manifestVersion: 1,
    id: 'example.greeter',
    name: 'Greeter',
    description: 'Greets new members and answers /hello.',
    version: '0.1.0',
    author: 'Example Author',
    license: 'MIT',
    compatibility: { sdk: '^0.1.0', yui: '>=0.1.0 <0.2.0' },
    platforms: ['discord', 'teamspeak'],
    permissions: ['platform.message.send'],
    events: ['member.join'],
    commands: [{ name: 'hello', description: 'Say hello', cooldownSeconds: 5 }],
    config: {
      fields: {
        greeting: { type: 'string', label: 'Greeting', default: 'Welcome to {server}, {user}!', template: true, maxLength: 500 },
        channelId: { type: 'id', idKind: 'channel', label: 'Greeting channel', default: null },
      },
    },
    tier: 'free',
  },
  events: {
    'member.join': async (ctx, event) => {
      if (event.member.isBot || !ctx.config.channelId) return;
      const content = ctx.render(ctx.config.greeting, variables(ctx, event.member));
      await ctx.platform
        .sendMessage({ channelId: ctx.config.channelId }, { content, allowedMentions: { users: [event.member.externalId] } })
        .catch((error: unknown) => ctx.log.warn('Greeting failed.', { error: String(error) }));
    },
  },
  commands: {
    hello: async (ctx, invocation) => {
      await invocation.reply({ content: ctx.render('Hello, {user}!', variables(ctx, invocation.actor)), ephemeral: true });
    },
  },
};

describe('documented example module', () => {
  it('has a valid manifest', () => {
    expect(manifestProblems(greeterModule.manifest)).toEqual([]);
  });

  it('greets new members in the configured channel', async () => {
    const sendMessage = vi.fn(async () => ({ messageId: '1' }));
    const ctx = {
      config: { ...defaultConfig(greeterModule.manifest.config), channelId: '123' },
      connection: { platform: 'discord', name: 'Test server' },
      platform: { sendMessage },
      render: renderTemplate,
      log: { warn: vi.fn() },
    } as never;
    await greeterModule.events!['member.join']!(ctx, { member: { externalId: '42' } } as never);
    expect(sendMessage).toHaveBeenCalledWith(
      { channelId: '123' },
      { content: 'Welcome to Test server, <@42>!', allowedMentions: { users: ['42'] } },
    );
  });
});
