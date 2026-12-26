import { isNil } from 'ramda';
import { describe, expect, test } from 'vitest';

import { getApplications } from '../applications/adapter';
import { loadSessionDetailView } from '../viewModel';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import { createIntegrationAdminClient } from '@/__tests__/helpers/integrationFixture';
import { sessionReader } from '@/__tests__/helpers/sessionDetailIntegration';
import {
  KEEPER,
  PLAYER,
  participant,
  withSessions,
} from '@/__tests__/helpers/sessionsIntegration';

const NOTES_RPC = 'rpc:get_session_manager_notes';
const PARTICIPANTS_RPC = 'rpc:get_session_participant_private_fields';

const NAME = '卓';
const INSUFFICIENT_PRIVILEGE = '42501';
const NOTES = {
  session_memo: '黒幕は村長',
  completion_note: '次は来月',
  cancel_reason: '人数が集まらなかった',
} as const;
const PRIVATE_COLUMNS = {
  game_sessions: ['session_memo', 'completion_note', 'cancel_reason'],
  session_participants: [
    'character_sheet_url',
    'application_message',
    'withdrawal_reason',
  ],
} as const;

const PARTICIPANTS = ['keeper-only', 'confirmed-player', 'outsider'] as const;
type Participant = (typeof PARTICIPANTS)[number];

/** 閲覧者ごとの、見てよい範囲。outsider は申請中、creator-only は参加していない作成者。 */
const VIEWERS = [
  {
    variant: 'anonymous',
    isManager: false,
    rows: ['keeper-only', 'confirmed-player'],
    values: [],
  },
  {
    variant: 'creator-only',
    isManager: true,
    rows: PARTICIPANTS,
    values: PARTICIPANTS,
  },
  {
    variant: 'keeper-only',
    isManager: true,
    rows: PARTICIPANTS,
    values: PARTICIPANTS,
  },
  {
    variant: 'confirmed-player',
    isManager: false,
    rows: ['keeper-only', 'confirmed-player'],
    values: ['confirmed-player'],
  },
  {
    variant: 'outsider',
    isManager: false,
    rows: PARTICIPANTS,
    values: ['outsider'],
  },
] as const satisfies readonly {
  variant: string;
  isManager: boolean;
  rows: readonly Participant[];
  values: readonly Participant[];
}[];

const byUserId = (a: { user_id: string }, b: { user_id: string }) =>
  a.user_id.localeCompare(b.user_id);

