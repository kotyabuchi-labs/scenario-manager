import { isNil } from 'ramda';
import { z } from 'zod';

import {
  CRITERIA_ID,
  REQUIREMENTS_DIR,
  readRequirementsFrom,
} from './criteria';
import { parseArtifact } from './ledgerArtifacts';
import { criterionDowngradeDelta, criterionScopeDelta } from './policy';
import {
  evaluateScopedCriteria,
  scopedMissing,
  scopedPendingKey,
  scopedPendingSchema,
  scopedTargetKey,
} from './scopedCriteria';
import {
  readRevisionDirectoryNames,
  readRevisionFile,
} from './trustedRevision';

import type { LedgerCase, LedgerIssue } from '../../e2e/ledger/schema';
import type { Criterion, readRequirements } from './criteria';
import type { readCriteriaLinks } from './criteriaLinks';
import type { ScopedInput } from './scopedCriteria';

export const CRITERIA_PENDING_PATH = 'e2e/ledger/criteria-pending.json';

const pendingSchema = z.strictObject({
  schemaVersion: z.literal(2),
  ids: z.array(z.string().regex(CRITERIA_ID)),
  scoped: z.array(scopedPendingSchema),
});
const historicalPendingSchema = z.union([
  pendingSchema,
  z.strictObject({
    schemaVersion: z.literal(1),
    ids: z.array(z.string().regex(CRITERIA_ID)),
  }),
]);

type CriteriaPending = z.infer<typeof pendingSchema>;
type HistoricalPending = z.infer<typeof historicalPendingSchema>;
type Requirements = ReturnType<typeof readRequirements>;
type CriteriaLinks = ReturnType<typeof readCriteriaLinks>;
type CaseLink = Pick<LedgerCase, 'caseId' | 'layer' | 'status'> & {
  id: string;
  file: string;
};
type TestLink = CriteriaLinks['links'][number];
type CoverageLink = (CaseLink | TestLink) & { counts: boolean };
type CriterionCoverage = Criterion & {
  links: CoverageLink[];
  layers: Partial<
    Record<CoverageLink['layer'], { links: number; qualifying: number }>
  >;
};
type CriteriaState = {
  requirements: Requirements;
  testLinks: CriteriaLinks;
  caseLinks: CaseLink[];
  scopedInput?: ScopedInput;
};

const location = ({ file, line }: Pick<Criterion, 'file' | 'line'>) =>
  `${file}:${line}`;

export const parseCriteriaPending = (contents: string) =>
  pendingSchema.parse(parseArtifact(contents, CRITERIA_PENDING_PATH));

/** 要件と不足基準を同じ固定コミットから読む。 */
export const readCriteriaComparison = (root: string, revision: string) => {
  const requirements = readRequirementsFrom({
    names: () => readRevisionDirectoryNames(root, revision, REQUIREMENTS_DIR),
    read: (file) => {
      const contents = readRevisionFile(root, revision, file);
      if (isNil(contents)) throw new Error('比較元に要件定義書がありません');
      return contents;
    },
  });
  const contents = readRevisionFile(root, revision, CRITERIA_PENDING_PATH);
  return {
    requirements,
    pending: isNil(contents)
      ? undefined
      : historicalPendingSchema.parse(
          parseArtifact(contents, CRITERIA_PENDING_PATH),
        ),
  };
};

