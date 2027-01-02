import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { describe, expect, test } from 'vitest';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import { createIntegrationAdminClient } from '@/__tests__/helpers/integrationFixture';
import { sessionReader } from '@/__tests__/helpers/sessionDetailIntegration';
import {
  KEEPER,
  PLAYER,
  participant,
} from '@/__tests__/helpers/sessionsIntegration';
import {
  readSessionNotices,
  readWithdrawalRows,
  WITHDRAWAL_RPC,
  withdraw,
  withWithdrawalSessions,
} from '@/__tests__/helpers/withdrawalIntegration';

import type { TestContext } from 'vitest';
import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type { Actor } from '@/__tests__/helpers/sessionsIntegration';
import type { RelatedSessionSeed } from '../../../../../e2e/fixtures/scenarioSearch';

type Person = Exclude<Actor, 'anonymous'>;
type Fixture = ScenarioSearchIntegrationFixture;

const PEOPLE = [
  'creator-only',
  'keeper-only',
  'confirmed-player',
  'outsider',
] as const satisfies readonly Person[];
const CREATOR_KEEPER = participant('creator-only', 'KEEPER');
const APPLICANT = participant('outsider', 'PLAYER', 'PENDING');
const REMAINING_SEATS = 2;
const AVAILABILITY = {
  start_at: '2099-01-10T11:00:00.000Z',
  end_at: '2099-01-10T14:00:00.000Z',
};

const idOf = ({ actors }: Fixture, actor: Person) =>
  actors[actor].identity.appUserId;

const sessionIdOf = ({ search }: Fixture, name: string) => {
  const sessionId = search.sessionIdByName.get(name);
  if (isNil(sessionId))
    throw new Error(`セッション「${name}」を作っていません。`);
  return sessionId;
};

const readAll = (fixture: Fixture) =>
  readWithdrawalRows(
    PEOPLE.map((actor) => idOf(fixture, actor)),
    [...fixture.search.sessionIdByName.values()],
  );

/** actor が起こした、1種類の通知を受け手ごとに1件ずつ並べた形。 */
const noticesTo = (
  fixture: Fixture,
  actor: Person,
  type: 'SESSION_CANCELLED' | 'PARTICIPANT_WITHDRAWN',
  recipients: readonly Person[],
) =>
  recipients
    .map((recipient) => idOf(fixture, recipient))
    .sort()
    .map((recipient_id) => ({
      recipient_id,
      actor_id: idOf(fixture, actor),
      type,
    }));

const statusOf = async (fixture: Fixture, name: string, actor: Person) => {
  const { participants } = await sessionReader(fixture, name).read();
  return participants.find(({ user_id }) => user_id === idOf(fixture, actor))
    ?.participant_status;
};

