import { isNil } from 'ramda';

import { requiresIntegration } from '../e2e/criteria';
import { summarizeRun } from './results';

import type { z } from 'zod';
import type {
  CommonTarget,
  commonEvidenceSchema,
  LedgerCase,
} from '../../e2e/ledger/schema';
import type { Criterion } from '../e2e/criteria';
import type { evaluateCriteriaCoverage } from '../e2e/criteriaCoverage';
import type { readCriteriaLinks } from '../e2e/criteriaLinks';
import type { DocEntry } from './model';
import type { Outcome, readResults } from './results';

type TestSource = { file: string; line: number; title: string; layer: string };
type Evidence = z.infer<typeof commonEvidenceSchema>;
type Source = {
  test: string;
  locations?: Pick<TestSource, 'file' | 'line' | 'title'>[];
  layer: string;
  file: string;
  line?: number;
  result: Outcome;
  variants?: string[];
};
type Point = {
  ref: string;
  target?: string;
  expectation: string;
  linked: boolean;
  reason: string;
  tests: Source[];
  excluded?: boolean;
};
type Input = {
  docs: DocEntry[];
  criteria: ReturnType<typeof evaluateCriteriaCoverage>['criteria'];
  previous: Criterion[];
  targets: CommonTarget[];
  previousTargets: CommonTarget[];
  pending: Record<string, string[]>;
  cases: Map<string, { item: LedgerCase; file: string; tests: TestSource[] }>;
  units: ReturnType<typeof readCriteriaLinks>['evidence'];
  results: ReturnType<typeof readResults>;
};

const unitSource = (test: TestSource, results: Input['results']): Source => ({
  test: test.title,
  file: test.file,
  line: test.line,
  layer: test.layer,
  result: results.unit(test),
});

const scenarioSource = (
  input: Input,
  id: string,
  variants?: string[],
): Source => {
  const source = input.cases.get(id);
  return {
    test: id,
    ...(variants ? { variants } : {}),
    locations:
      source?.tests.map(({ file, line, title }) => ({ file, line, title })) ??
      [],
    file: source?.file ?? '',
    layer: source?.item.layer ?? '',
    result: source ? input.results.scenario(source.item, variants) : '記録なし',
  };
};

const ordinaryPoints = (
  c: Input['criteria'][number],
  input: Input,
): Point[] => {
  const checks = c.checks.length
    ? c.checks
    : [{ ref: c.id, expectation: c.statement, reason: undefined }];
  return checks.map(({ ref, expectation, reason }) => {
    const candidates = c.links.filter((l) => l.id === ref);
    const tests = candidates
      .filter((l) => l.counts)
      .map((l) =>
        'caseId' in l
          ? scenarioSource(input, l.caseId)
          : unitSource({ ...l, title: l.name }, input.results),
      );
    const missing = candidates.length
      ? '必要な検証層または実装済みの case が不足'
      : '対応テストなし';
    return {
      ref,
      expectation,
      linked: tests.length > 0,
      reason: tests.length ? '' : (reason ?? missing),
      tests,
    };
  });
};

const commonDefinitions = (targets: CommonTarget[]) =>
  targets.flatMap((entry) => {
    if ('exempt' in entry) return [];
    return entry.criteria.flatMap<{
      ref: string;
      target: string;
      expectation: string;
      evidence: Evidence[];
      excluded: boolean;
    }>((c) => {
      if ('notApplicable' in c)
        return [
          {
            ref: c.id,
            target: entry.target,
            expectation: c.notApplicable.reason,
            evidence: [],
            excluded: true,
          },
        ];
      return c.conditions.map((q) => ({
        ref: `${c.id}#${q.id}`,
        target: entry.target,
        expectation: q.expectation,
        evidence: q.evidence,
        excluded: false,
      }));
    });
  });

const commonTests = (items: Evidence[], input: Input) =>
  items.flatMap((item) => {
    if ('case' in item)
      return [scenarioSource(input, item.case, item.variants)];
    return input.units
      .filter((t) => t.id === item.unit)
      .map((t) => unitSource({ ...t, title: t.name }, input.results));
  });

const keyOf = (point: Pick<Point, 'ref' | 'target'>) =>
  JSON.stringify([point.target, point.ref]);
const parentOf = (ref: string) => ref.split('#')[0] ?? ref;
const expectedText = (statement: string, expectation: string) =>
  statement === expectation ? statement : `${statement}\n${expectation}`;

