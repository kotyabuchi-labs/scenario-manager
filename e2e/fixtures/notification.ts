import { createClient } from '@supabase/supabase-js';
import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { z } from 'zod';

import { assertFixtureConnection } from '../../scripts/e2e/environmentCredentials';
import { Constants } from '../../src/db/types';

import { isDeepStrictEqual } from 'node:util';

import type { SupabaseClient } from '@supabase/supabase-js';
import type { FixtureConnection } from '../../scripts/e2e/environmentCredentials';
import type { Database } from '../../src/db/types';
import type { NotificationActors } from './actors';
import type { FixtureJournal } from './fixtureManifest';
import type { FixtureResource } from './fixtureSchema';

const sessionSchema = z.strictObject({
  phase: z.enum(Constants.public.Enums.session_phase).default('RECRUITING'),
  // 日程を確定し、確定した枠を1つ作る。
  scheduleConfirmed: z.boolean().default(false),
  pendingApplicant: z.boolean().default(false),
  // 確定したPLAYERのキャラシ。null は未登録。
  characterSheetUrl: z.url().nullable().default(null),
});
const feedbackSchema = z.strictObject({
  status: z.enum(Constants.public.Enums.feedback_status).default('NEW'),
  vote: z.boolean().default(false),
  officialComment: z.boolean().default(false),
});
const optionsSchema = z.strictObject({
  // 'reserve-for-rpc' は create_session_transaction で作るcase用で、行を作らずIDだけを持つ。
  session: z
    .union([z.literal('reserve-for-rpc'), sessionSchema])
    .default(() => sessionSchema.parse({})),
  feedback: z.union([z.literal(false), feedbackSchema]).default(false),
});

const ACTORS = [
  'creator-only',
  'keeper-only',
  'applicant',
  'confirmed-player',
  'outsider',
  'moderator',
] as const;
const PLAYER_CAPACITY = 2;
const SYSTEM_ID = '00000000000000000000000001';
const PLAYTIME_MINUTES = 120;
const MINUTE = 60_000;
const HALF_HOUR = 30 * MINUTE;
const WEEK = 7 * 24 * 60 * MINUTE;
const PENDING_MESSAGE = 'E2E pending application';
type Admin = SupabaseClient<Database>;
type Ids = Record<(typeof ACTORS)[number], string>;
type SessionFixture = {
  sessionId: string;
  scenarioId: string | null;
  timeBlock: { startAt: string; endAt: string } | null;
  // create_session_transaction に招待メンバーとして渡す利用者。
  invitedId: string | null;
  // RPCで作ったあとに、reserveした行をrecordする。
  recordCreated: () => Promise<void>;
};

const assertOwnedActors = (
  journal: FixtureJournal,
  actors: NotificationActors,
): Ids => {
  const resources = journal.snapshot().resources;
  const identities = ACTORS.map((kind) => {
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
      throw new Error('通知fixtureのactorがcase所有の役割と一致しません。');
    return identity;
  });
  if (
    actors.anonymous.identity.kind !== 'anonymous' ||
    new Set(identities.map(({ authUserId }) => authUserId)).size !==
      ACTORS.length ||
    new Set(identities.map(({ appUserId }) => appUserId)).size !== ACTORS.length
  )
    throw new Error('通知fixtureのactorは別々の所有ユーザーが必要です。');
  return {
    'creator-only': actors['creator-only'].identity.appUserId,
    'keeper-only': actors['keeper-only'].identity.appUserId,
    applicant: actors.applicant.identity.appUserId,
    'confirmed-player': actors['confirmed-player'].identity.appUserId,
    outsider: actors.outsider.identity.appUserId,
    moderator: actors.moderator.identity.appUserId,
  };
};

/** reserveしてから1行を作り、返った列が作った値と一致したときだけrecordする。 */
const createOwned = async (
  journal: FixtureJournal,
  resource: FixtureResource,
  insert: () => PromiseLike<{ error: unknown; data: unknown }>,
  expected: Record<string, unknown>,
  failure: string,
) => {
  await journal.reserve(resource);
  const { error, data } = await insert();
  if (!isNil(error) || !isDeepStrictEqual(data, expected))
    throw new Error(failure);
  await journal.record(resource);
};

