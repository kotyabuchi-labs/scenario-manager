import { revalidatePath } from 'next/cache';
import { describe, expect, test, vi } from 'vitest';

import { rescheduleSessionAction } from '../actions';
import { getApplicationSessionSummary } from '../applications/adapter';
import { confirmScheduleTimeBlocksAction } from '../schedule/confirm/actions';
import { SCHEDULE_CONFLICT_MESSAGE } from '../schedule/scheduleConflict';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  runScheduledFunction,
} from '@/__tests__/helpers/integrationFixture';
import {
  DETAIL_ACTIONS,
  noticesOf,
  sessionReader,
} from '@/__tests__/helpers/sessionDetailIntegration';
import { sessionRevalidationCalls } from '@/__tests__/helpers/sessionRevalidation';
import {
  confirmedAt,
  KEEPER,
  PLAYER,
  participant,
  withSessions,
} from '@/__tests__/helpers/sessionsIntegration';

import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type { Actor } from '@/__tests__/helpers/sessionsIntegration';

const RPC = 'rpc:reschedule_session';
const ACTION = DETAIL_ACTIONS.reschedule;
const NAME = '卓';
const MESSAGE = 'GMの都合がつかなくなりました';
const NO_PERMISSION = 'この操作を行う権限がありません';
const INSUFFICIENT_PRIVILEGE = '42501';
const PHASE_DENIED = 'PT409';
const CHECK_VIOLATION = '23514';
const INVALID_KEPT = '22023';
/** confirmedAt の1日あとの枠 */
const TOMORROW = 48;

/** 画面を通さずに、本人の JWT で DB の関数を直接呼ぶ。 */
const callDirectly = (
  { actors }: ScenarioSearchIntegrationFixture,
  actor: Actor,
  sessionId: string,
  { kept = [], message = '' }: { kept?: string[]; message?: string } = {},
) =>
  actors[actor].client.rpc('reschedule_session', {
    p_session_id: sessionId,
    p_kept_time_block_ids: kept,
    p_message: message,
  });

/** セッションの行に、確定した日程と提出済みのスケジュールを添えて読み直す道具を返す。 */
const scheduleReader = (
  fixture: ScenarioSearchIntegrationFixture,
  name: string,
) => {
  const reader = sessionReader(fixture, name);
  const { sessionId } = reader;
  const client = createIntegrationAdminClient();
  return {
    ...reader,
    read: async () => {
      const [detail, dates, submissions] = await Promise.all([
        reader.read(),
        client
          .from('game_schedule_time_blocks')
          .select('*')
          .eq('session_id', sessionId)
          .order('start_at')
          .throwOnError(),
        client
          .from('session_availability_time_blocks')
          .select('*')
          .eq('session_id', sessionId)
          .order('start_at')
          .throwOnError(),
      ]);
      return { ...detail, dates: dates.data, submissions: submissions.data };
    },
  };
};

/** 過ぎた枠とこれからの枠を1つずつ、参加者が出したスケジュールにする。 */
const SUBMISSIONS = confirmedAt(-1, TOMORROW).scheduleBlocks.map((range) => ({
  user: 'confirmed-player' as const,
  ...range,
}));

