import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { describe, expect, test, vi } from 'vitest';

import { withdrawFromSessionAction } from '../../actions';
import { saveAvailabilityTimeBlocksAction } from '../availability/actions';
import { confirmScheduleTimeBlocksAction } from '../confirm/actions';
import { findLastSavedAt, toLastSavedAtArgument } from '../scheduleConflict';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  scheduleRpcArguments,
} from '@/__tests__/helpers/integrationFixture';
import {
  PARTICIPATION_ACTIONS,
  sessionReader,
} from '@/__tests__/helpers/sessionDetailIntegration';
import { sessionRevalidationCalls } from '@/__tests__/helpers/sessionRevalidation';
import {
  confirmedOn,
  jstToUtc,
  KEEPER,
  PLAYER,
  participant,
  withSessions,
} from '@/__tests__/helpers/sessionsIntegration';

import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type { Actor } from '@/__tests__/helpers/sessionsIntegration';
import type { AvailabilityTimeBlockInput } from '../availability/interface';

const SUBMIT =
  'action:src/app/(main)/sessions/[id]/schedule/availability/actions.ts#saveAvailabilityTimeBlocksAction';
const CONFIRM =
  'action:src/app/(main)/sessions/[id]/schedule/confirm/actions.ts#confirmScheduleTimeBlocksAction';
const CONFIRM_RPC = 'rpc:replace_confirmed_schedule_time_blocks';

const NAME = '卓';
const INSUFFICIENT_PRIVILEGE = '42501';
const CHECK_VIOLATION = '23514';
const WRONG_PHASE = '22023';
const SAVED_ELSEWHERE = 'PT409';

const LOGIN_REQUIRED = {
  message: 'ログインが必要です',
  reason: 'unauthenticated',
};

/** 日本時間の1日の中の1枠を、画面が送る形にする。 */
const block = (
  date: string,
  from: string,
  to: string,
): AvailabilityTimeBlockInput => ({
  startAt: jstToUtc(date, from),
  endAt: jstToUtc(date, to),
});

const SAVED = block('2099-01-10', '20:00', '23:00');
const CHANGED = block('2099-01-11', '13:00', '17:00');

/** SAVED の時間帯を提出済みの利用者。 */
const submitted = (user: Exclude<Actor, 'anonymous'>) => ({
  user,
  start_at: SAVED.startAt,
  end_at: SAVED.endAt,
});

/** 日程が 2099-01-10 の SAVED に確定したセッションの列。 */
const CONFIRMED_SCHEDULE = confirmedOn('2099-01-10', '20:00', '23:00');

/** 時刻の書き方の違いを除いて比べるための、開始と終了の組。 */
const rangesOf = (rows: readonly { start_at: string; end_at: string }[]) =>
  rows.map(({ start_at, end_at }) => ({
    startAt: new Date(start_at).toISOString(),
    endAt: new Date(end_at).toISOString(),
  }));

/** 画面を開いたときに読む、最後の保存日時。 */
const openedWith = (rows: readonly { updated_at: string }[]) =>
  findLastSavedAt(rows.map(({ updated_at }) => ({ updatedAt: updated_at })));

const CONFLICT = {
  success: false,
  error: {
    message:
      'ほかの画面で先に保存されています。ページを開き直して、最新の内容を確かめてください',
  },
};

/** セッションの行・参加者に、提出されたスケジュールと確定した日程を足して、作成者の JWT で読み直す。 */
const scheduleReader = (
  fixture: ScenarioSearchIntegrationFixture,
  name: string,
) => {
  const session = sessionReader(fixture, name);
  const { client } = fixture.actors['creator-only'];
  const read = async () => {
    const [detail, availability, schedule] = await Promise.all([
      session.read(),
      client
        .from('session_availability_time_blocks')
        .select('*')
        .eq('session_id', session.sessionId)
        .order('user_id')
        .order('start_at'),
      client
        .from('game_schedule_time_blocks')
        .select('*')
        .eq('session_id', session.sessionId)
        .order('block_order'),
    ]);
    if (isNil(availability.data) || isNil(schedule.data))
      throw new Error('作成者によるスケジュールの読み直しに失敗しました。');
    return {
      ...detail,
      availability: availability.data,
      schedule: schedule.data,
    };
  };
  return { ...session, read };
};