const createSession = async (
  admin: Admin,
  journal: FixtureJournal,
  ids: Ids,
  options: z.infer<typeof sessionSchema>,
): Promise<SessionFixture> => {
  const scenarioId = ulid();
  const sessionId = ulid();
  const start = Math.ceil((Date.now() + WEEK) / HALF_HOUR) * HALF_HOUR;
  const timeBlock = {
    startAt: new Date(start).toISOString(),
    endAt: new Date(start + PLAYTIME_MINUTES * MINUTE).toISOString(),
  };
  await createOwned(
    journal,
    { kind: 'scenarios', id: scenarioId, createdBy: ids['creator-only'] },
    () =>
      admin
        .from('scenarios')
        .insert({
          scenario_id: scenarioId,
          scenario_system_id: SYSTEM_ID,
          created_by_id: ids['creator-only'],
          name: `E2E notification scenario ${scenarioId}`,
          source_type: 'manual',
          min_player: 1,
          max_player: PLAYER_CAPACITY,
          min_playtime: PLAYTIME_MINUTES,
          max_playtime: PLAYTIME_MINUTES,
        })
        .select('scenario_id, created_by_id')
        .single(),
    { scenario_id: scenarioId, created_by_id: ids['creator-only'] },
    '通知fixtureのシナリオ作成に失敗しました。',
  );
  const schedule = options.scheduleConfirmed
    ? {
        schedule_phase: 'CONFIRMED' as const,
        schedule_date: timeBlock.startAt,
        schedule_confirmed_at: new Date().toISOString(),
      }
    : {
        schedule_phase: 'ADJUSTING' as const,
        schedule_date: null,
        schedule_confirmed_at: null,
      };
  await createOwned(
    journal,
    { kind: 'game_sessions', id: sessionId, createdBy: ids['creator-only'] },
    () =>
      admin
        .from('game_sessions')
        .insert({
          game_session_id: sessionId,
          scenario_id: scenarioId,
          created_by_id: ids['creator-only'],
          keeper_id: ids['keeper-only'],
          session_name: `E2E notification session ${sessionId}`,
          session_phase: options.phase,
          visibility: 'PUBLIC',
          recruited_player_count: PLAYER_CAPACITY,
          max_participant_count: PLAYER_CAPACITY,
          remaining_seat_count: PLAYER_CAPACITY,
          ...schedule,
        })
        .select('game_session_id, keeper_id, session_phase, schedule_phase')
        .single(),
    {
      game_session_id: sessionId,
      keeper_id: ids['keeper-only'],
      session_phase: options.phase,
      schedule_phase: schedule.schedule_phase,
    },
    '通知fixtureのセッション作成に失敗しました。',
  );
  const participants: Database['public']['Tables']['session_participants']['Insert'][] =
    [
      {
        session_id: sessionId,
        user_id: ids['creator-only'],
        participant_type: 'SPECTATOR',
        participant_status: 'CONFIRMED',
      },
      {
        session_id: sessionId,
        user_id: ids['keeper-only'],
        participant_type: 'KEEPER',
        participant_status: 'CONFIRMED',
      },
      {
        session_id: sessionId,
        user_id: ids['confirmed-player'],
        participant_type: 'PLAYER',
        participant_status: 'CONFIRMED',
        character_sheet_url: options.characterSheetUrl,
      },
    ];
  if (options.pendingApplicant)
    participants.push({
      session_id: sessionId,
      user_id: ids.applicant,
      participant_type: 'PLAYER',
      participant_status: 'PENDING',
      application_message: PENDING_MESSAGE,
      applied_at: new Date().toISOString(),
    });
  for (const row of participants)
    await createOwned(
      journal,
      { kind: 'session_participants', sessionId, userId: row.user_id },
      () =>
        admin
          .from('session_participants')
          .insert(row)
          .select('session_id, user_id, participant_type, participant_status')
          .single(),
      {
        session_id: sessionId,
        user_id: row.user_id,
        participant_type: row.participant_type,
        participant_status: row.participant_status,
      },
      '通知fixtureの参加者の作成に失敗しました。',
    );
  if (options.scheduleConfirmed) {
    const blockId = ulid();
    await createOwned(
      journal,
      {
        kind: 'game_schedule_time_blocks',
        id: blockId,
        sessionId,
        createdBy: ids['creator-only'],
      },
      () =>
        admin
          .from('game_schedule_time_blocks')
          .insert({
            game_schedule_time_block_id: blockId,
            session_id: sessionId,
            created_by: ids['creator-only'],
            start_at: timeBlock.startAt,
            end_at: timeBlock.endAt,
            block_order: 1,
          })
          .select('game_schedule_time_block_id, session_id, created_by')
          .single(),
      {
        game_schedule_time_block_id: blockId,
        session_id: sessionId,
        created_by: ids['creator-only'],
      },
      '通知fixtureの確定した日程の作成に失敗しました。',
    );
  }
  return {
    sessionId,
    scenarioId,
    timeBlock: options.scheduleConfirmed ? timeBlock : null,
    invitedId: null,
    recordCreated: async () => {},
  };
};

