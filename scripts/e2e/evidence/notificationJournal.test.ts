import { describe, expect, it } from 'vitest';

import { checkNotificationJournal } from './notificationJournal';

import type {
  FixtureActor,
  FixtureResource,
} from '../../../e2e/fixtures/fixtureSchema';
import type { NotificationCaseDefinition } from '../notificationIntegrationPolicy';

const KINDS = [
  'creator-only',
  'keeper-only',
  'applicant',
  'confirmed-player',
  'outsider',
  'moderator',
] as const;
type Kind = (typeof KINDS)[number];

const app = (index: number) => `01J${String(index + 1).padStart(23, '0')}`;
const auth = (index: number) =>
  `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`;
const actor = (kind: Kind) => {
  const index = KINDS.indexOf(kind);
  return { kind, appUserId: app(index), authUserId: auth(index) };
};
const SESSION = '01K00000000000000000000001';
const SCENARIO = '01M00000000000000000000001';
const FEEDBACK = '01F00000000000000000000001';

const definition = (
  override: Partial<NotificationCaseDefinition> = {},
): NotificationCaseDefinition => ({
  operators: { main: 'keeper-only' },
  session: 'created',
  participants: ['creator-only', 'keeper-only', 'confirmed-player'],
  feedback: { vote: true, officialComment: true },
  statusHistory: true,
  ...override,
});

const resources = (): FixtureResource[] => [
  ...KINDS.flatMap((kind): FixtureResource[] => {
    const { appUserId, authUserId } = actor(kind);
    return [
      { kind: 'auth-user', id: authUserId },
      { kind: 'users', id: appUserId, authUserId },
    ];
  }),
  {
    kind: 'scenarios',
    id: SCENARIO,
    createdBy: actor('creator-only').appUserId,
  },
  {
    kind: 'game_sessions',
    id: SESSION,
    createdBy: actor('creator-only').appUserId,
  },
  ...(['creator-only', 'keeper-only', 'confirmed-player'] as const).map(
    (kind): FixtureResource => ({
      kind: 'session_participants',
      sessionId: SESSION,
      userId: actor(kind).appUserId,
    }),
  ),
  {
    kind: 'game_schedule_time_blocks',
    id: '01T00000000000000000000001',
    sessionId: SESSION,
    createdBy: actor('creator-only').appUserId,
  },
  {
    kind: 'session_availability_time_blocks',
    id: '01T00000000000000000000002',
    sessionId: SESSION,
    userId: actor('confirmed-player').appUserId,
  },
  { kind: 'feedbacks', id: FEEDBACK, userId: actor('creator-only').appUserId },
  {
    kind: 'feedback_votes',
    feedbackId: FEEDBACK,
    userId: actor('outsider').appUserId,
  },
  {
    kind: 'feedback_comments',
    id: '01C00000000000000000000001',
    feedbackId: FEEDBACK,
    userId: actor('moderator').appUserId,
  },
  // Action がサーバーで ID を作ったコメント。件数には数えない。
  {
    kind: 'feedback_comments',
    id: '01C00000000000000000000002',
    feedbackId: FEEDBACK,
    userId: actor('outsider').appUserId,
  },
  {
    kind: 'feedback_status_history',
    feedbackId: FEEDBACK,
    changedAt: '2026-12-13T00:00:00.000+00:00',
    changedBy: actor('moderator').appUserId,
  },
  {
    kind: 'notifications',
    id: '22222222-2222-4222-8222-222222222222',
    recipientId: actor('creator-only').appUserId,
    actorId: actor('moderator').appUserId,
  },
];

const input = (
  override: {
    definition?: NotificationCaseDefinition;
    resources?: FixtureResource[];
    actors?: FixtureActor[];
    operator?: FixtureActor['kind'];
    actorBindings?: { role: string; actor: string }[];
  } = {},
) => ({
  definition: override.definition ?? definition(),
  claim: { caseId: 'notification-case', variant: 'main' },
  actorBindings: override.actorBindings ?? [
    { role: 'operator', actor: override.operator ?? 'keeper-only' },
  ],
  actors: override.actors ?? [
    ...KINDS.map(actor),
    { kind: 'anonymous' as const },
  ],
  resources: (override.resources ?? resources()).map((resource) => ({
    resource,
  })),
});

const codes = (value: ReturnType<typeof input>) => {
  const found: string[] = [];
  checkNotificationJournal(value, (code) => {
    found.push(code);
  });
  return [...new Set(found)];
};

const without = (predicate: (resource: FixtureResource) => boolean) =>
  resources().filter((resource) => !predicate(resource));

