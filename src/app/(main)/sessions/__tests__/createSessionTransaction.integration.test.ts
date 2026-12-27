import { isNil } from 'ramda';
import { describe, expect, test } from 'vitest';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  readNotifications,
  readOtherUsersNotifications,
  sessionNotice,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { toSessionSchedule } from '@/lib/sessionSchedule';

import type { Database } from '@/db/types';
import type { CreateSessionRpcArgs } from '../new/adapter';

const TARGET = 'rpc:create_session_transaction';
const PLAYER_SEATS = 2;

type Fixture = Parameters<
  Parameters<typeof withNotificationIntegrationFixture>[2]
>[0];
type Operator = Fixture['actors']['creator-only' | 'keeper-only' | 'anonymous'];

/** 作成者（既定は KEEPER）と招待メンバーでセッションを作る引数。 */
const rpcArguments = (
  fixture: Fixture,
  invited: { userId: string; participantType: 'PLAYER' | 'KEEPER' }[],
  creatorType: 'KEEPER' | 'PLAYER' = 'KEEPER',
): CreateSessionRpcArgs => ({
  p_game_session_id: fixture.session.sessionId,
  p_user_id: fixture.actors['creator-only'].identity.appUserId,
  p_session_name: `E2E 作成 ${fixture.session.sessionId}`,
  p_session_description: '',
  p_scenario_id: null,
  p_scheduled_at: null,
  p_recruited_player_count: PLAYER_SEATS,
  p_tools: null,
  p_is_beginner_friendly: false,
  p_visibility: 'PUBLIC',
  p_creator_participant_type: creatorType,
  p_initial_availability_time_blocks: [],
  p_invited_members: invited,
});

const callRpc = (operator: Operator, args: CreateSessionRpcArgs) =>
  operator.client.rpc(
    'create_session_transaction',
    // adapter と同じく、生成型が表せない NULL 許容の引数を渡す。
    args as Database['public']['Functions']['create_session_transaction']['Args'],
  );

/** 作成者の利用者JWTで、セッションと参加者の行を読む。 */
const snapshot = async (fixture: Fixture) => {
  const { client } = fixture.actors['creator-only'];
  const { sessionId } = fixture.session;
  const [session, participants] = await Promise.all([
    client
      .from('game_sessions')
      .select(
        'game_session_id, created_by_id, keeper_id, session_phase, visibility, max_participant_count, remaining_seat_count',
      )
      .eq('game_session_id', sessionId),
    client
      .from('session_participants')
      .select('user_id, participant_type, participant_status')
      .eq('session_id', sessionId)
      .order('user_id'),
  ]);
  if (!isNil(session.error) || !isNil(participants.error))
    throw new Error('利用者JWTによるセッションの観測に失敗しました');
  return { session: session.data, participants: participants.data };
};

const EMPTY = { session: [], participants: [] };