/** create_session_transaction が作る行のIDを先にreserveし、呼んだ後にrecordできるようにする。 */
const reserveSessionForRpc = async (
  admin: Admin,
  journal: FixtureJournal,
  ids: Ids,
): Promise<SessionFixture> => {
  const sessionId = ulid();
  const resources: FixtureResource[] = [
    { kind: 'game_sessions', id: sessionId, createdBy: ids['creator-only'] },
    {
      kind: 'session_participants',
      sessionId,
      userId: ids['creator-only'],
    },
    {
      kind: 'session_participants',
      sessionId,
      userId: ids['confirmed-player'],
    },
  ];
  for (const resource of resources) await journal.reserve(resource);
  return {
    sessionId,
    scenarioId: null,
    timeBlock: null,
    invitedId: ids['confirmed-player'],
    recordCreated: async () => {
      // RPCが作った行が、reserveした主キーと作成者のとおりにあるときだけrecordする。
      const [session, participants] = await Promise.all([
        admin
          .from('game_sessions')
          .select('game_session_id, created_by_id')
          .eq('game_session_id', sessionId),
        admin
          .from('session_participants')
          .select('session_id, user_id')
          .eq('session_id', sessionId),
      ]);
      const userIds = new Set(participants.data?.map(({ user_id }) => user_id));
      if (
        !isNil(session.error) ||
        !isDeepStrictEqual(session.data, [
          { game_session_id: sessionId, created_by_id: ids['creator-only'] },
        ]) ||
        !isNil(participants.error) ||
        !userIds.has(ids['creator-only']) ||
        !userIds.has(ids['confirmed-player'])
      )
        throw new Error('通知fixtureでRPCが作った行を確かめられません。');
      for (const resource of resources) await journal.record(resource);
    },
  };
};

const createFeedback = async (
  admin: Admin,
  journal: FixtureJournal,
  ids: Ids,
  options: z.infer<typeof feedbackSchema>,
) => {
  const feedbackId = ulid();
  await createOwned(
    journal,
    { kind: 'feedbacks', id: feedbackId, userId: ids['creator-only'] },
    () =>
      admin
        .from('feedbacks')
        .insert({
          feedback_id: feedbackId,
          user_id: ids['creator-only'],
          title: `E2E 通知 ${feedbackId}`,
          description: '通知を確かめるための投稿です。',
          category: 'FEATURE',
          status: options.status,
        })
        .select('feedback_id, user_id, status')
        .single(),
    {
      feedback_id: feedbackId,
      user_id: ids['creator-only'],
      status: options.status,
    },
    '通知fixtureのフィードバック作成に失敗しました。',
  );
  if (options.vote)
    await createOwned(
      journal,
      { kind: 'feedback_votes', feedbackId, userId: ids.outsider },
      () =>
        admin
          .from('feedback_votes')
          .insert({ feedback_id: feedbackId, user_id: ids.outsider })
          .select('feedback_id, user_id')
          .single(),
      { feedback_id: feedbackId, user_id: ids.outsider },
      '通知fixtureの投票の作成に失敗しました。',
    );
  const commentId = options.officialComment ? ulid() : null;
  if (!isNil(commentId))
    await createOwned(
      journal,
      {
        kind: 'feedback_comments',
        id: commentId,
        feedbackId,
        userId: ids.moderator,
      },
      () =>
        admin
          .from('feedback_comments')
          .insert({
            comment_id: commentId,
            feedback_id: feedbackId,
            user_id: ids.moderator,
            content: '運営からのコメントです。',
            is_official: true,
          })
          .select('comment_id, feedback_id, user_id, is_official')
          .single(),
      {
        comment_id: commentId,
        feedback_id: feedbackId,
        user_id: ids.moderator,
        is_official: true,
      },
      '通知fixtureの公式コメントの作成に失敗しました。',
    );
  return { feedbackId, commentId };
};

/** 通知のcase用に、セッション・参加者・フィードバックをoptionsどおりに作る。どれもreserveしてから作る。 */
export const createNotificationFixture = async (
  connection: FixtureConnection,
  journal: FixtureJournal,
  actors: NotificationActors,
  input: z.input<typeof optionsSchema> = {},
) => {
  await assertFixtureConnection(connection);
  if (!isDeepStrictEqual(journal.owner.lease, connection.lease))
    throw new Error('通知fixtureのjournalが現在の所有環境と一致しません。');
  const ids = assertOwnedActors(journal, actors);
  const options = optionsSchema.parse(input);
  const admin = createClient<Database>(
    connection.manifest.apiUrl,
    connection.serviceRoleKey,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    },
  );
  const session =
    options.session === 'reserve-for-rpc'
      ? await reserveSessionForRpc(admin, journal, ids)
      : await createSession(admin, journal, ids, options.session);
  const feedback =
    options.feedback === false
      ? null
      : await createFeedback(admin, journal, ids, options.feedback);
  return { session, feedback, options };
};
