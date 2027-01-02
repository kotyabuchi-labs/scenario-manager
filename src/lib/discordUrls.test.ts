import { describe, expect, it } from 'vitest';

import { botAuthorizationUrl } from './discordUrls';

const INVITE = { applicationId: '200', permissions: '378228772368' };

describe('Bot をサーバーに追加する URL', () => {
  it('サーバーを決めないと、追加するサーバーを Discord の画面で選ばせる', () => {
    expect(botAuthorizationUrl(INVITE, null)).toBe(
      'https://discord.com/oauth2/authorize?client_id=200&scope=bot+applications.commands&permissions=378228772368',
    );
  });

  it('サーバーを決めると、そのサーバーの権限だけを足す', () => {
    expect(botAuthorizationUrl(INVITE, '900')).toBe(
      'https://discord.com/oauth2/authorize?client_id=200&scope=bot+applications.commands&permissions=378228772368&guild_id=900&disable_guild_select=true',
    );
  });
});
