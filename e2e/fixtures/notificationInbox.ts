import { createClient } from '@supabase/supabase-js';
import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { z } from 'zod';

import { assertFixtureConnection } from '../../scripts/e2e/environmentCredentials';
import { createOwnedRows } from './ownedRow';
import { createOwnedScenarioSession } from './ownedSession';

import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

import type { FixtureConnection } from '../../scripts/e2e/environmentCredentials';
import type { Database } from '../../src/db/types';
import type { NotificationInboxActors } from './actors';
import type { FixtureJournal } from './fixtureManifest';

// FEEDBACK_STATUS_CHANGED は受け手の投稿を、ほかの種類はキーパーのセッションを対象にする。
const notificationSeedSchema = z.strictObject({
  type: z.enum([
    'APPLICATION_RECEIVED',
    'APPLICATION_APPROVED',
    'PARTICIPANT_ADDED',
    'PARTICIPANT_WITHDRAWN',
    'SCHEDULE_REQUESTED_ON_APPROVAL',
    'DATE_CONFIRMED',
    'SESSION_CANCELLED',
    'CHARACTER_SHEET_REQUESTED',
    'FEEDBACK_STATUS_CHANGED',
  ]),
  isRead: z.boolean(),
  /** 今から何分前に作られたことにするか。並び順と日ごとのまとまりを確かめるのに使う。 */
  minutesAgo: z.number().int().nonnegative(),
});
const inputSchema = z.strictObject({
  notifications: z.array(notificationSeedSchema).default([]),
});

const MINUTE = 60_000;

type NotificationSeed = z.input<typeof notificationSeedSchema>;

const assertOwnedActors = (
  journal: FixtureJournal,
  actors: NotificationInboxActors,
) => {
  const resources = journal.snapshot().resources;
  const owned = (kind: 'applicant' | 'keeper-only') => {
    const identity = actors[kind].identity;
    if (
      identity.kind !== kind ||
      !resources.some(
        ({ resource, status }) =>
          status === 'created' &&
          resource.kind === 'users' &&
          resource.id === identity.appUserId &&
          resource.authUserId === identity.authUserId,
      )
    )
      throw new Error(
        '通知の受け手のfixtureのactorがcase所有の役割と一致しません。',
      );
    return identity;
  };
  const recipient = owned('applicant');
  const keeper = owned('keeper-only');
  if (
    recipient.authUserId === keeper.authUserId ||
    recipient.appUserId === keeper.appUserId
  )
    throw new Error(
      '通知の受け手のfixtureのactorは別々の所有ユーザーが必要です。',
    );
  return { recipient: recipient.appUserId, keeper: keeper.appUserId };
};

/**
 * 受け手（applicant）あての通知を、キーパーのセッションか受け手の投稿を対象に、service_role で直接作る。
 * 通知の画面とベルの isolated の case で使う。作った行は journal に記録し、後始末で消す。
 */
export const createNotificationInboxFixture = async (
  connection: FixtureConnection,
  journal: FixtureJournal,
  actors: NotificationInboxActors,
  input: z.input<typeof inputSchema> = {},
) => {
  await assertFixtureConnection(connection);
  if (!isDeepStrictEqual(journal.owner.lease, connection.lease))
    throw new Error(
      '通知の受け手のfixtureのjournalが現在の所有環境と一致しません。',
    );
  const { recipient, keeper } = assertOwnedActors(journal, actors);
  const { notifications } = inputSchema.parse(input);
  const admin = createClient<Database>(
    connection.manifest.apiUrl,
    connection.serviceRoleKey,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  );
  // 参加者の行は、トリガーで通知が増えてベルの件数がずれるので作らない。
  const { sessionId } = await createOwnedScenarioSession(admin, journal, {
    label: '通知の受け手',
    creatorId: keeper,
    keeperId: keeper,
    session: { session_phase: 'RECRUITING', schedule_phase: 'ADJUSTING' },
  });

  let feedbackId: string | null = null;
  /** 状態が変わった通知の対象にする、受け手の投稿。通知が要るときに1件だけ作る。 */
  const ownFeedback = async () => {
    if (!isNil(feedbackId)) return feedbackId;
    const id = ulid();
    await createOwnedRows(
      journal,
      [{ kind: 'feedbacks', id, userId: recipient }],
      () =>
        admin
          .from('feedbacks')
          .insert({
            feedback_id: id,
            user_id: recipient,
            title: `E2E 通知の受け手 ${id}`,
            description: '状態が変わった通知の対象にする投稿です。',
            category: 'FEATURE',
          })
          .select('feedback_id, user_id')
          .single(),
      { feedback_id: id, user_id: recipient },
      '通知の受け手のfixtureの投稿作成に失敗しました。',
    );
    feedbackId = id;
    return id;
  };

  const insertNotification = async (
    seed: NotificationSeed,
    now: number,
    order: number,
  ) => {
    const { type, isRead, minutesAgo } = notificationSeedSchema.parse(seed);
    await assertFixtureConnection(connection);
    const target =
      type === 'FEEDBACK_STATUS_CHANGED'
        ? {
            feedback_id: await ownFeedback(),
            feedback_status: 'IN_PROGRESS' as const,
          }
        : { session_id: sessionId };
    const id = randomUUID();
    // 一覧は作成日時の新しい順に並ぶ。同じ分を指定しても順が決まるよう、並べた順にミリ秒ずつ古くする。
    const createdAt = new Date(now - minutesAgo * MINUTE - order).toISOString();
    await createOwnedRows(
      journal,
      [{ kind: 'notifications', id, recipientId: recipient, actorId: keeper }],
      () =>
        admin
          .from('notifications')
          .insert({
            notification_id: id,
            recipient_id: recipient,
            actor_id: keeper,
            type,
            ...target,
            is_read: isRead,
            created_at: createdAt,
          })
          .select('notification_id, recipient_id, actor_id, type, is_read')
          .single(),
      {
        notification_id: id,
        recipient_id: recipient,
        actor_id: keeper,
        type,
        is_read: isRead,
      },
      '通知の受け手のfixtureの通知作成に失敗しました。',
    );
    return { id, type, isRead, createdAt };
  };

  const now = Date.now();
  const created = [];
  for (const [order, seed] of notifications.entries())
    created.push(await insertNotification(seed, now, order));
  /** テストの途中で、受け手あての通知を1件足す。 */
  const addNotification = (seed: NotificationSeed) =>
    insertNotification(seed, Date.now(), 0);
  return { sessionId, notifications: created, addNotification };
};