/** 画面を通さずに、スケジュールの全置換を DB に頼む。 */
const submitByRpc = (
  { actors }: ScenarioSearchIntegrationFixture,
  operator: Actor,
  sessionId: string,
  userId: string,
  timeBlocks: readonly AvailabilityTimeBlockInput[],
  lastSavedAt?: string | null,
) =>
  actors[operator].client.rpc('replace_availability_time_blocks', {
    p_session_id: sessionId,
    p_user_id: userId,
    p_time_blocks: timeBlocks.map((timeBlock) => ({
      availabilityTimeBlockId: ulid(),
      ...timeBlock,
    })),
    // 省くと、先に保存されていないかを確かめない
    ...(lastSavedAt === undefined
      ? {}
      : { p_last_saved_at: toLastSavedAtArgument(lastSavedAt) }),
  });

/** 提出されたスケジュールの表に直接書き込もうとして、3つとも権限で拒否されることを確かめる。 */
const expectAvailabilityWritesDenied = async (
  { actors }: ScenarioSearchIntegrationFixture,
  operator: Actor,
  sessionId: string,
  userId: string,
) => {
  const table = () =>
    actors[operator].client.from('session_availability_time_blocks');
  const changed = { start_at: CHANGED.startAt, end_at: CHANGED.endAt };
  const results = await Promise.all([
    table().insert({
      ...changed,
      availability_time_block_id: ulid(),
      session_id: sessionId,
      user_id: userId,
    }),
    table().update(changed).eq('session_id', sessionId).eq('user_id', userId),
    table().delete().eq('session_id', sessionId).eq('user_id', userId),
  ]);
  expect(results.map(({ error }) => error?.code)).toEqual([
    INSUFFICIENT_PRIVILEGE,
    INSUFFICIENT_PRIVILEGE,
    INSUFFICIENT_PRIVILEGE,
  ]);
};

/** 確定した日程の表と、セッションの開催日時に直接書き込もうとして、すべて権限で拒否されることを確かめる。 */
const expectScheduleWritesDenied = async (
  { actors }: ScenarioSearchIntegrationFixture,
  operator: Actor,
  sessionId: string,
) => {
  const { client, identity } = actors[operator];
  const table = () => client.from('game_schedule_time_blocks');
  const changed = { start_at: CHANGED.startAt, end_at: CHANGED.endAt };
  const sessionColumns = [
    { schedule_date: CHANGED.startAt },
    { schedule_phase: 'ADJUSTING' },
    { schedule_confirmed_at: CHANGED.startAt },
  ] as const;
  const results = await Promise.all([
    table().insert({
      ...changed,
      game_schedule_time_block_id: ulid(),
      session_id: sessionId,
      block_order: 2,
      created_by: identity.kind === 'anonymous' ? ulid() : identity.appUserId,
    }),
    table().update(changed).eq('session_id', sessionId),
    table().delete().eq('session_id', sessionId),
    ...sessionColumns.map((columns) =>
      client
        .from('game_sessions')
        .update(columns)
        .eq('game_session_id', sessionId),
    ),
  ]);
  for (const { error } of results)
    expect(error?.code).toBe(INSUFFICIENT_PRIVILEGE);
};

