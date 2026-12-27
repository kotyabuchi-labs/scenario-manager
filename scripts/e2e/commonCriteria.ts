import { isNil } from 'ramda';
import { z } from 'zod';

import {
  type commonEvidenceSchema,
  commonTargetSchema,
} from '../../e2e/ledger/schema';
import { isCommunicating, listCommonTargets } from './commonTargets';
import { requiresIntegration } from './criteria';
import { parseArtifact } from './ledgerArtifacts';
import { executionKey } from './ledgerIdentity';
import { commonCriterionNarrowedDelta } from './policy';
import {
  readRevisionDirectoryNames,
  readRevisionFile,
} from './trustedRevision';

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type {
  CommonTarget,
  Ledger,
  LedgerCase,
  LedgerIssue,
  Registration,
} from '../../e2e/ledger/schema';
import type { RequirementEntry } from './criteria';
import type { Inventory } from './inventorySchema';

export const COMMON_CRITERIA_DIR = 'e2e/ledger/common-criteria';
export const COMMON_PENDING_PATH = 'e2e/ledger/common-criteria-pending.json';

const commonPendingSchema = z.strictObject({
  schemaVersion: z.literal(1),
  // 対象ごとに「要件ID」（条件が未定）か「要件ID#条件ID」を並べる。
  targets: z.record(z.string().min(1), z.array(z.string().min(1)).min(1)),
});

type CommonEvidence = z.infer<typeof commonEvidenceSchema>;
type CommonPending = z.infer<typeof commonPendingSchema>;
type UnitEvidence = {
  id: string;
  layer: 'unit' | 'unit-dom' | 'component';
  file: string;
  line: number;
};
type CommonState = {
  requirements: RequirementEntry[];
  inventory: Inventory;
  ledger: Ledger;
  registrations: Registration[];
  targets: CommonTarget[];
  units: UnitEvidence[];
};
type CommonSources = Pick<CommonState, 'registrations' | 'targets' | 'units'>;
type CommonBase = {
  requirements: RequirementEntry[];
  targets: CommonTarget[];
  pending: CommonPending | undefined;
};
type CommonRow = {
  id: string;
  target: string;
  judgement: 'undecided' | 'exempt' | 'not-applicable' | 'applicable';
  reason?: string;
  reference?: string;
  conditions: {
    id: string;
    expectation: string;
    evidence: CommonEvidence[];
    isVerified: boolean;
  }[];
};

const assertUnique = (values: readonly string[], subject: string) => {
  if (new Set(values).size !== values.length)
    throw new Error(`${subject}: 重複があります`);
};

/** 構造と、同じ対象・要件・条件の重複を検査する。ほかの台帳との照合は evaluateCommonCriteria が行う。 */
export const parseCommonTargets = (items: unknown[]): CommonTarget[] => {
  const targets = z.array(commonTargetSchema).parse(items);
  assertUnique(
    targets.map(({ target }) => target),
    '共通要件の対象',
  );
  for (const entry of targets) {
    if ('exempt' in entry) continue;
    assertUnique(
      entry.criteria.map(({ id }) => id),
      entry.target,
    );
    for (const criterion of entry.criteria)
      if ('conditions' in criterion)
        assertUnique(
          criterion.conditions.map(({ id }) => id),
          `${entry.target} ${criterion.id}`,
        );
  }
  return targets;
};

export const readCommonTargetsFrom = (
  names: string[],
  read: (file: string) => string,
) =>
  parseCommonTargets(
    names
      .filter((name) => name.endsWith('.json'))
      .sort()
      .flatMap((name) => {
        const file = `${COMMON_CRITERIA_DIR}/${name}`;
        const items = parseArtifact(read(file), file);
        if (!Array.isArray(items))
          throw new Error(`${file}: JSON配列が必要です`);
        const values: unknown[] = items;
        return values;
      }),
  );

/** 作業ツリーの判定と証拠を読む。 */
export const readCommonTargets = (root: string) => {
  const directory = join(root, COMMON_CRITERIA_DIR);
  if (!existsSync(directory)) return [];
  return readCommonTargetsFrom(readdirSync(directory), (file) =>
    readFileSync(join(root, file), 'utf8'),
  );
};

