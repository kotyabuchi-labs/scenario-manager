import { describe, expect, it } from 'vitest';

import { checkScenarioSearchJournal } from './scenarioSearchJournal';

import type {
  FixtureActor,
  FixtureResource,
} from '../../../e2e/fixtures/fixtureSchema';

const KINDS = [
  'creator-only',
  'keeper-only',
  'confirmed-player',
  'outsider',
] as const;
type Kind = (typeof KINDS)[number];

const actor = (kind: Kind) => {
  const index = String(KINDS.indexOf(kind) + 1);
  return {
    kind,
    appUserId: `01J${index.padStart(23, '0')}`,
    authUserId: `00000000-0000-4000-8000-${index.padStart(12, '0')}`,
  };
};
const SCENARIO = '01M00000000000000000000001';
const SESSION = '01K00000000000000000000001';
const TAG = '01T00000000000000000000001';

const actorResources = (): FixtureResource[] =>
  KINDS.flatMap((kind): FixtureResource[] => {
    const { appUserId, authUserId } = actor(kind);
    return [
      { kind: 'auth-user', id: authUserId },
      { kind: 'users', id: appUserId, authUserId },
    ];
  });
const scenario = (id: string, createdBy: Kind): FixtureResource => ({
  kind: 'scenarios',
  id,
  createdBy: actor(createdBy).appUserId,
});
const resources = (): FixtureResource[] => [
  ...actorResources(),
  scenario(SCENARIO, 'creator-only'),
  scenario('01M00000000000000000000002', 'creator-only'),
  { kind: 'tags', id: TAG, name: 'search-tag' },
  { kind: 'scenario_tags', scenarioId: SCENARIO, tagId: TAG },
  {
    kind: 'user_scenario_preferences',
    scenarioId: SCENARIO,
    userId: actor('outsider').appUserId,
  },
  {
    kind: 'game_sessions',
    id: SESSION,
    createdBy: actor('creator-only').appUserId,
  },
  {
    kind: 'session_participants',
    sessionId: SESSION,
    userId: actor('keeper-only').appUserId,
  },
  {
    kind: 'session_links',
    id: '01C00000000000000000000001',
    sessionId: SESSION,
  },
  {
    kind: 'game_schedule_time_blocks',
    id: '01B00000000000000000000001',
    sessionId: SESSION,
    createdBy: actor('creator-only').appUserId,
  },
  {
    kind: 'session_availability_time_blocks',
    id: '01A00000000000000000000001',
    sessionId: SESSION,
    userId: actor('keeper-only').appUserId,
  },
  {
    kind: 'notifications',
    id: '00000000-0000-4000-8000-0000000000a1',
    recipientId: actor('keeper-only').appUserId,
    actorId: actor('confirmed-player').appUserId,
  },
  {
    kind: 'user_follows',
    followerId: actor('outsider').appUserId,
    followeeId: actor('keeper-only').appUserId,
  },
];

const codes = (
  override: {
    caseId?: string;
    operator?: FixtureActor['kind'];
    actors?: FixtureActor[];
    resources?: FixtureResource[];
  } = {},
) => {
  const found: string[] = [];
  checkScenarioSearchJournal(
    {
      claim: {
        caseId: override.caseId ?? 'scenario-search-categories',
        variant: 'confirmed-player',
      },
      actorBindings: [
        { role: 'operator', actor: override.operator ?? 'confirmed-player' },
      ],
      actors: override.actors ?? [...KINDS.map(actor), { kind: 'anonymous' }],
      resources: (override.resources ?? resources()).map((resource) => ({
        resource,
      })),
    },
    (code) => {
      found.push(code);
    },
  );
  return [...new Set(found)];
};

describe('シナリオ検索fixtureのjournalの照合', () => {
  it('複数のシナリオ・タグ・利用者の設定行・セッション・日程・通知・フォローを持つ記録を通す', () => {
    expect(codes()).toEqual([]);
  });

  it.each([
    ['表と違うactorが検索した', { operator: 'outsider' as const }],
    ['表に無いcase', { caseId: 'scenario-search-unknown' }],
  ])('%s記録を拒否する', (_name, override) => {
    expect(codes(override)).toEqual(['ACTOR_BINDINGS_MISMATCH']);
  });

  it('匿名を欠いたactorの組を拒否する', () => {
    expect(codes({ actors: KINDS.map(actor) })).toEqual([
      'ACTOR_ROSTER_INVALID',
    ]);
  });

  it('journalの利用者と結び付かないactorを拒否する', () => {
    const { appUserId } = actor('outsider');
    expect(
      codes({
        resources: resources().map((resource) =>
          resource.kind === 'users' && resource.id === appUserId
            ? { ...resource, authUserId: actor('keeper-only').authUserId }
            : resource,
        ),
      }),
    ).toEqual(['ACTOR_MAPPING_MISMATCH']);
  });

  it.each<[string, FixtureResource[]]>([
    ['検索するシナリオが無い', actorResources()],
    [
      '作成者以外のシナリオを持つ',
      [...resources(), scenario('01M00000000000000000000003', 'outsider')],
    ],
    [
      '使わない種類の行を持つ',
      [
        ...resources(),
        {
          kind: 'feedbacks',
          id: '01F00000000000000000000001',
          userId: actor('outsider').appUserId,
        },
      ],
    ],
    [
      '作成者以外のセッションを持つ',
      [
        ...resources(),
        {
          kind: 'game_sessions',
          id: '01K00000000000000000000002',
          createdBy: actor('outsider').appUserId,
        },
      ],
    ],
  ])('%s記録を拒否する', (_name, value) => {
    expect(codes({ resources: value })).toEqual(['FIXTURE_RESOURCES_MISMATCH']);
  });
});