describe.sequential('スケジュールの提出の規則', () => {
  for (const variant of ['creator-only', 'confirmed-player'] as const)
    test(
      `保存すると、自分のスケジュールだけが送った時間帯に置き換わる（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-schedule-submit',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withSessions(
          context,
          variant,
          [
            {
              session_name: NAME,
              participants: [KEEPER, PLAYER],
              availability: [
                submitted('creator-only'),
                submitted('keeper-only'),
                submitted('confirmed-player'),
              ],
            },
          ],
          async (fixture, evidence) => {
            const { sessionId, read, as } = scheduleReader(fixture, NAME);
            const userId = fixture.actors[variant].identity.appUserId;
            const initial = await read();
            const others = initial.availability.filter(
              ({ user_id }) => user_id !== userId,
            );
            expect(others).toHaveLength(2);

            for (const timeBlocks of [[SAVED, CHANGED], [CHANGED], []]) {
              const lastSavedAt = openedWith(
                (await read()).availability.filter(
                  ({ user_id }) => user_id === userId,
                ),
              );
              vi.mocked(revalidatePath).mockClear();
              expect(
                await as(variant, () =>
                  saveAvailabilityTimeBlocksAction(sessionId, {
                    timeBlocks,
                    lastSavedAt,
                  }),
                ),
              ).toMatchObject({ success: true });
              const saved = await read();
              expect(
                rangesOf(
                  saved.availability.filter(
                    ({ user_id }) => user_id === userId,
                  ),
                ),
              ).toEqual(timeBlocks);
              expect(
                saved.availability.filter(({ user_id }) => user_id !== userId),
              ).toEqual(others);
              expect(saved.session).toEqual(initial.session);
              expect(vi.mocked(revalidatePath).mock.calls).toEqual([
                ...sessionRevalidationCalls(sessionId),
                [`/sessions/${sessionId}/schedule/availability`],
                [`/sessions/${sessionId}/schedule/confirm`],
              ]);
              // 応答が届かずに送り直したときは、済んだことを成功として返し、何も変えない
              expect(
                await as(variant, () =>
                  saveAvailabilityTimeBlocksAction(
                    sessionId,
                    { timeBlocks, lastSavedAt },
                    true,
                  ),
                ),
              ).toMatchObject({ success: true });
              expect(
                rangesOf(
                  (await read()).availability.filter(
                    ({ user_id }) => user_id === userId,
                  ),
                ),
              ).toEqual(timeBlocks);
            }
            completeIntegrationCheck(evidence, SUBMIT, 'persist');
            completeIntegrationCheck(evidence, SUBMIT, 'authorization');
          },
        );
      },
    );

  test(
    'ログインしていない呼び出しでは、スケジュールを提出できない',
    {
      meta: {
        ledger: {
          caseId: 'session-schedule-submit-guest',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'anonymous',
        [
          {
            session_name: NAME,
            participants: [PLAYER],
            availability: [submitted('confirmed-player')],
          },
        ],
        async (fixture, evidence) => {
          const { sessionId, read, as } = scheduleReader(fixture, NAME);
          const initial = await read();
          expect(
            await as('anonymous', () =>
              saveAvailabilityTimeBlocksAction(sessionId, {
                timeBlocks: [CHANGED],
                lastSavedAt: openedWith(initial.availability),
              }),
            ),
          ).toEqual({ success: false, error: LOGIN_REQUIRED });
          expect(await read()).toEqual(initial);
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(evidence, SUBMIT, 'authorization');
        },
      );
    },
  );

  test(
    '確定した参加者でも主催者でもない利用者は、スケジュールを提出できない',
    {
      meta: {
        ledger: {
          caseId: 'session-schedule-submit-non-member',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const statuses = ['PENDING', 'WITHDRAWN'] as const;
      await withSessions(
        context,
        'outsider',
        [
          { session_name: NAME, participants: [PLAYER] },
          ...statuses.map((status) => ({
            session_name: status,
            participants: [participant('outsider', 'PLAYER', status)],
          })),
        ],
        async (fixture, evidence) => {
          const userId = fixture.actors.outsider.identity.appUserId;
          for (const name of [NAME, ...statuses]) {
            const { sessionId, read, as } = scheduleReader(fixture, name);
            const initial = await read();
            expect(initial.availability).toEqual([]);
            expect(
              await as('outsider', () =>
                saveAvailabilityTimeBlocksAction(sessionId, {
                  timeBlocks: [CHANGED],
                  lastSavedAt: openedWith(initial.availability),
                }),
              ),
            ).toEqual({
              success: false,
              error: { message: '承認済み参加者または主催者のみ提出可能です' },
            });
            const direct = await submitByRpc(
              fixture,
              'outsider',
              sessionId,
              userId,
              [CHANGED],
            );
            expect(direct.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
            expect(await read()).toEqual(initial);
          }
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(evidence, SUBMIT, 'authorization');
        },
      );
    },
  );

  for (const variant of ['creator-only', 'confirmed-player'] as const)
    test(
      `ほかの利用者のスケジュールは、DB を直接呼んでも変えられない（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-schedule-submit-others-denied',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withSessions(
          context,
          variant,
          [
            {
              session_name: NAME,
              participants: [KEEPER, PLAYER],
              availability: [submitted('keeper-only')],
            },
          ],
          async (fixture, evidence) => {
            const { sessionId, read } = scheduleReader(fixture, NAME);
            const otherId = fixture.actors['keeper-only'].identity.appUserId;
            const initial = await read();
            for (const timeBlocks of [[], [CHANGED]]) {
              const { error } = await submitByRpc(
                fixture,
                variant,
                sessionId,
                otherId,
                timeBlocks,
              );
              expect(error?.code).toBe(INSUFFICIENT_PRIVILEGE);
            }
            await expectAvailabilityWritesDenied(
              fixture,
              variant,
              sessionId,
              otherId,
            );
            expect(await read()).toEqual(initial);
            completeIntegrationCheck(evidence, SUBMIT, 'authorization');
          },
        );
      },
    );

  test(
    '日程が確定済みか、募集中・準備中でないセッションには、DB を直接呼んでもスケジュールを提出できない',
    {
      meta: {
        ledger: {
          caseId: 'session-schedule-submit-phase',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const states = [
        { name: '募集中・確定', phase: 'RECRUITING', confirmed: true },
        { name: '準備中・確定', phase: 'PREPARATION', confirmed: true },
        { name: '進行中', phase: 'IN_PROGRESS', confirmed: false },
        { name: '完了', phase: 'COMPLETED', confirmed: false },
        { name: '中止', phase: 'CANCELLED', confirmed: false },
      ] as const;
      await withSessions(
        context,
        'confirmed-player',
        states.map(({ name, phase, confirmed }) => ({
          session_name: name,
          session_phase: phase,
          participants: [PLAYER],
          availability: [submitted('confirmed-player')],
          ...(confirmed ? CONFIRMED_SCHEDULE : {}),
        })),
        async (fixture, evidence) => {
          const userId = fixture.actors['confirmed-player'].identity.appUserId;
          for (const { name } of states) {
            const { sessionId, read, as } = scheduleReader(fixture, name);
            const initial = await read();
            expect(initial.availability).toHaveLength(1);
            expect(
              await as('confirmed-player', () =>
                saveAvailabilityTimeBlocksAction(sessionId, {
                  timeBlocks: [CHANGED],
                  lastSavedAt: openedWith(initial.availability),
                }),
              ),
            ).toEqual({
              success: false,
              error: {
                message: '現在のフェーズではスケジュールを提出できません',
              },
            });
            const { error } = await submitByRpc(
              fixture,
              'confirmed-player',
              sessionId,
              userId,
              [CHANGED],
            );
            expect(error?.code).toBe(WRONG_PHASE);
            await expectAvailabilityWritesDenied(
              fixture,
              'confirmed-player',
              sessionId,
              userId,
            );
            expect(await read()).toEqual(initial);
          }
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(evidence, SUBMIT, 'authorization');
        },
      );
    },
  );

  for (const variant of ['anonymous', 'outsider'] as const)
    test(
      `提出されたスケジュールは、参加が確定していない人には返らない（${variant}）`,
      {
        meta: {
          ledger: {
            caseId:
              variant === 'anonymous'
                ? 'session-schedule-read-guest'
                : 'session-schedule-read-non-member',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        const statuses = ['PENDING', 'WITHDRAWN'] as const;
        await withSessions(
          context,
          variant,
          [
            {
              session_name: NAME,
              participants: [PLAYER],
              availability: [submitted('confirmed-player')],
            },
            ...statuses.map((status) => ({
              session_name: status,
              participants: [PLAYER, participant('outsider', 'PLAYER', status)],
              availability: [submitted('confirmed-player')],
            })),
          ],
          async (fixture, evidence) => {
            for (const name of [NAME, ...statuses]) {
              const { sessionId } = scheduleReader(fixture, name);
              const readAs = (actor: Actor) =>
                fixture.actors[actor].client
                  .from('session_availability_time_blocks')
                  .select('user_id')
                  .eq('session_id', sessionId);
              expect(await readAs(variant)).toMatchObject({
                error: null,
                data: [],
              });
              // 行はあり、主催者と確定した参加者には返る。
              for (const member of [
                'creator-only',
                'confirmed-player',
              ] as const)
                expect((await readAs(member)).data).toHaveLength(1);
            }
            completeIntegrationCheck(evidence, SUBMIT, 'authorization');
          },
        );
      },
    );

  test(
    '確定した参加者が辞退しても、提出したスケジュールは残る',
    {
      meta: {
        ledger: {
          caseId: 'session-schedule-withdrawn-kept',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'confirmed-player',
        [
          {
            session_name: NAME,
            participants: [KEEPER, PLAYER],
            availability: [
              submitted('keeper-only'),
              submitted('confirmed-player'),
            ],
          },
        ],
        async (fixture, evidence) => {
          const { sessionId, read, as } = scheduleReader(fixture, NAME);
          const { availability } = await read();
          expect(availability).toHaveLength(2);
          expect(
            await as('confirmed-player', () =>
              withdrawFromSessionAction(sessionId, {
                reason: '都合が悪くなったため',
              }),
            ),
          ).toMatchObject({ success: true });
          const saved = await read();
          expect(saved.participants).toContainEqual(
            expect.objectContaining({
              user_id: fixture.actors['confirmed-player'].identity.appUserId,
              participant_status: 'WITHDRAWN',
            }),
          );
          expect(saved.availability).toEqual(availability);
          completeIntegrationCheck(
            evidence,
            PARTICIPATION_ACTIONS.withdraw,
            'persist',
          );
        },
      );
    },
  );

  test(
    'セッションか利用者を削除すると、そのスケジュールだけがすべて消える',
    {
      meta: {
        ledger: {
          caseId: 'session-schedule-deleted-with-owner',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const DELETED = '削除する卓';
      await withSessions(
        context,
        'confirmed-player',
        [DELETED, NAME].map((session_name) => ({
          session_name,
          // 参加の記録がある利用者は削除できないので、参加の行を持たない人の時間帯で確かめる。
          participants: [PLAYER],
          availability: [submitted('outsider'), submitted('confirmed-player')],
        })),
        async (fixture, evidence) => {
          const admin = createIntegrationAdminClient();
          const deletedId = sessionReader(fixture, DELETED).sessionId;
          const { sessionId } = sessionReader(fixture, NAME);
          const userId = fixture.actors.outsider.identity.appUserId;
          const remaining = async () => {
            const { data } = await admin
              .from('session_availability_time_blocks')
              .select('*')
              .in('session_id', [deletedId, sessionId])
              .order('availability_time_block_id');
            if (isNil(data))
              throw new Error('スケジュールの読み直しに失敗しました。');
            return data;
          };
          const initial = await remaining();
          expect(initial).toHaveLength(4);

          const session = await admin
            .from('game_sessions')
            .delete()
            .eq('game_session_id', deletedId);
          expect(session.error).toBeNull();
          const withoutSession = initial.filter(
            ({ session_id }) => session_id !== deletedId,
          );
          expect(await remaining()).toEqual(withoutSession);

          const user = await admin.from('users').delete().eq('user_id', userId);
          expect(user.error).toBeNull();
          const withoutUser = withoutSession.filter(
            ({ user_id }) => user_id !== userId,
          );
          expect(withoutUser).toHaveLength(1);
          expect(await remaining()).toEqual(withoutUser);
          completeIntegrationCheck(evidence, SUBMIT, 'persist');
        },
      );
    },
  );
});

describe.sequential('日程の確定の規則', () => {
  for (const variant of ['anonymous', 'outsider', 'confirmed-player'] as const)
    test(
      `主催者でなければ、DB を直接呼んでも日程を変えられない（${variant}）`,
      {
        meta: {
          ledger: {
            caseId:
              variant === 'anonymous'
                ? 'session-schedule-confirm-guest'
                : 'session-schedule-confirm-non-manager',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withSessions(
          context,
          variant,
          [
            {
              session_name: NAME,
              session_phase: 'PREPARATION',
              participants: [KEEPER, PLAYER],
              ...CONFIRMED_SCHEDULE,
            },
          ],
          async (fixture, evidence) => {
            const { sessionId, read, as } = scheduleReader(fixture, NAME);
            const { client, identity } = fixture.actors[variant];
            const initial = await read();
            expect(initial.schedule).toHaveLength(1);
            expect(
              await as(variant, () =>
                confirmScheduleTimeBlocksAction(sessionId, {
                  timeBlocks: [CHANGED],
                  lastSavedAt: openedWith(initial.schedule),
                }),
              ),
            ).toEqual({
              success: false,
              error:
                variant === 'anonymous'
                  ? LOGIN_REQUIRED
                  : { message: 'この操作を行う権限がありません' },
            });
            // 本人の ID でも、主催者の ID を名乗っても、日程は変えられない。
            const isAnonymous = identity.kind === 'anonymous';
            for (const [claimed, reason] of [
              [
                isAnonymous ? ulid() : identity.appUserId,
                'Not authorized to modify this session schedule',
              ],
              [
                fixture.actors['creator-only'].identity.appUserId,
                'User ID mismatch',
              ],
            ] as const) {
              const { error } = await client.rpc(
                'replace_confirmed_schedule_time_blocks',
                scheduleRpcArguments(sessionId, claimed, [CHANGED]),
              );
              expect(error?.code).toBe(INSUFFICIENT_PRIVILEGE);
              if (!isAnonymous) expect(error?.message).toBe(reason);
            }
            await expectScheduleWritesDenied(fixture, variant, sessionId);
            expect(await read()).toEqual(initial);
            expect(revalidatePath).not.toHaveBeenCalled();
            completeIntegrationCheck(evidence, CONFIRM, 'authorization');
            completeIntegrationCheck(evidence, CONFIRM_RPC, 'authorization');
          },
        );
      },
    );

  for (const variant of ['creator-only', 'keeper-only'] as const)
    test(
      `準備中でないセッションの日程は、主催者が DB を直接呼んでも変えられない（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-schedule-confirm-phase',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        const phases = [
          'RECRUITING',
          'IN_PROGRESS',
          'COMPLETED',
          'CANCELLED',
        ] as const;
        await withSessions(
          context,
          variant,
          phases.map((session_phase) => ({
            session_name: session_phase,
            session_phase,
            participants: [KEEPER, PLAYER],
            ...CONFIRMED_SCHEDULE,
          })),
          async (fixture, evidence) => {
            const { client, identity } = fixture.actors[variant];
            for (const phase of phases) {
              const { sessionId, read, as } = scheduleReader(fixture, phase);
              const initial = await read();
              expect(
                await as(variant, () =>
                  confirmScheduleTimeBlocksAction(sessionId, {
                    timeBlocks: [CHANGED],
                    lastSavedAt: openedWith(initial.schedule),
                  }),
                ),
              ).toEqual({
                success: false,
                error: { message: '準備中フェーズでのみ日程を確定できます' },
              });
              const { error } = await client.rpc(
                'replace_confirmed_schedule_time_blocks',
                scheduleRpcArguments(sessionId, identity.appUserId, [CHANGED]),
              );
              expect(error?.code).toBe(WRONG_PHASE);
              await expectScheduleWritesDenied(fixture, variant, sessionId);
              expect(await read()).toEqual(initial);
            }
            expect(revalidatePath).not.toHaveBeenCalled();
            completeIntegrationCheck(evidence, CONFIRM, 'authorization');
            completeIntegrationCheck(evidence, CONFIRM_RPC, 'authorization');
          },
        );
      },
    );

  test(
    '確定すると、開催日時は最も早い開始になり、確定日時が記録される',
    {
      meta: {
        ledger: {
          caseId: 'session-schedule-confirm-date',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'creator-only',
        [
          {
            session_name: NAME,
            session_phase: 'PREPARATION',
            participants: [KEEPER, PLAYER],
          },
        ],
        async (fixture, evidence) => {
          const { sessionId, read, as } = scheduleReader(fixture, NAME);
          const initial = await read();
          expect(initial.session).toMatchObject({
            schedule_phase: 'ADJUSTING',
            schedule_date: null,
            schedule_confirmed_at: null,
          });
          const earliest = block('2099-01-09', '09:00', '12:00');
          const startedAt = Date.now();
          expect(
            await as('creator-only', () =>
              confirmScheduleTimeBlocksAction(sessionId, {
                timeBlocks: [CHANGED, earliest, SAVED],
                lastSavedAt: openedWith(initial.schedule),
              }),
            ),
          ).toMatchObject({ success: true });
          const { session, schedule } = await read();
          if (
            isNil(session.schedule_date) ||
            isNil(session.schedule_confirmed_at)
          )
            throw new Error('開催日時か確定日時が記録されていません。');
          expect(new Date(session.schedule_date).toISOString()).toBe(
            earliest.startAt,
          );
          expect(session.schedule_phase).toBe('CONFIRMED');
          // DB とテストの時計のずれを1分まで許す。
          expect(
            Math.abs(Date.parse(session.schedule_confirmed_at) - startedAt),
          ).toBeLessThan(60_000);
          expect(rangesOf(schedule)).toEqual([CHANGED, earliest, SAVED]);
          completeIntegrationCheck(evidence, CONFIRM, 'persist');
        },
      );
    },
  );
});

describe.sequential('時間帯の形と置き換えの不変条件', () => {
  test(
    '30分単位でない時間帯と、終了が開始より後でない時間帯は、どの経路でも作れず、元の時間帯がすべて残る',
    {
      meta: {
        ledger: {
          caseId: 'session-schedule-grid-atomic',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const PREPARING = '日程が確定した卓';
      const { startAt, endAt } = CHANGED;
      const invalid = [
        { startAt, endAt: jstToUtc('2099-01-11', '17:15') },
        { startAt: jstToUtc('2099-01-11', '13:15'), endAt },
        { startAt, endAt: startAt },
        { startAt: endAt, endAt: startAt },
      ];
      await withSessions(
        context,
        'creator-only',
        [
          {
            session_name: NAME,
            participants: [KEEPER, PLAYER],
            availability: [submitted('creator-only')],
          },
          {
            session_name: PREPARING,
            session_phase: 'PREPARATION',
            participants: [KEEPER, PLAYER],
            ...CONFIRMED_SCHEDULE,
          },
        ],
        async (fixture, evidence) => {
          const { client, identity } = fixture.actors['creator-only'];
          const adjusting = scheduleReader(fixture, NAME);
          const preparing = scheduleReader(fixture, PREPARING);
          const admin = createIntegrationAdminClient();
          const initial = {
            adjusting: await adjusting.read(),
            preparing: await preparing.read(),
          };
          for (const broken of invalid) {
            expect(
              await adjusting.as('creator-only', () =>
                saveAvailabilityTimeBlocksAction(adjusting.sessionId, {
                  timeBlocks: [SAVED, broken],
                  lastSavedAt: openedWith(initial.adjusting.availability),
                }),
              ),
            ).toMatchObject({ success: false });
            expect(
              await preparing.as('creator-only', () =>
                confirmScheduleTimeBlocksAction(preparing.sessionId, {
                  timeBlocks: [SAVED, broken],
                  lastSavedAt: openedWith(initial.preparing.schedule),
                }),
              ),
            ).toMatchObject({ success: false });

            // 正しい時間帯に混ぜて DB を直接呼ぶと、2つ目で失敗し、1つ目も残らない。
            const submitResult = await submitByRpc(
              fixture,
              'creator-only',
              adjusting.sessionId,
              identity.appUserId,
              [block('2099-01-12', '13:00', '17:00'), broken],
            );
            expect(submitResult.error?.code).toBe(CHECK_VIOLATION);
            const confirmResult = await client.rpc(
              'replace_confirmed_schedule_time_blocks',
              scheduleRpcArguments(preparing.sessionId, identity.appUserId, [
                block('2099-01-12', '13:00', '17:00'),
                broken,
              ]),
            );
            expect(confirmResult.error?.code).toBe(CHECK_VIOLATION);

            // 権限をすべて持つ書き込みでも、表の制約で止まる。
            const range = { start_at: broken.startAt, end_at: broken.endAt };
            const [availability, schedule] = await Promise.all([
              admin.from('session_availability_time_blocks').insert({
                ...range,
                availability_time_block_id: ulid(),
                session_id: adjusting.sessionId,
                user_id: identity.appUserId,
              }),
              admin.from('game_schedule_time_blocks').insert({
                ...range,
                game_schedule_time_block_id: ulid(),
                session_id: preparing.sessionId,
                block_order: 2,
                created_by: identity.appUserId,
              }),
            ]);
            expect(availability.error?.code).toBe(CHECK_VIOLATION);
            expect(schedule.error?.code).toBe(CHECK_VIOLATION);

            expect(await adjusting.read()).toEqual(initial.adjusting);
            expect(await preparing.read()).toEqual(initial.preparing);
          }
          completeIntegrationCheck(evidence, SUBMIT, 'validation');
          completeIntegrationCheck(evidence, CONFIRM, 'validation');
          completeIntegrationCheck(evidence, CONFIRM_RPC, 'atomicity');
        },
      );
    },
  );
});

describe.sequential('ほかの画面で先に保存されていたとき', () => {
  test(
    '提出画面を開いたあとに別の画面で保存されていたら、後の保存は記録されず、先に保存したスケジュールが残る',
    {
      meta: {
        ledger: {
          caseId: 'session-schedule-submit-conflict',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const EMPTY = 'まだ提出していない卓';
      await withSessions(
        context,
        'confirmed-player',
        [
          {
            session_name: NAME,
            participants: [KEEPER, PLAYER],
            availability: [submitted('confirmed-player')],
          },
          { session_name: EMPTY, participants: [KEEPER, PLAYER] },
        ],
        async (fixture, evidence) => {
          const userId = fixture.actors['confirmed-player'].identity.appUserId;
          const LATER = block('2099-01-12', '13:00', '17:00');
          for (const name of [NAME, EMPTY]) {
            const { sessionId, read, as } = scheduleReader(fixture, name);
            const save = (
              timeBlocks: AvailabilityTimeBlockInput[],
              lastSavedAt: string | null,
            ) =>
              saveAvailabilityTimeBlocksAction(sessionId, {
                timeBlocks,
                lastSavedAt,
              });
            const opened = openedWith((await read()).availability);

            expect(
              await as('confirmed-player', () => save([CHANGED], opened)),
            ).toMatchObject({ success: true });
            const first = await read();
            // 空にする保存も、先の保存を消さない。
            for (const timeBlocks of [[LATER], []]) {
              vi.mocked(revalidatePath).mockClear();
              expect(
                await as('confirmed-player', () => save(timeBlocks, opened)),
              ).toEqual(CONFLICT);
              expect(await read()).toEqual(first);
              expect(revalidatePath).not.toHaveBeenCalled();
            }

            // 同じ内容を開いた保存がいくつ重なっても、通るのは1つだけ。
            const reopened = openedWith(first.availability);
            const days = [12, 13, 14, 15, 16, 17, 18, 19].map((day) =>
              block(`2099-01-${day}`, '13:00', '17:00'),
            );
            const results = await Promise.all(
              days.map((day) =>
                submitByRpc(
                  fixture,
                  'confirmed-player',
                  sessionId,
                  userId,
                  [day],
                  reopened,
                ),
              ),
            );
            const winners = days.filter((_, index) =>
              isNil(results[index]?.error),
            );
            expect(winners).toHaveLength(1);
            expect(
              results.flatMap(({ error }) => (isNil(error) ? [] : error.code)),
            ).toEqual(days.slice(1).map(() => SAVED_ELSEWHERE));
            const second = await read();
            expect(rangesOf(second.availability)).toEqual(winners);

            // すべて消したあとも、消す前に開いた画面からは保存できない。
            const beforeClear = openedWith(second.availability);
            expect(
              await as('confirmed-player', () => save([], beforeClear)),
            ).toMatchObject({ success: true });
            expect(
              await as('confirmed-player', () => save([LATER], beforeClear)),
            ).toEqual(CONFLICT);
            expect((await read()).availability).toEqual([]);
          }
          completeIntegrationCheck(evidence, SUBMIT, 'persist');
        },
      );
    },
  );

  test(
    '確定画面を開いたあとに別の主催者が確定していたら、後の確定は保存されず、先に確定した日程が残る',
    {
      meta: {
        ledger: {
          caseId: 'session-schedule-confirm-conflict',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const CONFIRMED = '日程が確定した卓';
      await withSessions(
        context,
        'creator-only',
        [
          {
            session_name: NAME,
            session_phase: 'PREPARATION',
            participants: [KEEPER, PLAYER],
          },
          {
            session_name: CONFIRMED,
            session_phase: 'PREPARATION',
            participants: [KEEPER, PLAYER],
            ...CONFIRMED_SCHEDULE,
          },
        ],
        async (fixture, evidence) => {
          const LATER = block('2099-01-12', '13:00', '17:00');
          for (const name of [NAME, CONFIRMED]) {
            const { sessionId, read, as } = scheduleReader(fixture, name);
            const confirm = (
              timeBlock: AvailabilityTimeBlockInput,
              lastSavedAt: string | null,
            ) =>
              confirmScheduleTimeBlocksAction(sessionId, {
                timeBlocks: [timeBlock],
                lastSavedAt,
              });
            const opened = openedWith((await read()).schedule);

            expect(
              await as('keeper-only', () => confirm(CHANGED, opened)),
            ).toMatchObject({ success: true });
            const first = await read();
            vi.mocked(revalidatePath).mockClear();
            expect(
              await as('creator-only', () => confirm(LATER, opened)),
            ).toEqual(CONFLICT);
            expect(await read()).toEqual(first);
            expect(revalidatePath).not.toHaveBeenCalled();

            // 開き直した2つの確定が重なっても、通るのは1つだけ。
            const reopened = openedWith(first.schedule);
            const results = await as('creator-only', () =>
              Promise.all([confirm(SAVED, reopened), confirm(LATER, reopened)]),
            );
            expect(results.filter(({ success }) => success)).toHaveLength(1);
            expect(results).toContainEqual(CONFLICT);
            const winner = results[0].success ? SAVED : LATER;
            const second = await read();
            expect(rangesOf(second.schedule)).toEqual([winner]);
            expect(Date.parse(second.session.schedule_date ?? '')).toBe(
              Date.parse(winner.startAt),
            );
          }
          completeIntegrationCheck(evidence, CONFIRM, 'persist');
          completeIntegrationCheck(evidence, CONFIRM_RPC, 'atomicity');
        },
      );
    },
  );
});
