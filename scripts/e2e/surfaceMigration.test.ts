import { describe, expect, it } from 'vitest';

import {
  surfaceDeficiencyFixture,
  surfaceMigrationFixture,
} from './fixtures/surfaceLedger';
import {
  checkSurfacePending,
  serializeSurfacePending,
} from './surfaceMigration';
import {
  surfacePendingItemSchema,
  surfacePendingSchema,
} from './surfaceMigrationSchema';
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
const migration = surfaceMigrationFixture();

describe('UI不足の保存形式', () => {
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
  it.each([
    ['entry', { entry: { kind: 'storybook', id: unresolvedBinding.entry.id } }],
    ['anchor', { anchor: { ...unresolvedBinding.anchor, occurrence: 1 } }],
    ['bindingDigest', { bindingDigest: digest('d') }],
    ['mountSiteIds', { mountSiteIds: ['surface-site:other-binding'] }],
  ] as const)('%sが異なる未解決を比較元の不足で代用しない', (_field, changed) => {
    const added = surfacePendingItemSchema.parse({
      ...unresolvedBinding,
      ...changed,
    });
    const next = pending(unresolvedBinding, added);
    expect(() =>
      checkSurfacePending({
        isSiteChanged: () => false,
        base: { migration, pending: pending(unresolvedBinding) },
        head: { migration, pending: next },
        current: next,
      }),
    ).toThrow(
      expect.objectContaining({
        name: 'SurfacePendingSubsetError',
        items: [added],
      }),
    );
  });

  it('契約待ちを追加できる比較でも、変更された既存の不足は拒否する', () => {
    const { pending: current, deficiency } = surfaceDeficiencyFixture();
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
    const base = { migration, pending: pending(renderDiagnostic) };
    const resolved = { migration, pending: pending() };
    expect(() =>
      checkSurfacePending({
        base,
        head: resolved,
        current: resolved.pending,
        isSiteChanged: () => false,
      }),
    ).not.toThrow();
    expect(() =>
      checkSurfacePending({
        isSiteChanged: () => false,
        base: resolved,
        head: base,
        current: base.pending,
      }),
    ).toThrow(SurfacePendingSubsetError);
  });

  it('増えた診断は既定で拒否し、allowDiagnostics を明示したときだけ返す', () => {
    const base = { migration, pending: pending(renderDiagnostic) };
    const next = pending(renderDiagnostic, unresolvedBinding);
    const head = { migration, pending: next };
    expect(() =>
      checkSurfacePending({
        base,
        head,
        current: next,
        isSiteChanged: () => false,
      }),
    ).toThrow(SurfacePendingSubsetError);
    expect(() =>
      checkSurfacePending({
        isSiteChanged: () => false,
        base,
        head,
        current: next,
        allowDiagnostics: false,
      }),
    ).toThrow(SurfacePendingSubsetError);
    expect(
      checkSurfacePending({
        isSiteChanged: () => false,
        base,
        head,
        current: next,
        allowDiagnostics: true,
      }),
    ).toEqual([unresolvedBinding]);
  });

  it('UI不足を保存から消しても観測に残る場合と移行履歴変更を拒否する', () => {
    const base = { migration, pending: pending(renderDiagnostic) };
    expect(() =>
      checkSurfacePending({
        isSiteChanged: () => false,
        base,
        head: { ...base, pending: pending() },
        current: base.pending,
      }),
    ).toThrow('保存UI不足');
    expect(() =>
      checkSurfacePending({
        isSiteChanged: () => false,
        base,
        head: { ...base, migration: { ...migration, ruleDigest: digest('0') } },
        current: base.pending,
      }),
    ).toThrow('初期移行記録は変更できません');
  });
});
