import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { buildInventory } from '../inventory';

const inspect = (
  mount: string,
  {
    binding = 'onExitComplete',
    before = '',
    destination = '<Dialog.Root {...rootProps}><button id="save" onClick={save} /></Dialog.Root>',
  } = {},
) =>
  buildInventory(
    createSourceFixture({
      'src/app/page.tsx': `
        import { Dialog } from '@ark-ui/react/dialog';
        import { save } from './actions';
        declare const opaque: object;
        const Modal = ({ ${binding} }) => {
          ${before}
          const rootProps = { onExitComplete };
          return ${destination};
        };
        export default function Page() { ${mount} }
      `,
      'src/app/actions.ts': "'use server'; export async function save() {}",
      'node_modules/@ark-ui/react/dialog.d.ts':
        'export declare const Dialog: { Root: unknown };',
    }),
  ).surfaceAnalysis;

const exitComplete = (result: ReturnType<typeof inspect>) =>
  result.bindings
    .filter(({ siteId }) => {
      const site = result.sites.find(({ id }) => id === siteId);
      return site?.kind === 'interaction' && site.event === 'exit-complete';
    })
    .map(({ branches }) => branches[0]?.resolution);

describe('Ark Dialogに転送される終了コールバック', () => {
  it('供給していない終了コールバックだけを省き、子の操作は追跡する', () => {
    const result = inspect('return <Modal />;');
    expect(result.diagnostics).toEqual([]);
    expect(
      result.bindings.map(({ branches }) => branches[0]?.resolution),
    ).toEqual([
      { kind: 'resolved', targetIds: ['action:src/app/actions.ts#save'] },
    ]);
  });

  it('供給した終了コールバックを、Dialogの閉じ終わりの操作として追跡する', () => {
    const result = inspect('return <Modal onExitComplete={save} />;');
    expect(result.diagnostics).toEqual([]);
    expect(exitComplete(result)).toEqual([
      { kind: 'resolved', targetIds: ['action:src/app/actions.ts#save'] },
    ]);
  });

  it.each([
    [
      '既定値',
      'return <Modal />;',
      { binding: 'onExitComplete = save' },
      'resolved',
    ],
    ['未知な供給', 'return <Modal {...opaque} />;', {}, 'unresolved'],
    [
      '供給値の書き換え',
      'const attrs = {}; attrs.onExitComplete = save; return <Modal {...attrs} />;',
      {},
      'unresolved',
    ],
    [
      '受取値の再代入',
      'return <Modal />;',
      { before: 'onExitComplete = save;' },
      'unresolved',
    ],
    // 後ろのrootPropsが上書きするので、未知なspreadの値は届かない。
    [
      '転送先の未知spread',
      'return <Modal />;',
      { destination: '<Dialog.Root {...opaque} {...rootProps} />' },
      'optional-absent',
    ],
  ])('%sは閉じ終わりの操作を%sにする', (_name, mount, options, kind) => {
    expect(
      exitComplete(inspect(mount, options)).map(
        (resolution) => resolution?.kind,
      ),
    ).toEqual([kind]);
  });

  it('正規Dialog以外へ転送した終了コールバックは診断を残す', () => {
    const result = inspect('return <Modal />;', {
      destination: '<div {...rootProps} />',
    });
    expect(
      result.diagnostics.filter(
        ({ code }) => code === 'SURFACE_UNSUPPORTED_EVENT',
      ),
    ).toHaveLength(1);
    expect(exitComplete(result)).toEqual([]);
  });
});