describe.sequential('主催者・本人だけに見せる値の読み出し', () => {
  for (const { variant, isManager, rows, values } of VIEWERS)
    test(
      `主催者だけの値・主催者と本人だけの値・申請中と承認前に取り下げた参加は、見てよい人にだけ返る（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-private-fields',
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
              participants: [
                KEEPER,
                PLAYER,
                participant('outsider', 'PLAYER', 'PENDING'),
              ],
            },
          ],
          async (fixture, evidence) => {
            const { sessionId, as } = sessionReader(fixture, NAME);
            const { actors } = fixture;
            const { client } = actors[variant];
            const idOf = (actor: Participant) =>
              actors[actor].identity.appUserId;
            const valuesOf = (actor: Participant) => ({
              character_sheet_url: `https://example.com/sheets/${actor}`,
              application_message: `${actor}の一言`,
              withdrawal_reason: `${actor}の理由`,
            });

            const admin = createIntegrationAdminClient();
            const saved = await Promise.all([
              admin
                .from('game_sessions')
                .update(NOTES)
                .eq('game_session_id', sessionId),
              ...PARTICIPANTS.map((actor) =>
                admin
                  .from('session_participants')
                  .update(valuesOf(actor))
                  .eq('session_id', sessionId)
                  .eq('user_id', idOf(actor)),
              ),
            ]);
            expect(saved.every(({ error }) => isNil(error))).toBe(true);

            // 列は、主催者でも直接は読めない。絞り込みに使って値を推測することもできない。
            for (const table of [
              'game_sessions',
              'session_participants',
            ] as const) {
              const all = await client.from(table).select('*');
              expect(all.error?.code, table).toBe(INSUFFICIENT_PRIVILEGE);
              for (const column of PRIVATE_COLUMNS[table]) {
                const direct = await client.from(table).select(column);
                expect(direct.error?.code, column).toBe(INSUFFICIENT_PRIVILEGE);
                const filtered = await client
                  .from(table)
                  .select('created_at')
                  .not(column, 'is', null);
                expect(filtered.error?.code, `${column} の絞り込み`).toBe(
                  INSUFFICIENT_PRIVILEGE,
                );
              }
            }
            const embedded = await client
              .from('game_sessions')
              .select('session_participants(application_message)')
              .eq('game_session_id', sessionId);
            expect(embedded.error?.code).toBe(INSUFFICIENT_PRIVILEGE);

            const args = { p_session_id: sessionId };
            const notes = await client.rpc('get_session_manager_notes', args);
            const fields = await client.rpc(
              'get_session_participant_private_fields',
              args,
            );
            if (variant === 'anonymous') {
              expect(notes.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
              expect(fields.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
            } else {
              expect(notes.data).toEqual(isManager ? [NOTES] : []);
              expect(fields.data?.sort(byUserId)).toEqual(
                values
                  .map((actor) => ({
                    user_id: idOf(actor),
                    ...valuesOf(actor),
                  }))
                  .sort(byUserId),
              );
            }

            // 登録済みかどうかは、行を見られる人には見える。
            const expectedRows = rows
              .map((actor) => ({
                user_id: idOf(actor),
                has_character_sheet: true,
              }))
              .sort(byUserId);
            const visible = await client
              .from('session_participants')
              .select('user_id, has_character_sheet')
              .eq('session_id', sessionId);
            expect(visible.data?.sort(byUserId)).toEqual(expectedRows);
            const nested = await client
              .from('game_sessions')
              .select('session_participants(user_id, has_character_sheet)')
              .eq('game_session_id', sessionId)
              .single();
            expect(nested.data?.session_participants.sort(byUserId)).toEqual(
              expectedRows,
            );

            // 画面には、申請中の人を主催者と本人にだけ渡す。
            const detail = await as(variant, () =>
              loadSessionDetailView(sessionId),
            );
            if (!detail.success) throw detail.error;
            const { session } = detail.data;
            expect(session.sessionMemo).toBe(
              isManager ? NOTES.session_memo : undefined,
            );
            expect(
              session.participants
                .map(({ userId, characterSheetUrl, hasCharacterSheet }) => ({
                  user_id: userId,
                  characterSheetUrl,
                  hasCharacterSheet,
                }))
                .sort(byUserId),
            ).toEqual(
              rows
                .map((actor) => ({
                  user_id: idOf(actor),
                  characterSheetUrl: values.some((own) => own === actor)
                    ? valuesOf(actor).character_sheet_url
                    : null,
                  hasCharacterSheet: true,
                }))
                .sort(byUserId),
            );

            if (isManager) {
              const applications = await as(variant, () =>
                getApplications(sessionId),
              );
              if (!applications.success) throw applications.error;
              expect(
                new Map(
                  applications.data.map((row) => [
                    row.userId,
                    row.applicationMessage,
                  ]),
                ),
              ).toEqual(
                new Map(
                  PARTICIPANTS.map((actor) => [
                    idOf(actor),
                    valuesOf(actor).application_message,
                  ]),
                ),
              );
            }

            // 承認される前に取り下げた申請は、申請中と同じ人にだけ見える。確定したあとの辞退は、確定の参加と同じに見える。
            const WITHDRAWALS = [
              {
                label: '一度も承認されていない',
                applied_at: '2026-12-02T00:00:00Z',
                approved_at: null,
                visibleRows: rows,
              },
              {
                label: '確定したあとに申請し直して取り下げた',
                applied_at: '2026-12-02T00:00:00Z',
                approved_at: '2026-12-01T00:00:00Z',
                visibleRows: rows,
              },
              {
                label: '確定したあとに辞退した',
                applied_at: '2026-12-01T00:00:00Z',
                approved_at: '2026-12-02T00:00:00Z',
                visibleRows: PARTICIPANTS,
              },
            ];
            for (const {
              label,
              applied_at,
              approved_at,
              visibleRows,
            } of WITHDRAWALS) {
              const withdrawn = await admin
                .from('session_participants')
                .update({
                  participant_status: 'WITHDRAWN',
                  applied_at,
                  approved_at,
                })
                .eq('session_id', sessionId)
                .eq('user_id', idOf('outsider'));
              expect(withdrawn.error, label).toBeNull();

              const found = await client
                .from('session_participants')
                .select('user_id')
                .eq('session_id', sessionId);
              expect(found.data?.sort(byUserId), label).toEqual(
                visibleRows
                  .map((actor) => ({ user_id: idOf(actor) }))
                  .sort(byUserId),
              );
            }

            for (const target of [NOTES_RPC, PARTICIPANTS_RPC]) {
              completeIntegrationCheck(evidence, target, 'authorization');
              completeIntegrationCheck(evidence, target, 'response');
            }
          },
        );
      },
    );
});
