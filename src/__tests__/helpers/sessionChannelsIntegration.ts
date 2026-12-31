import { expect } from 'vitest';

import type { Database } from '@/db/types';
import type { createIntegrationAdminClient } from './integrationFixture';

type ChannelRecord =
  Database['public']['Tables']['session_discord_channels']['Insert'];

const GUILD = '100000000000000001';

/** Bot がチャンネルを作ったセッションにして run を流し、作成の記録を消す。 */
export const withCreatedChannels = async (
  admin: ReturnType<typeof createIntegrationAdminClient>,
  sessionId: string,
  run: () => Promise<void>,
  record: Partial<ChannelRecord> = {},
) => {
  const guild = await admin.from('discord_guilds').insert({
    guild_id: GUILD,
    configured_by_discord_id: '300000000000000001',
  });
  expect(guild.error).toBeNull();
  try {
    const created = await admin.from('session_discord_channels').insert({
      session_id: sessionId,
      guild_id: GUILD,
      template_id: 'text_only',
      template_name: 'テキストのみ',
      is_ready: true,
      ...record,
    });
    expect(created.error).toBeNull();
    await run();
  } finally {
    // 作成の記録は、サーバーの行と一緒に消える
    const removed = await admin
      .from('discord_guilds')
      .delete()
      .eq('guild_id', GUILD);
    expect(removed.error).toBeNull();
  }
};
