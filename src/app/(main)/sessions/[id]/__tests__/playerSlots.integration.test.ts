import { revalidatePath } from 'next/cache';
import { describe, expect, test, vi } from 'vitest';

import {
  addParticipantAction,
  removeParticipantAction,
  savePlayerSlotsAction,
  withdrawFromSessionAction,
} from '../actions';
import { loadSessionDetailView } from '../viewModel';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import { createIntegrationAdminClient } from '@/__tests__/helpers/integrationFixture';
import {
  DETAIL_ACTIONS,
  sessionReader,
} from '@/__tests__/helpers/sessionDetailIntegration';
import { sessionRevalidationCalls } from '@/__tests__/helpers/sessionRevalidation';
import {
  KEEPER,
  PLAYER,
  participant,
  withSessions,
} from '@/__tests__/helpers/sessionsIntegration';

import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type { Actor } from '@/__tests__/helpers/sessionsIntegration';

const RPC = 'rpc:save_session_player_slots';
const ACTION = DETAIL_ACTIONS.playerSlots;
const NAME = '卓';
const NO_PERMISSION = 'この操作を行う権限がありません';
const DENIED =
  'セッションの状態か参加者が変わったため、PC番号を保存できませんでした';
const INSUFFICIENT_PRIVILEGE = '42501';
const INVALID_PARAMETER = '22023';
const UNIQUE_VIOLATION = '23505';
const CHECK_VIOLATION = '23514';
const CONFLICT = 'PT409';

type Person = Exclude<Actor, 'anonymous'>;
type Slots = Partial<Record<Person, number>>;

const SECOND_PLAYER = participant('outsider');

/** 番号の読み書きを、利用者の種類で書けるようにする。 */
const slotTools = (fixture: ScenarioSearchIntegrationFixture, name = NAME) => {
  const { actors } = fixture;
  const { sessionId, as } = sessionReader(fixture, name);
  const admin = createIntegrationAdminClient();
  const idOf = (person: Person) => actors[person].identity.appUserId;
  const entries = (slots: Slots) =>
    (Object.entries(slots) as [Person, number][]).map(([person, slot]) => ({
      userId: idOf(person),
      slot,
    }));
  const toArgument = (slots: Slots) =>
    Object.fromEntries(
      entries(slots).map(({ userId, slot }) => [userId, slot]),
    );
  return {
    sessionId,
    as,
    admin,
    idOf,
    /** RLS を通さずに読んだ、いま保存されている番号 */
    stored: async () => {
      const { data, error } = await admin
        .from('session_player_slots')
        .select('user_id, slot')
        .eq('session_id', sessionId);
      if (error) throw new Error(error.message);
      return Object.fromEntries(
        data.map(({ user_id, slot }) => [user_id, slot]),
      );
    },
    expected: toArgument,
    save: (actor: Actor, base: Slots, slots: Slots, isResend = false) =>
      as(actor, () =>
        savePlayerSlotsAction(
          sessionId,
          { base: entries(base), slots: entries(slots) },
          isResend,
        ),
      ),
    /** 画面を通さずに、本人の JWT で DB の関数を直接呼ぶ。 */
    saveDirectly: (actor: Actor, base: Slots, slots: Slots) =>
      actors[actor].client.rpc('save_session_player_slots', {
        p_session_id: sessionId,
        p_base: toArgument(base),
        p_slots: toArgument(slots),
      }),
    /** 新しく開いたセッション詳細に届く番号 */
    shownTo: async (actor: Actor) => {
      const result = await as(actor, () => loadSessionDetailView(sessionId));
      if (!result.success) throw result.error;
      return Object.fromEntries(
        result.data.session.participants.flatMap(({ userId, playerSlot }) =>
          playerSlot === null ? [] : [[userId, playerSlot]],
        ),
      );
    },
  };
};