export const buildAudit = (input: Input) => {
  const docs = new Map(input.docs.map((d) => [d.file, d.feature]));
  const criteria = new Map(input.criteria.map((c) => [c.id, c]));
  const old = new Map(input.previous.map((c) => [c.id, c]));
  const previous = new Map<string, string>();
  for (const c of input.previous) {
    if (!c.conditions) previous.set(keyOf({ ref: c.id }), c.statement);
    for (const q of c.conditions ?? [])
      previous.set(keyOf({ ref: `${c.id}#${q.id}` }), q.expectation);
  }
  for (const q of commonDefinitions(input.previousTargets))
    previous.set(keyOf(q), q.expectation);
  const previousTargets = new Set(input.previousTargets.map((t) => t.target));

  const points = input.criteria.flatMap((c) =>
    c.scope ? [] : ordinaryPoints(c, input),
  );
  const common = commonDefinitions(input.targets);
  for (const q of common) {
    const c = criteria.get(parentOf(q.ref));
    if (!c?.scope) continue;
    const tests = commonTests(q.evidence, input);
    const linked =
      tests.length > 0 &&
      !input.pending[q.target]?.includes(q.ref) &&
      (!requiresIntegration(c) || tests.some((t) => t.layer === 'integration'));
    points.push({
      ref: q.ref,
      target: q.target,
      expectation: q.expectation,
      excluded: q.excluded,
      tests,
      linked,
      reason: q.excluded
        ? q.expectation
        : linked
          ? ''
          : '入口固有の証拠または必要な層が不足',
    });
  }
  const defined = new Set(points.map(keyOf));
  for (const [target, refs] of Object.entries(input.pending)) {
    for (const ref of refs) {
      if (defined.has(keyOf({ ref, target }))) continue;
      points.push({
        target,
        ref,
        expectation: '',
        linked: false,
        tests: [],
        reason: ref.includes('#')
          ? '不足一覧と現行条件が不一致'
          : '適用判定または条件が未定',
      });
    }
  }

  const rows = points.flatMap((point) => {
    const id = parentOf(point.ref);
    const c = criteria.get(id);
    if (!c) return [];
    const before = old.get(id);
    const original = previous.get(keyOf(point));
    // 適用判定待ちの入口と、比較元に無かった入口には、比べる期待結果が無い。
    const isComparable =
      point.expectation !== '' &&
      (isNil(point.target) || previousTargets.has(point.target));
    const changed =
      !isNil(before) &&
      (before.statement !== c.statement ||
        (isComparable && original !== point.expectation));
    const tests = point.tests;
    const excluded = point.excluded;
    return [
      {
        feature: docs.get(c.file) ?? c.file,
        file: c.file,
        line: c.line,
        id,
        statement: c.statement,
        ...point,
        result: point.linked
          ? summarizeRun(tests.map((t) => t.result))
          : '記録なし',
        registration: excluded
          ? '非適用'
          : point.linked
            ? 'テストあり'
            : '不足',
        review: changed
          ? {
              before: isNil(original)
                ? before.statement
                : expectedText(before.statement, original),
              after: expectedText(c.statement, point.expectation),
              focus: '前提・操作と、期待結果を判定する assertion を確認',
            }
          : null,
      },
    ];
  });
  const documents = input.docs.map((d) => ({
    feature: d.feature,
    file: d.file,
    title: d.title,
    state:
      d.format === 'old'
        ? '未点検（旧形式）'
        : d.criteria.some((c) => criteria.has(c.id))
          ? '点検対象'
          : '有効な要件なし',
  }));
  rows.sort(
    (a, b) =>
      a.feature.localeCompare(b.feature) ||
      a.file.localeCompare(b.file) ||
      a.line - b.line,
  );
  const features = Array.from(new Set(documents.map((d) => d.feature)))
    .sort()
    .map((feature) => {
      const group = rows.filter((row) => row.feature === feature);
      return {
        feature,
        documents: documents.filter((d) => d.feature === feature).length,
        requirements: new Set(group.map((row) => row.id)).size,
        missing: group.filter((row) => row.registration === '不足').length,
        review: group.filter((row) => row.review).length,
      };
    });
  const exemptions = input.targets.flatMap((t) =>
    'exempt' in t ? [{ target: t.target, ...t.exempt }] : [],
  );
  return { documents, features, exemptions, rows };
};
