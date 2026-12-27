import { isNil } from 'ramda';
import { z } from 'zod';

import {
  CRITERIA_REFERENCE,
  REQUIREMENTS_DIR,
  readRequirementsFrom,
  requirementsNameOf,
  requiresIntegration,
} from './criteria';
import {
  listArtifacts,
  parseArtifact,
  readArtifact,
  removeArtifact,
  writeArtifact,
} from './ledgerArtifacts';
import { criterionDowngradeDelta } from './policy';
import {
  readRevisionDirectoryNames,
  readRevisionFile,
} from './trustedRevision';

import type { LedgerCase, LedgerIssue } from '../../e2e/ledger/schema';
import type { Criterion, readRequirements } from './criteria';
import type { readCriteriaLinks } from './criteriaLinks';

export const CRITERIA_PENDING_DIR = 'e2e/ledger/criteria-pending';

const pendingSchema = z.array(z.string().regex(CRITERIA_REFERENCE));

/**
 * 要件定義書の名前（requirements-{名前}.md）ごとの、満たすテストがない active の ID。
 * 満たす対象のある文書は、不足が0件でも空の配列で残す（不足が無いことと、基準を入れる前とを区別する）。
 */
type CriteriaPending = { [document: string]: string[] };
type Requirements = ReturnType<typeof readRequirements>;
type CriteriaLinks = Pick<
  ReturnType<typeof readCriteriaLinks>,
  'links' | 'problems'
>;
type CaseLink = Pick<LedgerCase, 'caseId' | 'layer' | 'status'> & {
  id: string;
  file: string;
};
type TestLink = CriteriaLinks['links'][number];
type CoverageLink = (CaseLink | TestLink) & { counts: boolean };
type CriterionCoverage = Criterion & {
  /** その条件を満たす層のテストに結び付いているか。実行の成否は別に照合する。 */
  checks: (Omit<NonNullable<Criterion['conditions']>[number], 'id'> & {
    ref: string;
    verified: boolean;
  })[];
  links: CoverageLink[];
  layers: Partial<
    Record<CoverageLink['layer'], { links: number; qualifying: number }>
  >;
};
type CriteriaState = {
  requirements: Requirements;
  testLinks: CriteriaLinks;
  caseLinks: CaseLink[];
};

const location = ({ file, line }: Pick<Criterion, 'file' | 'line'>) =>
  `${file}:${line}`;

/** 文書ごとの不足基準のファイル。並行の PR が別の文書を変えても衝突しないように分ける。 */
export const criteriaPendingPath = (document: string) =>
  `${CRITERIA_PENDING_DIR}/${document}.json`;

const readPendingFrom = (
  names: string[],
  read: (file: string) => string | undefined,
): CriteriaPending | undefined => {
  const documents = names
    .filter((name) => name.endsWith('.json'))
    .map((name) => name.slice(0, -'.json'.length))
    .sort();
  if (documents.length === 0) return undefined;
  return Object.fromEntries(
    documents.map((document) => {
      const file = criteriaPendingPath(document);
      try {
        return [document, pendingSchema.parse(parseArtifact(read(file), file))];
      } catch (cause) {
        throw new Error(`${file} を読み込めません`, { cause });
      }
    }),
  );
};

/** 作業ツリーの不足基準を読む。1件も無ければ undefined。 */
export const readCriteriaPending = (root: string) =>
  readPendingFrom(listArtifacts(root, CRITERIA_PENDING_DIR), (file) =>
    readArtifact(root, file),
  );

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
  return {
    requirements,
    pending: readPendingFrom(
      readRevisionDirectoryNames(root, revision, CRITERIA_PENDING_DIR),
      (file) => readRevisionFile(root, revision, file),
    ),
  };
};

