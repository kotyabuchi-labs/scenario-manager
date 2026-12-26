import { describe, expect, it } from 'vitest';

import {
  scheduleEvidenceFixture as fixture,
  SCHEDULE_EVIDENCE_TEST_COUNT as TESTS,
} from './fixtures/scheduleCheck';
import { validateScheduleCheckEvidence } from './scheduleCheckEvidence';
import { createScheduleExpectations } from './scheduleCheckExpectations';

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

const codes = (input: Parameters<typeof validateScheduleCheckEvidence>[0]) =>
  validateScheduleCheckEvidence(input).issues.map(({ code }) => code);

describe('日程・参加申請・投票のbrowser実行証跡', () => {
  it('official JSONのproject統合specと@なしtagを全条件へ対応させる', () => {
    const { input } = fixture();
    const before = structuredClone(input);
    expect(validateScheduleCheckEvidence(input)).toEqual({
      issues: [],
      counts: { expected: TESTS, tests: TESTS, passed: TESTS, journals: TESTS },
    });
    expect(input).toEqual(before);
  });
  it('欠落・重複・未知project・異なるtitle/IDを拒否する', () => {
    const { input, specs } = fixture();
    const spec = at(specs, 0);
    spec.tests.pop();
    spec.tests.push(structuredClone(at(spec.tests, 0)));
    at(specs, 1).title = 'fake';
    expect(codes(input)).toEqual(
      expect.arrayContaining([
        'DUPLICATE_RESULT',
        'RESULT_MISSING',
        'SPEC_IDENTITY_MISMATCH',
        'UNKNOWN_RESULT',
      ]),
    );
  });
  it.each([
    'skipped',
    'failed',
    'timedOut',
    'interrupted',
  ])('actual %sを成功にしない', (status) => {
    const { input, data } = fixture();
    at(at(data, 0).result.results, 0).status = status;
    expect(codes(input)).toContain('TEST_NOT_CLEAN_PASS');
  });
  it.each([
    'skip',
    'fixme',
    'fail',
  ])('新しい%sとexpected-failureを拒否する', (type) => {
    const { input, data } = fixture();
    at(data, 0).result.annotations.push({ type });
    at(data, 1).result.expectedStatus = 'failed';
    expect(
      codes(input).filter((code) => code === 'TEST_NOT_CLEAN_PASS'),
    ).toHaveLength(2);
  });
  it.each([
    'unexpected',
    'flaky',
    'skipped',
  ] as const)('集計の%sがある場合も実結果の内訳を返して失敗にする', (status) => {
    const { input, data } = fixture();
    const row = at(data, 0);
    const attempt = at(row.result.results, 0);
    input.report.stats[status] = 1;
    input.report.stats.expected--;
    attempt.status = 'failed';
    const result = validateScheduleCheckEvidence(input);
    expect(result.counts).toEqual({
      expected: TESTS,
      tests: TESTS,
      passed: TESTS - 1,
      journals: TESTS,
    });
    expect(result.issues).toContainEqual({
      code: 'TEST_NOT_CLEAN_PASS',
      subject: row.entry.test.testId,
    });
    expect(result.issues).toContainEqual({
      code: 'REPORT_TESTS_NOT_CLEAN_PASS',
      subject: 'report',
    });
  });
  it('retry成功、attempt追加、runner errorsを拒否する', () => {
    const { input, data } = fixture();
    at(at(data, 0).result.results, 0).retry = 1;
    at(data, 1).result.results.push(
      structuredClone(at(at(data, 1).result.results, 0)),
    );
    expect(codes(input)).toContain('TEST_NOT_CLEAN_PASS');
    input.report.errors.push({ message: 'runner failure' });
    expect(codes(input)).toContain('REPORT_INVALID');
  });
  it('結果tagの@付き、別case、欠落を拒否する', () => {
    for (const tags of [
      ['@case:schedule-confirm-persist', 'variant:creator-only'],
      ['case:other', 'variant:creator-only'],
      [],
    ]) {
      const { input, specs } = fixture();
      at(specs, 0).tags = tags;
      expect(codes(input)).toContain('RESULT_TAG_MISMATCH');
    }
  });
  it('古いrun/lease、欠落・余分・重複journalを拒否する', () => {
    const { input } = fixture();
    at(input.journals, 0).owner.lease.runId = 'abcdef012345';
    input.journals.pop();
    input.journals.push(structuredClone(at(input.journals, 1)));
    expect(codes(input)).toEqual(
      expect.arrayContaining([
        'LEASE_MISMATCH',
        'DUPLICATE_JOURNAL',
        'JOURNAL_MISSING',
        'COUNT_MISMATCH',
      ]),
    );
  });
  it('別actor・偽actor mapping・cleanup attachment不一致を拒否する', () => {
    const { input, data } = fixture();
    const first = at(data, 0);
    const attempt = at(first.result.results, 0);
    attempt.attachments[2] = attachment(
      'fixture-used-actor',
      at(first.actors, 3),
    );
    attempt.attachments[1] = attachment('fixture-cleanup', {
      owner: first.journal.owner,
      result: { status: 'incomplete', remaining: [], issues: [] },
    });
    expect(codes(input)).toEqual(
      expect.arrayContaining([
        'USED_ACTOR_MISMATCH',
        'CLEANUP_ATTACHMENT_MISMATCH',
      ]),
    );
  });
  it('未知journalとcase間で共有されたresourceを拒否する', () => {
    const { input } = fixture();
    at(input.journals, 1).resources = structuredClone(
      at(input.journals, 0).resources,
    );
    const unknown = structuredClone(at(input.journals, 2));
    unknown.owner.caseId = 'unknown-test';
    input.journals.push(unknown);
    expect(codes(input)).toEqual(
      expect.arrayContaining([
        'UNKNOWN_JOURNAL',
        'RESOURCE_SHARED_BETWEEN_CASES',
      ]),
    );
  });

  it('別caseのactor添付と不正なworkerを拒否する', () => {
    const { input, data } = fixture();
    const first = at(data, 0);
    const attempt = at(first.result.results, 0);
    attempt.attachments[0] = attachment('fixture-actors', {
      owner: first.journal.owner,
      actors: [...at(data, 1).actors, { kind: 'anonymous' }],
    });
    attempt.workerIndex++;
    expect(codes(input)).toEqual(
      expect.arrayContaining([
        'ACTOR_MAPPING_MISMATCH',
        'JOURNAL_OWNER_MISMATCH',
      ]),
    );
  });

  it('journalのcleanup不完了・resource残留・actor証跡欠落を拒否する', () => {
    const { input, data } = fixture();
    const first = at(data, 0);
    first.journal.cleanup = { status: 'incomplete', remaining: [], issues: [] };
    at(first.journal.resources, 0).status = 'created';
    at(first.result.results, 0).attachments.shift();
    expect(codes(input)).toEqual(
      expect.arrayContaining([
        'CLEANUP_INCOMPLETE',
        'ACTOR_ATTACHMENT_INVALID',
      ]),
    );
  });

  it('再調整のcaseで、GMが出し直した証拠が欠けると拒否する', () => {
    const { input, data } = fixture();
    const index = input.expected.findIndex(
      ({ caseId }) => caseId === 'session-reschedule-persist',
    );
    expect(codes(input)).toEqual([]);
    at(at(data, index).result.results, 0).attachments.pop();
    expect(codes(input)).toEqual(['USED_ACTOR_MISMATCH']);
  });

  it('申請caseに日程のactor rosterを流用できない', () => {
    const { input, data } = fixture();
    const application = at(data, 4);
    at(application.actors, 1).kind = 'keeper-only';
    at(application.result.results, 0).attachments[0] = attachment(
      'fixture-actors',
      {
        owner: application.journal.owner,
        actors: [...application.actors, { kind: 'anonymous' }],
      },
    );
    expect(codes(input)).toEqual(
      expect.arrayContaining(['ACTOR_ROLES_MISMATCH', 'USED_ACTOR_MISMATCH']),
    );
  });

  it('同じセッションの第三者の行を申請者の所有行に数えない', () => {
    const { input, data } = fixture();
    const application = at(data, 4);
    const applicantId = at(application.actors, 1).appUserId;
    const participant = application.journal.resources.find(
      ({ resource }) =>
        resource.kind === 'session_participants' &&
        resource.userId === applicantId,
    )?.resource;
    if (participant?.kind !== 'session_participants')
      throw new Error('申請者のfixtureがありません。');
    participant.userId = at(application.actors, 3).appUserId;
    expect(codes(input)).toContain(
      'APPLICATION_PARTICIPANT_RESOURCES_MISMATCH',
    );
  });

  it('申請fixtureの主催者所有シナリオの欠落を拒否する', () => {
    const { input, data } = fixture();
    const { journal } = at(data, 4);
    journal.resources = journal.resources.filter(
      ({ resource }) => resource.kind !== 'scenarios',
    );
    expect(codes(input)).toEqual(['APPLICATION_SCENARIO_OWNER_MISMATCH']);
  });

  it('申請の操作でトリガーが作った通知がjournalにあっても照合を通す', () => {
    const { input, data } = fixture();
    const { journal, actors } = at(data, 4);
    journal.resources.push({
      resource: {
        kind: 'notifications',
        id: '22222222-2222-4222-8222-222222222222',
        recipientId: at(actors, 0).appUserId,
        actorId: at(actors, 1).appUserId,
      },
      status: 'removed',
    });
    expect(codes(input)).toEqual([]);
  });

  it('申請fixtureに同じ所有セッションの日程候補が混入しても拒否する', () => {
    const { input, data } = fixture();
    const { journal, actors } = at(data, 4);
    const session = journal.resources.find(
      ({ resource }) => resource.kind === 'game_sessions',
    )?.resource;
    if (session?.kind !== 'game_sessions')
      throw new Error('申請fixtureのセッションがありません。');
    journal.resources.push({
      resource: {
        kind: 'session_availability_time_blocks',
        id: `01P${'0'.repeat(23)}`,
        sessionId: session.id,
        userId: at(actors, 0).appUserId,
      },
      status: 'removed',
    });
    expect(codes(input)).toEqual(['APPLICATION_RESOURCE_KIND_MISMATCH']);
  });
});

