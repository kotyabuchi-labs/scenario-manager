import { isNil } from 'ramda';

import { type ImpactPath, impactRulesSchema } from './impactRulesSchema';

import { createHash } from 'node:crypto';

import type { z } from 'zod';
import type { Ledger } from '../../e2e/ledger/schema';

export const IMPACT_RULES_PATH = 'e2e/ledger/impact-rules.json';

export const matchesImpactPath = (path: string, pattern: ImpactPath): boolean =>
  path === pattern.path ||
  (pattern.kind === 'directory' && path.startsWith(`${pattern.path}/`));

/** 文書だけの変更として扱える path か。ディレクトリ指定でも .md 以外は対象にしない。 */
export const matchesDocsPath = (path: string, pattern: ImpactPath): boolean =>
  path.endsWith('.md') && matchesImpactPath(path, pattern);

/** 台帳に無い契約の対象・case を参照している規則の ID を返す。 */
export const findUnknownImpactReferences = (
  rules: z.infer<typeof impactRulesSchema>,
  ledger: Ledger,
) => {
  const targets = new Set(ledger.contracts.map(({ target }) => target));
  const cases = new Set(
    ledger.scenarios.flatMap(({ cases }) => cases.map(({ caseId }) => caseId)),
  );
  return rules.features
    .filter(
      (rule) =>
        rule.targets.some((target) => !targets.has(target)) ||
        rule.caseIds.some((id) => !cases.has(id)),
    )
    .map(({ id }) => id);
};

/** 現行の規則は台帳と照合し、旧規則の廃止済み参照は選択時に不足として扱う。 */
export const loadImpactRules = (input: {
  current: string;
  base: string | null;
  ledger: Ledger;
}) => {
  const current = impactRulesSchema.parse(JSON.parse(input.current));
  const base = isNil(input.base)
    ? null
    : impactRulesSchema.parse(JSON.parse(input.base));
  const [unknown] = findUnknownImpactReferences(current, input.ledger);
  if (!isNil(unknown))
    throw new Error(
      `変更影響規則が現行台帳にない対象を参照しています: ${unknown}`,
    );
  return {
    current,
    base,
    digest: createHash('sha256')
      .update(`${JSON.stringify([base, current])}\n`)
      .digest('hex'),
  };
};

type LoadedImpactRules = ReturnType<typeof loadImpactRules>;

export type { LoadedImpactRules };
