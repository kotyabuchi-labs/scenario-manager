import { describe, expect, it } from 'vitest';

import { surfaceDeficiencyFixture } from './fixtures/surfaceLedger';
import {
  buildSurfaceMigrationRecord,
  checkSurfaceMigration,
  checkSurfacePending,
  serializeSurfacePending,
  surfacePendingKey,
} from './surfaceMigration';
import { surfacePendingSchema } from './surfaceMigrationSchema';
import { SurfacePendingSubsetError } from './surfacePendingDiagnostic';

import type { SurfacePendingItem } from './surfaceMigrationSchema';

const digest = (character: string) => character.repeat(64);
const renderDiagnostic = {
  category: 'render-diagnostic',
  entry: { kind: 'product', id: 'page:src/app/page.tsx' },
  code: 'UNRESOLVED_SURFACE_RENDER',
  mountSiteIds: ['surface-site:original-render'],
  anchor: {
    ownerId: 'function:render',
    syntaxHash: digest('a'),
    occurrence: 0,
  },
} as const satisfies SurfacePendingItem;
const unresolvedBinding = {
  category: 'unresolved-binding',
  surfaceId: `surface:${digest('a')}`,
  entry: renderDiagnostic.entry,
  code: 'UNRESOLVED_SURFACE_BINDING',
  mountSiteIds: ['surface-site:original-binding'],
  anchor: {
    ownerId: 'function:submit',
    syntaxHash: digest('b'),
    occurrence: 0,
  },
  bindingDigest: digest('c'),
} as const satisfies SurfacePendingItem;
const pending = (...items: SurfacePendingItem[]) =>
  surfacePendingSchema.parse({ schemaVersion: 1, items });
const migrationInput = () => ({
  observationBaseSha: 'a'.repeat(40),
  ruleDigest: digest('d'),
  old: {
    observationDigest: digest('e'),
    pending: pending(unresolvedBinding, renderDiagnostic),
  },
  current: {
    observationDigest: digest('f'),
    pending: pending(renderDiagnostic),
  },
});

describe('UI不足の初期移行', () => {
  it('現在の保存集合に旧不足の解消済みキーを残さない', () => {
    const input = migrationInput();
    const migration = buildSurfaceMigrationRecord(input);
    expect(migration.retiredKeys).toEqual([
      surfacePendingKey(unresolvedBinding),
    ]);
    expect(
      checkSurfaceMigration({
        ...input,
        saved: { migration, pending: input.current.pending },
      }),
    ).toEqual(migration);
    expect(() =>
      checkSurfaceMigration({
        ...input,
        saved: { migration, pending: input.old.pending },
      }),
    ).toThrow('保存UI不足');
  });

  it.each([
    'entry',
    'bindingDigest',
    'anchor',
  ] as const)('%sが異なる未解決を旧不足で代用しない', (field) => {
    const input = migrationInput();
    const changed =
      field === 'entry'
        ? {
            entry: {
              kind: 'storybook' as const,
              id: unresolvedBinding.entry.id,
            },
          }
        : field === 'anchor'
          ? { anchor: { ...unresolvedBinding.anchor, occurrence: 1 } }
          : { bindingDigest: digest('d') };
    input.current.pending = pending({ ...unresolvedBinding, ...changed });
    expect(() => buildSurfaceMigrationRecord(input)).toThrow(
      '存在しないUI不足',
    );
  });

  it('同じentryとanchorでも、新しい描画mountの不足は別キーになる', () => {
    const input = migrationInput();
    const migration = buildSurfaceMigrationRecord(input);
    const added = {
      ...renderDiagnostic,
      mountSiteIds: ['surface-site:other-render'],
    };
    const next = pending(renderDiagnostic, added);
    const error = expect.objectContaining({
      name: 'SurfacePendingSubsetError',
      items: [added],
    });
    expect(() =>
      buildSurfaceMigrationRecord({
        ...input,
        current: { ...input.current, pending: next },
      }),
    ).toThrow(error);
    expect(() =>
      checkSurfacePending({
        base: { migration, pending: input.current.pending },
        head: { migration, pending: next },
        current: next,
      }),
    ).toThrow(error);
  });

  it('記録された旧観測・不足digest・解消キーを再計算する', () => {
    const input = migrationInput();
    const expected = buildSurfaceMigrationRecord(input);
    for (const migration of [
      { ...expected, observationBaseSha: 'b'.repeat(40) },
      { ...expected, oldObservationDigest: digest('0') },
      { ...expected, oldPendingDigest: digest('0') },
      { ...expected, retiredKeys: [] },
    ]) {
      expect(() =>
        checkSurfaceMigration({
          ...input,
          saved: { migration, pending: input.current.pending },
        }),
      ).toThrow('初期移行記録');
    }
  });

  it('canonical順で保存し、同一キーの重複やcore不足の混入を拒否する', () => {
    expect(
      serializeSurfacePending(pending(renderDiagnostic, unresolvedBinding)),
    ).toBe(
      serializeSurfacePending(pending(unresolvedBinding, renderDiagnostic)),
    );
    expect(() =>
      serializeSurfacePending(pending(renderDiagnostic, renderDiagnostic)),
    ).toThrow('重複');
    expect(
      surfacePendingSchema.safeParse({
        schemaVersion: 1,
        items: [
          {
            category: 'deficiency',
            deficiency: {
              target: 'page:src/app/page.tsx',
              aspect: 'contract',
              layer: null,
              caseId: null,
              variant: null,
              actorBindings: null,
              profile: null,
              project: null,
              runtime: null,
            },
          },
        ],
      }).success,
    ).toBe(false);
  });
});