/** 判定と不足を、要件を読んだのと同じ固定コミットから読む。 */
const readCommonComparison = (
  root: string,
  revision: string,
  requirements: RequirementEntry[],
): CommonBase => {
  const pending = readRevisionFile(root, revision, COMMON_PENDING_PATH);
  // 不足の基準が無い比較元は、共通要件の台帳を入れる前なので比べない。
  if (isNil(pending))
    return { requirements: [], targets: [], pending: undefined };
  return {
    requirements,
    targets: readCommonTargetsFrom(
      readRevisionDirectoryNames(root, revision, COMMON_CRITERIA_DIR),
      (file) => {
        const contents = readRevisionFile(root, revision, file);
        if (isNil(contents)) throw new Error(`${file}: 比較元にありません`);
        return contents;
      },
    ),
    pending: commonPendingSchema.parse(
      parseArtifact(pending, COMMON_PENDING_PATH),
    ),
  };
};

const subjectOf = (target: string, id: string) => `${target} ${id}`;
const conditionKey = (id: string, condition: string) => `${id}#${condition}`;
const criterionOf = (key: string) => key.split('#')[0] ?? key;

/** 共通要件のうち、いま満たすべきもの。 */
const activeCommonCriteria = (requirements: RequirementEntry[]) =>
  new Map(
    requirements.flatMap((entry) =>
      entry.kind !== 'decision' &&
      entry.status === 'active' &&
      !isNil(entry.scope)
        ? [[entry.id, { ...entry, scope: entry.scope }] as const]
        : [],
    ),
  );

/** 対象と要件の組から、適用の条件・非適用・免除のどれかを引く。 */
const indexJudgements = (targets: CommonTarget[]) => {
  const judgements = new Map(targets.map((entry) => [entry.target, entry]));
  return (target: string, id: string) => {
    const entry = judgements.get(target);
    if (isNil(entry)) return undefined;
    if ('exempt' in entry)
      return { judgement: 'exempt' as const, ...entry.exempt };
    const criterion = entry.criteria.find((item) => item.id === id);
    if (isNil(criterion)) return undefined;
    return 'notApplicable' in criterion
      ? { judgement: 'not-applicable' as const, ...criterion.notApplicable }
      : {
          judgement: 'applicable' as const,
          conditions: criterion.conditions,
        };
  };
};

/** 台帳から参照された UT を、対象ごとに数える。共有の UT かどうかの判定に使う。 */
const indexUnitTargets = (targets: CommonTarget[]) => {
  const users = new Map<string, Set<string>>();
  for (const entry of targets) {
    if ('exempt' in entry) continue;
    for (const criterion of entry.criteria) {
      if ('notApplicable' in criterion) continue;
      for (const { evidence } of criterion.conditions)
        for (const item of evidence)
          if ('unit' in item)
            users.set(
              item.unit,
              (users.get(item.unit) ?? new Set()).add(entry.target),
            );
    }
  }
  return users;
};

type EvidenceResult =
  | { problem: string }
  | { layer: LedgerCase['layer'] | UnitEvidence['layer']; isShared: boolean };

/** 証拠を、層と「ほかの対象と共有しているか」に読み替える。 */
const createEvidenceResolver = ({
  ledger,
  registrations,
  targets,
  units,
}: CommonState) => {
  const cases = new Map(
    ledger.scenarios.flatMap((scenario) =>
      scenario.cases.map((item) => [item.caseId, item] as const),
    ),
  );
  const registered = new Set(
    registrations.map(({ caseId, binding, execution }) =>
      JSON.stringify([caseId, binding, executionKey(execution)]),
    ),
  );
  const unitTargets = indexUnitTargets(targets);
  return (target: string, evidence: CommonEvidence): EvidenceResult => {
    if ('unit' in evidence) {
      const [found, ...others] = units.filter(({ id }) => id === evidence.unit);
      if (isNil(found))
        return {
          problem: `meta.commonEvidence に ${evidence.unit} を持つテストがありません`,
        };
      if (others.length)
        return {
          problem: `meta.commonEvidence の ${evidence.unit} が複数のテストにあります: ${[
            found,
            ...others,
          ]
            .map(({ file, line }) => `${file}:${line}`)
            .join('、')}`,
        };
      return {
        layer: found.layer,
        isShared: (unitTargets.get(evidence.unit)?.size ?? 0) > 1,
      };
    }
    const item = cases.get(evidence.case);
    if (isNil(item)) return { problem: `case ${evidence.case} がありません` };
    if (!item.checks.some((check) => check.target === target))
      return { problem: `case ${evidence.case} はこの対象を確かめていません` };
    for (const variant of evidence.variants) {
      const executions = item.executions.filter(
        (execution) => execution.variant === variant,
      );
      if (!executions.length)
        return {
          problem: `case ${evidence.case} に実行条件 ${variant} がありません`,
        };
      const isRegistered = executions.every((execution) =>
        item.testBindings.every((binding) =>
          registered.has(
            JSON.stringify([evidence.case, binding, executionKey(execution)]),
          ),
        ),
      );
      if (item.status !== 'implemented' || !isRegistered)
        return {
          problem: `case ${evidence.case}（${variant}）を実行するテストがありません`,
        };
    }
    return { layer: item.layer, isShared: false };
  };
};