/** activeの要件に対する結び付き、不足、比較元からの降格を判定する。 */
export const evaluateCriteriaCoverage = (
  state: CriteriaState,
  base: { requirements: Requirements; pending: CriteriaPending | undefined },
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
      active.set(entry.id, {
        ...entry,
        links: [],
        layers: {},
        checks: (entry.conditions ?? []).map(({ id, ...condition }) => ({
          ...condition,
          ref: `${entry.id}#${id}`,
          verified: false,
        })),
      });
  }
  for (const link of [...caseLinks, ...testLinks.links]) {
    const parent = link.id.split('#')[0] ?? link.id;
    const covered = active.get(parent);
    const at =
      'caseId' in link
        ? `${link.file}#${link.caseId} (satisfies)`
        : location(link);
    if (isNil(covered)) {
      const entry = current.get(parent);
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
    if (!isNil(covered.scope)) {
      issues.push({
        code: 'INVALID_CRITERIA_REFERENCE',
        subject: link.id,
        message: `${link.id} は共通要件です。satisfies・meta.criteria ではなく e2e/ledger/common-criteria に、入口ごとの証拠を書いてください`,
      });
      continue;
    }
    const check = covered.checks.find(({ ref }) => ref === link.id);
    if (isNil(check) && (covered.checks.length > 0 || parent !== link.id)) {
      issues.push({
        code: 'INVALID_CRITERIA_REFERENCE',
        subject: link.id,
        message: `${at}: ${link.id} は検証条件と一致しません。要件定義書の ID#条件を確認してください`,
      });
      continue;
    }
    const isCountable = !('caseId' in link) || link.status === 'implemented';
    const counts =
      isCountable &&
      (!requiresIntegration(covered) || link.layer === 'integration');
    if (counts && !isNil(check)) check.verified = true;
    covered.links.push({ ...link, counts });
    const layer = covered.layers[link.layer] ?? { links: 0, qualifying: 0 };
    covered.layers[link.layer] = layer;
    layer.links += 1;
    if (counts) layer.qualifying += 1;
  }

  const formerlyActive = base.requirements.entries.filter(
    (entry): entry is Criterion =>
      entry.kind !== 'decision' && entry.status === 'active',
  );
  const downgraded = formerlyActive.flatMap((entry) => {
    const next = current.get(entry.id);
    const removed = (
      id: string,
      status: Exclude<Criterion['status'], 'active'> | null,
    ) => ({
      id,
      before: location(entry),
      after: isNil(next) ? null : location(next),
      status,
      delta: criterionDowngradeDelta({ id }, status),
    });
    if (next?.status !== 'active')
      return [removed(entry.id, next?.status ?? null)];

    // 分割をやめる場合も、検証すべき条件を黙って消さない。
    return (entry.conditions ?? [])
      .filter(({ id }) => !next.conditions?.some((c) => c.id === id))
      .map(({ id }) => removed(`${entry.id}#${id}`, null));
  });
  const criteria = [...active.values()];
  // 共通要件の不足は、入口ごとに commonCriteria.ts が数える。
  const required = criteria.filter(({ scope }) => isNil(scope));
  const pending = required.flatMap(({ id, file, line, checks, links }) => {
    if (checks.length)
      return checks
        .filter((c) => !c.verified)
        .map((c) => ({ id: c.ref, file, line }));
    return links.some(({ counts }) => counts) ? [] : [{ id, file, line }];
  });
  const documents = [
    ...new Set(required.map(({ file }) => requirementsNameOf(file))),
  ].sort();
  if (!isNil(base.pending)) {
    const previouslyActive = new Map(
      formerlyActive.map((entry) => [entry.id, entry]),
    );
    const previouslyPending = new Set(Object.values(base.pending).flat());
    for (const entry of pending) {
      const parent = entry.id.split('#')[0] ?? entry.id;
      const previous = previouslyActive.get(parent);
      if (isNil(previous) || previouslyPending.has(entry.id)) continue;
      // 初回の分割で、不足だった親の ID を条件別の不足へ引き継ぐ。
      if (isNil(previous.conditions) && previouslyPending.has(parent)) continue;
      // 気づいた条件を足すのは、検査を厳しくする変更なので止めない。
      // どの条件も確かめていなければ、親の後退なので止める。
      const isNewCondition =
        entry.id !== parent &&
        !previous.conditions?.some(({ id }) => `${parent}#${id}` === entry.id);
      if (
        isNewCondition &&
        active.get(parent)?.checks.some(({ verified }) => verified)
      )
        continue;
      issues.push({
        code: 'NEW_CRITERIA_PENDING',
        subject: entry.id,
        message: `${location(entry)}: 比較元で active だった ${entry.id} を満たすテストがありません`,
      });
    }
  }
  return {
    issues,
    criteria,
    pending: Object.fromEntries(
      documents.map((document) => [
        document,
        pending
          .filter(({ file }) => requirementsNameOf(file) === document)
          .map(({ id }) => id)
          .sort(),
      ]),
    ),
    downgraded,
  };
};