describe.sequential('日程の再調整の規則', () => {
  for (const variant of ['creator-only', 'keeper-only'] as const)
    test(
      `主催者が再調整を始めると、残した日程だけを除いて日程が消え、調整中に戻り、ほかの確定した参加者に1件ずつ通知ができる（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-reschedule-start',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        const members = [
          KEEPER,
          participant('creator-only'),
          participant('confirmed-player', 'SPECTATOR'),
          participant('outsider', 'PLAYER', 'PENDING'),
        ];
        const others = [
          variant === 'creator-only' ? 'keeper-only' : 'creator-only',
          'confirmed-player',
        ] as const;
        await withSessions(
          context,
          variant,
          [
            {
              session_name: 'RECRUITING',
              scheduled_at: '2026-12-01T10:00:00Z',
              ...confirmedAt(2, TOMORROW),
              participants: members,
              availability: SUBMISSIONS,
            },
            {
              session_name: 'PREPARATION',
              session_phase: 'PREPARATION',
              ...confirmedAt(2),
              participants: members,
            },
            {
              // 1日目だけを遊び、2日目が流れた
              session_name: 'IN_PROGRESS',
              session_phase: 'IN_PROGRESS',
              ...confirmedAt(-TOMORROW, -1, TOMORROW),
              participants: members,
              availability: SUBMISSIONS,
            },
          ],
          async (fixture, evidence) => {
            for (const { name, keptCount, message, saved, phase } of [
              // 前後の空白はメッセージに含めない
              {
                name: 'RECRUITING',
                keptCount: 0,
                message: ` ${MESSAGE}\n`,
                saved: MESSAGE,
                phase: 'RECRUITING',
              },
              {
                name: 'PREPARATION',
                keptCount: 0,
                message: ' ',
                saved: null,
                phase: 'PREPARATION',
              },
              {
                name: 'IN_PROGRESS',
                keptCount: 1,
                message: '',
                saved: null,
                phase: 'PREPARATION',
              },
            ]) {
              const { sessionId, read, as } = scheduleReader(fixture, name);
              const initial = await read();
              const kept = initial.dates.slice(0, keptCount);
              vi.mocked(revalidatePath).mockClear();
              expect(
                await as(variant, () =>
                  rescheduleSessionAction(sessionId, {
                    keptTimeBlockIds: kept.map(
                      (block) => block.game_schedule_time_block_id,
                    ),
                    message,
                  }),
                ),
                name,
              ).toEqual({ success: true, data: undefined });
              expect(vi.mocked(revalidatePath).mock.calls).toEqual(
                sessionRevalidationCalls(sessionId),
              );

              const reopened = await read();
              expect(reopened, name).toEqual({
                ...initial,
                session: {
                  ...initial.session,
                  session_phase: phase,
                  schedule_phase: 'ADJUSTING',
                  schedule_date: null,
                  scheduled_at: null,
                  schedule_confirmed_at: null,
                  rescheduled_at: expect.any(String),
                  updated_at: expect.any(String),
                },
                dates: kept.map((block) => ({
                  ...block,
                  updated_at: expect.any(String),
                })),
              });

              // 応答が届かずに送り直したときは、済んだことを成功として返し、何も変えない
              expect(
                await as(variant, () =>
                  rescheduleSessionAction(
                    sessionId,
                    {
                      keptTimeBlockIds: kept.map(
                        (block) => block.game_schedule_time_block_id,
                      ),
                      message,
                    },
                    true,
                  ),
                ),
                name,
              ).toEqual({ success: true, data: undefined });
              expect(await read(), name).toEqual(reopened);

              for (const actor of others)
                expect(await noticesOf(fixture, name, actor), actor).toEqual([
                  expect.objectContaining({
                    type: 'SCHEDULE_REQUESTED_ON_RESCHEDULE',
                    is_read: false,
                    organizer_message: saved,
                  }),
                ]);
              for (const actor of [variant, 'outsider'] as const)
                expect(await noticesOf(fixture, name, actor), actor).toEqual(
                  [],
                );
            }
            for (const target of [ACTION, RPC])
              for (const aspect of ['persist', 'authorization'] as const)
                completeIntegrationCheck(evidence, target, aspect);
          },
        );
      },
    );

  test(
    '再調整中は、残した日程の開始時刻が過ぎていても、確定し直すまで進行中にならない',
    {
      meta: {
        ledger: {
          caseId: 'session-reschedule-no-auto-start',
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
            session_phase: 'IN_PROGRESS',
            ...confirmedAt(-1, TOMORROW),
            participants: [KEEPER, PLAYER],
          },
        ],
        async (fixture, evidence) => {
          const { sessionId, read, as } = scheduleReader(fixture, NAME);
          const [played] = (await read()).dates;
          if (!played) throw new Error('確定した日程がありません。');
          expect(
            await as('creator-only', () =>
              rescheduleSessionAction(sessionId, {
                keptTimeBlockIds: [played.game_schedule_time_block_id],
                message: '',
              }),
            ),
          ).toMatchObject({ success: true });
          const reopened = await read();
          expect(reopened.dates).toHaveLength(1);
          // 残した日程を、参加申請の画面で次の開催日として出さない
          expect(
            await as('creator-only', () =>
              getApplicationSessionSummary(sessionId),
            ),
          ).toMatchObject({
            success: true,
            data: { scheduleDate: null, scheduleTimeBlocks: [] },
          });

          await runScheduledFunction('start_due_sessions');
          expect(await read()).toEqual(reopened);

          expect(
            await as('creator-only', () =>
              confirmScheduleTimeBlocksAction(sessionId, {
                timeBlocks: reopened.dates.map(({ start_at, end_at }) => ({
                  startAt: start_at,
                  endAt: end_at,
                })),
                lastSavedAt: reopened.dates[0]?.updated_at ?? null,
              }),
            ),
          ).toMatchObject({ success: true });
          expect((await read()).session).toMatchObject({
            session_phase: 'PREPARATION',
            schedule_phase: 'CONFIRMED',
            // 確定し直したら、再調整中の印も外れる
            rescheduled_at: null,
          });
          await runScheduledFunction('start_due_sessions');
          expect((await read()).session.session_phase).toBe('IN_PROGRESS');
          completeIntegrationCheck(evidence, ACTION, 'persist');
          completeIntegrationCheck(evidence, RPC, 'persist');
        },
      );
    },
  );

  test(
    '再調整の前から開いていた確定画面の保存は、日程を残したかどうかによらず競合として受け付けない',
    {
      meta: {
        ledger: {
          caseId: 'session-reschedule-stale-confirm',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const cases = [
        { session_name: '残さない', keptCount: 0 },
        { session_name: '残す', keptCount: 1 },
      ];
      await withSessions(
        context,
        'creator-only',
        cases.map(({ session_name }) => ({
          session_name,
          session_phase: 'PREPARATION',
          ...confirmedAt(-1, TOMORROW),
          participants: [KEEPER, PLAYER],
        })),
        async (fixture, evidence) => {
          for (const { session_name, keptCount } of cases) {
            const { sessionId, read, as } = scheduleReader(
              fixture,
              session_name,
            );
            const { dates } = await read();
            expect(
              await as('creator-only', () =>
                rescheduleSessionAction(sessionId, {
                  keptTimeBlockIds: dates
                    .slice(0, keptCount)
                    .map((block) => block.game_schedule_time_block_id),
                  message: '',
                }),
              ),
            ).toMatchObject({ success: true });
            const reopened = await read();

            const [, upcoming] = dates;
            if (!upcoming) throw new Error('これからの日程がありません。');
            expect(
              await as('keeper-only', () =>
                confirmScheduleTimeBlocksAction(sessionId, {
                  timeBlocks: [
                    { startAt: upcoming.start_at, endAt: upcoming.end_at },
                  ],
                  lastSavedAt: upcoming.updated_at,
                }),
              ),
              session_name,
            ).toEqual({
              success: false,
              error: { message: SCHEDULE_CONFLICT_MESSAGE },
            });
            expect(await read()).toEqual(reopened);
          }
          completeIntegrationCheck(evidence, ACTION, 'persist');
          completeIntegrationCheck(evidence, RPC, 'persist');
        },
      );
    },
  );

  test(
    '完了・中止のセッションと、日程が確定していないセッションでは再調整を始められず、何も変わらない',
    {
      meta: {
        ledger: {
          caseId: 'session-reschedule-rejected',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const sessions = [
        {
          session_name: '完了',
          session_phase: 'COMPLETED',
          ...confirmedAt(-1),
        },
        {
          session_name: '中止',
          session_phase: 'CANCELLED',
          ...confirmedAt(2),
        },
        { session_name: '日程が未定の募集中', session_phase: 'RECRUITING' },
        { session_name: '日程が未定の準備中', session_phase: 'PREPARATION' },
        { session_name: '日程が未定の進行中', session_phase: 'IN_PROGRESS' },
      ] as const;
      await withSessions(
        context,
        'creator-only',
        sessions.map((session) => ({
          ...session,
          participants: [KEEPER, PLAYER],
        })),
        async (fixture, evidence) => {
          for (const { session_name: name } of sessions) {
            const { sessionId, read, as } = scheduleReader(fixture, name);
            const initial = await read();
            expect(
              await as('creator-only', () =>
                rescheduleSessionAction(sessionId, {
                  keptTimeBlockIds: [],
                  message: '',
                }),
              ),
              name,
            ).toEqual({
              success: false,
              error: { message: '今の状態ではこの操作はできません' },
            });
            expect(
              (await callDirectly(fixture, 'creator-only', sessionId)).error
                ?.code,
              name,
            ).toBe(PHASE_DENIED);
            expect(await read(), name).toEqual(initial);
            expect(await noticesOf(fixture, name, 'confirmed-player')).toEqual(
              [],
            );
          }
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(evidence, ACTION, 'validation');
          completeIntegrationCheck(evidence, RPC, 'validation');
        },
      );
    },
  );

  test(
    '残せるのは、そのセッションの開始時刻を過ぎた日程だけで、ほかの日程が混ざれば何も変わらない',
    {
      meta: {
        ledger: {
          caseId: 'session-reschedule-kept-dates',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'creator-only',
        [NAME, '別の卓'].map((session_name) => ({
          session_name,
          session_phase: 'IN_PROGRESS' as const,
          ...confirmedAt(-1, TOMORROW),
          participants: [KEEPER, PLAYER],
        })),
        async (fixture, evidence) => {
          const { sessionId, read, as } = scheduleReader(fixture, NAME);
          const initial = await read();
          const idsOf = ({ dates }: Awaited<ReturnType<typeof read>>) =>
            dates.map((block) => block.game_schedule_time_block_id);
          const [played = '', upcoming = ''] = idsOf(initial);
          const [othersPlayed = ''] = idsOf(
            await scheduleReader(fixture, '別の卓').read(),
          );
          for (const invalid of [upcoming, othersPlayed]) {
            const kept = [played, invalid];
            expect(
              await as('creator-only', () =>
                rescheduleSessionAction(sessionId, {
                  keptTimeBlockIds: kept,
                  message: '',
                }),
              ),
            ).toEqual({
              success: false,
              error: {
                message:
                  'ほかの画面でセッションが更新されました。ページを再読み込みしてから、もう一度お試しください',
              },
            });
            expect(
              (await callDirectly(fixture, 'creator-only', sessionId, { kept }))
                .error?.code,
            ).toBe(INVALID_KEPT);
          }
          expect(await read()).toEqual(initial);
          expect(await noticesOf(fixture, NAME, 'confirmed-player')).toEqual(
            [],
          );
          completeIntegrationCheck(evidence, ACTION, 'validation');
          completeIntegrationCheck(evidence, RPC, 'validation');
        },
      );
    },
  );

  test(
    '200文字のメッセージは受け付け、201文字は受け付けない。通知を作れなければ日程もフェーズも変わらない',
    {
      meta: {
        ledger: {
          caseId: 'session-reschedule-message',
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
            session_phase: 'IN_PROGRESS',
            ...confirmedAt(-1),
            participants: [KEEPER, PLAYER],
          },
        ],
        async (fixture, evidence) => {
          const { sessionId, read, as } = scheduleReader(fixture, NAME);
          const initial = await read();
          const tooLong = '伝'.repeat(201);
          expect(
            await as('creator-only', () =>
              rescheduleSessionAction(sessionId, {
                keptTimeBlockIds: [],
                message: tooLong,
              }),
            ),
          ).toEqual({
            success: false,
            error: { message: 'メッセージは200文字以内で入力してください' },
          });
          // 画面を通さなくても、通知の行に入らない長さなら、先に消した日程も元に戻る。
          expect(
            (
              await callDirectly(fixture, 'creator-only', sessionId, {
                message: tooLong,
              })
            ).error?.code,
          ).toBe(CHECK_VIOLATION);
          expect(await read()).toEqual(initial);
          expect(await noticesOf(fixture, NAME, 'confirmed-player')).toEqual(
            [],
          );
          expect(revalidatePath).not.toHaveBeenCalled();

          expect(
            await as('creator-only', () =>
              rescheduleSessionAction(sessionId, {
                keptTimeBlockIds: [],
                message: tooLong.slice(1),
              }),
            ),
          ).toMatchObject({ success: true });
          completeIntegrationCheck(evidence, ACTION, 'validation');
          completeIntegrationCheck(evidence, RPC, 'validation');
          completeIntegrationCheck(evidence, RPC, 'atomicity');
        },
      );
    },
  );

  for (const { variant, message } of [
    { variant: 'anonymous', message: 'ログインが必要です' },
    { variant: 'outsider', message: NO_PERMISSION },
    { variant: 'confirmed-player', message: NO_PERMISSION },
  ] as const)
    test(
      `主催者でない人は再調整を始められず、日程は確定のまま残る（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-reschedule-denied',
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
              ...confirmedAt(2),
              participants: [KEEPER, PLAYER],
            },
          ],
          async (fixture, evidence) => {
            const { sessionId, read, as } = scheduleReader(fixture, NAME);
            const initial = await read();
            expect(
              await as(variant, () =>
                rescheduleSessionAction(sessionId, {
                  keptTimeBlockIds: [],
                  message: '',
                }),
              ),
            ).toMatchObject({ success: false, error: { message } });
            expect(
              (await callDirectly(fixture, variant, sessionId)).error?.code,
            ).toBe(INSUFFICIENT_PRIVILEGE);
            expect(await read()).toEqual(initial);
            expect(revalidatePath).not.toHaveBeenCalled();
            completeIntegrationCheck(evidence, ACTION, 'authorization');
            completeIntegrationCheck(evidence, RPC, 'authorization');
            completeIntegrationCheck(evidence, RPC, 'rls');
          },
        );
      },
    );
});
