import { fixtureOwnerTag } from '../../../e2e/fixtures/fixtureManifest';
import { fixtureManifestSchema } from '../../../e2e/fixtures/fixtureSchema';
import { ledgerSchema } from '../../../e2e/ledger/schema';
import { discoverySchema } from '../discoverySchema';
import { createScheduleExpectations } from '../scheduleCheckExpectations';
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
export const scheduleEvidenceFixture = () => {
  const projects = ['chromium', 'mobile-chrome'];
  const variants = [
    'creator-only',
    'keeper-only',
    'applicant',
    'voter',
    'recipient',
  ];
  const isApplication = (variant: string) => variant === 'applicant';
  const isVote = (variant: string) => variant === 'voter';
  const isInbox = (variant: string) => variant === 'recipient';
  // 投票と通知の受け手の case は、見ている側（observer）の利用者を持たない
  const hasObserver = (variant: string) =>
    !isVote(variant) && !isInbox(variant);
  const caseId = (variant: string) =>
    isApplication(variant)
      ? 'session-application-round-trip'
      : isVote(variant)
        ? 'feedback-vote-round-trip'
        : isInbox(variant)
          ? 'notifications-open-marks-read-persists'
          : 'schedule-confirm-persist';
  const testFile = (variant: string) =>
    isApplication(variant)
      ? 'session-application.spec.ts'
      : isVote(variant)
        ? 'feedback-vote.spec.ts'
        : isInbox(variant)
          ? 'notifications.spec.ts'
          : 'schedule.spec.ts';
  const operatorOf = (variant: string) =>
    isVote(variant) ? 'outsider' : isInbox(variant) ? 'applicant' : variant;
  const executions = variants.flatMap((variant) =>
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
                actor: isApplication(variant)
                  ? 'creator-only'
                  : 'confirmed-player',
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
              ({ variant }) => !isApplication(variant) && hasObserver(variant),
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
            caseId: caseId('applicant'),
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
            caseId: caseId('voter'),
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
        scenarioId: 'notifications-page',
        title: '通知の画面',
        cases: [
          {
            caseId: caseId('recipient'),
            title: '押して移ったあとも既読',
            status: 'implemented',
            layer: 'browser',
            fixture: 'notification-inbox',
            roles: ['operator'],
            checks: [
              {
                target:
                  'function:src/app/(main)/notifications/_components/NotificationRow/NotificationRow.tsx#NotificationRow',
                aspect: 'render',
                layer: 'browser',
              },
            ],
            executions: executions.filter(({ variant }) => isInbox(variant)),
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
    tests: executions.map((execution, index) => ({
      testId: `test-${index}`,
      file: `e2e/isolated/${testFile(execution.variant)}`,
      line: execution.variant === 'creator-only' ? 10 : 20,
      column: 3,
      titlePath:
        isApplication(execution.variant) || !hasObserver(execution.variant)
          ? [execution.variant]
          : ['日程', execution.variant],
      project: execution.project,
      repeatEachIndex: 0,
      tags: [
        `@case:${caseId(execution.variant)}`,
        `@variant:${execution.variant}`,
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
      : isInbox(entry.variant)
        ? ['applicant', 'keeper-only']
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
        ...(isInbox(entry.variant)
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
        ...(entry.fixture === 'session-application'
          ? [
              {
                resource: {
                  kind: 'scenarios',
                  id: `01M${String(index + 1).padStart(23, '0')}`,
                  createdBy: at(actors, 0).appUserId,
                },
                status: 'removed',
              },
              ...[0, 1, 2].map((position) => ({
                resource: {
                  kind: 'session_participants',
                  sessionId,
                  userId: at(actors, position).appUserId,
                },
                status: 'removed',
              })),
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
              actors: !hasObserver(entry.variant)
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
          ],
        },
      ],
    };
    return { entry, journal, result, actors };
  });
  const specs = variants.map((variant) => {
    const entries = data.filter(({ entry }) => entry.variant === variant);
    const first = at(entries, 0).entry.test;
    return {
      id: first.testId,
      title: variant,
      file: testFile(variant),
      line: first.line,
      column: first.column,
      tags: [`case:${caseId(variant)}`, `variant:${variant}`, 'binding:main'],
      ok: true,
      tests: entries.map(({ result }) => result),
    };
  });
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
          { title: '日程', file: 'schedule.spec.ts', specs: specs.slice(0, 2) },
        ],
      },
      {
        title: 'session-application.spec.ts',
        file: 'session-application.spec.ts',
        specs: specs.slice(2, 3),
        suites: [],
      },
      {
        title: 'feedback-vote.spec.ts',
        file: 'feedback-vote.spec.ts',
        specs: specs.slice(3, 4),
        suites: [],
      },
      {
        title: 'notifications.spec.ts',
        file: 'notifications.spec.ts',
        specs: specs.slice(4),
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
