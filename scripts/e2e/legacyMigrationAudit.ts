import type { LedgerIssue } from '../../e2e/ledger/schema';
import type { LedgerMigrations } from './ledgerMigrationSchema';
import type { LegacyManifest } from './legacy';
import type {
  LegacyExecution,
  LegacyExecutionEntry,
} from './legacyExecutionSchema';

type MovedReplacement = Extract<
  LegacyExecutionEntry,
  { disposition: 'replacement' }
>;

export const hasAppLegacyMove = (
  entry: MovedReplacement,
  migrations: LedgerMigrations,
) => {
  const matches = migrations.entries
    .filter(({ base }) => base === entry.origin.revision)
    .flatMap(({ legacy }) => legacy)
    .filter(
      ({ from, to }) =>
        from === entry.key && to === entry.replacement.targetKey,
    );
  return matches.length === 1 && matches[0]?.reason === entry.reason;
};

/** 旧登録の移動と必須実行先を片方向だけの申告で済ませない。 */
export const checkAppLegacyMoves = ({
  base,
  current,
  comparisonSha,
  migrations,
  execution,
}: {
  base: LegacyManifest;
  current: LegacyManifest;
  comparisonSha: string;
  migrations: LedgerMigrations;
  execution: LegacyExecution;
}): LedgerIssue[] => {
  const issues: LedgerIssue[] = [];
  const declared = new Map<string, MovedReplacement>();
  for (const row of execution.entries) {
    if (
      row.disposition !== 'replacement' ||
      row.replacement.targetKey === undefined
    )
      continue;
    declared.set(row.key, row);
    if (!hasAppLegacyMove(row, migrations))
      issues.push({
        code: 'LEGACY_MOVE_PROOF_MISSING',
        subject: row.key,
        message:
          '旧テストの移動先と祖先・理由が移行記録に一致する必要があります。',
      });
  }
  const appSources = new Set(
    base.tests.filter(({ profile }) => profile === 'app').map(({ key }) => key),
  );
  const appTargets = new Set(
    current.registered
      .filter(({ profile }) => profile === 'app')
      .map(({ key }) => key),
  );
  for (const { legacy } of migrations.entries.filter(
    ({ base }) => base === comparisonSha,
  )) {
    for (const row of legacy) {
      if (!appSources.has(row.from) || !appTargets.has(row.to)) continue;
      const destination = declared.get(row.from);
      if (
        destination?.origin.revision !== comparisonSha ||
        destination.replacement.targetKey !== row.to ||
        destination.reason !== row.reason
      )
        issues.push({
          code: 'LEGACY_MOVE_EXECUTION_MISSING',
          subject: row.from,
          message:
            '旧appテストの移動には、同じ移行元・先を指定する置換実行が必要です。',
        });
    }
  }
  return issues;
};
