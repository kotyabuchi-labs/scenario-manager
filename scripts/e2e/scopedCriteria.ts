import { z } from 'zod';

import { aspectSchema, layerSchema } from '../../e2e/ledger/schema';
import { CRITERIA_ID } from './criteria';
import { executionKey } from './ledgerIdentity';

import type {
  Ledger,
  LedgerIssue,
  Registration,
} from '../../e2e/ledger/schema';
import type { Criterion } from './criteria';
import type { Inventory } from './inventorySchema';

export const scopedPendingSchema = z.strictObject({
  id: z.string().regex(CRITERIA_ID),
  target: z.string().min(1),
  aspect: aspectSchema.nullable(),
  layer: layerSchema.nullable(),
  execution: z.string().min(1).nullable(),
});

type ScopedPending = z.infer<typeof scopedPendingSchema>;
type ScopedCoverage = ScopedPending & {
  status: 'unclassified' | 'not-applicable' | 'unverified' | 'verified';
  caseIds: string[];
  reason?: string;
  reference?: string;
};
type ScopedInput = {
  inventory: Inventory;
  ledger: Ledger;
  registrations: Registration[];
};

// 不足の状態や説明の変更で同じ対象のidentityを変えない。
export const scopedPendingKey = (row: ScopedPending) =>
  JSON.stringify([row.id, row.target, row.aspect, row.layer, row.execution]);

export const scopedTargetKey = ({
  id,
  target,
}: Pick<ScopedPending, 'id' | 'target'>) => JSON.stringify([id, target]);

const candidateTargets = (input: ScopedInput) => {
  const targets = new Map<
    string,
    Set<NonNullable<Criterion['scope']>[number]>
  >();
  const contracts = new Map(
    input.ledger.contracts.map((contract) => [contract.target, contract]),
  );
  const add = (target: string, ...scopes: NonNullable<Criterion['scope']>) => {
    const current = targets.get(target) ?? new Set();
    for (const scope of scopes) current.add(scope);
    targets.set(target, current);
  };
  for (const node of input.inventory.nodes) {
    if (node.kind === 'page' || node.kind === 'layout') add(node.id, 'screen');
    if (node.kind === 'api') add(node.id, 'http-api');
    const classification = contracts.get(node.id)?.classification;
    if (
      ['api', 'action', 'rpc'].includes(node.kind) ||
      (node.kind === 'function' &&
        classification !== undefined &&
        classification !== 'support')
    ) {
      if (classification !== 'write') add(node.id, 'server-read');
      if (classification !== 'read') add(node.id, 'server-write');
    }
    if (
      node.kind === 'function' &&
      node.source.file.startsWith('src/workers/')
    ) {
      const isWorkerEntry =
        /^src\/workers\/[^/]+\/index\.ts$/.test(node.source.file) &&
        /^[^/]+\/[^/]+$/.test(node.id.split('#')[1] ?? '');
      if (isWorkerEntry || contracts.has(node.id)) add(node.id, 'background');
    }
  }
  for (const binding of input.inventory.surfaceAnalysis.bindings) {
    // local と未解決にはクライアントの通信を含むことがあるため、人が分類するまで残す。
    if (
      binding.entry.kind === 'product' &&
      binding.branches.some(
        ({ resolution }) =>
          resolution.kind !== 'optional-absent' &&
          resolution.kind !== 'external-navigation',
      )
    ) {
      add(binding.id, 'screen-operation');
    }
  }
  return targets;
};