describe('日程の必要登録集合', () => {
  it('必要4条件を台帳側から削っても成功にしない', () => {
    const { ledger, discovery } = fixture();
    at(at(ledger.scenarios, 0).cases, 0).executions.pop();
    discovery.tests.splice(3, 1);
    expect(() => createScheduleExpectations(ledger, discovery)).toThrow();
  });
  it.each([
    'planned',
    'repeat',
    'skip',
    'unknown',
    'actor',
  ])('%s登録の混入や不足を拒否する', (kind) => {
    const { ledger, discovery } = fixture();
    const item = at(at(ledger.scenarios, 0).cases, 0);
    if (kind === 'planned') item.status = 'planned';
    if (kind === 'repeat') at(discovery.tests, 0).repeatEachIndex = 1;
    if (kind === 'skip')
      at(discovery.tests, 0).annotations.push({ type: 'skip' });
    if (kind === 'unknown') at(discovery.tests, 0).tags = [];
    if (kind === 'actor')
      at(at(item.executions, 0).actorBindings, 0).actor = 'outsider';
    expect(() => createScheduleExpectations(ledger, discovery)).toThrow();
  });
  it('operatorだけの後続implemented caseもPC/mobileの両登録を要求する', () => {
    const { ledger, discovery } = fixture();
    const cases = at(ledger.scenarios, 0).cases;
    const original = at(cases, 0);
    cases.push({
      ...structuredClone(original),
      caseId: 'schedule-confirm-invalid-input',
      roles: ['operator'],
      executions: original.executions
        .filter(({ variant }) => variant === 'creator-only')
        .map((execution) => ({
          ...execution,
          actorBindings: execution.actorBindings.filter(
            ({ role }) => role === 'operator',
          ),
        })),
    });
    for (const project of ['chromium', 'mobile-chrome']) {
      discovery.tests.push({
        ...structuredClone(at(discovery.tests, 0)),
        testId: `invalid-${project}`,
        project,
        line: 30,
        titlePath: ['日程', 'invalid'],
        tags: [
          '@case:schedule-confirm-invalid-input',
          '@variant:creator-only',
          '@binding:main',
        ],
      });
    }
    const expected = createScheduleExpectations(ledger, discovery);
    expect(expected).toHaveLength(TESTS + 2);
    expect(
      expected
        .filter(({ caseId }) => caseId === 'schedule-confirm-invalid-input')
        .every(
          ({ operator, observer }) =>
            operator === 'creator-only' && observer === undefined,
        ),
    ).toBe(true);
  });

  it.each([
    ['表示だけの case は確定した参加者の操作を認める', 'render', false],
    [
      '書き込みを伴う case は確定した参加者の操作を拒否する',
      'validation',
      true,
    ],
  ] as const)('%s', (_label, aspect, shouldThrow) => {
    const { ledger, discovery } = fixture();
    const cases = at(ledger.scenarios, 0).cases;
    const original = at(cases, 0);
    cases.push({
      ...structuredClone(original),
      caseId: 'schedule-history-read',
      roles: ['operator'],
      checks: [{ ...structuredClone(at(original.checks, 0)), aspect }],
      executions: original.executions
        .filter(({ variant }) => variant === 'creator-only')
        .map((execution) => ({
          ...execution,
          variant: 'confirmed-player',
          actorBindings: [{ role: 'operator', actor: 'confirmed-player' }],
        })),
    });
    for (const project of ['chromium', 'mobile-chrome']) {
      discovery.tests.push({
        ...structuredClone(at(discovery.tests, 0)),
        testId: `history-${project}`,
        project,
        line: 40,
        titlePath: ['日程', 'history'],
        tags: [
          '@case:schedule-history-read',
          '@variant:confirmed-player',
          '@binding:main',
        ],
      });
    }
    if (shouldThrow) {
      expect(() => createScheduleExpectations(ledger, discovery)).toThrow(
        'isolatedの実actor条件が不正です。',
      );
      return;
    }
    expect(
      createScheduleExpectations(ledger, discovery)
        .filter(({ caseId }) => caseId === 'schedule-history-read')
        .map(({ operator, observer }) => [operator, observer]),
    ).toEqual([
      ['confirmed-player', undefined],
      ['confirmed-player', undefined],
    ]);
  });

  it('後続implemented caseも必要集合へ含め、未登録なら拒否する', () => {
    const { ledger, discovery } = fixture();
    const cases = at(ledger.scenarios, 0).cases;
    cases.push({
      ...structuredClone(at(cases, 0)),
      caseId: 'schedule-reject',
      executions: at(cases, 0).executions.filter(
        ({ variant }) => variant === 'creator-only',
      ),
    });
    expect(() => createScheduleExpectations(ledger, discovery)).toThrow();
  });

  it('申請では2つの永続化を保ったまま画面操作のrenderを追加できる', () => {
    const { ledger, discovery } = fixture();
    const item = at(at(ledger.scenarios, 1).cases, 0);
    const check = {
      target:
        'surface:c874aebdc9ba82dbf38dac7811c644c4f07afcbb15affb8ad54373065714ef82',
      aspect: 'render' as const,
      layer: 'browser' as const,
    };
    item.checks.push(check);
    expect(createScheduleExpectations(ledger, discovery)).toHaveLength(TESTS);

    item.checks.push(check);
    expect(() => createScheduleExpectations(ledger, discovery)).toThrow();
    item.checks.pop();
    item.checks.pop();
    item.checks.push({ ...check, target: `surface:${'1'.repeat(64)}` });
    expect(() => createScheduleExpectations(ledger, discovery)).toThrow();
    item.checks.pop();
    item.checks.push({ ...check, layer: 'storybook' });
    expect(() => createScheduleExpectations(ledger, discovery)).toThrow();
    item.checks.pop();
    item.checks.push(check);
    at(item.checks, 0).aspect = 'render';
    expect(() => createScheduleExpectations(ledger, discovery)).toThrow();
  });

  it.each([
    'case',
    'project',
    'fixture',
    'observer',
    'claim',
    'skip',
  ])('参加申請の %s が不足・相違する場合を拒否する', (fault) => {
    const { ledger, discovery } = fixture();
    const application = at(ledger.scenarios, 1);
    const item = at(application.cases, 0);
    if (fault === 'case') {
      application.cases.pop();
      discovery.tests.splice(4, 2);
    } else if (fault === 'project') {
      item.executions.pop();
      discovery.tests.splice(5, 1);
    } else if (fault === 'fixture') {
      item.fixture = 'schedule';
    } else if (fault === 'observer') {
      at(at(item.executions, 0).actorBindings, 1).actor = 'outsider';
    } else if (fault === 'claim') {
      item.checks.pop();
    } else {
      at(discovery.tests, 4).annotations.push({ type: 'skip' });
    }
    expect(() => createScheduleExpectations(ledger, discovery)).toThrow();
  });
});

