import { isNil } from 'ramda';
import { describe, expect, test } from 'vitest';

import { getScenarioDetailViewModel } from '../viewModel';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import { withScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';

import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type {
  RelatedSessionSeed,
  ScenarioSeed,
} from '../../../../../../e2e/fixtures/scenarioSearch';

const PAGE = 'page:src/app/(main)/scenarios/(browse)/[id]/page.tsx';
const PLAYED_COUNT = 'rpc:count_scenario_players';

/** 名前からシナリオの ID を引く。 */
const scenarioIdOf = (
  { search }: ScenarioSearchIntegrationFixture,
  name: string,
) => {
  const id = [...search.nameById].find(([, value]) => value === name)?.[0];
  if (isNil(id)) throw new Error(`シナリオ「${name}」を作っていません。`);
  return id;
};

/** 詳細ページが使う表示データを、利用者の cookie で組み立てる。 */
const openDetail = async (
  fixture: ScenarioSearchIntegrationFixture,
  actor: keyof ScenarioSearchIntegrationFixture['actors'],
  name: string,
) => {
  const detail = await withIntegrationRequest(
    fixture.actors[actor],
    fixture.journal.ownerTag,
    () => getScenarioDetailViewModel(scenarioIdOf(fixture, name)),
  );
  if (isNil(detail)) throw new Error('シナリオの詳細を組み立てられません。');
  expect(detail.scenario.name).toBe(name);
  expect(detail.isLoggedIn).toBe(actor !== 'anonymous');
  return detail;
};

const KEEPER = {
  user: 'keeper-only',
  type: 'KEEPER',
  status: 'CONFIRMED',
} as const;

/**
 * 確定したプレイヤーと、参加をやめた利用者がいるセッション。
 * 作成者は DB ではやめた後も限定のセッションを読めるので、画面の側で除くことを確かめる。
 */
const PARTICIPANTS = [
  KEEPER,
  { user: 'confirmed-player', type: 'PLAYER', status: 'CONFIRMED' },
  { user: 'outsider', type: 'PLAYER', status: 'WITHDRAWN' },
  { user: 'creator-only', type: 'PLAYER', status: 'WITHDRAWN' },
] as const satisfies RelatedSessionSeed['participants'];

const RELATED_SESSIONS: readonly RelatedSessionSeed[] = [
  { session_name: '公開', participants: [KEEPER] },
  {
    session_name: '公開で終わった',
    session_phase: 'COMPLETED',
    participants: [KEEPER],
  },
  {
    session_name: '公開でキャンセル',
    session_phase: 'CANCELLED',
    participants: PARTICIPANTS,
  },
  {
    session_name: '限定',
    visibility: 'FOLLOWERS_ONLY',
    participants: PARTICIPANTS,
  },
  {
    session_name: '限定で申請中',
    visibility: 'FOLLOWERS_ONLY',
    participants: [
      { user: 'confirmed-player', type: 'PLAYER', status: 'PENDING' },
    ],
  },
  {
    session_name: '限定でキャンセル',
    visibility: 'FOLLOWERS_ONLY',
    session_phase: 'CANCELLED',
    participants: PARTICIPANTS,
  },
];

const PUBLIC_SESSIONS = ['公開', '公開で終わった'];
const VISIBLE_SESSIONS = {
  anonymous: PUBLIC_SESSIONS,
  // 作った人でも、GM か参加中でなければ、限定のセッションを出さない。
  'creator-only': PUBLIC_SESSIONS,
  'keeper-only': [...PUBLIC_SESSIONS, '限定'],
  'confirmed-player': [...PUBLIC_SESSIONS, '限定', '限定で申請中'],
  // 参加をやめた利用者には、限定のセッションを出さない。
  outsider: PUBLIC_SESSIONS,
} as const;

describe.sequential('シナリオ詳細の DB の結果', () => {
  for (const variant of [
    'anonymous',
    'creator-only',
    'keeper-only',
    'confirmed-player',
    'outsider',
  ] as const)
    test(
      `関連セッションは、キャンセルを除いた公開のものと自分が参加するものだけになる（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'scenario-detail-sessions',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withScenarioSearchIntegrationFixture(
          context,
          [{ role: 'operator', actor: variant }],
          [
            { name: '開くシナリオ', sessions: RELATED_SESSIONS },
            {
              name: 'ほかのシナリオ',
              sessions: [
                {
                  session_name: 'ほかのシナリオの公開',
                  participants: PARTICIPANTS,
                },
              ],
            },
          ],
          async (fixture, evidence) => {
            const { sessions } = await openDetail(
              fixture,
              variant,
              '開くシナリオ',
            );
            expect(
              sessions.map(({ sessionName }) => sessionName).sort(),
            ).toEqual([...VISIBLE_SESSIONS[variant]].sort());
            completeIntegrationCheck(evidence, PAGE, 'authorization');
          },
        );
      },
    );

  const PLAYED_SCENARIOS: ScenarioSeed[] = [
    {
      name: '二人が遊んだ',
      playedBy: ['confirmed-player', 'outsider'],
      likedBy: ['keeper-only', 'outsider'],
    },
    { name: 'お気に入りだけ', likedBy: ['confirmed-player'] },
    // 絞り込みを忘れると他人の行が自分の記録に見えるよう、行をちょうど1件にする。
    {
      name: '他人だけの記録',
      likedBy: ['outsider'],
      playedBy: ['outsider'],
    },
  ];

  /** 詳細に出す、閲覧者のお気に入り・プレイ済みと、全員のプレイ済みの人数。 */
  const readRecord = async (...args: Parameters<typeof openDetail>) => {
    const { isFavorite, isPlayed, playedCount } = await openDetail(...args);
    return { isFavorite, isPlayed, playedCount };
  };

  for (const variant of ['anonymous', 'confirmed-player'] as const)
    test(
      `プレイ済みの人数はプレイ済みにした利用者だけを数え、お気に入りとプレイ済みは本人の記録だけを返す（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'scenario-detail-played-count',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withScenarioSearchIntegrationFixture(
          context,
          [{ role: 'operator', actor: variant }],
          PLAYED_SCENARIOS,
          async (fixture, evidence) => {
            const isViewerRecorded = variant === 'confirmed-player';
            expect(await readRecord(fixture, variant, '二人が遊んだ')).toEqual({
              isFavorite: false,
              isPlayed: isViewerRecorded,
              playedCount: 2,
            });
            expect(
              await readRecord(fixture, variant, 'お気に入りだけ'),
            ).toEqual({
              isFavorite: isViewerRecorded,
              isPlayed: false,
              playedCount: 0,
            });
            expect(
              await readRecord(fixture, variant, '他人だけの記録'),
            ).toEqual({ isFavorite: false, isPlayed: false, playedCount: 1 });
            completeIntegrationCheck(evidence, PLAYED_COUNT, 'response');
          },
        );
      },
    );

  test(
    '未ログインでは、誰の記録かを読めず、プレイ済みの人数だけを読める',
    {
      meta: {
        ledger: {
          caseId: 'scenario-preference-guest-read',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'anonymous' }],
        PLAYED_SCENARIOS,
        async (fixture, evidence) => {
          const { client } = fixture.actors.anonymous;
          const scenarioId = scenarioIdOf(fixture, '二人が遊んだ');
          const denied = [
            await client.from('user_scenario_preferences').select('*'),
            // 利用者で絞っても、シナリオからたどっても読めない。
            await client
              .from('user_scenario_preferences')
              .select('scenario_id')
              .eq('user_id', fixture.actors.outsider.identity.appUserId),
            await client
              .from('scenarios')
              .select('scenario_id, user_scenario_preferences(user_id)')
              .eq('scenario_id', scenarioId),
          ];
          for (const { data, error } of denied) {
            expect(error?.code).toBe('42501');
            expect(data).toBeNull();
          }

          const { data, error } = await client.rpc('count_scenario_players', {
            p_scenario_ids: [...fixture.search.nameById.keys()],
          });
          expect(error).toBeNull();
          expect(data).toHaveLength(2);
          expect(data).toEqual(
            expect.arrayContaining([
              { scenario_id: scenarioId, played_count: 2 },
              {
                scenario_id: scenarioIdOf(fixture, '他人だけの記録'),
                played_count: 1,
              },
            ]),
          );
          completeIntegrationCheck(evidence, PLAYED_COUNT, 'authorization');
        },
      );
    },
  );
});
