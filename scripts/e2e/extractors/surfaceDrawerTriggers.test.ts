import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { buildInventory } from '../inventory';

const DRAWER = 'node_modules/@ark-ui/react/dist/components/drawer';
const slots = {
  Root: 'drawer-root',
  Content: 'drawer-content',
  Trigger: 'drawer-trigger',
  CloseTrigger: 'drawer-close-trigger',
  Grabber: 'drawer-grabber',
  GrabberIndicator: 'drawer-grabber-indicator',
};

const inspect = (source: string) =>
  buildInventory(
    createSourceFixture({
      'src/app/page.tsx': source,
      'src/app/actions.ts':
        "'use server'; export async function toggle() {} export async function save() {}",
      'node_modules/@ark-ui/react/drawer.d.ts':
        "export * as Drawer from './dist/components/drawer/drawer';",
      [`${DRAWER}/drawer.d.ts`]: Object.entries(slots)
        .map(
          ([name, file]) =>
            `export { Drawer${name} as ${name} } from './${file}';`,
        )
        .join('\n'),
      ...Object.fromEntries(
        Object.entries(slots).map(([name, file]) => [
          `${DRAWER}/${file}.d.ts`,
          `export declare const Drawer${name}: (props: unknown) => unknown;`,
        ]),
      ),
      'node_modules/@ark-ui/react/dialog.d.ts':
        'export declare const Dialog: { Root: unknown; Content: unknown; Trigger: unknown; CloseTrigger: unknown };',
    }),
  ).surfaceAnalysis;

const resolutions = (result: ReturnType<typeof inspect>) =>
  result.bindings
    .map(({ siteId, branches }) => ({
      tag: result.sites.find(({ id }) => id === siteId)?.tag,
      result: branches[0]?.resolution,
    }))
    .filter(({ tag }) => tag === 'intrinsic:button');

describe('Ark Drawerの開閉ボタンとハンドル', () => {
  it('asChildの開閉ボタンは子をそのまま描画し、子の操作を追跡する', () => {
    const result = inspect(`
      import { Drawer } from '@ark-ui/react/drawer';
      import { save, toggle } from './actions';
      export default function Page() {
        return <Drawer.Root onOpenChange={toggle}>
          <Drawer.Trigger asChild><button id="open" onClick={save}/></Drawer.Trigger>
          <Drawer.Content>
            <Drawer.CloseTrigger asChild><button id="close" onClick={save}/></Drawer.CloseTrigger>
          </Drawer.Content>
        </Drawer.Root>;
      }`);
    expect(result.diagnostics).toEqual([]);
    expect(resolutions(result)).toEqual([
      {
        tag: 'intrinsic:button',
        result: {
          kind: 'resolved',
          targetIds: ['action:src/app/actions.ts#save'],
        },
      },
      {
        tag: 'intrinsic:button',
        result: {
          kind: 'resolved',
          targetIds: ['action:src/app/actions.ts#save'],
        },
      },
    ]);
  });

  it('条件で選んだDrawerの開閉ボタンを、確定した分岐で追跡する', () => {
    const result = inspect(`
      import { Drawer } from '@ark-ui/react/drawer';
      import { Dialog } from '@ark-ui/react/dialog';
      import { save, toggle } from './actions';
      const Modal = ({ mobileSheet = false }) => {
        const CloseTrigger = mobileSheet ? Drawer.CloseTrigger : Dialog.CloseTrigger;
        return <Drawer.Root onOpenChange={toggle}><Drawer.Content>
          <CloseTrigger asChild><button onClick={save}/></CloseTrigger>
        </Drawer.Content></Drawer.Root>;
      };
      export default function Page() { return <Modal mobileSheet />; }`);
    expect(result.diagnostics).toEqual([]);
    expect(resolutions(result)).toHaveLength(1);
  });

  it('目印だけを持つハンドルは、閉じる操作をRootの開閉として扱い診断しない', () => {
    const result = inspect(`
      import { Drawer } from '@ark-ui/react/drawer';
      import { toggle } from './actions';
      export default function Page() {
        return <Drawer.Root onOpenChange={toggle}><Drawer.Content>
          <Drawer.Grabber className="grabber">
            <Drawer.GrabberIndicator className="indicator" />
          </Drawer.Grabber>
        </Drawer.Content></Drawer.Root>;
      }`);
    expect(result.diagnostics).toEqual([]);
  });

  it.each([
    [
      'ハンドルに操作を置く',
      '<Drawer.Grabber><button onClick={save}/></Drawer.Grabber>',
    ],
    [
      '目印に操作を渡す',
      '<Drawer.Grabber><Drawer.GrabberIndicator onClick={save}/></Drawer.Grabber>',
    ],
    [
      'ハンドルをasChildで差し替える',
      '<Drawer.Grabber asChild><div/></Drawer.Grabber>',
    ],
    [
      'asChildが確定しない',
      '<Drawer.Trigger asChild={option}><button onClick={save}/></Drawer.Trigger>',
    ],
    [
      'Rootの外の開閉ボタン',
      '</Drawer.Root><Drawer.CloseTrigger asChild><button onClick={save}/></Drawer.CloseTrigger><Drawer.Root>',
    ],
  ])('%sときは認定しない', (_name, element) => {
    const result = inspect(`
      import { Drawer } from '@ark-ui/react/drawer';
      import { save } from './actions';
      declare const option: boolean;
      export default function Page() {
        return <><Drawer.Root><Drawer.Content>${element}</Drawer.Content></Drawer.Root></>;
      }`);
    expect(result.diagnostics.map(({ code }) => code)).toContain(
      'SURFACE_UNRESOLVED_COMPONENT',
    );
  });
});
