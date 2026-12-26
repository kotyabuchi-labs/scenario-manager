import { describe, expect, it } from 'vitest';

import {
  createTestRegistrationsFixture,
  discoveredRegistrationsFixture,
} from './fixtures/discoveredRegistrations';
import {
  aggregateSharedSeedResults,
  parseSharedSeedProjectResults,
} from './sharedSeedResults';
import { createSharedSeedSelection } from './sharedSeedSelection';

import type {
  JSONReportSpec,
  JSONReportSuite,
  JSONReportTest,
} from 'playwright/types/testReporter';

const PROJECTS = [
  'chromium',
  'mobile-chrome',
  'chromium-auth',
  'mobile-chrome-auth',
];
const registrations = createTestRegistrationsFixture();
const input = () => ({
  registrations: structuredClone(registrations),
  discovered: discoveredRegistrationsFixture(registrations),
  project: 'chromium',
});
const reportFor = (project: string) => {
  const value = { ...input(), project };
  const selection = createSharedSeedSelection(value);
  const suites: JSONReportSuite[] = selection.entries.map((entry) => {
    const annotations = entry.annotations.map(({ type, description }) =>
      typeof description === 'string' ? { type, description } : { type },
    );
    const file = entry.file.slice(4);
    const root: JSONReportSuite = {
      title: file,
      file,
      line: 0,
      column: 0,
      specs: [],
      suites: [],
    };
    let current = root;
    for (const title of entry.titlePath.slice(0, -1)) {
      const child: JSONReportSuite = {
        title,
        file,
        line: 1,
        column: 1,
        specs: [],
        suites: [],
      };
      current.suites = [child];
      current = child;
    }
    current.specs.push({
      title: entry.titlePath.at(-1) ?? '',
      file,
      line: 1,
      column: 1,
      id: entry.key,
      ok: true,
      tags: [
        `case:${entry.caseId}`,
        `variant:${entry.variant}`,
        `binding:${entry.binding}`,
      ],
      tests: [
        {
          projectName: project,
          projectId: project,
          timeout: 30000,
          status: 'expected',
          expectedStatus: 'passed',
          annotations,
          results: [
            {
              status: 'passed',
              retry: 0,
              errors: [],
              error: undefined,
              annotations,
              workerIndex: 0,
              parallelIndex: 0,
              duration: 1,
              startTime: new Date(0).toISOString(),
              stdout: [],
              stderr: [],
              attachments: [],
            },
          ],
        },
      ],
    });
    return root;
  });
  const report = {
    config: {
      projects: [{ name: project, id: project, retries: 0, repeatEach: 1 }],
    },
    suites,
    errors: [] as unknown[],
    stats: {
      expected: selection.entries.length,
      skipped: 0,
      unexpected: 0,
      flaky: 0,
    },
  };
  const firstSuite = suites[0];
  if (!firstSuite) throw new Error('reportが空です。');
  let current = firstSuite;
  while (current.suites?.[0]) current = current.suites[0];
  const spec = current.specs[0];
  const test = spec?.tests[0];
  const attempt = test?.results[0];
  if (!spec || !test || !attempt) throw new Error('reportが空です。');
  return { value, report, spec, test, attempt };
};

const reportSpecs = (suites: JSONReportSuite[]): JSONReportSpec[] =>
  suites.flatMap((suite) => [
    ...suite.specs,
    ...reportSpecs(suite.suites ?? []),
  ]);

const reportTests = (suites: JSONReportSuite[]): JSONReportTest[] =>
  suites.flatMap((suite) => [
    ...suite.specs.flatMap((spec) => spec.tests),
    ...reportTests(suite.suites ?? []),
  ]);
const withLocation = (test: JSONReportTest, location: unknown) => {
  test.annotations = test.annotations.map((annotation) => ({
    ...annotation,
    location,
  }));
  for (const attempt of test.results)
    attempt.annotations = attempt.annotations.map((annotation) => ({
      ...annotation,
      location,
    }));
};

// 実行を省かない注記。locationの正規化を、成功の結果で確かめるために付ける。
const withNote = (test: JSONReportTest) => {
  test.annotations = [{ type: 'issue', description: '#1' }];
  for (const attempt of test.results)
    attempt.annotations = [{ type: 'issue', description: '#1' }];
};

