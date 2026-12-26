import { uniq } from 'ramda';
import { afterEach, expect, it, vi } from 'vitest';

import { discover } from './discover';
import { bindDiscovery } from './discoveryBindings';
import { createGithubEventGit } from './fixtures/githubEventGit';
import {
  SCHEDULE_EVIDENCE_TEST_COUNT,
  scheduleEvidenceFixture,
} from './fixtures/scheduleCheck';
import * as inventoryModule from './inventory';
import { buildInventory } from './inventory';
import { loadLedger } from './ledger';
import * as requirements from './requirements';
import { validateLedger } from './requirements';
import { prepareScheduleCheck } from './scheduleCheck';
import { loadProductAndStorySources } from './source';
import { projectSurfaceGraph, withSurfaceNodes } from './surfaceProjection';

vi.mock('./discover', () => ({ discover: vi.fn() }));

const roots: ReturnType<typeof createGithubEventGit>[] = [];
afterEach(() => {
  for (const fixture of roots.splice(0)) fixture.cleanup();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

it('実ソースのsurface契約を単独日程入口でも検証する', async () => {
  const fixture = createGithubEventGit();
  roots.push(fixture);
  fixture.write(
    'tsconfig.json',
    JSON.stringify({
      compilerOptions: {
        noLib: true,
        types: [],
        jsx: 'preserve',
        module: 'esnext',
        moduleResolution: 'bundler',
      },
      include: ['src/**/*'],
    }),
  );
  fixture.write(
    'src/app/page.tsx',
    `import { save } from './actions';
export default function Page() { return <main><button data-testid="main-save" onClick={save}>通常位置</button><button data-testid="sticky-save" onClick={save}>固定バー</button></main> }`,
  );
  fixture.write(
    'src/app/Controls.tsx',
    `import { save } from './actions';
export function Controls() { return <main>
<button data-testid="main-save" onClick={save}>通常位置</button><button data-testid="sticky-save" onClick={save}>固定バー</button>
</main> }`,
  );
  fixture.write(
    'src/app/actions.ts',
    `'use server'; export async function save() {}`,
  );
  fixture.write(
    'src/app/Controls.stories.tsx',
    `import { Controls } from './Controls';
export default { component: Controls };
export const Default = { render: () => <Controls /> };`,
  );
  fixture.write(
    'src/app/(main)/sessions/[id]/actions.ts',
    `'use server';
export async function applyToSessionAction() {}
export async function cancelApplicationAction() {}`,
  );

  fixture.write(
    'src/app/(main)/feedback/_components/VoteButton/VoteButton.tsx',
    'export function VoteButton() { return <button onClick={() => {}}>投票</button> }',
  );
  fixture.write(
    'src/components/blocks/NotificationRow/NotificationRow.tsx',
    'export function NotificationRow() { return <li><a href="/">通知</a></li> }',
  );
  fixture.write(
    'src/app/(main)/scenarios/new/page.tsx',
    'export default function ScenarioNewPage() { return <main>登録</main> }',
  );
  fixture.write(
    'src/app/(main)/feedback/[id]/_components/FeedbackElementInfo.tsx',
    'export function FeedbackElementInfo() { return <section>選ばれた要素</section> }',
  );
  fixture.write(
    'src/app/(main)/sessions/(browse)/[id]/page.tsx',
    'export default function SessionDetailPage() { return <main>詳細</main> }',
  );
  fixture.write(
    'src/app/(main)/sessions/history/[id]/page.tsx',
    'export default function SessionHistoryPage() { return <main>履歴</main> }',
  );
  const votePage = 'src/app/(main)/feedback/[id]/page.tsx';
  fixture.write(
    votePage,
    `import { VoteButton } from '../_components/VoteButton/VoteButton';
export default function FeedbackPage() { return <VoteButton /> }`,
  );

  const sourceInventory = buildInventory(
    ...loadProductAndStorySources(fixture.root),
  );
  const value = scheduleEvidenceFixture();
  const confirm = value.ledger.scenarios
    .flatMap(({ cases }) => cases)
    .find(({ caseId }) => caseId === 'schedule-confirm-persist');
  const application = value.ledger.scenarios
    .flatMap(({ cases }) => cases)
    .find(({ caseId }) => caseId === 'session-application-round-trip');
  const vote = value.ledger.scenarios
    .flatMap(({ cases }) => cases)
    .find(({ caseId }) => caseId === 'feedback-vote-round-trip');
  const voteTarget = vote?.checks.find(({ target }) =>
    target.startsWith('surface:'),
  );
  // 通知の受け手とシナリオの登録の case は、それぞれ同じ対象を同じ条件で確かめるので、契約は最初の case から1つ作る
  const inbox = value.ledger.scenarios
    .flatMap(({ cases }) => cases)
    .find(({ fixture: id }) => id === 'notification-inbox');
  const create = value.ledger.scenarios
    .flatMap(({ cases }) => cases)
    .find(({ fixture: id }) => id === 'scenario-create');
  // 要素つきの投稿は case ごとに開く人が違うので、契約の条件は両方の case を合わせる
  const elements = value.ledger.scenarios
    .flatMap(({ cases }) => cases)
    .filter(({ fixture: id }) => id === 'feedback-element');
  const [element] = elements;
  // 通しの流れの case は同じ対象を違う variant で確かめるので、契約の条件は両方の case を合わせる
  const journeys = value.ledger.scenarios
    .flatMap(({ cases }) => cases)
    .filter(({ fixture: id }) => id === 'session-journey');
  const [journey] = journeys;
  if (
    !confirm ||
    !application ||
    !vote ||
    !voteTarget ||
    !inbox ||
    !create ||
    !journey ||
    !element
  )
    throw new Error('隔離検査のfixtureがありません');

  // 投票の合成ルートだけ、厳密な本番契約が要求する固定IDへ差し替える。
  const withVoteTarget = (source: ReturnType<typeof buildInventory>) => {
    const voteBinding = source.surfaceAnalysis.bindings.find(
      ({ entry }) => entry.id === `page:${votePage}`,
    );
    if (!voteBinding) throw new Error('合成した投票のsurfaceがありません');
    return {
      ...source,
      surfaceAnalysis: {
        ...source.surfaceAnalysis,
        bindings: source.surfaceAnalysis.bindings.map((binding) =>
          binding === voteBinding
            ? { ...binding, id: voteTarget.target }
            : binding,
        ),
      },
    };
  };
  const inventory = withVoteTarget(sourceInventory);
  const surfaces = projectSurfaceGraph(inventory).nodes.filter(
    ({ id }) => id !== voteTarget.target,
  );
  expect(surfaces).toHaveLength(2);
  confirm.checks = surfaces.map(({ id }) => ({
    target: id,
    aspect: 'render',
    layer: 'browser',
  }));
  // 提出と再調整の case は、確定の case と同じ対象を別の実行条件で確かめる
  const roundTrips = value.ledger.scenarios
    .flatMap(({ cases }) => cases)
    .filter(({ caseId }) =>
      ['schedule-submit-persist', 'session-reschedule-persist'].includes(
        caseId,
      ),
    );
  if (roundTrips.length !== 2)
    throw new Error('スケジュールの提出と再調整のfixtureがありません');
  for (const roundTrip of roundTrips) roundTrip.checks = confirm.checks;
  value.ledger.profiles = [
    {
      id: 'isolated',
      layer: 'browser',
      executions: ['chromium', 'mobile-chrome'].map((project) => ({
        project,
        runtime: 'next-production',
      })),
    },
  ];
  value.ledger.fixtures = ['schedule', 'session-application'].map((id) => ({
    id,
    actors: [
      'creator-only',
      'keeper-only',
      'applicant',
      'outsider',
      'confirmed-player',
    ],
  }));
  value.ledger.fixtures.push(
    { id: 'feedback-vote', actors: ['creator-only', 'outsider'] },
    { id: 'notification-inbox', actors: ['applicant', 'keeper-only'] },
    { id: 'scenario-create', actors: ['creator-only'] },
    { id: 'session-journey', actors: ['creator-only', 'applicant'] },
    {
      id: 'feedback-element',
      actors: ['creator-only', 'outsider', 'moderator'],
    },
  );
  value.ledger.contracts = [
    confirm,
    application,
    vote,
    inbox,
    create,
    {
      ...journey,
      executions: journeys.flatMap(({ executions }) => executions),
    },
    {
      ...element,
      executions: elements.flatMap(({ executions }) => executions),
    },
  ].flatMap((item) =>
    item.checks.map(({ target, aspect }) => ({
      target,
      classification: aspect === 'render' ? 'support' : 'write',
      requirements: [
        {
          aspect,
          layers: ['browser'],
          expectation: '操作結果を照合する',
          basis: ['docs/fixture.md'],
          executions:
            item === confirm
              ? [
                  ...item.executions,
                  ...roundTrips.flatMap(({ executions }) => executions),
                ]
              : item.executions,
        },
      ],
      notApplicable: [],
    })),
  );
  // ログインが切れた申請は、往復の case と同じ申請の Action の契約に権限の観点を足す
  const signedOut = value.ledger.scenarios
    .flatMap(({ cases }) => cases)
    .find(({ caseId }) => caseId === 'session-application-signed-out');
  const applyContract = value.ledger.contracts.find(
    ({ target }) => target === signedOut?.checks[0]?.target,
  );
  if (!signedOut || !applyContract)
    throw new Error('参加申請の失敗のfixtureがありません');
  applyContract.requirements.push({
    aspect: 'authorization',
    layers: ['browser'],
    expectation: '操作結果を照合する',
    basis: ['docs/fixture.md'],
    executions: signedOut.executions,
  });
  // 詳細の case は、同じページの契約に、それぞれの立場の実行条件を並べる
  const detailCases = value.ledger.scenarios
    .filter(({ scenarioId }) => scenarioId === 'session-detail-persist')
    .flatMap(({ cases }) => cases);
  const detailTarget = detailCases[0]?.checks[0]?.target;
  if (!detailTarget) throw new Error('セッション詳細のfixtureがありません');
  value.ledger.contracts.push({
    target: detailTarget,
    classification: 'support',
    requirements: [
      {
        aspect: 'render',
        layers: ['browser'],
        expectation: '操作結果を照合する',
        basis: ['docs/fixture.md'],
        // 立場の同じ case が複数あるので、重なる実行条件は1つにする
        executions: uniq(detailCases.flatMap(({ executions }) => executions)),
      },
    ],
    notApplicable: [],
  });
  const ledger = value.ledger;
  for (const [name, contents] of Object.entries({
    'profiles.json': ledger.profiles,
    'fixtures.json': ledger.fixtures,
    'contracts/main.json': ledger.contracts,
    'scenarios/main.json': ledger.scenarios,
    'execution-groups.json': ledger.executionGroups,
    'exceptions.json': ledger.exceptions,
  }))
    fixture.write(`e2e/ledger/${name}`, JSON.stringify(contents));
  expect((await loadLedger(fixture.root)).contracts).toHaveLength(11);
  const bindings = bindDiscovery(ledger, [value.discovery]);
  expect(bindings.issues).toEqual([]);
  expect(
    validateLedger({
      inventory: withSurfaceNodes(inventory),
      ledger,
      registrations: bindings.registrations,
    }).issues,
  ).toEqual([]);
  const rawIssues = validateLedger({
    inventory,
    ledger,
    registrations: bindings.registrations,
  }).issues;
  expect(
    rawIssues.filter(({ code }) => code === 'MISSING_TARGET'),
  ).toHaveLength(3);
  expect(
    rawIssues.filter(({ code }) => code === 'UNEXPECTED_CHECK'),
  ).toHaveLength(18);
  vi.mocked(discover).mockResolvedValue(value.discovery);
  const build = inventoryModule.buildInventory;
  vi.spyOn(inventoryModule, 'buildInventory').mockImplementation((...args) =>
    withVoteTarget(build(...args)),
  );

  // 実validatorへ届いた観測を確認し、story contextの省略も検出する。
  const validate = vi.spyOn(requirements, 'validateLedger');
  const expected = await prepareScheduleCheck(fixture.root);
  expect(validate).toHaveBeenCalledOnce();
  const observed = validate.mock.calls[0]?.[0].inventory.surfaceAnalysis;
  const storyId = 'src/app/Controls.stories.tsx#Default';
  expect(observed?.storyReferences).toContainEqual(
    expect.objectContaining({ id: storyId, kind: 'entry' }),
  );
  expect(
    observed?.bindings.filter(
      ({ entry }) => entry.kind === 'storybook' && entry.id === storyId,
    ),
  ).toHaveLength(2);
  expect(
    observed?.diagnostics.filter(
      ({ code }) => code === 'SURFACE_UNRESOLVED_STORY_RENDER',
    ),
  ).toEqual([]);
  expect(expected).toHaveLength(SCHEDULE_EVIDENCE_TEST_COUNT);
  expect(expected.map(({ test }) => test.testId).sort()).toEqual(
    value.discovery.tests.map(({ testId }) => testId).sort(),
  );
}, 30_000);