describe.sequential('セッション作成RPCの利用者JWTと原子性', () => {
  test(
    '作成者のJWTが、本人をKEEPER、招待メンバーをPLAYERとしてセッションを作る',
    {
      meta: {
        ledger: {
          caseId: 'session-create-rpc',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          const creator = fixture.actors['creator-only'].identity.appUserId;
          const player = fixture.actors['confirmed-player'].identity.appUserId;
          const result = await callRpc(fixture.actors['creator-only'], {
            ...rpcArguments(fixture, [
              { userId: player, participantType: 'PLAYER' },
            ]),
            p_scheduled_at: '2027-01-10T11:00:00.000Z',
          });
          expect(result.error).toBeNull();
          // DB に入れて読み直しても、日本時間の同じ時刻になる。
          expect(
            toSessionSchedule([], result.data?.[0]?.scheduled_at ?? null),
          ).toMatchObject([{ date: '2027-01-10', startTime: '20:00' }]);
          expect(result.data).toEqual([
            expect.objectContaining({
              game_session_id: fixture.session.sessionId,
              session_phase: 'RECRUITING',
              visibility: 'PUBLIC',
            }),
          ]);
          await fixture.session.recordCreated();

          // 招待した PLAYER の分はトリガーが差し引くので、残りの席は募集数のまま。
          expect(await snapshot(fixture)).toEqual({
            session: [
              {
                game_session_id: fixture.session.sessionId,
                created_by_id: creator,
                keeper_id: creator,
                session_phase: 'RECRUITING',
                visibility: 'PUBLIC',
                max_participant_count: PLAYER_SEATS + 2,
                remaining_seat_count: PLAYER_SEATS,
              },
            ],
            participants: [
              {
                user_id: creator,
                participant_type: 'KEEPER',
                participant_status: 'CONFIRMED',
              },
              {
                user_id: player,
                participant_type: 'PLAYER',
                participant_status: 'CONFIRMED',
              },
            ].sort((left, right) => left.user_id.localeCompare(right.user_id)),
          });
          completeIntegrationCheck(evidence, TARGET, 'persist');
          completeIntegrationCheck(evidence, TARGET, 'authorization');
        },
        { session: 'reserve-for-rpc' },
      );
    },
  );

  for (const variant of ['anonymous', 'actor-mismatch'] as const) {
    test(
      `${variant}の呼び出しを拒否し、セッションも参加者も作らない`,
      {
        meta: {
          ledger: {
            caseId: 'session-create-rpc-deny',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        const operator = variant === 'anonymous' ? 'anonymous' : 'keeper-only';
        await withNotificationIntegrationFixture(
          context,
          [{ role: 'operator', actor: operator }],
          async (fixture, evidence) => {
            // actor-mismatch は、キーパーのJWTで作成者の利用者IDを名乗る。
            const result = await callRpc(
              fixture.actors[operator],
              rpcArguments(fixture, []),
            );
            expect(result.data).toBeNull();
            // 未ログインは 0033 で anon の実行権を外したため、関数に入る前に権限で拒否される。
            if (variant === 'anonymous') {
              expect(result.error?.code).toBe('42501');
              expect(result.error?.message).toMatch(/permission denied/u);
            } else {
              expect(result.error?.message).toBe('ユーザーが見つかりません');
            }
            expect(await snapshot(fixture)).toEqual(EMPTY);
            completeIntegrationCheck(evidence, TARGET, 'authorization');
          },
          { session: 'reserve-for-rpc' },
        );
      },
    );
  }

  test(
    'セッションを入れたあとで参加者の追加が失敗したら、セッションも残さない',
    {
      meta: {
        ledger: {
          caseId: 'session-create-rpc-atomic',
          variant: 'duplicate-invited',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          const player = fixture.actors['confirmed-player'].identity.appUserId;
          // 招待メンバーの存在確認は通り、2件目の参加者の INSERT が主キーで失敗する。
          const result = await callRpc(
            fixture.actors['creator-only'],
            rpcArguments(fixture, [
              { userId: player, participantType: 'PLAYER' },
              { userId: player, participantType: 'PLAYER' },
            ]),
          );
          expect(result.data).toBeNull();
          expect(result.error?.code).toBe('23505');
          expect(await snapshot(fixture)).toEqual(EMPTY);
          completeIntegrationCheck(evidence, TARGET, 'atomicity');
        },
        { session: 'reserve-for-rpc' },
      );
    },
  );

  test(
    '作成者がプレイヤーのとき、GM として招待した人の並びで最初の人がセッションの GM になり、招待した GM の全員が主催者の操作をできる',
    {
      meta: {
        ledger: {
          caseId: 'session-create-invited-keeper',
          variant: 'invited-keepers',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          const { actors, session } = fixture;
          const keeper = actors['keeper-only'].identity.appUserId;
          const secondKeeper = actors['confirmed-player'].identity.appUserId;
          const result = await callRpc(
            actors['creator-only'],
            rpcArguments(
              fixture,
              [
                { userId: keeper, participantType: 'KEEPER' },
                { userId: secondKeeper, participantType: 'KEEPER' },
              ],
              'PLAYER',
            ),
          );
          expect(result.error).toBeNull();
          await session.recordCreated();

          const { session: rows, participants } = await snapshot(fixture);
          expect(rows).toEqual([
            expect.objectContaining({
              created_by_id: actors['creator-only'].identity.appUserId,
              keeper_id: keeper,
            }),
          ]);
          // GM が何人いても、参加者としては招待したとおりに残る
          for (const userId of [keeper, secondKeeper])
            expect(participants).toContainEqual({
              user_id: userId,
              participant_type: 'KEEPER',
              participant_status: 'CONFIRMED',
            });

          // 主催者だけができる更新は、2人目の GM にも通る
          const updateAs = async (kind: 'keeper-only' | 'confirmed-player') =>
            (
              await actors[kind].client
                .from('game_sessions')
                .update({ session_description: `${kind} が更新` })
                .eq('game_session_id', session.sessionId)
                .select('session_description')
            ).data;
          for (const kind of ['keeper-only', 'confirmed-player'] as const)
            expect(await updateAs(kind)).toEqual([
              { session_description: `${kind} が更新` },
            ]);
          completeIntegrationCheck(evidence, TARGET, 'persist');
        },
        { session: 'reserve-for-rpc-with-keeper' },
      );
    },
  );

  test(
    '招待されて参加者に加わった人にだけ、参加者に追加された通知が1件できる',
    {
      meta: {
        ledger: {
          caseId: 'notifications-create-participant-added',
          variant: 'invited-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          const { actors, session } = fixture;
          const result = await callRpc(
            actors['creator-only'],
            rpcArguments(fixture, [
              {
                userId: actors['confirmed-player'].identity.appUserId,
                participantType: 'PLAYER',
              },
            ]),
          );
          expect(result.error).toBeNull();
          await session.recordCreated();

          // 作成者自身の参加者の行も同時にできるが、自分の操作なので作成者には通知を作らない
          expect(await readNotifications(actors['confirmed-player'])).toEqual([
            sessionNotice(
              fixture,
              'confirmed-player',
              'creator-only',
              'PARTICIPANT_ADDED',
            ),
          ]);
          expect(
            await readOtherUsersNotifications(actors, 'confirmed-player'),
          ).toEqual([]);
          completeIntegrationCheck(evidence, TARGET, 'persist');
        },
        { session: 'reserve-for-rpc' },
      );
    },
  );

  test(
    '作成者自身の参加者の行からは、作成者本人あての通知ができない',
    {
      meta: {
        ledger: {
          caseId: 'notifications-create-no-self-notice',
          variant: 'no-self-notice',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          const { actors, session } = fixture;
          const creator = actors['creator-only'].identity.appUserId;
          const result = await callRpc(
            actors['creator-only'],
            rpcArguments(fixture, [
              {
                userId: actors['confirmed-player'].identity.appUserId,
                participantType: 'PLAYER',
              },
            ]),
          );
          expect(result.error).toBeNull();
          await session.recordCreated();

          // 作成者の行も、招待した人の行と同じく確定した参加者として入る
          expect((await snapshot(fixture)).participants).toContainEqual({
            user_id: creator,
            participant_type: 'KEEPER',
            participant_status: 'CONFIRMED',
          });
          // 招待した人には届くが、操作した本人には作らない
          expect(await readNotifications(actors['creator-only'])).toEqual([]);
          expect(await readNotifications(actors['confirmed-player'])).toEqual([
            sessionNotice(
              fixture,
              'confirmed-player',
              'creator-only',
              'PARTICIPANT_ADDED',
            ),
          ]);
          completeIntegrationCheck(evidence, TARGET, 'persist');
        },
        { session: 'reserve-for-rpc' },
      );
    },
  );
});