describe('ログインが切れた参加申請のisolated実行証跡', () => {
  const SIGNED_OUT = 'session-application-signed-out';
  const setup = () => {
    const value = fixture();
    const item = value.ledger.scenarios
      .flatMap(({ cases }) => cases)
      .find(({ caseId }) => caseId === SIGNED_OUT);
    const test = value.discovery.tests.find(({ tags }) =>
      tags.includes(`@case:${SIGNED_OUT}`),
    );
    const evidence = value.data.find(
      ({ entry }) => entry.caseId === SIGNED_OUT,
    );
    if (item === undefined || test === undefined || evidence === undefined)
      throw new Error('fixture不足');
    return { ...value, item, test, evidence };
  };

  it('chromium の登録だけで照合を通す', () => {
    const { ledger, discovery } = setup();
    const projects = createScheduleExpectations(ledger, discovery)
      .filter(({ caseId }) => caseId === SIGNED_OUT)
      .map(({ test }) => test.project);
    expect(projects).toEqual(['chromium']);
  });

  it('mobile-chrome の登録があると拒否する', () => {
    const { ledger, discovery, item, test } = setup();
    item.executions.push({
      ...at(item.executions, 0),
      project: 'mobile-chrome',
    });
    discovery.tests.push({
      ...structuredClone(test),
      testId: 'signed-out-on-mobile',
      project: 'mobile-chrome',
    });
    expect(() => createScheduleExpectations(ledger, discovery)).toThrow(
      'ログインが切れた参加申請',
    );
  });

  it('台帳とテストを同時に消しても拒否する', () => {
    const { ledger, discovery, test } = setup();
    ledger.scenarios = ledger.scenarios.filter(({ cases }) =>
      cases.every(({ caseId }) => caseId !== SIGNED_OUT),
    );
    discovery.tests = discovery.tests.filter((entry) => entry !== test);
    expect(() => createScheduleExpectations(ledger, discovery)).toThrow(
      'ログインが切れた参加申請',
    );
  });

  it('権限の確認を別の観点に替えると拒否する', () => {
    const { ledger, discovery, item } = setup();
    at(item.checks, 0).aspect = 'persist';
    expect(() => createScheduleExpectations(ledger, discovery)).toThrow(
      'ログインが切れた参加申請',
    );
  });

  it('申請者の参加行ができていたら拒否する', () => {
    const { input, evidence } = setup();
    const { journal, actors } = evidence;
    const session = journal.resources.find(
      ({ resource }) => resource.kind === 'game_sessions',
    )?.resource;
    if (session?.kind !== 'game_sessions')
      throw new Error('申請fixtureのセッションがありません。');
    journal.resources.push({
      resource: {
        kind: 'session_participants',
        sessionId: session.id,
        userId: at(actors, 1).appUserId,
      },
      status: 'removed',
    });
    expect(codes(input)).toEqual([
      'APPLICATION_PARTICIPANT_RESOURCES_MISMATCH',
    ]);
  });
});