/** activeの要件に対する結び付き、不足、比較元からの降格を判定する。 */
export const evaluateCriteriaCoverage = (
  state: CriteriaState,
  base: { requirements: Requirements; pending: HistoricalPending | undefined },
) => {
  const { requirements, testLinks, caseLinks } = state;
  const issues: LedgerIssue[] = [
    ...requirements.problems.map((problem) => ({
      code: 'INVALID_REQUIREMENTS',
      subject: location(problem),
      message: problem.message,
    })),
    ...base.requirements.problems.map((problem) => ({
      code: 'INVALID_BASE_REQUIREMENTS',
      subject: location(problem),
      message: `比較元の要件定義書: ${problem.message}`,
    })),
    ...testLinks.problems.map((problem) => ({
      code: 'INVALID_CRITERIA_META',
      subject: location(problem),
      message: problem.message,
    })),
  ];
  const current = new Map(
    requirements.entries
      .filter((entry) => entry.kind !== 'decision')
      .map((entry) => [entry.id, entry]),
  );
  const active = new Map<string, CriterionCoverage>();
  for (const entry of current.values()) {
    if (entry.status === 'active')
      active.set(entry.id, { ...entry, links: [], layers: {} });
  }
  for (const link of [...caseLinks, ...testLinks.links]) {
    const covered = active.get(link.id);
    if (isNil(covered)) {
      const entry = current.get(link.id);
      const at =
        'caseId' in link
          ? `${link.file}#${link.caseId} (satisfies)`
          : location(link);
      const problem = isNil(entry)
        ? '要件定義書にありません'
        : ` ${entry.status} です`;
      issues.push({
        code: 'INVALID_CRITERIA_REFERENCE',
        subject: link.id,
        message: `${at}: ${link.id} は${problem}`,
      });
      continue;
    }
    const isCountable = !('caseId' in link) || link.status === 'implemented';
    if (!isNil(covered.scope)) {
      issues.push({
        code: 'INVALID_CRITERIA_REFERENCE',
        subject: link.id,
        message:
          'scope 付きの要件は対象と実行条件を持つ checks.commonCriteria で結び付けてください',
      });
      continue;
    }
    const requiresIntegration =
      covered.kind === 'invariant' || covered.kind === 'authorization';
    const counts =
      isCountable && (!requiresIntegration || link.layer === 'integration');
    covered.links.push({ ...link, counts });
    const layer = covered.layers[link.layer] ?? { links: 0, qualifying: 0 };
    covered.layers[link.layer] = layer;
    layer.links += 1;
    if (counts) layer.qualifying += 1;
  }

  const formerlyActive = base.requirements.entries.filter(
    (entry) => entry.status === 'active',
  );
  const scopeDeltas = formerlyActive.flatMap((entry) => {
    if (entry.kind === 'decision' || !entry.scope) return [];
    const next = current.get(entry.id);
    if (next?.status !== 'active') return [];
    if (entry.scope.some((scope) => !next.scope?.includes(scope)))
      return [criterionScopeDelta(entry, next.scope ?? [])];
    return [];
  });
  const downgraded = formerlyActive.flatMap((entry) => {
    const next = current.get(entry.id);
    if (next?.status === 'active') return [];
    const status = next?.status ?? null;
    return [
      {
        id: entry.id,
        before: location(entry),
        after: isNil(next) ? null : location(next),
        status,
        delta: criterionDowngradeDelta(entry, status),
      },
    ];
  });
  const criteria = [...active.values()];
  const scopedCriteria = criteria.filter((entry) => !isNil(entry.scope));
  const scopedResult = state.scopedInput
    ? evaluateScopedCriteria(criteria, state.scopedInput)
    : {
        rows: [],
        issues: scopedCriteria.map(({ id }) => ({
          code: 'INVALID_SCOPED_CRITERIA',
          subject: id,
          message: '共通要件の適用先を判定するinventoryと台帳がありません',
        })),
      };
  issues.push(...scopedResult.issues);
  const scoped = scopedMissing(scopedResult.rows);
  const scopedUnmet = new Set(scoped.map(({ id }) => id));
  for (const criterion of scopedCriteria) {
    if (
      !scopedResult.rows.some(
        (row) => row.id === criterion.id && row.status === 'verified',
      )
    )
      scopedUnmet.add(criterion.id);
  }
  const pending = criteria.filter(({ id, scope, links }) =>
    isNil(scope) ? !links.some(({ counts }) => counts) : scopedUnmet.has(id),
  );
  if (!isNil(base.pending)) {
    const previouslyActive = new Set(formerlyActive.map(({ id }) => id));
    const previouslyPending = new Set(base.pending.ids);
    for (const entry of pending) {
      if (
        !isNil(entry.scope) &&
        base.pending.schemaVersion === 2 &&
        formerlyActive.some(
          (previous) =>
            previous.id === entry.id &&
            previous.kind !== 'decision' &&
            !isNil(previous.scope),
        )
      )
        continue;
      if (previouslyActive.has(entry.id) && !previouslyPending.has(entry.id))
        issues.push({
          code: 'NEW_CRITERIA_PENDING',
          subject: entry.id,
          message: `${location(entry)}: 比較元で active だった ${entry.id} を満たすテストがありません`,
        });
    }
    if (base.pending.schemaVersion === 2) {
      const previouslyScoped = new Set(
        formerlyActive
          .filter((entry) => entry.kind !== 'decision' && !isNil(entry.scope))
          .map(({ id }) => id),
      );
      const oldScoped = base.pending.scoped;
      const oldKeys = new Set(oldScoped.map(scopedPendingKey));
      const oldUnclassified = new Set(
        oldScoped.filter((row) => isNil(row.aspect)).map(scopedTargetKey),
      );
      for (const row of scoped) {
        if (!previouslyScoped.has(row.id) || oldKeys.has(scopedPendingKey(row)))
          continue;
        if (oldUnclassified.has(scopedTargetKey(row))) continue;
        issues.push({
          code: 'NEW_CRITERIA_PENDING',
          subject: `${row.id} ${row.target}`,
          message: '共通要件の適用対象に新しい不足があります',
        });
      }
    }
  }
  return {
    issues,
    criteria,
    pending: {
      schemaVersion: 2 as const,
      ids: pending.map(({ id }) => id).sort(),
      scoped,
    },
    scoped: scopedResult.rows,
    scopeDeltas,
    downgraded,
  };
};

