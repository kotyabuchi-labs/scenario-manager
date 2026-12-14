import { describe, expect, it } from 'vitest';

import { legacyKey, legacyManifestSchema } from './legacy';
import { checkDeferredLiveMigrations } from './legacyDeferredLive';
import { validateLegacyExecution } from './legacyExecution';
import { legacyExecutionSchema } from './legacyExecutionSchema';

import type { DeferredLiveMigration } from './legacyDeferredLive';

const OLD = 'a'.repeat(64);
const NEW = 'b'.repeat(64);

const entry = (title: string, fingerprint: string) => {
  const test = {
    profile: 'app',
    file: 'e2e/auth/import.spec.ts',
    titlePath: ['live', title],
    project: 'chromium-auth',
    repeatEachIndex: 0,
    expectedStatus: 'passed' as const,
    annotations: [],
    fingerprint,
    serialGroup: null,
  };
  return { ...test, key: legacyKey(test.profile, test) };
};

const manifest = (tests: ReturnType<typeof entry>[]) =>
  legacyManifestSchema.parse({
    schemaVersion: 1,
    tests,
    registered: [],
    setups: [],
    groups: [],
  });

const deferred = (tests: ReturnType<typeof entry>[]) =>
  legacyExecutionSchema.parse({
    schemaVersion: 1,
    entries: tests.map(({ key, fingerprint }) => ({
      key,
      fingerprint,
      disposition: 'deferred-live',
      reason: '外部依存',
    })),
  });

/** 比較元に延期した2件（changed・removed）を持ち、現在は changed の本文だけを変えた状態。 */
const setup = () => {
  const changedOld = entry('changed', OLD);
  const removed = entry('removed', OLD);
  const changedNew = { ...changedOld, fingerprint: NEW };
  const base = manifest([changedOld, removed]);
  const current = manifest([changedNew]);
  const baseExecution = deferred([changedOld, removed]);
  const execution = deferred([changedNew]);
  const migrations: DeferredLiveMigration[] = [
    {
      kind: 'rebaseline',
      key: changedOld.key,
      from: OLD,
      to: NEW,
      reason: '刷新で表記が変わった',
    },
    {
      kind: 'retire',
      key: removed.key,
      fingerprint: OLD,
      reason: '機能を削除した',
    },
  ];
  return {
    base,
    current,
    baseExecution,
    execution,
    migrations,
    changedKey: changedOld.key,
    removedKey: removed.key,
  };
};

const codes = (issues: { code: string }[]) => issues.map(({ code }) => code);

describe('延期した旧testの変更記録', () => {
  it('記録どおりの本文変更と廃止を、実行台帳の比較でも認める', () => {
    const input = setup();
    const result = checkDeferredLiveMigrations(input);
    expect(result.issues).toEqual([]);
    expect([...result.rebaselined]).toEqual([input.changedKey]);
    expect([...result.retired]).toEqual([input.removedKey]);
    expect(
      codes(
        validateLegacyExecution({
          legacy: input.current,
          execution: input.execution,
          baselineExecution: input.baseExecution,
          deferredLiveChanges: result,
        }).issues,
      ),
    ).toEqual([]);
  });

  it('記録が無ければ、延期した旧testの本文変更と削除を実行台帳の比較で拒否する', () => {
    const input = setup();
    expect(
      codes(
        validateLegacyExecution({
          legacy: input.current,
          execution: input.execution,
          baselineExecution: input.baseExecution,
        }).issues,
      ),
    ).toEqual(
      expect.arrayContaining([
        'BASELINE_FINGERPRINT_CHANGED',
        'REMOVED_EXECUTION_ENTRY',
      ]),
    );
  });

  it.each([
    ['比較元の指紋が違う', 'from'],
    ['現在の指紋が違う', 'to'],
  ] as const)('%srebaselineは使わない', (_label, field) => {
    const input = setup();
    const [rebaseline] = input.migrations;
    if (rebaseline?.kind !== 'rebaseline') throw new Error('fixture不足');
    rebaseline[field] = 'c'.repeat(64);
    const result = checkDeferredLiveMigrations(input);
    expect(codes(result.issues)).toContain('UNUSED_DEFERRED_LIVE_MIGRATION');
    expect(result.rebaselined.size).toBe(0);
  });

  it('本文と一緒に skip などの実行状態を変えた rebaseline は使わない', () => {
    const input = setup();
    const [now] = input.current.tests;
    if (now === undefined) throw new Error('fixture不足');
    now.annotations.push({ type: 'skip' });
    expect(codes(checkDeferredLiveMigrations(input).issues)).toContain(
      'UNUSED_DEFERRED_LIVE_MIGRATION',
    );
  });

  it('比較元で延期していない旧testには記録を使えない', () => {
    const input = setup();
    const [first] = input.baseExecution.entries;
    if (first === undefined) throw new Error('fixture不足');
    input.baseExecution.entries[0] = {
      key: first.key,
      fingerprint: first.fingerprint,
      disposition: 'local',
    };
    const result = checkDeferredLiveMigrations(input);
    expect(codes(result.issues)).toContain('UNUSED_DEFERRED_LIVE_MIGRATION');
    expect(result.rebaselined.size).toBe(0);
  });

  it('廃止した旧testが実行台帳に残っていれば、retire は使わない', () => {
    const input = setup();
    const kept = input.baseExecution.entries[1];
    if (kept === undefined) throw new Error('fixture不足');
    input.execution.entries.push(kept);
    const result = checkDeferredLiveMigrations(input);
    expect(codes(result.issues)).toContain('UNUSED_DEFERRED_LIVE_MIGRATION');
    expect(result.retired.size).toBe(0);
  });

  it('同じ key の記録の重複を拒否する', () => {
    const input = setup();
    const [first] = input.migrations;
    if (first === undefined) throw new Error('fixture不足');
    input.migrations.push(first);
    expect(codes(checkDeferredLiveMigrations(input).issues)).toContain(
      'DUPLICATE_DEFERRED_LIVE_MIGRATION',
    );
  });
});