/** 作業ツリーの不足基準が現在の不足と一致するかを、文書とIDごとに確かめる。 */
export const checkCriteriaPending = (
  root: string,
  {
    pending,
    criteria,
  }: Pick<ReturnType<typeof evaluateCriteriaCoverage>, 'pending' | 'criteria'>,
): LedgerIssue[] => {
  let saved: CriteriaPending;
  try {
    saved = readCriteriaPending(root) ?? {};
  } catch (error) {
    return [
      {
        code: 'INVALID_CRITERIA_PENDING',
        subject: CRITERIA_PENDING_DIR,
        message: `criteria の不足基準を読み込めません。台帳更新で生成してください: ${
          error instanceof Error ? error.message : String(error)
        }`,
      },
    ];
  }
  const mismatch = (subject: string, message: string) => ({
    code: 'CRITERIA_PENDING_MISMATCH',
    subject,
    message,
  });
  const locations = new Map(
    criteria.map((entry) => [entry.id, location(entry)]),
  );
  const documents = [
    ...new Set([...Object.keys(saved), ...Object.keys(pending)]),
  ].sort();
  return documents.flatMap((document) => {
    const file = criteriaPendingPath(document);
    const expectedIds = pending[document];
    const savedIds = saved[document];
    if (isNil(expectedIds))
      return [
        mismatch(
          file,
          `${file}: 対応する要件定義書に active の criteria がありません`,
        ),
      ];
    if (isNil(savedIds))
      return [
        mismatch(file, `${file}: 保存済みの criteria 不足基準がありません`),
      ];
    const expected = new Set(expectedIds);
    const seen = new Set<string>();
    const issues: LedgerIssue[] = [];
    for (const id of savedIds) {
      if (seen.has(id) || !expected.has(id))
        issues.push(
          mismatch(
            id,
            `${file}: ${id} が重複しているか、現在の不足にありません`,
          ),
        );
      seen.add(id);
    }
    for (const id of expectedIds) {
      if (!seen.has(id))
        issues.push(
          mismatch(
            id,
            `${locations.get(id.split('#').at(0) ?? id)}: ${id} が ${file} に記録されていません`,
          ),
        );
    }
    return issues;
  });
};

/** 台帳の更新で不足基準を文書ごとに保存し、対象の無くなった文書のファイルを消す。 */
export const writeCriteriaPending = (
  root: string,
  pending: CriteriaPending,
) => {
  for (const [document, ids] of Object.entries(pending))
    writeArtifact(
      root,
      criteriaPendingPath(document),
      `${JSON.stringify(ids, null, 2)}\n`,
    );
  for (const name of listArtifacts(root, CRITERIA_PENDING_DIR)) {
    if (!Object.hasOwn(pending, name.replace(/\.json$/, '')))
      removeArtifact(root, `${CRITERIA_PENDING_DIR}/${name}`);
  }
};

export type { CriteriaState };
