import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { describe, expect, test, vi } from 'vitest';

import {
  cancelSessionAction,
  completeSessionAction,
  deleteLinkAction,
  updateBasicInfoAction,
  updateCharacterSheetAction,
  updateMemoAction,
  updateSessionPhaseAction,
  upsertLinkAction,
} from '../actions';
import { loadSessionDetailView } from '../viewModel';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import { withScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import {
  basicInfoOf,
  DETAIL_ACTIONS,
  noticesOf,
  sessionReader,
} from '@/__tests__/helpers/sessionDetailIntegration';
import { sessionRevalidationCalls } from '@/__tests__/helpers/sessionRevalidation';
import {
  KEEPER,
  PLAYER,
  participant,
  withSessions,
} from '@/__tests__/helpers/sessionsIntegration';

import type { ActionFailure } from '@/lib/actionFailure';
import type { Result } from '@/types/result';
import type { SessionBasicInfoValues } from '../schema';

const NAME = '卓';
const OTHER_NAME = '別の卓';
const STALE_MESSAGE =
  'ほかの画面でセッションが更新されました。ページを再読み込みしてから、もう一度お試しください';

/** 詳細の画面に渡る値を読む。読めなければテストを落とす。 */
const loadView = async (sessionId: string) => {
  const result = await loadSessionDetailView(sessionId);
  if (!result.success) throw result.error;
  return result.data.session;
};

describe.sequential('セッション詳細の保存', () => {
  for (const variant of ['creator-only', 'keeper-only'] as const)
    test(
      `主催者が保存した基本情報・メモ・リンクが、次に開いた詳細に出る（${variant}）`,
      {
        meta: {
          ledger: { caseId: 'session-detail-save', variant, binding: 'main' },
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
              links: ['変えるリンク', '消すリンク'],
            },
            {
              session_name: OTHER_NAME,
              participants: [KEEPER],
              links: ['別の卓のリンク'],
            },
          ],
          async (fixture, evidence) => {
            const { sessionId, read, as } = sessionReader(fixture, NAME);
            const { journal } = fixture;
            const initial = await read();
            const linkIdOf = (label: string) => {
              const link = initial.links.find((row) => row.label === label);
              if (isNil(link)) throw new Error('リンクを作っていません。');
              return link.link_id;
            };
            /** 成功と、詳細と一覧の再検証を確かめる。 */
            const save = async (
              operation: () => Promise<{ success: boolean }>,
            ) => {
              vi.mocked(revalidatePath).mockClear();
              const result = await as(variant, operation);
              expect(result).toMatchObject({ success: true });
              expect(vi.mocked(revalidatePath).mock.calls).toEqual(
                sessionRevalidationCalls(sessionId),
              );
            };

            const info = {
              sessionName: '変えた名前',
              sessionDescription: '変えた募集文',
              maxParticipantCount: 6,
              isBeginnerFriendly: !initial.session.is_beginner_friendly,
              visibility: 'FOLLOWERS_ONLY',
              scenarioId: null,
            } as const;
            await save(() =>
              updateBasicInfoAction(
                sessionId,
                initial.session.updated_at,
                info,
              ),
            );
            // 応答が届かずに送り直したときは、済んでいれば成功にする
            await save(() =>
              updateBasicInfoAction(
                sessionId,
                initial.session.updated_at,
                info,
                true,
              ),
            );
            await save(() => updateMemoAction(sessionId, '変えたメモ'));
            const edited = {
              linkId: linkIdOf('変えるリンク'),
              linkType: 'DISCORD',
              url: 'https://example.com/edited',
              label: '変えたリンク',
            } as const;
            await save(() => upsertLinkAction(sessionId, edited, null));
            await save(() =>
              deleteLinkAction(linkIdOf('消すリンク'), sessionId),
            );
            const added = {
              linkType: 'CCFOLIA',
              url: 'https://example.com/added',
              label: '足したリンク',
            } as const;
            const addedId = ulid();
            const resource = {
              kind: 'session_links',
              id: addedId,
              sessionId,
            } as const;
            await journal.reserve(resource);
            await save(() => upsertLinkAction(sessionId, added, addedId));
            await journal.record(resource);
            // 応答が届かずに同じ ID で送り直しても、1件だけ足す
            await save(() => upsertLinkAction(sessionId, added, addedId));
            // 別のセッションのリンクと同じ ID なら、ID の重なりとして断り、そのリンクは変えない
            const other = sessionReader(fixture, OTHER_NAME);
            const otherBefore = (await other.read()).links;
            const takenId = otherBefore[0]?.link_id;
            if (isNil(takenId)) throw new Error('リンクを作っていません。');
            expect(
              await as(variant, () =>
                upsertLinkAction(sessionId, added, takenId),
              ),
            ).toMatchObject({ success: false, error: { isIdTaken: true } });
            expect((await other.read()).links).toEqual(otherBefore);

            const { scenarioId: _, ...shownInfo } = info;
            expect(await as(variant, () => loadView(sessionId))).toMatchObject({
              ...shownInfo,
              scenario: null,
              sessionMemo: '変えたメモ',
            });
            // 参加者が開いた詳細にも、変えたあとのリンクだけが出る。
            const { links } = await as('confirmed-player', () =>
              loadView(sessionId),
            );
            expect(links).toHaveLength(2);
            expect(links).toEqual(
              expect.arrayContaining([
                expect.objectContaining(edited),
                expect.objectContaining(added),
              ]),
            );
            for (const target of [
              'info',
              'memo',
              'saveLink',
              'deleteLink',
            ] as const) {
              completeIntegrationCheck(
                evidence,
                DETAIL_ACTIONS[target],
                'persist',
              );
              completeIntegrationCheck(
                evidence,
                DETAIL_ACTIONS[target],
                'authorization',
              );
            }
          },
        );
      },
    );

  for (const variant of ['creator-only', 'keeper-only'] as const)
    test(
      `主催者が進行中のセッションを完了にすると、完了と、結果・振り返りが残る（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-detail-complete',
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
              session_phase: 'IN_PROGRESS',
              participants: [KEEPER, PLAYER],
            },
          ],
          async (fixture, evidence) => {
            const { sessionId, read, as } = sessionReader(fixture, NAME);
            const initial = await read();
            const recap = {
              result: '結'.repeat(30),
              body: '振'.repeat(2000),
            };
            const result = await as(variant, () =>
              completeSessionAction(
                sessionId,
                initial.session.updated_at,
                recap,
              ),
            );
            expect(result.success).toBe(true);
            const completed = await read();
            expect(completed).toEqual({
              ...initial,
              session: {
                ...initial.session,
                session_phase: 'COMPLETED',
                recap_result: recap.result,
                recap_body: recap.body,
                completed_at: expect.any(String),
                updated_at: expect.any(String),
              },
            });
            expect(vi.mocked(revalidatePath).mock.calls).toEqual(
              sessionRevalidationCalls(sessionId),
            );
            // 応答が届かずに送り直したときは、同じ内容なら成功にし、どちらかが違えば断る
            for (const { sent, success } of [
              { sent: recap, success: true },
              { sent: { ...recap, result: '' }, success: false },
              { sent: { ...recap, body: '違う内容' }, success: false },
            ])
              expect(
                await as(variant, () =>
                  completeSessionAction(
                    sessionId,
                    initial.session.updated_at,
                    sent,
                    true,
                  ),
                ),
              ).toMatchObject({ success });
            expect(await read()).toEqual(completed);
            completeIntegrationCheck(
              evidence,
              DETAIL_ACTIONS.complete,
              'persist',
            );
            completeIntegrationCheck(
              evidence,
              DETAIL_ACTIONS.complete,
              'authorization',
            );
          },
        );
      },
    );

  test(
    '参加上限を変えると、残りの席は「上限 − 確定したプレイヤーの数」になり、確定した人数より少ない上限は受け付けない',
    {
      meta: {
        ledger: {
          caseId: 'session-detail-seats',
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
            // 席を使うのは確定したプレイヤーの1人だけ。
            participants: [
              KEEPER,
              PLAYER,
              participant('outsider', 'PLAYER', 'PENDING'),
              participant('creator-only', 'SPECTATOR'),
            ],
          },
        ],
        async (fixture, evidence) => {
          const { sessionId, read, as } = sessionReader(fixture, NAME);
          const seatsOf = async () => {
            const { session } = await read();
            return {
              max: session.max_participant_count,
              remaining: session.remaining_seat_count,
            };
          };
          const saveMax = async (maxParticipantCount: number) => {
            const { session } = await read();
            return as('creator-only', () =>
              updateBasicInfoAction(sessionId, session.updated_at, {
                ...basicInfoOf(session),
                maxParticipantCount,
              }),
            );
          };
          // 増やす・減らす・ちょうど埋まる・制限なしにする・制限なしから戻す。
          for (const { max, remaining } of [
            { max: 6, remaining: 5 },
            { max: 3, remaining: 2 },
            { max: 1, remaining: 0 },
            { max: 0, remaining: 0 },
            { max: 4, remaining: 3 },
          ]) {
            expect(await saveMax(max), `上限${max}`).toMatchObject({
              success: true,
            });
            expect(await seatsOf()).toEqual({ max, remaining });
          }

          // 2人目が確定すると、上限1は受け付けない。制限なしからでも同じ。
          const approved = await fixture.actors['creator-only'].client
            .from('session_participants')
            .update({ participant_status: 'CONFIRMED' })
            .eq('session_id', sessionId)
            .eq('user_id', fixture.actors.outsider.identity.appUserId);
          expect(approved.error).toBeNull();
          for (const from of [4, 0]) {
            expect(await saveMax(from)).toMatchObject({ success: true });
            const before = await read();
            expect(await saveMax(1), `上限${from}から`).toEqual({
              success: false,
              error: {
                message: '参加上限を現在の参加者数以下に設定できません',
              },
            });
            expect(await read()).toEqual(before);
          }
          completeIntegrationCheck(evidence, DETAIL_ACTIONS.info, 'persist');
          completeIntegrationCheck(evidence, DETAIL_ACTIONS.info, 'validation');
        },
      );
    },
  );

  test(
    'シナリオは募集中と準備中だけ変えられ、ほかのフェーズでは受け付けない',
    {
      meta: {
        ledger: {
          caseId: 'session-detail-scenario-phase',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const phases = [
        { phase: 'RECRUITING', canChange: true },
        { phase: 'PREPARATION', canChange: true },
        { phase: 'IN_PROGRESS', canChange: false },
        { phase: 'COMPLETED', canChange: false },
        { phase: 'CANCELLED', canChange: false },
      ] as const;
      await withSessions(
        context,
        'creator-only',
        phases.map(({ phase }) => ({
          session_name: phase,
          session_phase: phase,
          participants: [],
        })),
        async (fixture, evidence) => {
          for (const { phase, canChange } of phases) {
            const { sessionId, read, as } = sessionReader(fixture, phase);
            const before = await read();
            expect(before.session.scenario_id).not.toBeNull();
            const result = await as('creator-only', () =>
              updateBasicInfoAction(sessionId, before.session.updated_at, {
                ...basicInfoOf(before.session),
                scenarioId: null,
              }),
            );
            if (canChange) {
              expect(result, phase).toMatchObject({ success: true });
              expect((await read()).session.scenario_id).toBeNull();
            } else {
              expect(result, phase).toEqual({
                success: false,
                error: {
                  message: 'このフェーズではシナリオを変更できません',
                },
              });
              expect(await read()).toEqual(before);
            }
          }
          completeIntegrationCheck(evidence, DETAIL_ACTIONS.info, 'validation');
        },
      );
    },
  );

  test(
    'シナリオを決める・変えるたびに、確定した参加者と申請中の人に通知が1件ずつでき、解除とほかの項目の保存ではできない',
    {
      meta: {
        ledger: {
          caseId: 'session-detail-scenario-notice',
          variant: 'keeper-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'keeper-only' }],
        [
          {
            name: '狂気山脈',
            sessions: [
              {
                session_name: NAME,
                scenario_id: null,
                participants: [
                  KEEPER,
                  PLAYER,
                  participant('outsider', 'PLAYER', 'PENDING'),
                ],
              },
            ],
          },
          { name: '沈む塔' },
        ],
        async (fixture, evidence) => {
          const { read, as, sessionId } = sessionReader(fixture, NAME);
          const scenarioIdOf = (name: string) => {
            const found = [...fixture.search.nameById].find(
              ([, scenarioName]) => scenarioName === name,
            );
            if (isNil(found)) throw new Error('シナリオを作っていません。');
            return found[0];
          };
          const save = async (values: Partial<SessionBasicInfoValues>) => {
            const { session } = await read();
            expect(
              await as('keeper-only', () =>
                updateBasicInfoAction(sessionId, session.updated_at, {
                  ...basicInfoOf(session),
                  ...values,
                }),
              ),
            ).toMatchObject({ success: true });
          };
          /** 受け手それぞれに、GM が操作した通知が count 件だけあり、GM 本人と、参加していない作成者には無いことを確かめる。 */
          const expectNotices = async (
            count: number,
            scenario: string | null,
          ) => {
            for (const user of ['confirmed-player', 'outsider'] as const) {
              const notices = await noticesOf(fixture, NAME, user);
              expect(notices, user).toHaveLength(count);
              for (const notice of notices)
                expect(notice).toMatchObject({
                  type: 'SCENARIO_DECIDED',
                  is_read: false,
                  actor: {
                    user_id: fixture.actors['keeper-only'].identity.appUserId,
                  },
                  session: {
                    scenario: isNil(scenario) ? null : { name: scenario },
                  },
                });
            }
            for (const user of ['keeper-only', 'creator-only'] as const)
              expect(await noticesOf(fixture, NAME, user), user).toEqual([]);
          };

          await save({ scenarioId: scenarioIdOf('狂気山脈') });
          await expectNotices(1, '狂気山脈');
          await save({ sessionDescription: '募集文だけを変えました。' });
          await expectNotices(1, '狂気山脈');
          await save({ scenarioId: scenarioIdOf('沈む塔') });
          await expectNotices(2, '沈む塔');
          await save({ scenarioId: null });
          await expectNotices(2, null);
          completeIntegrationCheck(evidence, DETAIL_ACTIONS.info, 'persist');
        },
      );
    },
  );

  test(
    'ほかの主催者が先に更新していると、基本情報の保存・フェーズの変更・完了を受け付けない',
    {
      meta: {
        ledger: {
          caseId: 'session-detail-stale',
          variant: 'keeper-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'keeper-only',
        [
          {
            session_name: NAME,
            session_phase: 'IN_PROGRESS',
            participants: [KEEPER, PLAYER],
          },
        ],
        async (fixture, evidence) => {
          const { sessionId, read, as } = sessionReader(fixture, NAME);
          const { session: opened } = await read();
          expect(
            await as('creator-only', () =>
              updateMemoAction(sessionId, '先に保存したメモ'),
            ),
          ).toMatchObject({ success: true });
          const current = await read();
          expect(current.session.session_memo).toBe('先に保存したメモ');
          vi.mocked(revalidatePath).mockClear();

          const operations = {
            info: (updatedAt: string, isResend = false) =>
              updateBasicInfoAction(
                sessionId,
                updatedAt,
                { ...basicInfoOf(opened), sessionName: '後から変えた名前' },
                isResend,
              ),
            phase: (updatedAt: string, isResend = false) =>
              updateSessionPhaseAction(
                sessionId,
                'CANCELLED',
                updatedAt,
                isResend,
              ),
            complete: (updatedAt: string, isResend = false) =>
              completeSessionAction(
                sessionId,
                updatedAt,
                { result: '', body: '' },
                isResend,
              ),
          };
          // 送り直しでも、前に送った分が済んでいなければ同じく断る
          for (const isResend of [false, true])
            for (const [name, operation] of Object.entries(operations)) {
              const result = await as('keeper-only', () =>
                operation(opened.updated_at, isResend),
              );
              expect(result, name).toEqual({
                success: false,
                error: {
                  message:
                    name === 'info'
                      ? 'ほかの人が先に編集したため、基本情報を保存できませんでした'
                      : STALE_MESSAGE,
                },
              });
              expect(await read(), name).toEqual(current);
            }
          expect(revalidatePath).not.toHaveBeenCalled();

          // 開き直したあとの更新日時なら受け付ける。
          expect(
            await as('keeper-only', () =>
              operations.complete(current.session.updated_at),
            ),
          ).toMatchObject({ success: true });
          for (const target of ['info', 'phase', 'complete'] as const)
            completeIntegrationCheck(
              evidence,
              DETAIL_ACTIONS[target],
              'validation',
            );
        },
      );
    },
  );

  test(
    '完了したセッションと中止したセッションは取り消せない',
    {
      meta: {
        ledger: {
          caseId: 'session-cancel-ended',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const ended = [
        {
          phase: 'COMPLETED',
          message: '完了済みのセッションはキャンセルできません',
        },
        {
          phase: 'CANCELLED',
          message: 'このセッションは既にキャンセル済みです',
        },
      ] as const;
      await withSessions(
        context,
        'creator-only',
        ended.map(({ phase }) => ({
          session_name: phase,
          session_phase: phase,
          participants: [PLAYER],
        })),
        async (fixture, evidence) => {
          for (const { phase, message } of ended) {
            const { sessionId, read, as } = sessionReader(fixture, phase);
            const before = await read();
            expect(
              await as('creator-only', () =>
                cancelSessionAction(sessionId, { reason: '後からの理由' }),
              ),
            ).toEqual({ success: false, error: { message } });
            expect(await read()).toEqual(before);
          }
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(
            evidence,
            DETAIL_ACTIONS.cancel,
            'validation',
          );
        },
      );
    },
  );

  test(
    '決まりに合わないメモ・リンク・振り返りは、直接呼んでも受け付けない',
    {
      meta: {
        ledger: {
          caseId: 'session-detail-invalid-input',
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
            participants: [PLAYER],
            links: ['元のリンク'],
          },
        ],
        async (fixture, evidence) => {
          const { sessionId, read, as } = sessionReader(fixture, NAME);
          const initial = await read();
          const [link] = initial.links;
          if (isNil(link)) throw new Error('リンクを作っていません。');
          const editedLink = {
            linkId: link.link_id,
            linkType: 'OTHER',
            label: '変えたリンク',
          } as const;
          const attempts: {
            message: string;
            attempt: () => Promise<Result<unknown, ActionFailure>>;
          }[] = [
            {
              message: 'メモは2000文字以内で入力してください',
              attempt: () => updateMemoAction(sessionId, 'あ'.repeat(2001)),
            },
            {
              message: 'http:// または https:// で始まるURLを入力してください',
              attempt: () =>
                upsertLinkAction(
                  sessionId,
                  {
                    ...editedLink,
                    url: 'ftp://example.com',
                  },
                  null,
                ),
            },
            {
              message: '振り返りは2000文字以内で入力してください',
              attempt: () =>
                completeSessionAction(sessionId, initial.session.updated_at, {
                  result: '',
                  body: 'あ'.repeat(2001),
                }),
            },
          ];
          for (const { message, attempt } of attempts) {
            expect(await as('creator-only', attempt)).toEqual({
              success: false,
              error: { message },
            });
            expect(await read()).toEqual(initial);
          }
          expect(revalidatePath).not.toHaveBeenCalled();
          for (const target of ['memo', 'saveLink', 'complete'] as const)
            completeIntegrationCheck(
              evidence,
              DETAIL_ACTIONS[target],
              'validation',
            );
        },
      );
    },
  );

  test(
    '決まりに合わないキャラシの URL は、直接呼んでも受け付けない',
    {
      meta: {
        ledger: {
          caseId: 'session-detail-sheet-invalid',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'confirmed-player',
        [{ session_name: NAME, participants: [PLAYER] }],
        async (fixture, evidence) => {
          const { sessionId, read, as } = sessionReader(fixture, NAME);
          const initial = await read();
          expect(
            await as('confirmed-player', () =>
              updateCharacterSheetAction(sessionId, 'ftp://example.com'),
            ),
          ).toEqual({
            success: false,
            error: {
              message: 'http:// または https:// で始まるURLを入力してください',
            },
          });
          expect(await read()).toEqual(initial);
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(
            evidence,
            DETAIL_ACTIONS.sheet,
            'validation',
          );
        },
      );
    },
  );
});