/** 共通要件の適用候補と、契約・実行登録に一致する証拠を照合する。 */
export const evaluateScopedCriteria = (
  criteria: Criterion[],
  input: ScopedInput,
) => {
  const targets = candidateTargets(input);
  const scoped = new Map(
    criteria
      .filter((entry) => entry.scope !== undefined)
      .map((entry) => [entry.id, entry]),
  );
  const contracts = new Map(
    input.ledger.contracts.map((contract) => [contract.target, contract]),
  );
  const profiles = new Map(
    input.ledger.profiles.map((profile) => [profile.id, profile]),
  );
  const issues: LedgerIssue[] = [];
  const rows: ScopedCoverage[] = [];
  const report = (subject: string, message: string) =>
    issues.push({ code: 'INVALID_SCOPED_CRITERIA', subject, message });
  const applies = (criterion: Criterion, target: string) =>
    criterion.scope?.some((scope) => targets.get(target)?.has(scope)) === true;
  const registrations = new Set(
    input.registrations.map((registration) =>
      JSON.stringify([
        registration.caseId,
        registration.binding,
        executionKey(registration.execution),
      ]),
    ),
  );
  const caseRefs = new Map<string, string[]>();
  const checks = new Set<string>();
  for (const contract of input.ledger.contracts) {
    for (const requirement of contract.requirements) {
      for (const { id, variants } of requirement.commonCriteria ?? []) {
        const criterion = scoped.get(id);
        if (!criterion || !applies(criterion, contract.target)) {
          report(
            `${id} ${contract.target}`,
            '共通要件の適用対象が一致しません',
          );
          continue;
        }
        for (const execution of requirement.executions.filter((item) =>
          variants.includes(item.variant),
        )) {
          const layer = profiles.get(execution.profile)?.layer;
          if (!layer) continue;
          const isScreen =
            targets.get(contract.target)?.has('screen') ||
            targets.get(contract.target)?.has('screen-operation');
          if (
            !isScreen &&
            (layer !== 'integration' || requirement.aspect === 'render')
          ) {
            report(
              `${id} ${contract.target}`,
              'サーバー入口の共通要件には実際の処理を確かめるintegrationが必要です',
            );
            continue;
          }
          if (
            isScreen &&
            (layer === 'integration' ||
              !['render', 'error-feedback'].includes(requirement.aspect))
          ) {
            report(
              `${id} ${contract.target}`,
              '画面の共通要件には表示・操作を確かめるbrowserまたはstorybookが必要です',
            );
            continue;
          }
          if (
            (criterion.kind === 'authorization' ||
              criterion.kind === 'invariant') &&
            layer !== 'integration'
          ) {
            report(
              `${id} ${contract.target}`,
              '認可と不変条件の共通要件にはintegrationが必要です',
            );
            continue;
          }
          checks.add(
            scopedPendingKey({
              id,
              target: contract.target,
              aspect: requirement.aspect,
              layer,
              execution: executionKey(execution),
            }),
          );
        }
      }
    }
    for (const { id } of contract.commonCriteriaNotApplicable ?? []) {
      const criterion = scoped.get(id);
      if (!criterion || !applies(criterion, contract.target))
        report(
          `${id} ${contract.target}`,
          '非適用の共通要件が適用候補にありません',
        );
    }
  }
  for (const scenario of input.ledger.scenarios) {
    for (const item of scenario.cases) {
      for (const check of item.checks) {
        for (const id of check.commonCriteria ?? []) {
          for (const execution of item.executions) {
            const executionId = executionKey(execution);
            const key = scopedPendingKey({
              id,
              target: check.target,
              aspect: check.aspect,
              layer: check.layer,
              execution: executionId,
            });
            if (!checks.has(key)) {
              report(
                `${item.caseId} ${id} ${check.target}`,
                'case の対象・観点・実行条件が共通要件の契約と一致しません',
              );
              continue;
            }
            if (
              item.status !== 'implemented' ||
              !item.testBindings.every((binding) =>
                registrations.has(
                  JSON.stringify([item.caseId, binding, executionId]),
                ),
              )
            )
              continue;
            caseRefs.set(key, [...(caseRefs.get(key) ?? []), item.caseId]);
          }
        }
      }
    }
  }
  for (const [id, criterion] of scoped) {
    let applicable = false;
    for (const target of targets.keys()) {
      if (!applies(criterion, target)) continue;
      const contract = contracts.get(target);
      const base = {
        id,
        target,
        aspect: null,
        layer: null,
        execution: null,
        caseIds: [],
      };
      const exemption = contract?.commonCriteriaNotApplicable?.find(
        (entry) => entry.id === id,
      );
      if (exemption) {
        rows.push({
          ...base,
          status: 'not-applicable',
          reason: exemption.reason,
          reference: exemption.reference,
        });
        continue;
      }
      applicable = true;
      let declared = false;
      for (const requirement of contract?.requirements ?? []) {
        const mapping = requirement.commonCriteria?.find(
          (entry) => entry.id === id,
        );
        if (!mapping) continue;
        for (const execution of requirement.executions.filter((entry) =>
          mapping.variants.includes(entry.variant),
        )) {
          const layer = profiles.get(execution.profile)?.layer;
          if (!layer) continue;
          const row = {
            id,
            target,
            aspect: requirement.aspect,
            layer,
            execution: executionKey(execution),
          };
          const key = scopedPendingKey(row);
          if (!checks.has(key)) continue;
          declared = true;
          const caseIds = [...new Set(caseRefs.get(key) ?? [])].sort();
          rows.push({
            ...row,
            caseIds,
            status: caseIds.length > 0 ? 'verified' : 'unverified',
          });
        }
      }
      if (!declared) rows.push({ ...base, status: 'unclassified' });
    }
    if (!applicable) report(id, 'active な共通要件に適用対象がありません');
  }
  rows.sort((left, right) => {
    const a = scopedPendingKey(left);
    const b = scopedPendingKey(right);
    return a < b ? -1 : a > b ? 1 : 0;
  });
  return { rows, issues };
};

export const scopedMissing = (rows: ScopedCoverage[]) =>
  rows
    .filter(
      ({ status }) => status === 'unclassified' || status === 'unverified',
    )
    .map(({ id, target, aspect, layer, execution }) => ({
      id,
      target,
      aspect,
      layer,
      execution,
    }));

export type { ScopedInput, ScopedPending };
