import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { describe, expect, test } from 'vitest';

import {
  completeSessionAction,
  deleteLinkAction,
  updateBasicInfoAction,
  updateCharacterSheetAction,
  updateMemoAction,
  upsertLinkAction,
} from '../actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  basicInfoOf,
  DETAIL_ACTIONS,
  sessionReader,
} from '@/__tests__/helpers/sessionDetailIntegration';
import {
  KEEPER,
  PLAYER,
  participant,
  withSessions,
} from '@/__tests__/helpers/sessionsIntegration';

import type { ActionFailure } from '@/lib/actionFailure';
import type { Result } from '@/types/result';

const INSUFFICIENT_PRIVILEGE = '42501';
const SHEET_URL = 'https://example.com/sheets/1';
const LINK = {
  linkType: 'OTHER',
  url: 'https://example.com/changed',
  label: '変えたリンク',
} as const;

describe.sequential('セッション詳細の操作の権限', () => {
  for (const { variant, message } of [
    { variant: 'anonymous', message: 'ログインが必要です' },
    { variant: 'outsider', message: 'この操作を行う権限がありません' },
    { variant: 'confirmed-player', message: 'この操作を行う権限がありません' },
  ] as const)
    test(
      `主催者でない人の保存・リンクの操作・完了を拒否し、何も変えない（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-detail-manage-denied',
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
              session_name: '進行中の卓',
              // 完了にできる状態にして、権限だけで拒否されることを確かめる。
              session_phase: 'IN_PROGRESS',
              participants: [KEEPER, PLAYER],
              links: ['元のリンク'],
            },
          ],
          async (fixture, evidence) => {
            const { sessionId, read, as } = sessionReader(
              fixture,
              '進行中の卓',
            );
            const initial = await read();
            const [link] = initial.links;
            if (isNil(link)) throw new Error('リンクを作っていません。');
            const { updated_at: updatedAt } = initial.session;

            const attempts: Record<
              string,
              () => Promise<Result<unknown, ActionFailure>>
            > = {
              info: () =>
                updateBasicInfoAction(sessionId, updatedAt, {
                  ...basicInfoOf(initial.session),
                  sessionName: '変えた名前',
                }),
              memo: () => updateMemoAction(sessionId, '変えたメモ'),
              addLink: () => upsertLinkAction(sessionId, LINK, ulid()),
              editLink: () =>
                upsertLinkAction(
                  sessionId,
                  { ...LINK, linkId: link.link_id },
                  null,
                ),
              deleteLink: () => deleteLinkAction(link.link_id, sessionId),
              complete: () =>
                completeSessionAction(sessionId, updatedAt, {
                  result: '全員生還',
                  body: '',
                }),
            };
            for (const [name, attempt] of Object.entries(attempts)) {
              expect(await as(variant, attempt), name).toEqual({
                success: false,
                error: expect.objectContaining({ message }),
              });
              expect(await read(), name).toEqual(initial);
            }
            expect(revalidatePath).not.toHaveBeenCalled();
            for (const target of [
              'info',
              'memo',
              'saveLink',
              'deleteLink',
              'complete',
            ] as const)
              completeIntegrationCheck(
                evidence,
                DETAIL_ACTIONS[target],
                'authorization',
              );
          },
        );
      },
    );

  test(
    '確定した参加者はキャラシの URL を自分の分だけ更新でき、ほかの参加者の分は変えられない',
    {
      meta: {
        ledger: {
          caseId: 'session-detail-sheet-own',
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
            session_name: '準備中の卓',
            session_phase: 'PREPARATION',
            participants: [PLAYER, participant('outsider')],
          },
        ],
        async (fixture, evidence) => {
          const { sessionId, read, as } = sessionReader(fixture, '準備中の卓');
          const { actors } = fixture;
          const own = actors['confirmed-player'].identity.appUserId;
          const initial = await read();

          const saved = await as('confirmed-player', () =>
            updateCharacterSheetAction(sessionId, SHEET_URL),
          );
          expect(saved.success).toBe(true);
          const expected = initial.participants.map((row) =>
            row.user_id === own
              ? {
                  ...row,
                  character_sheet_url: SHEET_URL,
                  has_character_sheet: true,
                }
              : row,
          );
          expect((await read()).participants).toEqual(expected);

          // Action を通さずに書いても、ほかの参加者の行は変わらない。
          await actors['confirmed-player'].client
            .from('session_participants')
            .update({ character_sheet_url: 'https://example.com/others' })
            .eq('session_id', sessionId)
            .neq('user_id', own);
          expect((await read()).participants).toEqual(expected);

          // 参加の行は、主催者でも別の人に付け替えられない。
          const moved = await actors['creator-only'].client
            .from('session_participants')
            .update({ user_id: actors['creator-only'].identity.appUserId })
            .eq('session_id', sessionId)
            .eq('user_id', own);
          expect(moved.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
          expect((await read()).participants).toEqual(expected);
          completeIntegrationCheck(evidence, DETAIL_ACTIONS.sheet, 'persist');
          completeIntegrationCheck(
            evidence,
            DETAIL_ACTIONS.sheet,
            'authorization',
          );
        },
      );
    },
  );

  for (const { variant, actor, title, participants, isRejectedByDb } of [
    {
      variant: 'pending',
      actor: 'outsider',
      title: '申請中の利用者',
      participants: [participant('outsider', 'PLAYER', 'PENDING')],
      isRejectedByDb: true,
    },
    {
      variant: 'withdrawn',
      actor: 'outsider',
      title: '辞退した利用者',
      participants: [participant('outsider', 'PLAYER', 'WITHDRAWN')],
      isRejectedByDb: true,
    },
    {
      variant: 'outsider',
      actor: 'outsider',
      title: '参加していない利用者',
      participants: [],
      isRejectedByDb: false,
    },
    {
      variant: 'creator-only',
      actor: 'creator-only',
      title: '参加していない作成者',
      participants: [],
      isRejectedByDb: true,
    },
  ] as const)
    test(
      `${title}はキャラシの URL を更新できず、URL は変わらない`,
      {
        meta: {
          ledger: {
            caseId: 'session-detail-sheet-denied',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withSessions(
          context,
          actor,
          [
            {
              session_name: '募集中の卓',
              participants: [PLAYER, ...participants],
            },
          ],
          async (fixture, evidence) => {
            const { sessionId, read, as } = sessionReader(
              fixture,
              '募集中の卓',
            );
            const initial = await read();
            const result = await as(actor, () =>
              updateCharacterSheetAction(sessionId, SHEET_URL),
            );
            expect(result).toEqual({
              success: false,
              error: { message: 'このセッションに参加していません' },
            });
            expect(await read()).toEqual(initial);
            expect(revalidatePath).not.toHaveBeenCalled();

            // Action を通さずに書いても変わらない。
            const direct = await fixture.actors[actor].client
              .from('session_participants')
              .update({ character_sheet_url: SHEET_URL })
              .eq('session_id', sessionId);
            // 書ける行が無いときは、エラーにならず0行の更新になる。
            expect(direct.error?.code).toBe(
              isRejectedByDb ? INSUFFICIENT_PRIVILEGE : undefined,
            );
            expect(await read()).toEqual(initial);
            completeIntegrationCheck(
              evidence,
              DETAIL_ACTIONS.sheet,
              'authorization',
            );
          },
        );
      },
    );

  test(
    'キャラシの URL を付けた参加の申請は作れない',
    {
      meta: {
        ledger: {
          caseId: 'session-detail-sheet-apply',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'outsider',
        [{ session_name: '募集中の卓', participants: [] }],
        async (fixture, evidence) => {
          const { sessionId, read } = sessionReader(fixture, '募集中の卓');
          const { client, identity } = fixture.actors.outsider;
          const applied = await client.from('session_participants').insert({
            session_id: sessionId,
            user_id: identity.appUserId,
            participant_type: 'PLAYER',
            participant_status: 'PENDING',
            character_sheet_url: SHEET_URL,
          });
          expect(applied.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
          expect((await read()).participants).toEqual([]);
          completeIntegrationCheck(
            evidence,
            DETAIL_ACTIONS.sheet,
            'authorization',
          );
        },
      );
    },
  );
});