/** 台帳に書いた対象・要件・免除・UT の ID が、いまのソースと要件に合うかを確かめる。 */
const validateTargets = (
  { inventory, targets, units }: CommonState,
  scopes: CommonScopes,
  criteria: CommonCriteria,
  report: (subject: string, message: string) => void,
) => {
  const bindings = new Map(
    inventory.surfaceAnalysis.bindings.map((binding) => [binding.id, binding]),
  );
  // 免除を認めない対象は、判定が無いものとして不足に数える。
  const accepted = targets.filter((entry) => {
    const { target } = entry;
    const targetScopes = scopes.get(target);
    if (isNil(targetScopes)) {
      report(target, '共通要件の対象になる入口がありません');
      return false;
    }
    if ('exempt' in entry) {
      const binding = bindings.get(target);
      if (isNil(binding)) report(target, '免除できるのは画面操作だけです');
      else if (isCommunicating(binding))
        report(target, 'Action・API・RPC を呼ぶ画面操作は免除できません');
      else return true;
      return false;
    }
    for (const { id } of entry.criteria) {
      const criterion = criteria.get(id);
      if (isNil(criterion))
        report(subjectOf(target, id), '有効な共通要件ではありません');
      else if (!criterion.scope.some((scope) => targetScopes.has(scope)))
        report(subjectOf(target, id), '要件の scope がこの入口に合いません');
    }
    return true;
  });
  const unitTargets = indexUnitTargets(targets);
  for (const { id, file, line } of units)
    if (!unitTargets.has(id))
      report(
        id,
        `${file}:${line}: 台帳から参照されない meta.commonEvidence です`,
      );
  return accepted;
};

type CommonCriteria = ReturnType<typeof activeCommonCriteria>;
type CommonScopes = ReturnType<typeof listCommonTargets>;

const applies = (
  criteria: CommonCriteria,
  scopes: CommonScopes,
  target: string,
  id: string,
) =>
  criteria.get(id)?.scope.some((scope) => scopes.get(target)?.has(scope)) ??
  false;

/** 比較元で適用していた要件の、条件の削除・非適用・免除への変更を列挙する。 */
const listNarrowedTargets = (
  base: CommonBase,
  targets: CommonTarget[],
  isCurrent: (target: string, id: string) => boolean,
) => {
  const judge = indexJudgements(targets);
  return base.targets.flatMap((entry) => {
    if ('exempt' in entry) return [];
    return entry.criteria.flatMap((criterion) => {
      if (
        'notApplicable' in criterion ||
        !isCurrent(entry.target, criterion.id)
      )
        return [];
      const before = criterion.conditions.map(({ id }) => id);
      const current = judge(entry.target, criterion.id);
      const after =
        current?.judgement === 'applicable'
          ? current.conditions.map(({ id }) => id)
          : (current?.judgement ?? null);
      if (Array.isArray(after) && before.every((id) => after.includes(id)))
        return [];
      return [
        commonCriterionNarrowedDelta(
          subjectOf(entry.target, criterion.id),
          before,
          after,
        ),
      ];
    });
  });
};

