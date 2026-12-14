import { describe, expect, it } from 'vitest';

import { LedgerRebaselineApprovalError } from './ledgerRebaseline';
import {
  buildSurfaceMigrationRecord,
  checkSurfacePending,
  surfacePendingDigest,
} from './surfaceMigration';
import { surfacePendingSchema } from './surfaceMigrationSchema';
import { SurfacePendingSubsetError } from './surfacePendingDiagnostic';

import type { SurfacePendingItem } from './surfaceMigrationSchema';

const base = 'a'.repeat(40);
const head = 'b'.repeat(40);
const baselineDigest = 'f'.repeat(64);
const oldDiagnostic = {
  category: 'render-diagnostic',
  entry: { kind: 'product', id: 'page:src/app/page.tsx' },
  code: 'SURFACE_UNRESOLVED_COMPONENT',
  mountSiteIds: ['surface-site:old'],
  anchor: {
    ownerId: 'function:render',
    syntaxHash: 'a'.repeat(64),
    occurrence: 0,
  },
} satisfies SurfacePendingItem;
const newDiagnostic = {
  ...oldDiagnostic,
  mountSiteIds: ['surface-site:new'],
};
const existingDeficiency = {
  category: 'deficiency',
  deficiency: {
    target: `surface:${'b'.repeat(64)}`,
    aspect: 'contract',
    layer: null,
    caseId: null,
    variant: null,
    actorBindings: null,
    profile: null,
    project: null,
    runtime: null,
  },
} satisfies SurfacePendingItem;
const pending = (...items: SurfacePendingItem[]) =>
  surfacePendingSchema.parse({ schemaVersion: 1, items });

const fixture = (next = pending(newDiagnostic, existingDeficiency)) => {
  const previous = pending(oldDiagnostic, existingDeficiency);
  const observation = { observationDigest: 'c'.repeat(64), pending: previous };
  const migration = buildSurfaceMigrationRecord({
    observationBaseSha: 'c'.repeat(40),
    ruleDigest: 'd'.repeat(64),
    old: observation,
    current: observation,
  });
  return {
    input: {
      base: { pending: previous, migration },
      head: { pending: next, migration },
      current: next,
    },
    expected: {
      base,
      head,
      pendingDigest: surfacePendingDigest(next),
      baselineDigest,
    },
  };
};

describe('UI保留一覧の作り直し', () => {
  it('承認がなければ比較元にないキーを拒否する', () => {
    const { input } = fixture();
    expect(() => checkSurfacePending(input)).toThrow(SurfacePendingSubsetError);
    const rebaseline = {
      base,
      head,
      readBaselineDigest: () => baselineDigest,
      approval: '',
    };
    expect(() => checkSurfacePending({ ...input, rebaseline })).toThrow(
      SurfacePendingSubsetError,
    );
  });

  it('比較元・HEAD・保留一覧が承認と一致すれば診断を入れ替えられる', () => {
    const { input, expected } = fixture();
    expect(() =>
      checkSurfacePending({
        ...input,
        rebaseline: {
          base,
          head,
          readBaselineDigest: () => baselineDigest,
          approval: JSON.stringify(expected),
        },
      }),
    ).not.toThrow();
  });

  it.each([
    'base',
    'head',
    'pendingDigest',
    'baselineDigest',
  ] as const)('%sが承認と一致しなければ拒否する', (field) => {
    const { input, expected } = fixture();
    const value = field.endsWith('Digest') ? 'e'.repeat(64) : 'd'.repeat(40);
    const approval = JSON.stringify({ ...expected, [field]: value });
    expect(() =>
      checkSurfacePending({
        ...input,
        rebaseline: {
          base,
          head,
          readBaselineDigest: () => baselineDigest,
          approval,
        },
      }),
    ).toThrow(LedgerRebaselineApprovalError);
  });

  it('承認と一致しても比較元にない契約不足を拒否する', () => {
    const newDeficiency = {
      ...existingDeficiency,
      deficiency: {
        ...existingDeficiency.deficiency,
        target: `surface:${'e'.repeat(64)}`,
      },
    };
    const { input, expected } = fixture(
      pending(newDiagnostic, existingDeficiency, newDeficiency),
    );
    expect(() =>
      checkSurfacePending({
        ...input,
        rebaseline: {
          base,
          head,
          readBaselineDigest: () => baselineDigest,
          approval: JSON.stringify(expected),
        },
      }),
    ).toThrow(
      expect.objectContaining({
        name: 'SurfacePendingSubsetError',
        items: [newDeficiency],
      }),
    );
  });

  it('承認と一致しても移行記録の変更を拒否する', () => {
    const { input, expected } = fixture();
    expect(() =>
      checkSurfacePending({
        ...input,
        head: {
          ...input.head,
          migration: { ...input.head.migration, ruleDigest: 'e'.repeat(64) },
        },
        rebaseline: {
          base,
          head,
          readBaselineDigest: () => baselineDigest,
          approval: JSON.stringify(expected),
        },
      }),
    ).toThrow('既存のUI初期移行記録は変更できません');
  });

  it('承認と保存した保留が一致しても現在の観測と違えば拒否する', () => {
    const { input, expected } = fixture();
    expect(() =>
      checkSurfacePending({
        ...input,
        current: pending(newDiagnostic, oldDiagnostic, existingDeficiency),
        rebaseline: {
          base,
          head,
          readBaselineDigest: () => baselineDigest,
          approval: JSON.stringify(expected),
        },
      }),
    ).toThrow('保存UI不足が現在の観測と一致しません');
  });
});