describe.sequential('プレイヤーの PC 番号の保存', () => {
  for (const { variant, participants } of [
    {
      variant: 'keeper-only',
      participants: [KEEPER, PLAYER, SECOND_PLAYER],
    },
    // GM がいなければ、プレイヤーとして参加している作成者が選ぶ
    {
      variant: 'creator-only',
      participants: [participant('creator-only'), PLAYER, SECOND_PLAYER],
    },
  ] as const)
    test(
      `進行役が選んだ番号と、外した番号が、開き直したセッション詳細に残る（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-player-slots-save',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withSessions(
          context,
          variant,
          [{ session_name: NAME, participants }],
          async (fixture, evidence) => {
            const { sessionId, save, shownTo, expected } = slotTools(fixture);
            const chosen = { 'confirmed-player': 2, outsider: 1 };
            vi.mocked(revalidatePath).mockClear();

            expect(await save(variant, {}, chosen)).toEqual({
              success: true,
              data: undefined,
            });
            expect(vi.mocked(revalidatePath).mock.calls).toEqual(
              sessionRevalidationCalls(sessionId),
            );
            expect(await shownTo(variant)).toEqual(expected(chosen));
            // 応答が届かずに送り直したときは、済んでいれば成功にし、違う番号なら断る
            expect(await save(variant, {}, chosen, true)).toMatchObject({
              success: true,
            });
            expect(
              await save(variant, {}, { 'confirmed-player': 3 }, true),
            ).toMatchObject({ success: false });
            expect(await shownTo(variant)).toEqual(expected(chosen));

            expect(
              await save(variant, chosen, { 'confirmed-player': 2 }),
            ).toMatchObject({ success: true });
            expect(await shownTo(variant)).toEqual(
              expected({ 'confirmed-player': 2 }),
            );
            for (const aspect of ['persist', 'authorization'] as const) {
              completeIntegrationCheck(evidence, ACTION, aspect);
              completeIntegrationCheck(evidence, RPC, aspect);
            }
          },
        );
      },
    );

  test(
    '番号は進行役と本人にだけ返り、ほかの人には割り当てがあるかどうかも返らない',
    {
      meta: {
        ledger: {
          caseId: 'session-player-slots-read',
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
            // GM がいる卓にプレイヤーとして参加している作成者も、自分の番号だけを読める
            participants: [
              KEEPER,
              participant('creator-only'),
              PLAYER,
              participant('outsider', 'SPECTATOR'),
            ],
          },
        ],
        async (fixture, evidence) => {
          const { sessionId, save, shownTo, expected } = slotTools(fixture);
          const all = { 'creator-only': 1, 'confirmed-player': 2 };
          expect(await save('keeper-only', {}, all)).toMatchObject({
            success: true,
          });

          for (const { actor, visible } of [
            { actor: 'keeper-only', visible: all },
            { actor: 'creator-only', visible: { 'creator-only': 1 } },
            { actor: 'confirmed-player', visible: { 'confirmed-player': 2 } },
            { actor: 'outsider', visible: {} },
            { actor: 'anonymous', visible: {} },
          ] as const) {
            expect(await shownTo(actor), actor).toEqual(expected(visible));
            const { data } = await fixture.actors[actor].client
              .from('session_player_slots')
              .select('user_id, slot')
              .eq('session_id', sessionId);
            expect(
              Object.fromEntries(
                (data ?? []).map(({ user_id, slot }) => [user_id, slot]),
              ),
              actor,
            ).toEqual(expected(visible));
          }
          completeIntegrationCheck(evidence, RPC, 'rls');
        },
      );
    },
  );

  for (const { variant, message } of [
    { variant: 'anonymous', message: 'ログインが必要です' },
    { variant: 'confirmed-player', message: NO_PERMISSION },
    { variant: 'creator-only', message: NO_PERMISSION },
  ] as const)
    test(
      `進行役でない人は、画面からも DB を直接呼んでも番号を変えられない（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-player-slots-denied',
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
              participants: [KEEPER, participant('creator-only'), PLAYER],
            },
          ],
          async (fixture, evidence) => {
            const { sessionId, save, saveDirectly, stored, expected, idOf } =
              slotTools(fixture);
            const saved = { 'creator-only': 1, 'confirmed-player': 2 };
            const swapped = { 'creator-only': 2, 'confirmed-player': 1 };
            expect(await save('keeper-only', {}, saved)).toMatchObject({
              success: true,
            });

            expect(await save(variant, saved, swapped)).toMatchObject({
              success: false,
              error: { message },
            });
            expect(
              (await saveDirectly(variant, saved, swapped)).error?.code,
            ).toBe(INSUFFICIENT_PRIVILEGE);
            // 関数を通さない書き込みは、進行役にも権限が無い
            for (const actor of [variant, 'keeper-only'] as const) {
              const { client } = fixture.actors[actor];
              const own = {
                session_id: sessionId,
                user_id: idOf('confirmed-player'),
              };
              const results = await Promise.all([
                client.from('session_player_slots').insert({ ...own, slot: 3 }),
                client
                  .from('session_player_slots')
                  .update({ slot: 3 })
                  .match(own),
                client.from('session_player_slots').delete().match(own),
              ]);
              expect(
                results.map(({ error }) => error?.code),
                actor,
              ).toEqual(results.map(() => INSUFFICIENT_PRIVILEGE));
            }
            expect(await stored()).toEqual(expected(saved));
            completeIntegrationCheck(evidence, ACTION, 'authorization');
            completeIntegrationCheck(evidence, RPC, 'authorization');
            completeIntegrationCheck(evidence, RPC, 'rls');
          },
        );
      },
    );
});

