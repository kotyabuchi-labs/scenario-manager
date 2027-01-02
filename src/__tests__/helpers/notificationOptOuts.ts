import { expect } from 'vitest';

import { createIntegrationAdminClient } from './integrationFixture';

import type { Enums } from '@/db/types';
import type {
  NotificationIntegrationFixture,
  NotificationUser,
} from './integrationFixture';

type Fixture = NotificationIntegrationFixture;

const appUserId = (fixture: Fixture, kind: NotificationUser) =>
  fixture.actors[kind].identity.appUserId;

/** fixture の利用者が受け取らないと決めた種類を、管理者の権限で読む。 */
export const readOptOuts = async (fixture: Fixture) => {
  const { data, error } = await createIntegrationAdminClient()
    .from('notification_opt_outs')
    .select('user_id, channel, kind')
    .in('user_id', [
      appUserId(fixture, 'creator-only'),
      appUserId(fixture, 'outsider'),
    ])
    .order('user_id')
    .order('kind');
  expect(error).toBeNull();
  return data;
};

/** 作成者が、渡した届け先で種類を1つ受け取らないと決めた状態で操作し、終わりに行を消す。 */
export const withCreatorOptOut = async (
  fixture: Fixture,
  channel: Enums<'notification_channel'>,
  operation: (row: {
    user_id: string;
    channel: typeof channel;
    kind: 'SESSION_DAY_BEFORE';
  }) => Promise<void>,
) => {
  const row = {
    user_id: appUserId(fixture, 'creator-only'),
    channel,
    kind: 'SESSION_DAY_BEFORE',
  } as const;
  const optOuts = () =>
    createIntegrationAdminClient().from('notification_opt_outs');
  expect((await optOuts().insert(row)).error).toBeNull();
  try {
    await operation(row);
  } finally {
    const removed = await optOuts()
      .delete()
      .in('user_id', [row.user_id, appUserId(fixture, 'outsider')]);
    expect(removed.error).toBeNull();
  }
};
