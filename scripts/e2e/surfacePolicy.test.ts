import { describe, expect, it } from 'vitest';

import { createSourceFixture } from './fixtures/createSource';
import { createLedgerFixture } from './fixtures/ledger';
import { surfaceMigrationFixture } from './fixtures/surfaceLedger';
import { mergeImpactGraphs, traceImpact } from './impactGraph';
import { buildInventory } from './inventory';
import { inventorySchema } from './inventorySchema';
import { validateLedger } from './requirements';
import { checkSurfacePending } from './surfaceMigration';
import { buildSurfacePending } from './surfacePending';
import { SurfacePendingSubsetError } from './surfacePendingDiagnostic';
import { projectSurfaceGraph, withSurfaceNodes } from './surfaceProjection';

const page = 'src/app/page.tsx';
const action = 'src/app/actions.ts';
const makeInventory = (extra = '') =>
  buildInventory(
    createSourceFixture({
      [page]: `import {save} from './actions'; export default function Page(){return <main><button data-testid="save" onClick={save}>Save</button>${extra}</main>}`,
      [action]: `'use server'; export async function save() {}`,
    }),
  );
const emptyLedger = () => ({
  ...createLedgerFixture(),
  contracts: [],
  scenarios: [],
  exceptions: [],
});
const bindingOf = (inventory: ReturnType<typeof makeInventory>) => {
  const binding = inventory.surfaceAnalysis.bindings[0];
  if (!binding) throw new Error('操作bindingが必要です');
  return binding;
};

describe('UI観測の保存・必須化・影響選択の境界', () => {
  it('UI観測を保存graphへ混ぜず、投影したときだけsurfaceを足す', () => {
    const inventory = makeInventory();
    expect(inventory.nodes.some(({ kind }) => kind === 'surface')).toBe(false);
    expect(projectSurfaceGraph(inventory).nodes).toHaveLength(1);
  });

  it.each([
    'target',
    'entry',
    'mount',
    'flow',
    'duplicate',
  ] as const)('%sの不正参照を保存schemaで拒否する', (kind) => {
    const inventory = makeInventory();
    const binding = bindingOf(inventory);
    if (kind === 'target')
      binding.branches = [
        {
          role: 'handler',
          flow: [],
          resolution: { kind: 'resolved', targetIds: ['action:missing'] },
        },
      ];
    if (kind === 'entry')
      binding.entry = { kind: 'product', id: 'page:missing' };
    if (kind === 'mount') binding.mountSiteIds.push('surface-site:missing');
    if (kind === 'flow') {
      inventory.surfaceAnalysis.storyReferences.push({
        id: 'story-only',
        kind: 'symbol',
        source: { file: 'story.tsx', line: 1, column: 1 },
      });
      binding.branches[0]?.flow.push({
        kind: 'invoke-handler',
        source: { file: page, line: 1, column: 1 },
        from: { kind: 'site', siteId: binding.siteId },
        to: { kind: 'node', nodeId: 'story-only' },
      });
    }
    if (kind === 'duplicate')
      inventory.surfaceAnalysis.bindings.push(structuredClone(binding));
    expect(() => inventorySchema.parse(inventory)).toThrow();
  });

  it('新しい操作の不足をexceptionで隠して増加検査を通せない', () => {
    const old = makeInventory();
    const current = makeInventory(
      '<button data-testid="extra" onClick={save}>Extra</button>',
    );
    const ledger = emptyLedger();
    const validation = validateLedger({
      inventory: withSurfaceNodes(current),
      ledger,
      registrations: [],
    });
    const oldPending = buildSurfacePending(
      old,
      validateLedger({
        inventory: withSurfaceNodes(old),
        ledger,
        registrations: [],
      }).deficiencies,
    );
    const added = validation.deficiencies.find(
      ({ target }) =>
        target.startsWith('surface:') &&
        !oldPending.items.some(
          (item) =>
            item.category === 'deficiency' && item.deficiency.target === target,
        ),
    );
    if (!added) throw new Error('追加操作の不足が必要です');
    const withException = validateLedger({
      inventory: withSurfaceNodes(current),
      ledger: {
        ...ledger,
        exceptions: [
          {
            id: 'hide-new-surface',
            deficiency: added,
            reason: '新しい操作を隠すfixture',
            tracker: 'fixture',
            reviewCondition: 'fixture',
          },
        ],
      },
      registrations: [],
    });
    expect(withException.excepted).toEqual([added]);
    expect(withException.deficiencies).not.toContainEqual(added);
    // 実validatorが例外へ分離した行も、増加検査では落とさない。
    const currentPending = buildSurfacePending(current, [
      ...withException.deficiencies,
      ...withException.excepted,
    ]);
    const migration = surfaceMigrationFixture();
    expect(() =>
      checkSurfacePending({
        isSiteChanged: () => false,
        base: { migration, pending: oldPending },
        head: { migration, pending: currentPending },
        current: currentPending,
      }),
    ).toThrow(SurfacePendingSubsetError);
  });

  it('callback先の変更を操作入口へ逆伝播し、core保存graphを変えない', () => {
    const inventory = makeInventory();
    const before = structuredClone(inventory);
    const graph = mergeImpactGraphs({
      base: inventory,
      head: inventory,
      index: inventory,
      working: inventory,
    });
    const impacted = traceImpact(graph, action).impactedNodes;
    expect(impacted.has(bindingOf(inventory).id)).toBe(true);
    expect(impacted.has(bindingOf(inventory).entry.id)).toBe(true);
    expect(inventory).toEqual(before);
  });
});