describe('通知fixtureのjournalの照合', () => {
  it('定義どおりの資源と、Actionやトリガーが作った数えない資源を通す', () => {
    expect(codes(input())).toEqual([]);
  });

  describe('画面の要素を添えた投稿', () => {
    const withElement = definition({
      feedback: { vote: true, officialComment: true, element: true },
    });
    const element: FixtureResource = {
      kind: 'feedback_elements',
      feedbackId: FEEDBACK,
    };

    it('定義が要素を持つなら、投稿に付いた要素の行を通す', () => {
      expect(
        codes(
          input({
            definition: withElement,
            resources: [...resources(), element],
          }),
        ),
      ).toEqual([]);
    });

    it.each([
      ['定義に無い要素の行', definition(), [...resources(), element]],
      ['要素の行が無いこと', withElement, resources()],
      [
        '別の投稿に付いた要素の行',
        withElement,
        [
          ...resources(),
          { ...element, feedbackId: '01F99999999999999999999999' },
        ],
      ],
    ] satisfies [
      string,
      NotificationCaseDefinition,
      FixtureResource[],
    ][])('%sを拒否する', (_, value, list) => {
      expect(codes(input({ definition: value, resources: list }))).toContain(
        'FIXTURE_RESOURCES_MISMATCH',
      );
    });
  });

  it('退会でnullになった通知の相手と、状態を変えた人を通す', () => {
    expect(
      codes(
        input({
          resources: resources().map((resource) =>
            resource.kind === 'notifications'
              ? { ...resource, actorId: null }
              : resource.kind === 'feedback_status_history'
                ? { ...resource, changedBy: null }
                : resource,
          ),
        }),
      ),
    ).toEqual([]);
  });

  it('RPCで作るcaseはシナリオを持たず、RPCが作った参加者と照合する', () => {
    const rpc = without(
      (resource) =>
        resource.kind === 'scenarios' ||
        (resource.kind === 'session_participants' &&
          resource.userId === actor('keeper-only').appUserId),
    );
    expect(
      codes(
        input({
          definition: definition({
            session: 'rpc',
            participants: ['creator-only', 'confirmed-player'],
          }),
          resources: rpc,
        }),
      ),
    ).toEqual([]);
    expect(
      codes(
        input({
          definition: definition({
            session: 'rpc',
            participants: ['creator-only', 'confirmed-player'],
          }),
          resources: [
            ...rpc,
            {
              kind: 'scenarios',
              id: SCENARIO,
              createdBy: actor('creator-only').appUserId,
            },
          ],
        }),
      ),
    ).toEqual(['FIXTURE_RESOURCES_MISMATCH']);
  });

  describe('表が役割の組を持つ variant', () => {
    const PAIR = [
      { role: 'operator', actor: 'keeper-only' },
      { role: 'co-operator', actor: 'creator-only' },
    ] as const;
    const paired = definition({ operators: { main: PAIR } });

    it('台帳の組が表と一致すれば通す', () => {
      expect(
        codes(input({ definition: paired, actorBindings: [...PAIR] })),
      ).toEqual([]);
    });

    it.each([
      ['足りない', [PAIR[0]]],
      ['余る', [...PAIR, { role: 'player', actor: 'confirmed-player' }]],
      ['違う利用者', [PAIR[0], { role: 'co-operator', actor: 'outsider' }]],
      ['違う役割', [PAIR[0], { role: 'player', actor: 'creator-only' }]],
    ])('台帳の組が表より%sと止める', (_, actorBindings) => {
      expect(
        codes(input({ definition: paired, actorBindings: [...actorBindings] })),
      ).toEqual(['ACTOR_BINDINGS_MISMATCH']);
    });
  });

  it('表と違うactorが操作したことにしない', () => {
    expect(codes(input({ operator: 'creator-only' }))).toEqual([
      'ACTOR_BINDINGS_MISMATCH',
    ]);
  });

  it.each([
    [
      'missing-moderator',
      [
        ...KINDS.filter((kind) => kind !== 'moderator').map(actor),
        { kind: 'anonymous' as const },
      ],
    ],
    [
      'same-user',
      [...KINDS.map(actor), { kind: 'anonymous' as const }].map((entry) =>
        entry.kind === 'moderator'
          ? { ...entry, appUserId: actor('outsider').appUserId }
          : entry,
      ),
    ],
  ])('%sのactorの組を拒否する', (_, actors) => {
    expect(codes(input({ actors }))).toContain('ACTOR_ROSTER_INVALID');
  });

  it('journalに無い利用者をactorにしない', () => {
    expect(
      codes(
        input({
          resources: without(
            (resource) =>
              resource.kind === 'users' &&
              resource.id === actor('applicant').appUserId,
          ),
        }),
      ),
    ).toContain('ACTOR_MAPPING_MISMATCH');
  });

  it.each([
    [
      'feedback-author',
      (resource: FixtureResource): FixtureResource =>
        resource.kind === 'feedbacks'
          ? { ...resource, userId: actor('outsider').appUserId }
          : resource,
    ],
    [
      'participant',
      (resource: FixtureResource): FixtureResource =>
        resource.kind === 'session_participants' &&
        resource.userId === actor('keeper-only').appUserId
          ? { ...resource, userId: actor('outsider').appUserId }
          : resource,
    ],
    [
      'time-block-session',
      (resource: FixtureResource): FixtureResource =>
        resource.kind === 'game_schedule_time_blocks'
          ? { ...resource, sessionId: '01K99999999999999999999999' }
          : resource,
    ],
    [
      'availability-session',
      (resource: FixtureResource): FixtureResource =>
        resource.kind === 'session_availability_time_blocks'
          ? { ...resource, sessionId: '01K99999999999999999999999' }
          : resource,
    ],
    [
      'session-creator',
      (resource: FixtureResource): FixtureResource =>
        resource.kind === 'game_sessions'
          ? { ...resource, createdBy: actor('keeper-only').appUserId }
          : resource,
    ],
  ])('%sが定義と違う行を拒否する', (_, change) => {
    expect(codes(input({ resources: resources().map(change) }))).toContain(
      'SESSION_ACTOR_MISMATCH',
    );
  });

  it.each([
    [
      'status-history-not-allowed',
      definition({ statusHistory: false }),
      resources(),
    ],
    [
      'vote-missing',
      definition(),
      without((resource) => resource.kind === 'feedback_votes'),
    ],
    [
      'official-comment-missing',
      definition(),
      without(
        (resource) =>
          resource.kind === 'feedback_comments' &&
          resource.userId === actor('moderator').appUserId,
      ),
    ],
    [
      'feedback-not-allowed',
      definition({ feedback: null, statusHistory: false }),
      without((resource) => resource.kind === 'feedback_status_history'),
    ],
    [
      'unknown-kind',
      definition(),
      [
        ...resources(),
        { kind: 'tags', id: '01G00000000000000000000001', name: 'tag' },
      ],
    ],
    [
      'second-session',
      definition(),
      [
        ...resources(),
        {
          kind: 'game_sessions',
          id: '01K00000000000000000000002',
          createdBy: actor('creator-only').appUserId,
        },
      ],
    ],
    [
      'child-of-other-feedback',
      definition(),
      [
        ...resources(),
        // 数えないコメントでも、別のフィードバックの子は拒否する。
        {
          kind: 'feedback_comments',
          id: '01C00000000000000000000009',
          feedbackId: '01F99999999999999999999999',
          userId: actor('applicant').appUserId,
        },
      ],
    ],
    [
      'comment-by-stranger',
      definition(),
      [
        ...resources(),
        {
          kind: 'feedback_comments',
          id: '01C00000000000000000000008',
          feedbackId: FEEDBACK,
          userId: '01J99999999999999999999999',
        },
      ],
    ],
    [
      'notification-to-stranger',
      definition(),
      [
        ...resources(),
        {
          kind: 'notifications',
          id: '33333333-3333-4333-8333-333333333333',
          recipientId: '01J99999999999999999999999',
          actorId: null,
        },
      ],
    ],
    [
      'notification-by-stranger',
      definition(),
      [
        ...resources(),
        {
          kind: 'notifications',
          id: '33333333-3333-4333-8333-333333333333',
          recipientId: actor('outsider').appUserId,
          actorId: '01J99999999999999999999999',
        },
      ],
    ],
    [
      'time-block-by-stranger',
      definition(),
      resources().map((resource) =>
        resource.kind === 'game_schedule_time_blocks'
          ? { ...resource, createdBy: '01J99999999999999999999999' }
          : resource,
      ),
    ],
    [
      'availability-by-stranger',
      definition(),
      resources().map((resource) =>
        resource.kind === 'session_availability_time_blocks'
          ? { ...resource, userId: '01J99999999999999999999999' }
          : resource,
      ),
    ],
    [
      'status-changed-by-member',
      definition(),
      resources().map((resource) =>
        resource.kind === 'feedback_status_history'
          ? { ...resource, changedBy: actor('outsider').appUserId }
          : resource,
      ),
    ],
  ] satisfies [
    string,
    NotificationCaseDefinition,
    FixtureResource[],
  ][])('%sの資源を拒否する', (_, value, list) => {
    expect(codes(input({ definition: value, resources: list }))).toContain(
      'FIXTURE_RESOURCES_MISMATCH',
    );
  });

  it('投稿者による状態の履歴は、投稿者が操作する case だけで許す', () => {
    const editedByAuthor = resources().map((resource) =>
      resource.kind === 'feedback_status_history'
        ? { ...resource, changedBy: actor('creator-only').appUserId }
        : resource,
    );

    expect(codes(input({ resources: editedByAuthor }))).toContain(
      'FIXTURE_RESOURCES_MISMATCH',
    );
    expect(
      codes(input({ resources: editedByAuthor, operator: 'creator-only' })),
    ).not.toContain('FIXTURE_RESOURCES_MISMATCH');
  });
});