/** 有効なままの共通要件の、scope を狭める変更と、統合テストを求めなくする変更を列挙する。 */
const listNarrowedCriteria = (
  previous: CommonCriteria,
  requirements: RequirementEntry[],
) =>
  requirements.flatMap((entry) => {
    const before = previous.get(entry.id);
    if (isNil(before) || entry.kind === 'decision' || entry.status !== 'active')
      return [];
    const isNarrowed =
      before.scope.some((scope) => !entry.scope?.includes(scope)) ||
      (requiresIntegration(before) && !requiresIntegration(entry));
    return isNarrowed
      ? [
          commonCriterionNarrowedDelta(
            entry.id,
            { kind: before.kind, scope: before.scope },
            { kind: entry.kind, scope: entry.scope ?? null },
          ),
        ]
      : [];
  });

/**
 * 比較元より増えた不足を列挙する。既にある入口では、確認済みだった条件が不足に戻ったときだけ数える
 * （気づいた条件を足すのは、検査を厳しくする変更なので止めない）。
 */
const listAddedPending = (
  {
    targets,
    pending: { targets: known },
  }: CommonBase & {
    pending: CommonPending;
  },
  current: CommonPending['targets'],
  previous: CommonCriteria,
  scopes: CommonScopes,
) => {
  const judge = indexJudgements(targets);
  const existing = new Set([
    ...targets.map(({ target }) => target),
    ...Object.keys(known),
  ]);
  const regressed: [string, string[]][] = [];
  const created: [string, string[]][] = [];
  for (const [target, keys] of Object.entries(current)) {
    if (existing.has(target)) {
      const before = new Set(known[target]);
      const wasVerified = (key: string) => {
        const found = judge(target, criterionOf(key));
        return (
          !before.has(key) &&
          found?.judgement === 'applicable' &&
          found.conditions.some(
            ({ id }) => conditionKey(criterionOf(key), id) === key,
          )
        );
      };
      regressed.push([target, keys.filter(wasVerified)]);
    } else
      created.push([
        target,
        keys.filter((key) =>
          applies(previous, scopes, target, criterionOf(key)),
        ),
      ]);
  }
  // 名前や置き場所が変わった入口は別の ID になる。消えた入口1つにつき、同じ種類でその不足を超えない
  // 新しい入口1つを、同じ入口の引き継ぎとみなす。不足の少ない順に組にして、取り合いを防ぐ。
  const bySize = <T>([, a]: [string, T[]], [, b]: [string, T[]]) =>
    a.length - b.length;
  const vanished = Object.entries(known)
    .filter(([target]) => !scopes.has(target))
    .sort(bySize);
  const kindOf = (target: string) => target.split(':')[0];
  const added = created
    .filter(([, keys]) => keys.length)
    .sort(bySize)
    .filter(([target, keys]) => {
      const index = vanished.findIndex(
        ([old, before]) =>
          kindOf(old) === kindOf(target) &&
          keys.every(
            (key) => before.includes(key) || before.includes(criterionOf(key)),
          ),
      );
      if (index < 0) return true;
      vanished.splice(index, 1);
      return false;
    });
  return [...regressed, ...added].flatMap(([target, keys]) =>
    keys.map((key) => subjectOf(target, key)),
  );
};

