import { fixtureOwnerTag } from '../../../e2e/fixtures/fixtureManifest';
import {
  fixtureManifestSchema,
  scenarioCreateTagName,
} from '../../../e2e/fixtures/fixtureSchema';
import { ledgerSchema } from '../../../e2e/ledger/schema';
import { discoverySchema } from '../discoverySchema';
import {
  FEEDBACK_ELEMENT_CASES,
  FEEDBACK_ELEMENT_ROLES,
} from '../feedbackElementIsolatedPolicy';
import { NOTIFICATION_INBOX_CASES } from '../notificationIsolatedPolicy';
import {
  SCENARIO_CREATE_CASES,
  SCENARIO_CREATE_VARIANT,
  scenarioCreateCase,
} from '../scenarioCreateIsolatedPolicy';
import {
  createScheduleExpectations,
  SCHEDULE_RESCHEDULE,
  SCHEDULE_SUBMIT,
} from '../scheduleCheckExpectations';
import {
  SESSION_DETAIL_CASES,
  SESSION_DETAIL_VARIANT,
  sessionDetailCase,
} from '../sessionDetailIsolatedPolicy';
import {
  SESSION_JOURNEY_CASES,
  SESSION_JOURNEY_NEWCOMER_CASE,
  SESSION_JOURNEY_ROLES,
} from '../sessionJourneyIsolatedPolicy';
import { fixture as environment } from './environment/ownership';

const at = <T>(values: T[], index: number): T => {
  const value = values[index];
  if (value === undefined) throw new Error('fixture不足');
  return value;
};
const attachment = (name: string, value: unknown) => ({
  name,
  contentType: 'application/json',
  body: Buffer.from(JSON.stringify(value)).toString('base64'),
});
const projects = ['chromium', 'mobile-chrome'];
// 通知の受け手の case は照合の表（NOTIFICATION_INBOX_CASES）の行から作る。表に行を足しても、ここと件数を直さずに済む
const inboxKinds = Object.entries(NOTIFICATION_INBOX_CASES).map(
  ([caseId, { variant, projects: only }]) => {
    const kindProjects: readonly string[] = only ?? projects;
    return { caseId, variant, projects: kindProjects };
  },
);
// シナリオの登録の case も、照合の表の行から作る
const createKinds = Object.keys(SCENARIO_CREATE_CASES).map((caseId) => ({
  caseId,
  variant: SCENARIO_CREATE_VARIANT,
  projects,
}));
// 要素つきの投稿の case も、照合の表の行から作る
const elementKinds = Object.entries(FEEDBACK_ELEMENT_CASES).map(
  ([caseId, { variant }]) => ({ caseId, variant, projects }),
);
// セッション詳細の case も、照合の表の行から作る
const detailKinds = Object.keys(SESSION_DETAIL_CASES).map((caseId) => ({
  caseId,
  variant: SESSION_DETAIL_VARIANT,
  projects,
}));
// 実登録の1つ1つ（case と variant の組）。project ごとに1件ずつの test になる
const kinds = [
  { caseId: 'schedule-confirm-persist', variant: 'creator-only', projects },
  { caseId: 'schedule-confirm-persist', variant: 'keeper-only', projects },
  { caseId: 'session-application-round-trip', variant: 'applicant', projects },
  { caseId: 'feedback-vote-round-trip', variant: 'voter', projects },
  ...elementKinds,
  ...inboxKinds,
  {
    caseId: 'session-application-signed-out',
    variant: 'signed-out',
    projects: ['chromium'],
  },
  ...createKinds,
  ...detailKinds,
  ...SESSION_JOURNEY_CASES.map(({ caseId, variant }) => ({
    caseId,
    variant,
    projects,
  })),
  {
    caseId: SCHEDULE_SUBMIT.caseId,
    variant: SCHEDULE_SUBMIT.variant,
    projects,
  },
  {
    caseId: SCHEDULE_RESCHEDULE.caseId,
    variant: SCHEDULE_RESCHEDULE.variant,
    projects,
  },
];
/** fixture の test（と、全部通ったときの成功・journal）の件数。 */
export const SCHEDULE_EVIDENCE_TEST_COUNT = kinds.reduce(
  (sum, kind) => sum + kind.projects.length,
  0,
);

