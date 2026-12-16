import { z } from 'zod';

import type { LedgerIssue } from '../../e2e/ledger/schema';
import type { LegacyManifest } from './legacy';
import type { LegacyExecution } from './legacyExecutionSchema';

/**
 * 確かめる機能を削除したため外した、app の実行先（registered・replacement）の記録。
 * 実行先を黙って減らせないよう、比較元の行と同じ指紋と理由を書いたときだけ削除を認める。
 */
export const appRetireMigrationSchema = z.strictObject({
  key: z.string().trim().min(1),
  fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  reason: z.string().trim().min(1),
});

type AppRetireMigration = z.infer<typeof appRetireMigrationSchema>;

const RETIRABLE = new Set(['registered', 'replacement']);

/**
 * app の実行先の削除記録を、比較元の実行台帳と現在の登録に照らして検査する。
 * 有効な記録の key は、実行台帳の比較で許す削除として返す。
 */
export const checkAppRetireMigrations = ({
  current,
  baseExecution,
  execution,
  migrations,
}: {
  current: LegacyManifest;
  baseExecution: LegacyExecution | null;
  execution: LegacyExecution;
  migrations: AppRetireMigration[];
}) => {
  const issues: LedgerIssue[] = [];
  const retired = new Set<string>();
  const oldEntries = new Map(
    (baseExecution?.entries ?? []).map((entry) => [entry.key, entry]),
  );
  const nowKeys = new Set([
    ...execution.entries.map(({ key }) => key),
    ...current.registered.map(({ key }) => key),
  ]);
  const seen = new Set<string>();
  for (const migration of migrations) {
    if (seen.has(migration.key)) {
      issues.push({
        code: 'DUPLICATE_APP_RETIRE_MIGRATION',
        subject: migration.key,
        message: '外した app の実行先の記録は key ごとに1つにしてください。',
      });
      continue;
    }
    seen.add(migration.key);
    const old = oldEntries.get(migration.key);
    if (
      old === undefined ||
      !RETIRABLE.has(old.disposition) ||
      old.fingerprint !== migration.fingerprint ||
      nowKeys.has(migration.key)
    ) {
      issues.push({
        code: 'UNUSED_APP_RETIRE_MIGRATION',
        subject: migration.key,
        message:
          '比較元に同じ指紋の registered・replacement の行が無いか、まだ登録か実行台帳に残っています。',
      });
      continue;
    }
    retired.add(migration.key);
  }
  return { issues, retired };
};

export type { AppRetireMigration };