describe('共有 seed の test の公式JSON結果の照合', () => {
  it('選んだ登録の成功を、現在の目録のfingerprintとともに返す', () => {
    const { value, report } = reportFor('chromium-auth');
    const results = parseSharedSeedProjectResults({ ...value, report });
    expect(results).toHaveLength(2);
    for (const result of results) {
      expect(result.status).toBe('passed');
      expect(
        value.discovered.registered.find((entry) => entry.key === result.key)
          ?.fingerprint,
      ).toBe(result.fingerprint);
    }
  });

  it.each([
    'missing',
    'case',
    'variant',
    'binding',
    'duplicate',
    'leading-at',
  ] as const)('登録済みreportの%sタグ改変を拒否する', (mode) => {
    const { value, report } = reportFor('chromium-auth');
    const spec = reportSpecs(report.suites).find((entry) =>
      entry.tags.some((tag) => tag.startsWith('case:')),
    );
    if (!spec) throw new Error('登録済みreportが空です。');
    if (mode === 'missing') spec.tags = [];
    else if (mode === 'duplicate') spec.tags.push('case:duplicate');
    else if (mode === 'leading-at')
      spec.tags = spec.tags.map((tag) => `@${tag}`);
    else
      spec.tags = spec.tags.map((tag) =>
        tag.startsWith(`${mode}:`) ? `${mode}:different` : tag,
      );
    expect(() => parseSharedSeedProjectResults({ ...value, report })).toThrow();
  });
  it('Playwright 1.57のlocation付きannotationを正規化して受理する', () => {
    const { value, report } = reportFor('mobile-chrome');
    for (const test of reportTests(report.suites)) {
      withNote(test);
      withLocation(test, {
        file: 'C:\\worktree\\e2e\\smoke.spec.ts',
        line: 8,
        column: 10,
      });
    }
    const results = parseSharedSeedProjectResults({ ...value, report });
    expect(results).toHaveLength(3);
    expect(results.every((result) => result.status === 'passed')).toBe(true);
    expect(
      results
        .flatMap((result) => result.annotations)
        .some((annotation) => 'location' in annotation),
    ).toBe(false);
  });

  it.each(
    [
      null,
      {},
      { file: '', line: 8, column: 10 },
      { file: 123, line: 8, column: 10 },
      { file: '/repo/e2e/test.spec.ts', line: 0, column: 10 },
      { file: '/repo/e2e/test.spec.ts', line: 1.5, column: 10 },
      { file: '/repo/e2e/test.spec.ts', line: 8, column: -1 },
      { file: '/repo/e2e/test.spec.ts', line: 8, column: 10, extra: true },
    ].map((location) => ({ location })),
  )('不正なannotation locationを拒否する: $location', ({ location }) => {
    const { value, report } = reportFor('mobile-chrome');
    const test = reportTests(report.suites)[0];
    if (!test) throw new Error('reportが空です。');
    withNote(test);
    withLocation(test, location);
    expect(() => parseSharedSeedProjectResults({ ...value, report })).toThrow();
  });

  it('location正規化後もtestとattemptのannotation identity不一致を拒否する', () => {
    const { value, report } = reportFor('mobile-chrome');
    const test = reportTests(report.suites)[0];
    const attempt = test?.results[0];
    if (!test || !attempt) throw new Error('reportが空です。');
    withNote(test);
    withLocation(test, { file: '/repo/e2e/test.spec.ts', line: 8, column: 10 });
    attempt.annotations = attempt.annotations.map((annotation) => ({
      ...annotation,
      description: '変更した理由',
    }));
    expect(() => parseSharedSeedProjectResults({ ...value, report })).toThrow(
      'annotation',
    );
  });

  it.each([
    'skip',
    'fixme',
  ] as const)('%sで省いた登録を成功に数えない', (type) => {
    const { value, report, test, attempt } = reportFor('chromium');
    test.status = 'skipped';
    test.expectedStatus = 'skipped';
    test.annotations = [{ type }];
    attempt.status = 'skipped';
    attempt.annotations = [{ type }];
    report.stats.expected -= 1;
    report.stats.skipped += 1;
    expect(() => parseSharedSeedProjectResults({ ...value, report })).toThrow(
      'RESULT_FAILED',
    );
  });

  it('各project単独の部分結果を検証し、全4project10件を集約する', () => {
    const projects = PROJECTS.map((project) => {
      const { value, report } = reportFor(project);
      return {
        project,
        results: parseSharedSeedProjectResults({ ...value, report }),
      };
    });
    expect(projects[0]?.results).toHaveLength(3);
    expect(aggregateSharedSeedResults({ ...input(), projects })).toHaveLength(
      10,
    );
    expect(() =>
      aggregateSharedSeedResults({
        ...input(),
        projects: projects.slice(0, 1),
      }),
    ).toThrow('全project');
    expect(() =>
      aggregateSharedSeedResults({
        ...input(),
        projects: [...projects, ...projects.slice(0, 1)],
      }),
    ).toThrow('重複');
  });

  it.each([
    ['duplicate', 'DUPLICATE_RESULT'],
    ['other-project', 'UNKNOWN_RESULT'],
    ['fingerprint', 'RESULT_FINGERPRINT_MISMATCH'],
    ['failed', 'RESULT_FAILED'],
    ['missing', 'RESULT_MISSING'],
  ] as const)('集約する結果の%sを、codeで示して拒否する', (mode, code) => {
    const projects = PROJECTS.map((project) => {
      const { value, report } = reportFor(project);
      return {
        project,
        results: parseSharedSeedProjectResults({ ...value, report }),
      };
    });
    const [first, second] = projects;
    const row = first?.results[0];
    const other = second?.results[0];
    if (!first || !row || !other) throw new Error('fixture不足');
    if (mode === 'duplicate') first.results.push({ ...row });
    if (mode === 'other-project') first.results.push({ ...other });
    if (mode === 'fingerprint') row.fingerprint = '0'.repeat(64);
    if (mode === 'failed') row.status = 'failed';
    if (mode === 'missing') first.results.shift();
    expect(() => aggregateSharedSeedResults({ ...input(), projects })).toThrow(
      code,
    );
  });

  it('CIの指定projectだけを検査し、欠落・重複・他projectを拒否する', () => {
    const verifiedProjects = ['chromium', 'chromium-auth'];
    const projects = verifiedProjects.map((project) => {
      const { value, report } = reportFor(project);
      return {
        project,
        results: parseSharedSeedProjectResults({ ...value, report }),
      };
    });
    const scoped = { ...input(), projects, verifiedProjects };
    const results = aggregateSharedSeedResults(scoped);
    expect(results).toEqual(projects.flatMap(({ results }) => results));
    expect(() =>
      aggregateSharedSeedResults({ ...scoped, projects: projects.slice(0, 1) }),
    ).toThrow('全project');
    expect(() =>
      aggregateSharedSeedResults({
        ...scoped,
        projects: [...projects, ...projects.slice(0, 1)],
      }),
    ).toThrow('重複');
    expect(() =>
      aggregateSharedSeedResults({
        ...scoped,
        verifiedProjects: ['chromium', 'mobile-chrome'],
      }),
    ).toThrow('未知');
    expect(() =>
      aggregateSharedSeedResults({
        ...scoped,
        verifiedProjects: ['chromium', 'chromium'],
      }),
    ).toThrow('重複');
    const [first, second] = projects;
    if (first === undefined || second === undefined)
      throw new Error('fixture不足');
    expect(() =>
      aggregateSharedSeedResults({
        ...scoped,
        projects: [{ ...first, results: first.results.slice(1) }, second],
      }),
    ).toThrow('project結果');
  });

  it.each([
    'errors',
    'stats',
    'unexpected',
    'flaky',
    'retry',
    'attempts',
    'status',
    'expectedStatus',
    'annotation',
    'attemptError',
    'project',
    'unknown',
    'missing',
    'duplicate',
  ] as const)('reportの%s不整合を拒否する', (mode) => {
    const { value, report, spec, test, attempt } = reportFor('chromium');
    if (mode === 'errors') report.errors.push({ message: 'runner-error' });
    if (mode === 'stats') report.stats.expected += 1;
    if (mode === 'unexpected') report.stats.unexpected = 1;
    if (mode === 'flaky') report.stats.flaky = 1;
    if (mode === 'retry') attempt.retry = 1;
    if (mode === 'attempts') test.results.push(attempt);
    if (mode === 'status') attempt.status = 'failed';
    if (mode === 'expectedStatus') test.expectedStatus = 'failed';
    if (mode === 'annotation')
      test.annotations = [{ type: 'skip', description: 'new skip' }];
    if (mode === 'attemptError') attempt.errors.push({ message: 'error' });
    if (mode === 'project') test.projectName = 'mobile-chrome';
    if (mode === 'unknown') spec.title = 'unknown';
    if (mode === 'missing') report.suites.pop();
    if (mode === 'duplicate') {
      const first = report.suites[0];
      if (!first) throw new Error('reportが空です。');
      report.suites[1] = first;
    }
    expect(() => parseSharedSeedProjectResults({ ...value, report })).toThrow();
  });

  it('reportにfingerprintがなくても現在discoveryの不一致を拒否する', () => {
    const { value, report } = reportFor('chromium');
    const first = value.discovered.registered[0];
    if (!first) throw new Error('fixtureが空です。');
    first.fingerprint = '0'.repeat(64);
    expect(() => parseSharedSeedProjectResults({ ...value, report })).toThrow(
      'identity/本文/状態',
    );
  });
});