export const scheduleEvidenceFixture = () => {
  const variants = [...new Set(kinds.map(({ variant }) => variant))];
  const isApplication = (variant: string) => variant === 'applicant';
  const isVote = (variant: string) => variant === 'voter';
  const isSubmit = (variant: string) => variant === SCHEDULE_SUBMIT.variant;
  const isReschedule = (variant: string) =>
    variant === SCHEDULE_RESCHEDULE.variant;
  const isInbox = (variant: string) => variant === 'recipient';
  const isSignedOut = (variant: string) => variant === 'signed-out';
  const isCreate = (variant: string) => variant === SCENARIO_CREATE_VARIANT;
  const elementCase = (variant: string) =>
    Object.values(FEEDBACK_ELEMENT_CASES).find(
      (definition) => definition.variant === variant,
    );
  const isElement = (variant: string) => elementCase(variant) !== undefined;
  const isDetail = (variant: string) => variant === SESSION_DETAIL_VARIANT;
  const isJourney = (variant: string) =>
    SESSION_JOURNEY_CASES.some((definition) => definition.variant === variant);
  // 投票・通知の受け手・シナリオの登録・ログインが切れた申請の case は、見ている側（observer）の利用者を持たない
  const hasObserver = (variant: string) =>
    (!isElement(variant) || elementCase(variant)?.observer !== undefined) &&
    !isVote(variant) &&
    !isInbox(variant) &&
    !isCreate(variant) &&
    !isSignedOut(variant);
  const testFile = (variant: string) =>
    isApplication(variant) || isSignedOut(variant)
      ? 'session-application.spec.ts'
      : isVote(variant)
        ? 'feedback-vote.spec.ts'
        : isElement(variant)
          ? 'feedback-element.spec.ts'
          : isInbox(variant)
            ? 'notifications.spec.ts'
            : isCreate(variant)
              ? 'scenario-create.spec.ts'
              : isDetail(variant)
                ? 'session-detail.spec.ts'
                : isJourney(variant)
                  ? 'session-journey.spec.ts'
                  : isSubmit(variant)
                    ? 'schedule-submission.spec.ts'
                    : isReschedule(variant)
                      ? 'session-reschedule.spec.ts'
                      : 'schedule.spec.ts';
  const operatorOf = (variant: string) =>
    isVote(variant)
      ? 'outsider'
      : isInbox(variant) || isSignedOut(variant)
        ? 'applicant'
        : isCreate(variant)
          ? 'creator-only'
          : isSubmit(variant)
            ? SCHEDULE_SUBMIT.operator
            : isReschedule(variant)
              ? SCHEDULE_RESCHEDULE.operator
              : (elementCase(variant)?.operator ?? variant);
  // 詳細の case は同じ variant でも case ごとに立場が違い、通しの流れは立場を表から取るので、下で別に作る
  const executions = variants
    .filter((variant) => !isDetail(variant) && !isJourney(variant))
    .flatMap((variant) =>
      projects.map((project) => ({
        profile: 'isolated',
        project,
        runtime: 'next-production',
        variant,
        actorBindings: [
          { role: 'operator', actor: operatorOf(variant) },
          ...(hasObserver(variant)
            ? [
                {
                  role: 'observer',
                  actor:
                    isApplication(variant) || isSubmit(variant)
                      ? 'creator-only'
                      : (elementCase(variant)?.observer ?? 'confirmed-player'),
                },
              ]
            : []),
        ],
      })),
    );
  const ledger = ledgerSchema.parse({
    schemaVersion: 1,
    profiles: [],
    fixtures: [],
    contracts: [],
    executionGroups: [],
    exceptions: [],
    scenarios: [
      {
        scenarioId: 'schedule',
        title: '日程',
        cases: [
          {
            caseId: 'schedule-confirm-persist',
            title: '保存',
            status: 'implemented',
            layer: 'browser',
            fixture: 'schedule',
            roles: ['operator', 'observer'],
            checks: [
              { target: 'page:sample', aspect: 'persist', layer: 'browser' },
            ],
            executions: executions.filter(
              ({ variant }) =>
                !isApplication(variant) &&
                !isElement(variant) &&
                !isSubmit(variant) &&
                !isReschedule(variant) &&
                hasObserver(variant),
            ),
            testBindings: ['main'],
          },
        ],
      },
      {
        scenarioId: 'session-application',
        title: '参加申請',
        cases: [
          {
            caseId: 'session-application-round-trip',
            title: '申請と取り消し',
            status: 'implemented',
            layer: 'browser',
            fixture: 'session-application',
            roles: ['operator', 'observer'],
            checks: [
              {
                target:
                  'action:src/app/(main)/sessions/[id]/actions.ts#applyToSessionAction',
                aspect: 'persist',
                layer: 'browser',
              },
              {
                target:
                  'action:src/app/(main)/sessions/[id]/actions.ts#cancelApplicationAction',
                aspect: 'persist',
                layer: 'browser',
              },
            ],
            executions: executions.filter(({ variant }) =>
              isApplication(variant),
            ),
            testBindings: ['main'],
          },
        ],
      },
      {
        scenarioId: 'feedback-vote',
        title: '投票',
        cases: [
          {
            caseId: 'feedback-vote-round-trip',
            title: '投票と取り消し',
            status: 'implemented',
            layer: 'browser',
            fixture: 'feedback-vote',
            roles: ['operator'],
            checks: [
              {
                target:
                  'function:src/app/(main)/feedback/_components/VoteButton/VoteButton.tsx#VoteButton',
                aspect: 'render',
                layer: 'browser',
              },
              {
                target:
                  'surface:081b495731149ccd3fe73b75aba763b89d36f11d0c1c0fa957b464cdb888ccd8',
                aspect: 'render',
                layer: 'browser',
              },
            ],
            executions: executions.filter(({ variant }) => isVote(variant)),
            testBindings: ['main'],
          },
        ],
      },
      {
        scenarioId: 'feedback-element',
        title: '要素つきの投稿',
        cases: elementKinds.map((kind) => ({
          caseId: kind.caseId,
          title: kind.caseId,
          status: 'implemented',
          layer: 'browser',
          fixture: 'feedback-element',
          roles: hasObserver(kind.variant)
            ? ['operator', 'observer']
            : ['operator'],
          checks: [
            {
              target:
                'function:src/app/(main)/feedback/[id]/_components/FeedbackElementInfo.tsx#FeedbackElementInfo',
              aspect: 'render',
              layer: 'browser',
            },
          ],
          executions: executions.filter(
            ({ variant }) => variant === kind.variant,
          ),
          testBindings: ['main'],
        })),
      },
      {
        scenarioId: 'notifications-page',
        title: '通知の画面',
        cases: inboxKinds.map((kind) => ({
          caseId: kind.caseId,
          title: kind.caseId,
          status: 'implemented',
          layer: 'browser',
          fixture: 'notification-inbox',
          roles: ['operator'],
          checks: [
            {
              target:
                'function:src/components/blocks/NotificationRow/NotificationRow.tsx#NotificationRow',
              aspect: 'render',
              layer: 'browser',
            },
          ],
          executions: executions.filter(
            ({ variant, project }) =>
              variant === kind.variant && kind.projects.includes(project),
          ),
          testBindings: ['main'],
        })),
      },
      {
        scenarioId: 'scenario-create-page',
        title: 'シナリオの登録画面',
        cases: createKinds.map(({ caseId }) => ({
          caseId,
          title: caseId,
          status: 'implemented',
          layer: 'browser',
          fixture: 'scenario-create',
          roles: ['operator'],
          checks: [
            {
              target: 'page:src/app/(main)/scenarios/new/page.tsx',
              aspect: 'render',
              layer: 'browser',
            },
          ],
          executions: executions.filter(({ variant }) => isCreate(variant)),
          testBindings: ['main'],
        })),
      },
      {
        scenarioId: 'session-detail-persist',
        title: 'セッション詳細で保存したあとの表示',
        cases: Object.entries(SESSION_DETAIL_CASES).map(
          ([caseId, { operator, observer }]) => ({
            caseId,
            title: caseId,
            status: 'implemented',
            layer: 'browser',
            fixture: 'session-application',
            roles: ['operator', ...(observer ? ['observer'] : [])],
            checks: [
              {
                target: 'page:src/app/(main)/sessions/(browse)/[id]/page.tsx',
                aspect: 'render',
                layer: 'browser',
              },
            ],
            executions: projects.map((project) => ({
              profile: 'isolated',
              project,
              runtime: 'next-production',
              variant: SESSION_DETAIL_VARIANT,
              actorBindings: [
                { role: 'operator', actor: operator },
                ...(observer ? [{ role: 'observer', actor: observer }] : []),
              ],
            })),
            testBindings: ['main'],
          }),
        ),
      },
      {
        scenarioId: 'session-journey',
        title: '通しの流れ',
        cases: SESSION_JOURNEY_CASES.map(
          ({ caseId, variant, operator, observer }) => ({
            caseId,
            title: caseId,
            status: 'implemented',
            layer: 'browser',
            fixture: 'session-journey',
            roles: ['operator', 'observer'],
            checks: [
              {
                target: 'page:src/app/(main)/sessions/history/[id]/page.tsx',
                aspect: 'render',
                layer: 'browser',
              },
            ],
            executions: projects.map((project) => ({
              profile: 'isolated',
              project,
              runtime: 'next-production',
              variant,
              actorBindings: [
                { role: 'operator', actor: operator },
                { role: 'observer', actor: observer },
              ],
            })),
            testBindings: ['main'],
          }),
        ),
      },
      {
        scenarioId: 'session-application-failure',
        title: '参加申請の失敗',
        cases: [
          {
            caseId: 'session-application-signed-out',
            title: 'ログインが切れた申請',
            status: 'implemented',
            layer: 'browser',
            fixture: 'session-application',
            roles: ['operator'],
            checks: [
              {
                target:
                  'action:src/app/(main)/sessions/[id]/actions.ts#applyToSessionAction',
                aspect: 'authorization',
                layer: 'browser',
              },
            ],
            executions: executions.filter(
              ({ variant, project }) =>
                isSignedOut(variant) && project === 'chromium',
            ),
            testBindings: ['main'],
          },
        ],
      },
      {
        scenarioId: 'schedule-submission',
        title: 'スケジュールの提出',
        cases: [
          {
            caseId: SCHEDULE_SUBMIT.caseId,
            title: '提出',
            status: 'implemented',
            layer: 'browser',
            fixture: 'schedule',
            roles: ['operator', 'observer'],
            checks: [
              { target: 'page:sample', aspect: 'persist', layer: 'browser' },
            ],
            executions: executions.filter(({ variant }) => isSubmit(variant)),
            testBindings: ['main'],
          },
        ],
      },
      {
        scenarioId: 'session-reschedule',
        title: '日程の再調整',
        cases: [
          {
            caseId: SCHEDULE_RESCHEDULE.caseId,
            title: '再調整',
            status: 'implemented',
            layer: 'browser',
            fixture: 'schedule',
            roles: ['operator', 'observer'],
            checks: [
              { target: 'page:sample', aspect: 'persist', layer: 'browser' },
            ],
            executions: executions.filter(({ variant }) =>
              isReschedule(variant),
            ),
            testBindings: ['main'],
          },
        ],
      },
    ],
  });
  const discovery = discoverySchema.parse({
    schemaVersion: 1,
    profile: 'isolated',
    errors: [],
    projects: projects.map((name) => ({
      name,
      testDir: 'e2e/isolated',
      dependencies: [],
      repeatEach: 1,
    })),
    tests: kinds
      .flatMap((kind) => kind.projects.map((project) => ({ kind, project })))
      .map(({ kind, project }, index) => ({
        testId: `test-${index}`,
        file: `e2e/isolated/${testFile(kind.variant)}`,
        // 同じファイルの case は、表の順に行をずらす
        line: isInbox(kind.variant)
          ? 20 + 10 * inboxKinds.indexOf(kind)
          : isCreate(kind.variant)
            ? 20 +
              10 * createKinds.findIndex(({ caseId }) => caseId === kind.caseId)
            : isElement(kind.variant)
              ? 20 +
                10 *
                  elementKinds.findIndex(({ caseId }) => caseId === kind.caseId)
              : isDetail(kind.variant)
                ? 20 +
                  10 *
                    detailKinds.findIndex(
                      ({ caseId }) => caseId === kind.caseId,
                    )
                : isSignedOut(kind.variant)
                  ? 30
                  : kind.variant === 'creator-only'
                    ? 10
                    : 20,
        column: 3,
        titlePath:
          isInbox(kind.variant) ||
          isCreate(kind.variant) ||
          isDetail(kind.variant)
            ? [kind.caseId]
            : isApplication(kind.variant) ||
                isJourney(kind.variant) ||
                isElement(kind.variant) ||
                isSubmit(kind.variant) ||
                isReschedule(kind.variant) ||
                !hasObserver(kind.variant)
              ? [kind.variant]
              : ['日程', kind.variant],
        project,
        repeatEachIndex: 0,
        tags: [
          `@case:${kind.caseId}`,
          `@variant:${kind.variant}`,
          '@binding:main',
        ],
        expectedStatus: 'passed',
        annotations: [],
        isSetup: false,
      })),
  });
  const expected = createScheduleExpectations(ledger, discovery);
  const lease = environment().lease;
  const data = expected.map((entry, index) => {
    const actorKinds = isVote(entry.variant)
      ? ['creator-only', 'outsider']
      : isElement(entry.variant)
        ? FEEDBACK_ELEMENT_ROLES
        : isInbox(entry.variant)
          ? ['applicant', 'keeper-only']
          : isCreate(entry.variant)
            ? ['creator-only']
            : isJourney(entry.variant)
              ? SESSION_JOURNEY_ROLES
              : [
                  'creator-only',
                  entry.fixture === 'session-application'
                    ? 'applicant'
                    : 'keeper-only',
                  'confirmed-player',
                  'outsider',
                ];
    const actors = actorKinds.map((kind, actor) => ({
      kind,
      authUserId: `00000000-0000-4000-8000-${String(index * 4 + actor + 1).padStart(12, '0')}`,
      appUserId: `01J${String(index * 4 + actor + 1).padStart(23, '0')}`,
    }));
    const owner = {
      lease,
      project: entry.test.project,
      workerIndex: index,
      retry: 0,
      caseId: entry.test.testId,
    };
    const sessionId = `01K${String(index + 1).padStart(23, '0')}`;
    const created = scenarioCreateCase(entry.caseId);
    // 未登録から始めた人が、画面から登録し直した利用者の ID
    const registeredId =
      entry.caseId === SESSION_JOURNEY_NEWCOMER_CASE
        ? `01N${String(index + 1).padStart(23, '0')}`
        : undefined;
    const journal = fixtureManifestSchema.parse({
      schemaVersion: 1,
      owner,
      ownerTag: fixtureOwnerTag(owner),
      resources: [
        ...actors.flatMap((actor) => [
          {
            resource: { kind: 'auth-user', id: actor.authUserId },
            status: 'removed',
          },
          {
            resource: {
              kind: 'users',
              id: actor.appUserId,
              authUserId: actor.authUserId,
            },
            status: 'removed',
          },
        ]),
        ...(created
          ? [
              {
                resource: {
                  kind: 'tags',
                  id: sessionId,
                  name: scenarioCreateTagName(fixtureOwnerTag(owner)),
                },
                status: 'removed',
              },
              ...Array.from({ length: created.scenarios }, () => ({
                resource: {
                  kind: 'scenarios',
                  id: `01M${String(index + 1).padStart(23, '0')}`,
                  createdBy: at(actors, 0).appUserId,
                },
                status: 'removed',
              })),
              ...Array.from({ length: created.tags }, () => ({
                resource: {
                  kind: 'scenario_tags',
                  scenarioId: `01M${String(index + 1).padStart(23, '0')}`,
                  tagId: sessionId,
                },
                status: 'removed',
              })),
            ]
          : isInbox(entry.variant)
            ? [
                // 受け手（actors[0]）あてに、キーパー（actors[1]）のシナリオとセッションから作った通知
                {
                  resource: {
                    kind: 'scenarios',
                    id: `01M${String(index + 1).padStart(23, '0')}`,
                    createdBy: at(actors, 1).appUserId,
                  },
                  status: 'removed',
                },
                {
                  resource: {
                    kind: 'game_sessions',
                    id: sessionId,
                    createdBy: at(actors, 1).appUserId,
                  },
                  status: 'removed',
                },
                {
                  resource: {
                    kind: 'notifications',
                    id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
                    recipientId: at(actors, 0).appUserId,
                    actorId: at(actors, 1).appUserId,
                  },
                  status: 'removed',
                },
              ]
            : isVote(entry.variant)
              ? [
                  {
                    resource: {
                      kind: 'feedbacks',
                      id: sessionId,
                      userId: at(actors, 0).appUserId,
                    },
                    status: 'removed',
                  },
                  {
                    resource: {
                      kind: 'feedback_votes',
                      feedbackId: sessionId,
                      userId: at(actors, 1).appUserId,
                    },
                    status: 'removed',
                  },
                ]
              : isElement(entry.variant)
                ? [
                    {
                      resource: {
                        kind: 'feedbacks',
                        id: sessionId,
                        userId: at(actors, 0).appUserId,
                      },
                      status: 'removed',
                    },
                    {
                      resource: {
                        kind: 'feedback_elements',
                        feedbackId: sessionId,
                      },
                      status: 'removed',
                    },
                  ]
                : [
                    {
                      resource: {
                        kind: 'game_sessions',
                        id: sessionId,
                        createdBy: at(actors, 0).appUserId,
                      },
                      status: 'removed',
                    },
                  ]),
        ...(entry.fixture === 'session-application' || isJourney(entry.variant)
          ? [
              {
                resource: {
                  kind: 'scenarios',
                  id: `01M${String(index + 1).padStart(23, '0')}`,
                  createdBy: at(actors, 0).appUserId,
                },
                status: 'removed',
              },
              // ログインが切れた申請と詳細の case では、申請者（actors[1]）の行ができない
              ...(isSignedOut(entry.variant) ||
              (isDetail(entry.variant) &&
                sessionDetailCase(entry.caseId)?.hasApplicant !== true)
                ? [0, 2]
                : isJourney(entry.variant)
                  ? [0, 1]
                  : [0, 1, 2]
              ).map((position) => ({
                resource: {
                  kind: 'session_participants',
                  sessionId,
                  userId:
                    position === 1 && registeredId !== undefined
                      ? registeredId
                      : at(actors, position).appUserId,
                },
                status: 'removed',
              })),
            ]
          : []),
        ...(registeredId !== undefined
          ? [
              {
                resource: {
                  kind: 'users',
                  id: registeredId,
                  authUserId: at(actors, 1).authUserId,
                },
                status: 'removed',
              },
              {
                resource: {
                  kind: 'user_scenario_preferences',
                  scenarioId: `01M${String(index + 1).padStart(23, '0')}`,
                  userId: registeredId,
                },
                status: 'removed',
              },
            ]
          : []),
      ],
      cleanup: { status: 'complete', remaining: [], issues: [] },
    });
    const result = {
      projectName: entry.test.project,
      projectId: entry.test.project,
      expectedStatus: 'passed',
      status: 'expected',
      annotations: [] as { type: string }[],
      results: [
        {
          status: 'passed',
          workerIndex: index,
          parallelIndex: index % 2,
          retry: 0,
          errors: [] as unknown[],
          annotations: [] as { type: string }[],
          attachments: [
            attachment('fixture-actors', {
              owner,
              actors:
                isVote(entry.variant) ||
                isElement(entry.variant) ||
                isInbox(entry.variant) ||
                isCreate(entry.variant) ||
                isJourney(entry.variant)
                  ? actors
                  : [...actors, { kind: 'anonymous' }],
            }),
            attachment('fixture-cleanup', { owner, result: journal.cleanup }),
            attachment(
              'fixture-used-actor',
              actors.find(({ kind }) => kind === entry.operator),
            ),
            ...actors
              .filter(({ kind }) => kind === entry.observer)
              .map((observer) => attachment('fixture-used-actor', observer)),
            // 再調整の case では、GM もスケジュールを出し直す
            ...actors
              .filter(
                ({ kind }) =>
                  entry.caseId === SCHEDULE_RESCHEDULE.caseId &&
                  kind === 'keeper-only',
              )
              .map((keeper) => attachment('fixture-used-actor', keeper)),
          ],
        },
      ],
    };
    return { entry, journal, result, actors };
  });
  const specs = kinds.map((kind) => {
    const entries = data.filter(
      ({ entry }) =>
        entry.caseId === kind.caseId && entry.variant === kind.variant,
    );
    const first = at(entries, 0).entry.test;
    return {
      id: first.testId,
      title:
        isInbox(kind.variant) ||
        isCreate(kind.variant) ||
        isDetail(kind.variant)
          ? kind.caseId
          : kind.variant,
      file: testFile(kind.variant),
      line: first.line,
      column: first.column,
      tags: [`case:${kind.caseId}`, `variant:${kind.variant}`, 'binding:main'],
      ok: true,
      tests: entries.map(({ result }) => result),
    };
  });
  const specsOf = (file: string) => specs.filter((spec) => spec.file === file);
  const report = {
    config: {
      version: '1.57.0',
      projects: projects.map((name) => ({
        name,
        id: name,
        retries: 0,
        repeatEach: 1,
      })),
    },
    suites: [
      {
        title: 'schedule.spec.ts',
        file: 'schedule.spec.ts',
        specs: [],
        suites: [
          {
            title: '日程',
            file: 'schedule.spec.ts',
            specs: specsOf('schedule.spec.ts'),
          },
        ],
      },
      {
        title: 'session-application.spec.ts',
        file: 'session-application.spec.ts',
        specs: specsOf('session-application.spec.ts'),
        suites: [],
      },
      {
        title: 'feedback-vote.spec.ts',
        file: 'feedback-vote.spec.ts',
        specs: specsOf('feedback-vote.spec.ts'),
        suites: [],
      },
      {
        title: 'feedback-element.spec.ts',
        file: 'feedback-element.spec.ts',
        specs: specsOf('feedback-element.spec.ts'),
        suites: [],
      },
      {
        title: 'notifications.spec.ts',
        file: 'notifications.spec.ts',
        specs: specsOf('notifications.spec.ts'),
        suites: [],
      },
      {
        title: 'scenario-create.spec.ts',
        file: 'scenario-create.spec.ts',
        specs: specsOf('scenario-create.spec.ts'),
        suites: [],
      },
      {
        title: 'session-detail.spec.ts',
        file: 'session-detail.spec.ts',
        specs: specsOf('session-detail.spec.ts'),
        suites: [],
      },
      {
        title: 'session-journey.spec.ts',
        file: 'session-journey.spec.ts',
        specs: specsOf('session-journey.spec.ts'),
        suites: [],
      },
      {
        title: 'schedule-submission.spec.ts',
        file: 'schedule-submission.spec.ts',
        specs: specsOf('schedule-submission.spec.ts'),
        suites: [],
      },
      {
        title: 'session-reschedule.spec.ts',
        file: 'session-reschedule.spec.ts',
        specs: specsOf('session-reschedule.spec.ts'),
        suites: [],
      },
    ],
    errors: [] as unknown[],
    stats: { expected: expected.length, unexpected: 0, flaky: 0, skipped: 0 },
  };
  const input = {
    expected,
    report,
    journals: data.map(({ journal }) => journal),
    lease,
  };
  return { input, data, specs, ledger, discovery };
};