describe('フィードバック投票のisolated実行証跡', () => {
  it('日程・申請・通知の受け手に加えて独立したフィードバック2件を受け付ける', () => {
    const { input } = fixture();
    expect(validateScheduleCheckEvidence(input)).toEqual({
      issues: [],
      counts: { expected: TESTS, tests: TESTS, passed: TESTS, journals: TESTS },
    });
  });

  it('投票を投稿者の所有行へ取り違えた証跡を拒否する', () => {
    const { input } = fixture();
    const journal = at(input.journals, 7);
    const post = journal.resources.find(
      (entry) => entry.resource.kind === 'feedbacks',
    );
    const vote = journal.resources.find(
      (entry) => entry.resource.kind === 'feedback_votes',
    );
    if (
      post?.resource.kind !== 'feedbacks' ||
      vote?.resource.kind !== 'feedback_votes'
    )
      throw new Error('作者と投票者のfixtureがありません。');
    vote.resource.userId = post.resource.userId;
    expect(codes(input)).toContain('FEEDBACK_VOTE_RESOURCES_MISMATCH');
  });

  it('投票の証跡を通知の受け手のfixtureの証跡として通さない', () => {
    const { input } = fixture();
    const expected = input.expected.find(
      ({ fixture: kind }) => kind === 'feedback-vote',
    );
    if (expected === undefined) throw new Error('fixture不足');
    expected.fixture = 'notification-inbox';
    expect(codes(input)).toEqual(
      expect.arrayContaining([
        'ACTOR_ROLES_MISMATCH',
        'NOTIFICATION_INBOX_RESOURCES_MISMATCH',
      ]),
    );
  });

  describe('要素つきの投稿の case', () => {
    const hiddenCase = () => {
      const { input, data } = fixture();
      const target = data.find(
        ({ entry }) => entry.caseId === 'feedback-element-hidden',
      );
      if (target === undefined) throw new Error('fixture不足');
      return { input, target };
    };

    it('添えた要素の行が無い証跡を拒否する', () => {
      const { input, target } = hiddenCase();
      target.journal.resources = target.journal.resources.filter(
        ({ resource }) => resource.kind !== 'feedback_elements',
      );
      expect(codes(input)).toEqual(['FEEDBACK_ELEMENT_RESOURCES_MISMATCH']);
    });

    it('投稿者がほかの利用者になっている証跡を拒否する', () => {
      const { input, target } = hiddenCase();
      for (const { resource } of target.journal.resources)
        if (resource.kind === 'feedbacks')
          resource.userId = at(target.actors, 1).appUserId;
      expect(codes(input)).toEqual(['FEEDBACK_ELEMENT_RESOURCES_MISMATCH']);
    });

    it('運営で開いて「見えない」ことを確かめる登録を拒否する', () => {
      const { ledger, discovery } = fixture();
      const item = ledger.scenarios
        .flatMap(({ cases }) => cases)
        .find(({ caseId }) => caseId === 'feedback-element-hidden');
      for (const { actorBindings } of item?.executions ?? [])
        for (const binding of actorBindings)
          if (binding.role === 'observer') binding.actor = 'moderator';
      expect(() => createScheduleExpectations(ledger, discovery)).toThrow(
        '実actor条件',
      );
    });

    it('片方の端末の登録が欠けていれば拒否する', () => {
      const { ledger, discovery } = fixture();
      const item = ledger.scenarios
        .flatMap(({ cases }) => cases)
        .find(({ caseId }) => caseId === 'feedback-element-moderator');
      item?.executions.pop();
      discovery.tests = discovery.tests.filter(
        ({ tags, project }) =>
          !tags.includes('@case:feedback-element-moderator') ||
          project !== 'mobile-chrome',
      );
      expect(() => createScheduleExpectations(ledger, discovery)).toThrow(
        '要素つきの投稿',
      );
    });
  });

  describe('シナリオの登録の case', () => {
    const journalOf = (caseId: string) => {
      const { input, data } = fixture();
      const target = data.find(({ entry }) => entry.caseId === caseId);
      if (target === undefined) throw new Error('fixture不足');
      return { input, target };
    };

    it('登録せずに戻る case で、登録されたシナリオが残っていれば拒否する', () => {
      const { input, target } = journalOf('scenario-create-cancel');
      target.journal.resources.push({
        resource: {
          kind: 'scenarios',
          id: `01N${'0'.repeat(23)}`,
          createdBy: at(target.actors, 0).appUserId,
        },
        status: 'removed',
      });
      expect(codes(input)).toContain('SCENARIO_CREATE_RESOURCES_MISMATCH');
    });

    it.each([
      ['登録したシナリオ', ['scenarios', 'scenario_tags']],
      ['シナリオに付けたタグ', ['scenario_tags']],
      ['選べるタグ', ['tags', 'scenario_tags']],
    ])('%s の行が無い証跡を拒否する', (_label, kinds) => {
      const { input, target } = journalOf('scenario-create-persists');
      target.journal.resources = target.journal.resources.filter(
        ({ resource }) => !kinds.includes(resource.kind),
      );
      expect(codes(input)).toEqual(['SCENARIO_CREATE_RESOURCES_MISMATCH']);
    });

    it('片方の端末の登録が欠けていれば拒否する', () => {
      const { ledger, discovery } = fixture();
      const item = ledger.scenarios
        .flatMap(({ cases }) => cases)
        .find(({ caseId }) => caseId === 'scenario-create-cancel');
      item?.executions.pop();
      discovery.tests = discovery.tests.filter(
        ({ tags, project }) =>
          !tags.includes('@case:scenario-create-cancel') ||
          project !== 'mobile-chrome',
      );
      expect(() => createScheduleExpectations(ledger, discovery)).toThrow(
        'シナリオの登録',
      );
    });
  });

  describe('通しの流れの case', () => {
    const journalOf = (caseId = 'session-journey') => {
      const { input, data } = fixture();
      const target = data.find(({ entry }) => entry.caseId === caseId);
      if (target === undefined) throw new Error('fixture不足');
      return { input, target };
    };

    it.each([
      ['シナリオ', ['scenarios']],
      ['セッションと参加者', ['game_sessions', 'session_participants']],
      ['参加者', ['session_participants']],
    ])('%s の行が無い証跡を拒否する', (_label, kinds) => {
      const { input, target } = journalOf();
      target.journal.resources = target.journal.resources.filter(
        ({ resource }) => !kinds.includes(resource.kind),
      );
      expect(codes(input)).toContain('SESSION_JOURNEY_RESOURCES_MISMATCH');
    });

    it('参加者がGMだけの証跡を拒否する', () => {
      const { input, target } = journalOf();
      const player = at(target.actors, 1).appUserId;
      target.journal.resources = target.journal.resources.filter(
        ({ resource }) =>
          resource.kind !== 'session_participants' ||
          resource.userId !== player,
      );
      expect(codes(input)).toEqual(['SESSION_JOURNEY_RESOURCES_MISMATCH']);
    });

    it('未登録から始めた人のお気に入りが無い証跡を拒否する', () => {
      const { input, target } = journalOf('session-journey-newcomer');
      target.journal.resources = target.journal.resources.filter(
        ({ resource }) => resource.kind !== 'user_scenario_preferences',
      );
      expect(codes(input)).toEqual(['SESSION_JOURNEY_RESOURCES_MISMATCH']);
    });

    it('ほかの人のお気に入りしか無い証跡を拒否する', () => {
      const { input, target } = journalOf('session-journey-newcomer');
      for (const { resource } of target.journal.resources)
        if (resource.kind === 'user_scenario_preferences')
          resource.userId = at(target.actors, 0).appUserId;
      expect(codes(input)).toEqual(['SESSION_JOURNEY_RESOURCES_MISMATCH']);
    });

    it('画面から登録した利用者が、別のログインの人の証跡を拒否する', () => {
      const { input, target } = journalOf('session-journey-newcomer');
      const original = at(target.actors, 1);
      for (const { resource } of target.journal.resources)
        if (
          resource.kind === 'users' &&
          resource.authUserId === original.authUserId &&
          resource.id !== original.appUserId
        )
          resource.authUserId = at(target.actors, 0).authUserId;
      expect(codes(input)).toEqual(['SESSION_JOURNEY_RESOURCES_MISMATCH']);
    });

    it('消した元の利用者で申請した証跡を拒否する', () => {
      const { input, target } = journalOf('session-journey-newcomer');
      const original = at(target.actors, 1);
      for (const { resource } of target.journal.resources)
        if (
          resource.kind === 'session_participants' &&
          resource.userId !== at(target.actors, 0).appUserId
        )
          resource.userId = original.appUserId;
      expect(codes(input)).toEqual(['SESSION_JOURNEY_RESOURCES_MISMATCH']);
    });

    it.each([
      'session-journey',
      'session-journey-cancelled',
      'session-journey-newcomer',
    ])('%s の片方の端末の登録が欠けていれば拒否する', (id) => {
      const { ledger, discovery } = fixture();
      const item = ledger.scenarios
        .flatMap(({ cases }) => cases)
        .find(({ caseId }) => caseId === id);
      item?.executions.pop();
      discovery.tests = discovery.tests.filter(
        ({ tags, project }) =>
          !tags.includes(`@case:${id}`) || project !== 'mobile-chrome',
      );
      expect(() => createScheduleExpectations(ledger, discovery)).toThrow(
        '通しの流れ',
      );
    });
  });

  describe('セッション詳細の case', () => {
    const DETAIL_CASE = 'session-detail-close-recruiting-persist';

    it('片方の端末の登録が欠けていれば拒否する', () => {
      const { ledger, discovery } = fixture();
      const item = ledger.scenarios
        .flatMap(({ cases }) => cases)
        .find(({ caseId }) => caseId === DETAIL_CASE);
      item?.executions.pop();
      discovery.tests = discovery.tests.filter(
        ({ tags, project }) =>
          !tags.includes(`@case:${DETAIL_CASE}`) || project !== 'mobile-chrome',
      );
      expect(() => createScheduleExpectations(ledger, discovery)).toThrow(
        'セッション詳細',
      );
    });

    it('見る側の立場を表と違う人に替えると拒否する', () => {
      const { ledger, discovery } = fixture();
      const observer = ledger.scenarios
        .flatMap(({ cases }) => cases)
        .find(({ caseId }) => caseId === DETAIL_CASE)
        ?.executions[0]?.actorBindings.find(({ role }) => role === 'observer');
      if (observer === undefined) throw new Error('fixture不足');
      observer.actor = 'outsider';
      expect(() => createScheduleExpectations(ledger, discovery)).toThrow(
        '実actor条件',
      );
    });

    it('申請者の参加行ができていたら拒否する', () => {
      const { input, data } = fixture();
      const target = data.find(({ entry }) => entry.caseId === DETAIL_CASE);
      if (target === undefined) throw new Error('fixture不足');
      const session = target.journal.resources.find(
        ({ resource }) => resource.kind === 'game_sessions',
      )?.resource;
      if (session?.kind !== 'game_sessions') throw new Error('fixture不足');
      target.journal.resources.push({
        resource: {
          kind: 'session_participants',
          sessionId: session.id,
          userId: at(target.actors, 1).appUserId,
        },
        status: 'removed',
      });
      expect(codes(input)).toEqual([
        'APPLICATION_PARTICIPANT_RESOURCES_MISMATCH',
      ]);
    });
  });

  it('通知の表に無いcaseを通知の受け手のfixtureとして受け付けない', () => {
    const { ledger, discovery } = fixture();
    const item = ledger.scenarios
      .flatMap(({ cases }) => cases)
      .find(({ caseId }) => caseId === 'feedback-vote-round-trip');
    if (item === undefined) throw new Error('fixture不足');
    item.fixture = 'notification-inbox';
    expect(() => createScheduleExpectations(ledger, discovery)).toThrow(
      'fixture',
    );
  });

  describe('PC だけの通知の受け手の case', () => {
    const DESKTOP_ONLY = 'notification-bell-mark-all-read-persists';
    const casesOf = (ledger: ReturnType<typeof fixture>['ledger']) =>
      ledger.scenarios.flatMap(({ cases }) => cases);

    it('chromium の登録だけで照合を通す', () => {
      const { ledger, discovery } = fixture();
      const projects = createScheduleExpectations(ledger, discovery)
        .filter(({ caseId }) => caseId === DESKTOP_ONLY)
        .map(({ test }) => test.project);
      expect(projects).toEqual(['chromium']);
    });

    it('mobile-chrome の登録があると拒否する', () => {
      const { ledger, discovery } = fixture();
      const item = casesOf(ledger).find(
        ({ caseId }) => caseId === DESKTOP_ONLY,
      );
      const test = discovery.tests.find(({ tags }) =>
        tags.includes(`@case:${DESKTOP_ONLY}`),
      );
      if (item === undefined || test === undefined)
        throw new Error('fixture不足');
      const [execution] = item.executions;
      if (execution === undefined) throw new Error('fixture不足');
      item.executions.push({ ...execution, project: 'mobile-chrome' });
      discovery.tests.push({
        ...structuredClone(test),
        testId: 'desktop-only-on-mobile',
        project: 'mobile-chrome',
      });
      expect(() => createScheduleExpectations(ledger, discovery)).toThrow(
        '通知の受け手',
      );
    });

    it('chromium の登録が無いと拒否する', () => {
      const { ledger, discovery } = fixture();
      discovery.tests = discovery.tests.filter(
        ({ tags }) => !tags.includes(`@case:${DESKTOP_ONLY}`),
      );
      expect(() => createScheduleExpectations(ledger, discovery)).toThrow();
    });
  });

  it('片方の端末を除いた新しい登録を拒否する', () => {
    const { ledger, discovery } = fixture();
    const item = ledger.scenarios
      .flatMap(({ cases }) => cases)
      .find(({ caseId }) => caseId === 'feedback-vote-round-trip');
    item?.executions.pop();
    discovery.tests = discovery.tests.filter(
      ({ file, project }) =>
        file !== 'e2e/isolated/feedback-vote.spec.ts' ||
        project !== 'mobile-chrome',
    );
    expect(() => createScheduleExpectations(ledger, discovery)).toThrow();
  });
  it.each([
    'missing-component',
    'missing-surface',
    'unrelated-render',
    'persist',
    'authorization',
    'duplicate',
    'wrong-layer',
  ] as const)('投票の表示契約以外の %s を拒否する', (fault) => {
    const { ledger, discovery } = fixture();
    const item = at(at(ledger.scenarios, 2).cases, 0);
    const component = at(item.checks, 0);
    const surface = at(item.checks, 1);
    switch (fault) {
      case 'missing-component':
        item.checks.shift();
        break;
      case 'missing-surface':
        item.checks.pop();
        break;
      case 'unrelated-render':
        item.checks[1] = {
          ...surface,
          target: `surface:${'1'.repeat(64)}`,
        };
        break;
      case 'persist':
      case 'authorization':
        item.checks[1] = { ...surface, aspect: fault };
        break;
      case 'duplicate':
        item.checks[1] = { ...component };
        break;
      case 'wrong-layer':
        item.checks[1] = { ...surface, layer: 'storybook' };
        break;
    }
    expect(() => createScheduleExpectations(ledger, discovery)).toThrow(
      /投票の両端末の登録または表示/,
    );
  });

  it.each([
    'planned',
    'removed',
  ] as const)('投票のcaseが %s でも両プロジェクトが必須', (status) => {
    const { ledger, discovery } = fixture();
    const scenario = at(ledger.scenarios, 2);
    if (status === 'planned') at(scenario.cases, 0).status = 'planned';
    else ledger.scenarios.splice(2, 1);
    discovery.tests = discovery.tests.filter(
      ({ file }) => file !== 'e2e/isolated/feedback-vote.spec.ts',
    );
    expect(() => createScheduleExpectations(ledger, discovery)).toThrow(
      /投票の必要2条件/,
    );
  });
});
