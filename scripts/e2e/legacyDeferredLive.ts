import { isNil } from 'ramda';
import { z } from 'zod';

import type { LedgerIssue } from '../../e2e/ledger/schema';
import type { LegacyManifest } from './legacy';
import type { LegacyExecution } from './legacyExecutionSchema';

const text = z.string().trim().min(1);
const fingerprint = z.string().regex(/^[a-f0-9]{64}$/);

/**
 * 外部依存として延期した旧testの変更記録。延期した test は CI で流れないため、
 * case へ移す代わりに、本文の変更（rebaseline）と機能の削除による廃止（retire）を
 * 比較元・指紋・理由付きで記録したときだけ認める。
 */
export const deferredLiveMigrationSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('rebaseline'),
    key: text,
    from: fingerprint,
    to: fingerprint,
    reason: text,
  }),
  z.strictObject({
    kind: z.literal('retire'),
    key: text,
    fingerprint,
    reason: text,
  }),
]);

type DeferredLiveMigration = z.infer<typeof deferredLiveMigrationSchema>;

const sameState = (
  left: LegacyManifest['tests'][number],
  right: LegacyManifest['tests'][number],
) =>
  left.expectedStatus === right.expectedStatus &&
  JSON.stringify(left.annotations) === JSON.stringify(right.annotations) &&
  left.serialGroup === right.serialGroup;

/**
 * 延期した旧testの変更記録を、比較元の実行台帳と現在の登録に照らして検査する。
 * 有効な記録の key は、旧testの比較と実行台帳の比較で許す変更として返す。
 */
export const checkDeferredLiveMigrations = ({
  base,
  current,
  baseExecution,
  execution,
  migrations,
}: {
  base: LegacyManifest;
  current: LegacyManifest;
  baseExecution: LegacyExecution | null;
  execution: LegacyExecution;
  migrations: DeferredLiveMigration[];
}) => {
  const issues: LedgerIssue[] = [];
  const rebaselined = new Set<string>();
  const retired = new Set<string>();
  const oldTests = new Map(base.tests.map((entry) => [entry.key, entry]));
  const nowTests = new Map(current.tests.map((entry) => [entry.key, entry]));
  const registered = new Set(current.registered.map(({ key }) => key));
  const oldEntries = new Map(
    (baseExecution?.entries ?? []).map((entry) => [entry.key, entry]),
  );
  const nowEntries = new Map(
    execution.entries.map((entry) => [entry.key, entry]),
  );
  const seen = new Set<string>();
  const unused = (key: string, message: string) =>
    issues.push({
      code: 'UNUSED_DEFERRED_LIVE_MIGRATION',
      subject: key,
      message,
    });
  for (const migration of migrations) {
    if (seen.has(migration.key)) {
      issues.push({
        code: 'DUPLICATE_DEFERRED_LIVE_MIGRATION',
        subject: migration.key,
        message: '延期した旧testの変更記録は key ごとに1つにしてください。',
      });
      continue;
    }
    seen.add(migration.key);
    const old = oldTests.get(migration.key);
    const oldEntry = oldEntries.get(migration.key);
    const oldFingerprint =
      migration.kind === 'rebaseline' ? migration.from : migration.fingerprint;
    if (
      isNil(old) ||
      oldEntry?.disposition !== 'deferred-live' ||
      old.fingerprint !== oldFingerprint ||
      oldEntry.fingerprint !== oldFingerprint
    ) {
      unused(
        migration.key,
        '比較元で外部依存として延期した、同じ指紋の旧testがありません。',
      );
      continue;
    }
    const now = nowTests.get(migration.key);
    const nowEntry = nowEntries.get(migration.key);
    if (migration.kind === 'retire') {
      if (!isNil(now) || registered.has(migration.key) || !isNil(nowEntry)) {
        unused(
          migration.key,
          '廃止した旧testが、まだ登録か実行台帳に残っています。',
        );
        continue;
      }
      retired.add(migration.key);
      continue;
    }
    if (
      isNil(now) ||
      now.fingerprint !== migration.to ||
      migration.to === migration.from ||
      !sameState(old, now) ||
      nowEntry?.disposition !== 'deferred-live' ||
      nowEntry.fingerprint !== migration.to
    ) {
      unused(
        migration.key,
        '本文を変えた旧testの指紋が、記録と現在の登録・延期の実行台帳に一致しません。',
      );
      continue;
    }
    rebaselined.add(migration.key);
  }
  return { issues, rebaselined, retired };
};

export type { DeferredLiveMigration };