/** 作業ツリーの不足基準が現在の不足と一致するかをIDごとに確かめる。 */
export const checkCriteriaPending = (
  result: Pick<
    ReturnType<typeof evaluateCriteriaCoverage>,
    'pending' | 'criteria'
  >,
  base: HistoricalPending | undefined,
  contents: string | undefined,
): LedgerIssue[] => {
  const expected = new Set(result.pending.ids);
  let saved: string[];
  let savedScoped: CriteriaPending['scoped'] = [];
  try {
    const parsed = isNil(contents) ? undefined : parseCriteriaPending(contents);
    saved = parsed?.ids ?? [];
    savedScoped = parsed?.scoped ?? [];
  } catch {
    return [
      {
        code: 'INVALID_CRITERIA_PENDING',
        subject: CRITERIA_PENDING_PATH,
        message:
          'criteria の不足基準を読み込めません。台帳更新で生成してください',
      },
    ];
  }
  const issues: LedgerIssue[] = [];
  const expectedScoped = new Set(result.pending.scoped.map(scopedPendingKey));
  const seenScoped = new Set<string>();
  for (const row of savedScoped) {
    const key = scopedPendingKey(row);
    if (seenScoped.has(key) || !expectedScoped.has(key))
      issues.push({
        code: 'CRITERIA_PENDING_MISMATCH',
        subject: `${row.id} ${row.target}`,
        message: '共通要件の不足が重複しているか、現在の不足にありません',
      });
    seenScoped.add(key);
  }
  for (const row of result.pending.scoped) {
    if (!seenScoped.has(scopedPendingKey(row)))
      issues.push({
        code: 'CRITERIA_PENDING_MISMATCH',
        subject: `${row.id} ${row.target}`,
        message: '共通要件の適用先の不足が保存されていません',
      });
  }
  const seen = new Set<string>();
  for (const id of saved) {
    if (seen.has(id) || !expected.has(id))
      issues.push({
        code: 'CRITERIA_PENDING_MISMATCH',
        subject: id,
        message: `${CRITERIA_PENDING_PATH}: ${id} が重複しているか、現在の不足にありません`,
      });
    seen.add(id);
  }
  for (const criterion of result.criteria) {
    if (expected.has(criterion.id) && !seen.has(criterion.id))
      issues.push({
        code: 'CRITERIA_PENDING_MISMATCH',
        subject: criterion.id,
        message: `${location(criterion)}: ${criterion.id} が ${CRITERIA_PENDING_PATH} に記録されていません`,
      });
  }
  if (isNil(contents) && issues.length === 0) {
    const first = result.criteria[0];
    if (!isNil(first) || !isNil(base))
      issues.push({
        code: 'CRITERIA_PENDING_MISMATCH',
        subject: first?.id ?? CRITERIA_PENDING_PATH,
        message: `${CRITERIA_PENDING_PATH}: 保存済みの criteria 不足基準がありません`,
      });
  }
  return issues;
};

/** 台帳の更新コマンドで保存する形式に整える。 */
export const serializeCriteriaPending = (value: CriteriaPending) =>
  `${JSON.stringify(value, null, 2)}\n`;

export type { CriteriaState };