describe('移行後のUI不足', () => {
  it('契約待ちを追加できる比較でも、変更された既存の不足は拒否する', () => {
    const { pending: current, deficiency } = surfaceDeficiencyFixture();
    const migration = buildSurfaceMigrationRecord(migrationInput());
    const base = { migration, pending: current };
    const input = { base, head: base, current, allowDiagnostics: true };
    expect(
      checkSurfacePending({ ...input, isSiteChanged: () => false }),
    ).toEqual([]);
    expect(() =>
      checkSurfacePending({ ...input, isSiteChanged: () => true }),
    ).toThrow('行が変わった既存の契約待ち');
    const empty = { migration, pending: pending() };
    expect(
      checkSurfacePending({
        ...input,
        base: empty,
        isSiteChanged: () => false,
      }),
    ).toEqual([deficiency]);
    expect(() =>
      checkSurfacePending({ ...input, base: empty, isSiteChanged: () => true }),
    ).toThrow('行が変わった新しい契約不足');
  });

  it('解消を許し、初回の旧集合にあったキーも解消後は再追加できない', () => {
    const input = migrationInput();
    const migration = buildSurfaceMigrationRecord(input);
    const base = { migration, pending: input.current.pending };
    const resolved = { migration, pending: pending() };
    expect(() =>
      checkSurfacePending({ base, head: resolved, current: resolved.pending }),
    ).not.toThrow();
    expect(() =>
      checkSurfacePending({
        base: resolved,
        head: base,
        current: base.pending,
      }),
    ).toThrow(SurfacePendingSubsetError);
  });

  it('増えた診断は既定で拒否し、allowDiagnostics を明示したときだけ返す', () => {
    const input = migrationInput();
    const migration = buildSurfaceMigrationRecord(input);
    const base = { migration, pending: input.current.pending };
    const next = pending(renderDiagnostic, unresolvedBinding);
    const head = { migration, pending: next };
    expect(() => checkSurfacePending({ base, head, current: next })).toThrow(
      SurfacePendingSubsetError,
    );
    expect(() =>
      checkSurfacePending({
        base,
        head,
        current: next,
        allowDiagnostics: false,
      }),
    ).toThrow(SurfacePendingSubsetError);
    expect(
      checkSurfacePending({
        base,
        head,
        current: next,
        allowDiagnostics: true,
      }),
    ).toEqual([unresolvedBinding]);
  });

  it('UI不足を保存から消しても観測に残る場合と移行履歴変更を拒否する', () => {
    const input = migrationInput();
    const migration = buildSurfaceMigrationRecord(input);
    const base = { migration, pending: input.current.pending };
    expect(() =>
      checkSurfacePending({
        base,
        head: { ...base, pending: pending() },
        current: base.pending,
      }),
    ).toThrow('保存UI不足');
    expect(() =>
      checkSurfacePending({
        base,
        head: { ...base, migration: { ...migration, ruleDigest: digest('0') } },
        current: base.pending,
      }),
    ).toThrow('初期移行記録は変更できません');
  });
});
