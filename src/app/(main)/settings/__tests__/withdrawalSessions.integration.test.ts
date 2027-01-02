import { describe, expect, test } from 'vitest';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  confirmedOn,
  jstToUtc,
  KEEPER,
  PLAYER,
  participant,
} from '@/__tests__/helpers/sessionsIntegration';
import {
  WITHDRAWAL_RPC,
  withWithdrawalSessions,
} from '@/__tests__/helpers/withdrawalIntegration';

const CREATOR_KEEPER = participant('creator-only', 'KEEPER');
const EVENING = ['20:00', '23:00'] as const;

describe.sequential('退会の確認に出すセッション', () => {
  test(
    '関わっている終わっていないセッションだけが、開催日の早い順に、中止になるかと人数を付けて返る',
    {
      meta: {
        ledger: {
          caseId: 'settings-withdrawal-sessions',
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
            session_name: '日程が決まっていない卓',
            participants: [
              CREATOR_KEEPER,
              PLAYER,
              participant('outsider', 'PLAYER', 'PENDING'),
              participant('keeper-only', 'PLAYER', 'WITHDRAWN'),
            ],
          },
          {
            session_name: '遅い卓',
            session_phase: 'PREPARATION',
            ...confirmedOn('2099-02-10', ...EVENING),
            participants: [KEEPER, PLAYER],
          },
          {
            session_name: '早い卓',
            session_phase: 'IN_PROGRESS',
            ...confirmedOn('2099-01-10', ...EVENING),
            participants: [CREATOR_KEEPER],
          },
          {
            session_name: '終わった卓',
            session_phase: 'COMPLETED',
            participants: [CREATOR_KEEPER, PLAYER],
          },
          {
            session_name: '中止した卓',
            session_phase: 'CANCELLED',
            participants: [CREATOR_KEEPER, PLAYER],
          },
        ],
        async ({ actors, search }, evidence) => {
          const listAs = async (
            actor: 'creator-only' | 'confirmed-player' | 'outsider',
          ) => {
            const { data, error } = await actors[actor].client.rpc(
              'get_withdrawal_sessions',
            );
            expect(error).toBeNull();
            return data?.map(({ start_at, ...session }) => ({
              ...session,
              start_at:
                start_at === null ? null : new Date(start_at).toISOString(),
            }));
          };

          expect(await listAs('creator-only')).toEqual([
            {
              session_id: search.sessionIdByName.get('早い卓'),
              session_name: '早い卓',
              start_at: jstToUtc('2099-01-10', '20:00'),
              will_cancel: true,
              is_host: true,
              participant_type: 'KEEPER',
              is_pending: false,
              confirmed_count: 0,
              pending_count: 0,
            },
            {
              session_id: search.sessionIdByName.get('遅い卓'),
              session_name: '遅い卓',
              start_at: jstToUtc('2099-02-10', '20:00'),
              will_cancel: false,
              is_host: true,
              participant_type: null,
              is_pending: false,
              confirmed_count: 2,
              pending_count: 0,
            },
            {
              session_id: search.sessionIdByName.get('日程が決まっていない卓'),
              session_name: '日程が決まっていない卓',
              start_at: null,
              will_cancel: true,
              is_host: true,
              participant_type: 'KEEPER',
              is_pending: false,
              confirmed_count: 1,
              pending_count: 1,
            },
          ]);
          // 申請だけの人には、申請中のセッションが返る
          expect(await listAs('outsider')).toEqual([
            {
              session_id: search.sessionIdByName.get('日程が決まっていない卓'),
              session_name: '日程が決まっていない卓',
              start_at: null,
              will_cancel: false,
              is_host: false,
              participant_type: 'PLAYER',
              is_pending: true,
              confirmed_count: 2,
              pending_count: 0,
            },
          ]);
          // 主催者でない人には、ほかの人の申請の数を教えない
          expect(
            (await listAs('confirmed-player'))?.map(
              ({ session_name, pending_count }) => [
                session_name,
                pending_count,
              ],
            ),
          ).toEqual([
            ['遅い卓', 0],
            ['日程が決まっていない卓', 0],
          ]);
          completeIntegrationCheck(
            evidence,
            WITHDRAWAL_RPC.sessions,
            'response',
          );
        },
      );
    },
  );
});
