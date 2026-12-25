import { describe, expect, it } from 'vitest';

import { legacyKey, legacyManifestSchema } from './legacy';
import { checkAppRetireMigrations } from './legacyAppRetire';
import { validateLegacyExecution } from './legacyExecution';
import { legacyExecutionSchema } from './legacyExecutionSchema';

import type { AppRetireMigration } from './legacyAppRetire';

const OLD = 'a'.repeat(64);
const OTHER = 'c'.repeat(64);

const test = (title: string) => {
  const entry = {
    profile: 'app',
    file: 'e2e/sample.spec.ts',
    titlePath: ['suite', title],
    project: 'chromium',
    repeatEachIndex: 0,
    expectedStatus: 'passed' as const,
    annotations: [],
    fingerprint: OLD,
    serialGroup: null,
  };
  return { ...entry, key: legacyKey(entry.profile, entry) };
};

const registration = { caseId: 'case', variant: 'default', binding: 'main' };

/** 比較元に local・registered・replacement の行を持ち、現在は local だけを残した状態。 */
const setup = () => {
  const kept = test('kept');
  const registered = test('registered');
  const replaced = test('replaced');
  const keptEntry = { key: kept.key, fingerprint: OLD, disposition: 'local' };
  const current = legacyManifestSchema.parse({
    schemaVersion: 1,
    tests: [kept],
    registered: [],
    setups: [],
    groups: [],
  });
  const baseExecution = legacyExecutionSchema.parse({
    schemaVersion: 1,
    entries: [
      keptEntry,
      {
        key: registered.key,
        fingerprint: OLD,
        disposition: 'registered',
        registration,
      },
      {
        key: replaced.key,
        fingerprint: OLD,
        disposition: 'replacement',
        reason: '登録済みcaseへ移行',
        origin: { revision: 'b'.repeat(40), registration: replaced },
        replacement: { ...registration, targetKey: registered.key },
      },
    ],
  });
  const execution = legacyExecutionSchema.parse({
    schemaVersion: 1,
    entries: [keptEntry],
  });
  const migrations: AppRetireMigration[] = [
    { key: registered.key, fingerprint: OLD, reason: '機能を削除した' },
    { key: replaced.key, fingerprint: OLD, reason: '機能を削除した' },
  ];
  return {
    current,
    baseExecution,
    execution,
    migrations,
    keptKey: kept.key,
    removedKeys: [registered.key, replaced.key],
  };
};

/** 旧testのまま残っている行の状態ごとの、実行台帳の項目。 */
const UNTAGGED_STATES = {
  local: {},
  'existing-skip': {
    reason: '既存の状態',
    expectedAnnotation: { type: 'skip', description: '既存の状態' },
  },
  'existing-fixme': {
    reason: '既存の状態',
    expectedAnnotation: { type: 'fixme' },
  },
} as const;

const codes = (issues: { code: string }[]) => issues.map(({ code }) => code);

const validate = (
  input: ReturnType<typeof setup>,
  retired: ReadonlySet<string>,
) =>
  codes(
    validateLegacyExecution({
      legacy: input.current,
      execution: input.execution,
      baselineExecution: input.baseExecution,
      baselineChanges: { rebaselined: new Set(), retired },
    }).issues,
  );

describe('退役させた app の旧testの記録', () => {
  it('記録どおりに外した registered と replacement の行を、実行台帳の比較で認める', () => {
    const input = setup();
    const result = checkAppRetireMigrations(input);
    expect(result.issues).toEqual([]);
    expect([...result.retired]).toEqual(input.removedKeys);
    expect(validate(input, result.retired)).toEqual([]);
  });

  it('記録が無ければ、外した行を実行台帳の比較で拒否する', () => {
    const input = setup();
    expect(validate(input, new Set())).toEqual([
      'REMOVED_EXECUTION_ENTRY',
      'REMOVED_EXECUTION_ENTRY',
    ]);
  });

  it('比較元と指紋が違う記録は使わない', () => {
    const input = setup();
    const [first] = input.migrations;
    if (first === undefined) throw new Error('fixture不足');
    first.fingerprint = OTHER;
    const result = checkAppRetireMigrations(input);
    expect(codes(result.issues)).toEqual(['UNUSED_APP_RETIRE_MIGRATION']);
    expect([...result.retired]).toEqual(input.removedKeys.slice(1));
  });

  it('比較元に無い行の記録は使わない', () => {
    const input = setup();
    input.migrations = [
      { key: test('unknown').key, fingerprint: OLD, reason: '機能を削除した' },
    ];
    const result = checkAppRetireMigrations(input);
    expect(codes(result.issues)).toEqual(['UNUSED_APP_RETIRE_MIGRATION']);
    expect(result.retired.size).toBe(0);
  });

  it.each(
    Object.keys(UNTAGGED_STATES) as (keyof typeof UNTAGGED_STATES)[],
  )('別のテストが確かめている %s の行も、記録どおりなら外せる', (disposition) => {
    const input = setup();
    input.baseExecution = legacyExecutionSchema.parse({
      schemaVersion: 1,
      entries: [
        {
          key: input.keptKey,
          fingerprint: OLD,
          disposition,
          ...UNTAGGED_STATES[disposition],
        },
        ...input.baseExecution.entries.slice(1),
      ],
    });
    input.current.tests = [];
    input.execution.entries = [];
    input.migrations = [
      { key: input.keptKey, fingerprint: OLD, reason: '別のテストで確かめる' },
    ];
    const result = checkAppRetireMigrations(input);
    expect(result.issues).toEqual([]);
    expect([...result.retired]).toEqual([input.keptKey]);
  });

  it('deferred-live の行は、この記録では外せない', () => {
    const input = setup();
    input.baseExecution = legacyExecutionSchema.parse({
      schemaVersion: 1,
      entries: [
        {
          key: input.keptKey,
          fingerprint: OLD,
          disposition: 'deferred-live',
          reason: '外部サイトに依存する',
        },
        ...input.baseExecution.entries.slice(1),
      ],
    });
    input.current.tests = [];
    input.execution.entries = [];
    input.migrations = [
      { key: input.keptKey, fingerprint: OLD, reason: '機能を削除した' },
    ];
    const result = checkAppRetireMigrations(input);
    expect(codes(result.issues)).toEqual(['UNUSED_APP_RETIRE_MIGRATION']);
    expect(result.retired.size).toBe(0);
  });

  it('旧testがまだ残っている行の記録は使わない', () => {
    const input = setup();
    input.execution.entries = [];
    input.migrations = [
      { key: input.keptKey, fingerprint: OLD, reason: '別のテストで確かめる' },
    ];
    const result = checkAppRetireMigrations(input);
    expect(codes(result.issues)).toEqual(['UNUSED_APP_RETIRE_MIGRATION']);
    expect(result.retired.size).toBe(0);
  });

  it('まだ実行台帳に残っている行の記録は使わない', () => {
    const input = setup();
    input.execution.entries = input.baseExecution.entries;
    const result = checkAppRetireMigrations(input);
    expect(codes(result.issues)).toEqual([
      'UNUSED_APP_RETIRE_MIGRATION',
      'UNUSED_APP_RETIRE_MIGRATION',
    ]);
    expect(result.retired.size).toBe(0);
  });

  it('同じ key の記録は1つにする', () => {
    const input = setup();
    const [first] = input.migrations;
    if (first === undefined) throw new Error('fixture不足');
    input.migrations.push({ ...first });
    expect(codes(checkAppRetireMigrations(input).issues)).toEqual([
      'DUPLICATE_APP_RETIRE_MIGRATION',
    ]);
  });
});
