import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { describe, expect, test } from 'vitest';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import {
  KEEPER,
  PLAYER,
  participant,
} from '@/__tests__/helpers/sessionsIntegration';
import {
  readWithdrawalRows,
  WITHDRAWAL_RPC,
  withdraw,
  withWithdrawalSessions,
} from '@/__tests__/helpers/withdrawalIntegration';

import type {
  NotificationIntegrationFixture,
  NotificationUser,
} from '@/__tests__/helpers/integrationFixture';

const PRIVATE_FIELDS = {
  application_message: 'よろしくお願いします',
  withdrawal_reason: '予定が合わなくなりました',
  character_sheet_url: 'https://example.com/sheet',
};
const NO_PRIVATE_FIELDS = {
  application_message: null,
  withdrawal_reason: null,
  character_sheet_url: null,
};

const userIdsOf = ({ actors }: NotificationIntegrationFixture) =>
  Object.values(actors).flatMap(({ identity }) =>
    identity.kind === 'anonymous' ? [] : [identity.appUserId],
  );

/** 退会で消える記録を、表ごとに1件ずつ以上持たせる。フォローは両方の向きで作る。 */
const addPersonalData = async (
  { actors, session }: NotificationIntegrationFixture,
  actor: NotificationUser,
) => {
  const admin = createIntegrationAdminClient();
  const userId = actors[actor].identity.appUserId;
  const otherId = actors['creator-only'].identity.appUserId;
  const { scenarioId, sessionId } = session;
  if (isNil(scenarioId)) throw new Error('シナリオを作っていません。');
  const results = [
    await admin
      .from('users')
      .update({
        bio: '自己紹介',
        favorite_scenarios: '好きなシナリオ',
        image: `/api/avatars/${userId}/${'0'.repeat(32)}.png`,
        lastlogin_at: new Date().toISOString(),
        discord_dm_enabled: true,
        discord_dm_answered_at: new Date().toISOString(),
      })
      .eq('user_id', userId),
    await admin.from('user_follows').insert([
      { follower_id: userId, followee_id: otherId },
      { follower_id: otherId, followee_id: userId },
    ]),
    await admin.from('user_scenario_preferences').insert({
      scenario_id: scenarioId,
      user_id: userId,
      is_like: true,
      is_played: true,
      is_watched: false,
      can_keeper: false,
      had_scenario: false,
    }),
    await admin.from('notification_opt_outs').insert({
      user_id: userId,
      channel: 'WEB_PUSH',
      kind: 'SESSION_DAY_BEFORE',
    }),
    await admin.from('push_subscriptions').insert({
      user_id: userId,
      endpoint: `https://push.example.com/${userId}`,
      p256dh: 'key',
      auth: 'auth',
    }),
    await admin.from('discord_channel_templates').insert({
      template_id: ulid(),
      owner_user_id: userId,
      name: 'テンプレート',
      channels: [],
    }),
    // プッシュ通知の送信待ちも、トリガーが1件作る
    await admin.from('notifications').insert({
      recipient_id: userId,
      actor_id: otherId,
      type: 'PARTICIPANT_ADDED',
      session_id: sessionId,
    }),
  ];
  for (const { error } of results) expect(error).toBeNull();
};