describe.sequential('PC 番号の規則', () => {
  test(
    '番号は同時に保存しても重ならず、入れ替えに失敗したら2人とも元の番号のまま残る',
    {
      meta: {
        ledger: {
          caseId: 'session-player-slots-unique',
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
            participants: [KEEPER, PLAYER, SECOND_PLAYER],
          },
        ],
        async (fixture, evidence) => {
          const {
            sessionId,
            admin,
            idOf,
            save,
            saveDirectly,
            stored,
            expected,
          } = slotTools(fixture);

          // 作成者と GM が、別々の人に同じ番号を同時に付ける
          const results = await Promise.all([
            saveDirectly('keeper-only', {}, { 'confirmed-player': 1 }),
            saveDirectly('creator-only', {}, { outsider: 1 }),
          ]);
          expect(
            results.map(({ error }) => error?.code ?? 'saved').sort(),
          ).toEqual([CONFLICT, 'saved'].sort());
          expect(Object.values(await stored())).toEqual([1]);

          const saved = { 'confirmed-player': 1, outsider: 2 };
          expect(
            (
              await admin
                .from('session_player_slots')
                .delete()
                .eq('session_id', sessionId)
            ).error,
          ).toBeNull();
          expect(await save('keeper-only', {}, saved)).toMatchObject({
            success: true,
          });
          expect(
            (
              await saveDirectly('keeper-only', saved, {
                'confirmed-player': 2,
                outsider: 2,
              })
            ).error?.code,
          ).toBe(UNIQUE_VIOLATION);
          // 1人目を付け替えたあとに、2人目の番号が範囲の外で止まる
          expect(
            (
              await saveDirectly('keeper-only', saved, {
                'confirmed-player': 2,
                outsider: 9,
              })
            ).error?.code,
          ).toBe(CHECK_VIOLATION);
          expect(await stored()).toEqual(expected(saved));

          // 1人に2つ目の番号の行は作れない
          expect(
            (
              await admin.from('session_player_slots').insert({
                session_id: sessionId,
                user_id: idOf('confirmed-player'),
                slot: 3,
              })
            ).error?.code,
          ).toBe(UNIQUE_VIOLATION);

          // 先に変えられていたら、古い画面からの保存は受け付けない
          expect(await save('keeper-only', {}, { outsider: 3 })).toEqual({
            success: false,
            error: {
              message:
                'ほかの画面で先に番号が変更されました。いまの番号を確かめて、もう一度選んでください',
            },
          });
          expect(await stored()).toEqual(expected(saved));
          completeIntegrationCheck(evidence, RPC, 'atomicity');
          completeIntegrationCheck(evidence, RPC, 'validation');
          completeIntegrationCheck(evidence, ACTION, 'validation');
        },
      );
    },
  );

  test(
    'GM・観戦者・申請中の人・参加していない人には、番号を割り当てられない',
    {
      meta: {
        ledger: {
          caseId: 'session-player-slots-other-role',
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
            participants: [
              KEEPER,
              participant('confirmed-player', 'SPECTATOR'),
              participant('outsider', 'PLAYER', 'PENDING'),
            ],
          },
        ],
        async (fixture, evidence) => {
          const { save, saveDirectly, stored } = slotTools(fixture);
          for (const target of [
            'keeper-only',
            'confirmed-player',
            'outsider',
            'creator-only',
          ] as const) {
            expect(
              await save('keeper-only', {}, { [target]: 1 }),
              target,
            ).toEqual({ success: false, error: { message: DENIED } });
            expect(
              (await saveDirectly('keeper-only', {}, { [target]: 1 })).error
                ?.code,
              target,
            ).toBe(INVALID_PARAMETER);
          }
          expect(await stored()).toEqual({});
          completeIntegrationCheck(evidence, ACTION, 'validation');
          completeIntegrationCheck(evidence, RPC, 'validation');
        },
      );
    },
  );

  test(
    '辞退するか参加者から外されると番号が空き、参加し直しても戻らない',
    {
      meta: {
        ledger: {
          caseId: 'session-player-slots-leave',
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
            participants: [KEEPER, PLAYER, SECOND_PLAYER],
          },
        ],
        async (fixture, evidence) => {
          const { sessionId, as, idOf, save, stored } = slotTools(fixture);
          expect(
            await save(
              'keeper-only',
              {},
              { 'confirmed-player': 1, outsider: 2 },
            ),
          ).toMatchObject({ success: true });

          expect(
            await as('confirmed-player', () =>
              withdrawFromSessionAction(sessionId, { reason: '都合' }),
            ),
          ).toMatchObject({ success: true });
          expect(
            await as('keeper-only', () =>
              removeParticipantAction(sessionId, idOf('outsider'), {
                message: '',
              }),
            ),
          ).toMatchObject({ success: true });
          expect(await stored()).toEqual({});

          for (const person of ['confirmed-player', 'outsider'] as const)
            expect(
              await as('keeper-only', () =>
                addParticipantAction(sessionId, {
                  userId: idOf(person),
                  participantType: 'PLAYER',
                }),
              ),
            ).toMatchObject({ success: true });
          expect(await stored()).toEqual({});
          completeIntegrationCheck(evidence, RPC, 'persist');
        },
      );
    },
  );

  test(
    '番号を持つプレイヤーが GM になると、番号が空く',
    {
      meta: {
        ledger: {
          caseId: 'session-player-slots-becomes-keeper',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'creator-only',
        [{ session_name: NAME, participants: [PLAYER, SECOND_PLAYER] }],
        async (fixture, evidence) => {
          const { sessionId, admin, idOf, save, stored, expected } =
            slotTools(fixture);
          expect(
            await save(
              'creator-only',
              {},
              { 'confirmed-player': 1, outsider: 2 },
            ),
          ).toMatchObject({ success: true });

          expect(
            (
              await admin
                .from('session_participants')
                .update({ participant_type: 'KEEPER' })
                .eq('session_id', sessionId)
                .eq('user_id', idOf('confirmed-player'))
            ).error,
          ).toBeNull();
          expect(await stored()).toEqual(expected({ outsider: 2 }));
          completeIntegrationCheck(evidence, RPC, 'persist');
        },
      );
    },
  );

  test(
    '完了・中止のセッションの番号は、DB を直接呼んでも変えられない',
    {
      meta: {
        ledger: {
          caseId: 'session-player-slots-ended',
          variant: 'keeper-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const phases = ['COMPLETED', 'CANCELLED'] as const;
      await withSessions(
        context,
        'keeper-only',
        phases.map((session_phase) => ({
          session_name: session_phase,
          session_phase,
          participants: [KEEPER, PLAYER],
        })),
        async (fixture, evidence) => {
          for (const phase of phases) {
            const {
              sessionId,
              admin,
              idOf,
              save,
              saveDirectly,
              stored,
              expected,
            } = slotTools(fixture, phase);
            const saved = { 'confirmed-player': 1 };
            expect(
              (
                await admin.from('session_player_slots').insert({
                  session_id: sessionId,
                  user_id: idOf('confirmed-player'),
                  slot: 1,
                })
              ).error,
            ).toBeNull();

            expect(
              await save('keeper-only', saved, { 'confirmed-player': 2 }),
              phase,
            ).toEqual({ success: false, error: { message: DENIED } });
            for (const slots of [{ 'confirmed-player': 2 }, {}])
              expect(
                (await saveDirectly('keeper-only', saved, slots)).error?.code,
                phase,
              ).toBe(INVALID_PARAMETER);
            expect(await stored(), phase).toEqual(expected(saved));
          }
          completeIntegrationCheck(evidence, ACTION, 'validation');
          completeIntegrationCheck(evidence, RPC, 'validation');
        },
      );
    },
  );

  test(
    '1〜8の整数でない番号は、画面からも DB を直接呼んでも保存できない',
    {
      meta: {
        ledger: {
          caseId: 'session-player-slots-range',
          variant: 'keeper-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'keeper-only',
        [{ session_name: NAME, participants: [KEEPER, PLAYER] }],
        async (fixture, evidence) => {
          const { save, saveDirectly, stored, expected } = slotTools(fixture);
          const saved = { 'confirmed-player': 8 };
          expect(await save('keeper-only', {}, saved)).toMatchObject({
            success: true,
          });
          for (const slot of [0, 9, 1.5]) {
            expect(
              await save('keeper-only', saved, { 'confirmed-player': slot }),
              String(slot),
            ).toMatchObject({ success: false });
            expect(
              (
                await saveDirectly('keeper-only', saved, {
                  'confirmed-player': slot,
                })
              ).error,
              String(slot),
            ).not.toBeNull();
          }
          expect(await stored()).toEqual(expected(saved));
          completeIntegrationCheck(evidence, ACTION, 'validation');
          completeIntegrationCheck(evidence, RPC, 'validation');
        },
      );
    },
  );
});