/** 入口ごとの判定と証拠を照合し、不足と、比較元から弱めた変更を返す。 */
export const evaluateCommonCriteria = (
  state: CommonState,
  base: CommonBase,
) => {
  const issues: LedgerIssue[] = [];
  const report = (subject: string, message: string) =>
    issues.push({ code: 'INVALID_COMMON_CRITERIA', subject, message });
  const criteria = activeCommonCriteria(state.requirements);
  const scopes = listCommonTargets(state.inventory, state.ledger);
  const judge = indexJudgements(
    validateTargets(state, scopes, criteria, report),
  );
  const resolve = createEvidenceResolver(state);

  const rows: CommonRow[] = [];
  const pending: CommonPending = { schemaVersion: 1, targets: {} };
  for (const target of [...scopes.keys()].sort()) {
    const missing: string[] = [];
    for (const [id, criterion] of criteria) {
      if (!applies(criteria, scopes, target, id)) continue;
      const found = judge(target, id);
      if (found?.judgement !== 'applicable') {
        rows.push({
          id,
          target,
          conditions: [],
          ...(found ?? { judgement: 'undecided' }),
        });
        if (isNil(found)) missing.push(id);
        continue;
      }
      const conditions = found.conditions.map((condition) => {
        const evidence = condition.evidence.flatMap((item) => {
          const result = resolve(target, item);
          if (!('problem' in result)) return [result];
          report(
            subjectOf(target, conditionKey(id, condition.id)),
            result.problem,
          );
          return [];
        });
        // 共有の UT は共通の処理しか確かめないので、この入口だけを確かめる証拠を求める。
        const isVerified =
          evidence.length === condition.evidence.length &&
          evidence.some(({ isShared }) => !isShared) &&
          (!requiresIntegration(criterion) ||
            evidence.some(({ layer }) => layer === 'integration'));
        return { ...condition, isVerified };
      });
      rows.push({ id, target, judgement: 'applicable', conditions });
      if (!conditions.length) missing.push(id);
      for (const condition of conditions)
        if (!condition.isVerified) missing.push(conditionKey(id, condition.id));
    }
    if (missing.length) pending.targets[target] = missing.sort();
  }

  const previous = activeCommonCriteria(base.requirements);
  if (!isNil(base.pending))
    for (const subject of listAddedPending(
      { ...base, pending: base.pending },
      pending.targets,
      previous,
      scopes,
    ))
      issues.push({
        code: 'NEW_COMMON_CRITERIA_PENDING',
        subject,
        message:
          '共通要件の新しい不足です。条件を確かめるテストを結ぶか、当てはまらない理由を書いてください',
      });
  return {
    issues,
    rows,
    pending,
    narrowed: [
      ...listNarrowedTargets(base, state.targets, (target, id) =>
        applies(criteria, scopes, target, id),
      ),
      ...listNarrowedCriteria(previous, state.requirements),
    ],
  };
};

/** 静的検査で集めた状態を、固定した比較元と比べる。 */
export const compareCommonCriteria = (
  root: string,
  revision: string,
  {
    inventory,
    ledger,
    criteriaState,
    commonState,
  }: Pick<CommonState, 'inventory' | 'ledger'> & {
    criteriaState: { requirements: { entries: RequirementEntry[] } };
    commonState: CommonSources;
  },
  baseRequirements: RequirementEntry[],
) =>
  evaluateCommonCriteria(
    {
      ...commonState,
      inventory,
      ledger,
      requirements: criteriaState.requirements.entries,
    },
    readCommonComparison(root, revision, baseRequirements),
  );

/** 保存した不足が、いまの不足と一致するかを確かめる。 */
export const checkCommonPending = (
  pending: CommonPending,
  contents: string | undefined,
): LedgerIssue[] => {
  let saved: CommonPending = { schemaVersion: 1, targets: {} };
  try {
    if (!isNil(contents))
      saved = commonPendingSchema.parse(
        parseArtifact(contents, COMMON_PENDING_PATH),
      );
  } catch {
    return [
      {
        code: 'INVALID_COMMON_CRITERIA_PENDING',
        subject: COMMON_PENDING_PATH,
        message: '共通要件の不足を読み込めません。台帳更新で生成してください',
      },
    ];
  }
  const list = ({ targets }: CommonPending) =>
    Object.entries(targets).flatMap(([target, keys]) =>
      keys.map((key) => subjectOf(target, key)),
    );
  const expected = new Set(list(pending));
  const actual = new Set(list(saved));
  const mismatch = (subject: string, message: string) => ({
    code: 'COMMON_CRITERIA_PENDING_MISMATCH',
    subject,
    message: `${COMMON_PENDING_PATH}: ${message}`,
  });
  return [
    ...[...actual]
      .filter((subject) => !expected.has(subject))
      .map((subject) => mismatch(subject, '現在の不足にありません')),
    ...[...expected]
      .filter((subject) => !actual.has(subject))
      .map((subject) => mismatch(subject, '現在の不足が記録されていません')),
  ];
};

/** 台帳の更新コマンドで保存する形式に整える。 */
export const serializeCommonPending = (pending: CommonPending) =>
  `${JSON.stringify(pending, null, 2)}\n`;

export type { CommonBase, CommonSources, CommonState, UnitEvidence };
