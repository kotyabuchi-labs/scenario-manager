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

  it.each([
    ['実値', 'return <Modal onExitComplete={save} />;', {}],
    ['既定値', 'return <Modal />;', { binding: 'onExitComplete = save' }],
    ['未知な供給', 'return <Modal {...opaque} />;', {}],
    [
      '供給値の書き換え',
      'const attrs = {}; attrs.onExitComplete = save; return <Modal {...attrs} />;',
      {},
    ],
    [
      '受取値の再代入',
      'return <Modal />;',
      { before: 'onExitComplete = save;' },
    ],
    [
      '転送先の未知spread',
      'return <Modal />;',
      { destination: '<Dialog.Root {...opaque} {...rootProps} />' },
    ],
    [
      '正規Dialog以外',
      'return <Modal />;',
      { destination: '<div {...rootProps} />' },
    ],
  ])('%sの診断を保持する', (_name, mount, options) => {
    expect(
      inspect(mount, options).diagnostics.filter(
        ({ code }) => code === 'SURFACE_UNSUPPORTED_EVENT',
      ),
    ).toHaveLength(1);
  });
});