describe.sequential('退会と個人情報', () => {
  test(
    '個人情報とログインの記録が消え、本人の残った JWT でも、ほかの人でも、未ログインでも読み出せない',
    {
      meta: {
        ledger: {
          caseId: 'settings-withdrawal-personal-data',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'outsider' }],
        async (fixture, evidence) => {
          const { actors, feedback } = fixture;
          const { appUserId, authUserId } = actors.outsider.identity;
          const admin = createIntegrationAdminClient();
          await addPersonalData(fixture, 'outsider');
          const ownRows = async () => {
            const { users, records } = await readWithdrawalRows(
              [appUserId],
              [],
            );
            return { users, records };
          };
          const before = await ownRows();
          for (const [name, rows] of Object.entries(before.records)) {
            expect(rows, name).toHaveLength(1);
          }

          const withdrawalId = ulid();
          expect(
            (await withdraw(actors.outsider, [], withdrawalId)).error,
          ).toBeNull();

          const after = await ownRows();
          expect(Object.values(after.records).flat()).toEqual([]);
          const previous = before.users[0];
          if (isNil(previous)) throw new Error('退会の前の利用者がいません。');
          expect(after.users).toEqual([
            {
              user_id: appUserId,
              user_name: expect.not.stringContaining(previous.user_name),
              nickname: '退会した利用者',
              bio: null,
              favorite_scenarios: null,
              image: null,
              role: 'MEMBER',
              lastlogin_at: null,
              auth_user_id: null,
              discord_account_id: null,
              discord_dm_enabled: false,
              discord_dm_answered_at: null,
              withdrawn_at: expect.any(String),
              withdrawal_id: withdrawalId,
              created_at: previous.created_at,
              updated_at: expect.any(String),
            },
          ]);
          expect(
            (await admin.auth.admin.getUserById(authUserId)).error?.code,
          ).toBe('user_not_found');
          for (const actor of [
            'outsider',
            'creator-only',
            'moderator',
            'anonymous',
          ] as const) {
            const { data, error } = await actors[actor].client
              .from('users')
              .select('user_id, nickname')
              .eq('user_id', appUserId);
            expect(error, actor).toBeNull();
            expect(data, actor).toEqual([]);
          }
          const own = await actors.outsider.client.rpc('get_current_user');
          expect(own.data ?? []).toEqual([]);
          const voted = await admin
            .from('feedbacks')
            .select('vote_count')
            .eq('feedback_id', feedback?.feedbackId ?? '')
            .single();
          expect(voted.data).toEqual({ vote_count: 0 });
          completeIntegrationCheck(
            evidence,
            WITHDRAWAL_RPC.withdraw,
            'persist',
          );
        },
        { feedback: { vote: true } },
      );
    },
  );

  test(
    '参加したセッションに残した申請の一言・辞退の理由・キャラクターシートの URL が消え、主催者も読み出せない',
    {
      meta: {
        ledger: {
          caseId: 'settings-withdrawal-private-fields',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const names = ['終わった卓', '辞退した卓', '進行中の卓'];
      await withWithdrawalSessions(
        context,
        'confirmed-player',
        [
          {
            session_name: '終わった卓',
            session_phase: 'COMPLETED',
            participants: [KEEPER, PLAYER, participant('outsider')],
          },
          {
            session_name: '辞退した卓',
            participants: [
              KEEPER,
              participant('confirmed-player', 'PLAYER', 'WITHDRAWN'),
              participant('outsider'),
            ],
          },
          {
            session_name: '進行中の卓',
            session_phase: 'IN_PROGRESS',
            participants: [KEEPER, PLAYER, participant('outsider')],
          },
        ],
        async ({ actors, search }, evidence) => {
          const filled = await createIntegrationAdminClient()
            .from('session_participants')
            .update(PRIVATE_FIELDS)
            .in('session_id', [...search.sessionIdByName.values()])
            .in('user_id', [
              actors['confirmed-player'].identity.appUserId,
              actors.outsider.identity.appUserId,
            ]);
          expect(filled.error).toBeNull();
          /** 主催者の2人が、セッションごとに読み出せる値。 */
          const readAsManagers = (actor: 'confirmed-player' | 'outsider') =>
            Promise.all(
              names.flatMap((name) =>
                (['creator-only', 'keeper-only'] as const).map(
                  async (manager) => {
                    const { data, error } = await actors[manager].client
                      .rpc('get_session_participant_private_fields', {
                        p_session_id: search.sessionIdByName.get(name) ?? '',
                      })
                      .eq('user_id', actors[actor].identity.appUserId)
                      .select(
                        'application_message, withdrawal_reason, character_sheet_url',
                      );
                    expect(error).toBeNull();
                    return data?.[0];
                  },
                ),
              ),
            );
          const all = names.flatMap(() => [PRIVATE_FIELDS, PRIVATE_FIELDS]);
          expect(await readAsManagers('confirmed-player')).toEqual(all);

          expect((await withdraw(actors['confirmed-player'])).error).toBeNull();

          expect(await readAsManagers('confirmed-player')).toEqual(
            all.map(() => NO_PRIVATE_FIELDS),
          );
          // ほかの参加者の値は残る
          expect(await readAsManagers('outsider')).toEqual(all);
          completeIntegrationCheck(
            evidence,
            WITHDRAWAL_RPC.withdraw,
            'persist',
          );
        },
      );
    },
  );

  test(
    '登録したシナリオ・レビュー・プレイ動画・終わったセッションの記録は変わらず、名前だけが読めなくなる',
    {
      meta: {
        ledger: {
          caseId: 'settings-withdrawal-contents-kept',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withWithdrawalSessions(
        context,
        'creator-only',
        [
          {
            session_name: '終わった卓',
            session_phase: 'COMPLETED',
            participants: [KEEPER, participant('creator-only'), PLAYER],
            videos: [{ user: 'creator-only', title: 'プレイ動画' }],
          },
        ],
        async ({ actors, search, journal }, evidence) => {
          const admin = createIntegrationAdminClient();
          const sessionId = search.sessionIdByName.get('終わった卓') ?? '';
          const { data: session } = await admin
            .from('game_sessions')
            .select('scenario_id')
            .eq('game_session_id', sessionId)
            .single();
          const scenarioId = session?.scenario_id;
          if (isNil(scenarioId)) throw new Error('シナリオがありません。');
          const reviews = (
            [
              ['creator-only', 5],
              ['confirmed-player', 2],
            ] as const
          ).map(([actor, rating]) => ({
            user_review_id: ulid(),
            scenario_id: scenarioId,
            user_id: actors[actor].identity.appUserId,
            rating,
            open_comment: 'とても楽しめました',
          }));
          const resources = reviews.map((review) => ({
            kind: 'user_reviews' as const,
            id: review.user_review_id,
            scenarioId,
            userId: review.user_id,
          }));
          await journal.reserve(...resources);
          const added = await admin.from('user_reviews').insert(reviews);
          expect(added.error).toBeNull();
          await journal.record(...resources);

          const readContents = async () => {
            const rows = await Promise.all([
              admin.from('scenarios').select('*').eq('scenario_id', scenarioId),
              admin
                .from('user_reviews')
                .select('*')
                .eq('scenario_id', scenarioId)
                .order('user_review_id'),
              admin
                .from('video_links')
                .select('*')
                .eq('scenario_id', scenarioId),
              admin
                .from('game_sessions')
                .select('*')
                .eq('game_session_id', sessionId),
              admin
                .from('session_participants')
                .select('*')
                .eq('session_id', sessionId)
                .order('user_id'),
            ]);
            return rows.map(({ data }) => data);
          };
          const before = await readContents();
          expect(before.map((rows) => rows?.length)).toEqual([1, 2, 1, 1, 3]);

          expect((await withdraw(actors['creator-only'])).error).toBeNull();

          expect(await readContents()).toEqual(before);
          // ほかの人が見る評価は前と同じ件数と点のまま
          const shown = await actors.outsider.client
            .from('user_reviews')
            .select('rating, user:users(nickname)')
            .eq('scenario_id', scenarioId)
            .order('rating', { ascending: false });
          expect(shown.data).toEqual([
            { rating: 5, user: null },
            { rating: 2, user: { nickname: 'E2E confirmed-player' } },
          ]);
          completeIntegrationCheck(
            evidence,
            WITHDRAWAL_RPC.withdraw,
            'persist',
          );
        },
      );
    },
  );

  test(
    'フィードバックの投稿とコメントは変わらず、名前だけが読めなくなる',
    {
      meta: {
        ledger: {
          caseId: 'settings-withdrawal-feedback-kept',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async ({ actors, feedback }, evidence) => {
          if (isNil(feedback)) throw new Error('投稿を作っていません。');
          const admin = createIntegrationAdminClient();
          const { feedbackId } = feedback;
          const userId = actors['creator-only'].identity.appUserId;
          // コメントは投稿の子なので、後始末が投稿と一緒に集める
          const commented = await admin.from('feedback_comments').insert({
            comment_id: ulid(),
            feedback_id: feedbackId,
            user_id: userId,
            content: '補足です。',
          });
          expect(commented.error).toBeNull();
          const readPost = async () => {
            const rows = await Promise.all([
              admin.from('feedbacks').select('*').eq('feedback_id', feedbackId),
              admin
                .from('feedback_comments')
                .select('*')
                .eq('feedback_id', feedbackId)
                .order('comment_id'),
            ]);
            return rows.map(({ data }) => data);
          };
          const before = await readPost();
          expect(before.map((rows) => rows?.length)).toEqual([1, 2]);

          expect((await withdraw(actors['creator-only'])).error).toBeNull();

          expect(await readPost()).toEqual(before);
          const shown = await actors.outsider.client
            .from('feedback_comments')
            .select('content, user:users(nickname)')
            .eq('feedback_id', feedbackId)
            .eq('user_id', userId);
          expect(shown.data).toEqual([{ content: '補足です。', user: null }]);
          completeIntegrationCheck(
            evidence,
            WITHDRAWAL_RPC.withdraw,
            'persist',
          );
        },
        {
          session: { phase: 'COMPLETED' },
          feedback: { officialComment: true },
        },
      );
    },
  );

  test(
    '退会の最後のほうで失敗すると、アカウント・参加・個人情報のどれも退会の前のまま残る',
    {
      meta: {
        ledger: {
          caseId: 'settings-withdrawal-atomic',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        async (fixture, evidence) => {
          const { actors, session } = fixture;
          const player = actors['confirmed-player'];
          await addPersonalData(fixture, 'confirmed-player');
          // ほかの人が使った受付番号は重ねられないので、記録を全部消したあとの匿名化で失敗する
          const usedId = ulid();
          expect(
            (await withdraw(actors.applicant, [], usedId)).error,
          ).toBeNull();
          const readAll = () =>
            readWithdrawalRows(userIdsOf(fixture), [session.sessionId]);
          const before = await readAll();

          expect((await withdraw(player, [], usedId)).error?.code).toBe(
            '23505',
          );

          expect(await readAll()).toEqual(before);
          const auth =
            await createIntegrationAdminClient().auth.admin.getUserById(
              player.identity.authUserId,
            );
          expect(auth.data.user?.id).toBe(player.identity.authUserId);
          // 失敗のあとも、そのまま退会し直せる
          expect((await withdraw(player)).error).toBeNull();
          completeIntegrationCheck(
            evidence,
            WITHDRAWAL_RPC.withdraw,
            'atomicity',
          );
        },
        {
          session: {
            phase: 'IN_PROGRESS',
            characterSheetUrl: PRIVATE_FIELDS.character_sheet_url,
          },
        },
      );
    },
  );
});