describe.sequential('退会とセッション', () => {
  test(
    '未ログインでは、確認の一覧も退会も拒否され、誰のアカウントも変わらない',
    {
      meta: {
        ledger: {
          caseId: 'settings-withdrawal-access',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withWithdrawalSessions(
        context,
        'anonymous',
        [{ session_name: '募集中の卓', participants: [CREATOR_KEEPER] }],
        async (fixture, evidence) => {
          const { anonymous } = fixture.actors;
          const before = await readAll(fixture);
          expect((await withdraw(anonymous)).error?.code).toBe('42501');
          expect(
            (await anonymous.client.rpc('get_withdrawal_sessions')).error?.code,
          ).toBe('42501');
          expect(await readAll(fixture)).toEqual(before);
          completeIntegrationCheck(
            evidence,
            WITHDRAWAL_RPC.withdraw,
            'authorization',
          );
          completeIntegrationCheck(
            evidence,
            WITHDRAWAL_RPC.sessions,
            'authorization',
          );
        },
      );
    },
  );

  test(
    '他人のアカウントは指定できず、退会で消えるのは本人のアカウントだけで、残った JWT でも退会できない',
    {
      meta: {
        ledger: {
          caseId: 'settings-withdrawal-own-only',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withWithdrawalSessions(
        context,
        'outsider',
        [{ session_name: '募集中の卓', participants: [CREATOR_KEEPER] }],
        async (fixture, evidence) => {
          const { outsider } = fixture.actors;
          const admin = createIntegrationAdminClient();
          const before = await readAll(fixture);
          const named = {
            p_withdrawal_id: ulid(),
            p_cancelled_session_ids: [],
            p_user_id: idOf(fixture, 'creator-only'),
          };
          expect(
            (await outsider.client.rpc('withdraw_current_user', named)).error
              ?.code,
          ).toBe('PGRST202');
          expect(await readAll(fixture)).toEqual(before);

          const { data, error } = await withdraw(outsider);
          expect(error).toBeNull();
          expect(data).toBe(idOf(fixture, 'outsider'));
          expect(
            (await admin.auth.admin.getUserById(outsider.identity.authUserId))
              .error?.code,
          ).toBe('user_not_found');
          const withoutOwn = ({ users, ...rest }: typeof before) => ({
            ...rest,
            users: users.filter(
              ({ user_id }) => user_id !== idOf(fixture, 'outsider'),
            ),
          });
          expect(withoutOwn(await readAll(fixture))).toEqual(
            withoutOwn(before),
          );
          expect((await withdraw(outsider)).error?.code).toBe('42501');
          completeIntegrationCheck(
            evidence,
            WITHDRAWAL_RPC.withdraw,
            'authorization',
          );
          completeIntegrationCheck(evidence, WITHDRAWAL_RPC.withdraw, 'rls');
        },
      );
    },
  );

  test(
    'ほかに主催者がいないセッションは中止になり、確定した参加者と申請中の人に1件ずつ通知が届く',
    {
      meta: {
        ledger: {
          caseId: 'settings-withdrawal-cancel',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const others = [
        PLAYER,
        APPLICANT,
        participant('keeper-only', 'PLAYER', 'WITHDRAWN'),
      ];
      await withWithdrawalSessions(
        context,
        'creator-only',
        [
          {
            session_name: '募集中の卓',
            participants: [CREATOR_KEEPER, ...others],
          },
          // 参加していない作成者だけが主催者
          {
            session_name: '準備中の卓',
            session_phase: 'PREPARATION',
            participants: others,
          },
          {
            session_name: '進行中の卓',
            session_phase: 'IN_PROGRESS',
            participants: [CREATOR_KEEPER],
          },
          {
            session_name: '終わった卓',
            session_phase: 'COMPLETED',
            participants: [CREATOR_KEEPER, PLAYER],
          },
        ],
        async (fixture, evidence) => {
          const cancelled = ['募集中の卓', '準備中の卓', '進行中の卓'];
          const { error } = await withdraw(
            fixture.actors['creator-only'],
            cancelled.map((name) => sessionIdOf(fixture, name)),
          );
          expect(error).toBeNull();

          const noticesOf = (name: string) =>
            readSessionNotices(sessionIdOf(fixture, name));
          for (const name of cancelled) {
            const { session } = await sessionReader(fixture, name).read();
            expect(session.session_phase, name).toBe('CANCELLED');
          }
          for (const name of ['募集中の卓', '準備中の卓']) {
            expect(await noticesOf(name), name).toEqual(
              noticesTo(fixture, 'creator-only', 'SESSION_CANCELLED', [
                'confirmed-player',
                'outsider',
              ]),
            );
          }
          expect(await noticesOf('進行中の卓')).toEqual([]);
          const completed = await sessionReader(fixture, '終わった卓').read();
          expect(completed.session.session_phase).toBe('COMPLETED');
          expect(await noticesOf('終わった卓')).toEqual([]);
          completeIntegrationCheck(
            evidence,
            WITHDRAWAL_RPC.withdraw,
            'persist',
          );
        },
      );
    },
  );

  /** 退会する人の立場ごとに、セッションを作って退会し、共通の結果を確かめる。 */
  const runLeaving = (
    context: TestContext,
    actor: Person,
    sessions: readonly RelatedSessionSeed[],
    operation: (fixture: Fixture) => Promise<void>,
  ) =>
    withWithdrawalSessions(
      context,
      actor,
      sessions,
      async (fixture, evidence) => {
        const admin = createIntegrationAdminClient();
        const seats = await admin
          .from('game_sessions')
          .update({ remaining_seat_count: REMAINING_SEATS })
          .in('game_session_id', [...fixture.search.sessionIdByName.values()]);
        expect(seats.error).toBeNull();

        expect((await withdraw(fixture.actors[actor])).error).toBeNull();
        await operation(fixture);
        completeIntegrationCheck(evidence, WITHDRAWAL_RPC.withdraw, 'persist');
      },
    );

  test(
    'プレイヤーが退会すると、席が1つ戻り、本人のスケジュールだけが消え、主催者に辞退の通知が1件ずつ届く',
    {
      meta: {
        ledger: {
          caseId: 'settings-withdrawal-leave',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await runLeaving(
        context,
        'confirmed-player',
        [
          {
            session_name: '準備中の卓',
            session_phase: 'PREPARATION',
            participants: [KEEPER, PLAYER, participant('outsider')],
            availability: [
              { user: 'confirmed-player', ...AVAILABILITY },
              { user: 'outsider', ...AVAILABILITY },
            ],
          },
        ],
        async (fixture) => {
          const name = '準備中の卓';
          const { session } = await sessionReader(fixture, name).read();
          expect(session).toMatchObject({
            session_phase: 'PREPARATION',
            remaining_seat_count: REMAINING_SEATS + 1,
            keeper_id: idOf(fixture, 'keeper-only'),
            created_by_id: idOf(fixture, 'creator-only'),
          });
          expect(await statusOf(fixture, name, 'confirmed-player')).toBe(
            'WITHDRAWN',
          );
          const { data } = await createIntegrationAdminClient()
            .from('session_availability_time_blocks')
            .select('user_id')
            .eq('session_id', session.game_session_id);
          expect(data).toEqual([{ user_id: idOf(fixture, 'outsider') }]);
          expect(await readSessionNotices(session.game_session_id)).toEqual(
            noticesTo(fixture, 'confirmed-player', 'PARTICIPANT_WITHDRAWN', [
              'creator-only',
              'keeper-only',
            ]),
          );
        },
      );
    },
  );

  test(
    'GM が退会すると、ほかに GM がいれば次の GM になり、いなければ空になる',
    {
      meta: {
        ledger: {
          caseId: 'settings-withdrawal-leave',
          variant: 'keeper-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await runLeaving(
        context,
        'keeper-only',
        [
          {
            session_name: 'GM が2人の卓',
            session_phase: 'IN_PROGRESS',
            participants: [KEEPER, participant('outsider', 'KEEPER'), PLAYER],
          },
          { session_name: 'GM が1人の卓', participants: [KEEPER, PLAYER] },
        ],
        async (fixture) => {
          for (const [name, next, managers] of [
            ['GM が2人の卓', 'outsider', ['creator-only', 'outsider']],
            ['GM が1人の卓', null, ['creator-only']],
          ] as const) {
            const { session } = await sessionReader(fixture, name).read();
            expect(session, name).toMatchObject({
              keeper_id: isNil(next) ? null : idOf(fixture, next),
              created_by_id: idOf(fixture, 'creator-only'),
              remaining_seat_count: REMAINING_SEATS,
            });
            expect([...session.manager_ids].sort(), name).toEqual(
              managers.map((actor) => idOf(fixture, actor)).sort(),
            );
            expect(await statusOf(fixture, name, 'keeper-only'), name).toBe(
              'WITHDRAWN',
            );
            expect(
              await readSessionNotices(session.game_session_id),
              name,
            ).toEqual(
              noticesTo(
                fixture,
                'keeper-only',
                'PARTICIPANT_WITHDRAWN',
                managers,
              ),
            );
          }
        },
      );
    },
  );

  test(
    '作成者が退会すると、残った GM が主催者になり、その GM が抜けても退会した人は主催者に戻らない',
    {
      meta: {
        ledger: {
          caseId: 'settings-withdrawal-leave',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await runLeaving(
        context,
        'creator-only',
        [
          {
            session_name: '参加していない卓',
            participants: [KEEPER, PLAYER],
          },
          {
            session_name: '観戦している卓',
            participants: [
              KEEPER,
              participant('creator-only', 'SPECTATOR'),
              PLAYER,
            ],
          },
        ],
        async (fixture) => {
          const keeperId = idOf(fixture, 'keeper-only');
          for (const name of ['参加していない卓', '観戦している卓']) {
            const { read, sessionId } = sessionReader(fixture, name);
            expect((await read()).session, name).toMatchObject({
              session_phase: 'RECRUITING',
              created_by_id: keeperId,
              creator_removed_at: null,
              manager_ids: [keeperId],
              remaining_seat_count: REMAINING_SEATS,
            });
            expect(await readSessionNotices(sessionId), name).toEqual(
              noticesTo(fixture, 'creator-only', 'PARTICIPANT_WITHDRAWN', [
                'keeper-only',
              ]),
            );

            const left = await createIntegrationAdminClient()
              .from('session_participants')
              .update({ participant_status: 'WITHDRAWN' })
              .eq('session_id', sessionId)
              .eq('user_id', keeperId);
            expect(left.error).toBeNull();
            expect((await read()).session.manager_ids, name).not.toContain(
              idOf(fixture, 'creator-only'),
            );
          }
          expect(
            await statusOf(fixture, '観戦している卓', 'creator-only'),
          ).toBe('WITHDRAWN');
        },
      );
    },
  );

  test(
    '申請中の人が退会すると、申請が消え、席も変わらず、誰にも通知は作られない',
    {
      meta: {
        ledger: {
          caseId: 'settings-withdrawal-pending',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withWithdrawalSessions(
        context,
        'outsider',
        [
          {
            session_name: '募集中の卓',
            participants: [KEEPER, PLAYER, APPLICANT],
          },
        ],
        async (fixture, evidence) => {
          const { read, sessionId } = sessionReader(fixture, '募集中の卓');
          const before = await read();
          expect((await withdraw(fixture.actors.outsider)).error).toBeNull();
          const after = await read();
          expect(after.participants).toEqual(
            before.participants.filter(
              ({ user_id }) => user_id !== idOf(fixture, 'outsider'),
            ),
          );
          expect(after.participants).toHaveLength(2);
          expect(after.session).toEqual(before.session);
          expect(await readSessionNotices(sessionId)).toEqual([]);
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
    '確認に出ていなかったセッションが中止になる退会は受け付けられず、何も変わらない',
    {
      meta: {
        ledger: {
          caseId: 'settings-withdrawal-unconfirmed',
          variant: 'not-shown',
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
            session_name: '見せた卓',
            participants: [CREATOR_KEEPER, PLAYER],
          },
          {
            session_name: '見せていない卓',
            participants: [CREATOR_KEEPER, APPLICANT],
            availability: [{ user: 'creator-only', ...AVAILABILITY }],
          },
        ],
        async (fixture, evidence) => {
          const before = await readAll(fixture);
          const { error } = await withdraw(fixture.actors['creator-only'], [
            sessionIdOf(fixture, '見せた卓'),
          ]);
          expect(error?.code).toBe('PT409');
          expect(await readAll(fixture)).toEqual(before);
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
    '主催者の2人が同時に退会しようとすると、1人だけが退会でき、もう1人は主催者のまま残る',
    {
      meta: {
        ledger: {
          caseId: 'settings-withdrawal-unconfirmed',
          variant: 'concurrent',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withWithdrawalSessions(
        context,
        'creator-only',
        [{ session_name: '2人の卓', participants: [KEEPER, PLAYER] }],
        async (fixture, evidence) => {
          const managers = ['creator-only', 'keeper-only'] as const;
          const results = await Promise.all(
            managers.map((actor) => withdraw(fixture.actors[actor])),
          );
          expect(
            results.map(({ error }) => error?.code ?? null).sort(),
          ).toEqual(['PT409', null].sort());
          const remaining = managers.find(
            (_, index) => results[index]?.error?.code === 'PT409',
          );
          if (isNil(remaining)) throw new Error('残った主催者がいません。');
          const { session } = await sessionReader(fixture, '2人の卓').read();
          expect(session).toMatchObject({
            session_phase: 'RECRUITING',
            manager_ids: [idOf(fixture, remaining)],
          });
          const { data } = await createIntegrationAdminClient()
            .from('users')
            .select('user_id')
            .in(
              'user_id',
              managers.map((actor) => idOf(fixture, actor)),
            )
            .is('withdrawn_at', null);
          expect(data).toEqual([{ user_id: idOf(fixture, remaining) }]);
          completeIntegrationCheck(
            evidence,
            WITHDRAWAL_RPC.withdraw,
            'persist',
          );
        },
      );
    },
  );
});
