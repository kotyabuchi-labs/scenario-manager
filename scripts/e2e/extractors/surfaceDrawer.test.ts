import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { buildInventory } from '../inventory';

const inspect = (source: string, overrides: Record<string, string> = {}) =>
  buildInventory(
    createSourceFixture({
      'src/app/page.tsx': source,
      'src/app/actions.ts':
        "'use server'; export async function toggle() {} export async function save() {}",
      'node_modules/@ark-ui/react/drawer.d.ts':
        "export * as Drawer from './dist/components/drawer/drawer';",
      'node_modules/@ark-ui/react/dist/components/drawer/drawer.d.ts': [
        "export { DrawerRoot as Root } from './drawer-root';",
        "export { DrawerContent as Content } from './drawer-content';",
        "export { DrawerTitle as Title } from './drawer-title';",
        "export { DrawerDescription as Description } from './drawer-description';",
        "export { DrawerGrabber as Grabber } from './drawer-grabber';",
      ].join('\n'),
      'node_modules/@ark-ui/react/dist/components/drawer/drawer-root.d.ts':
        'export declare const DrawerRoot: (props: unknown) => unknown;',
      'node_modules/@ark-ui/react/dist/components/drawer/drawer-content.d.ts':
        'export declare const DrawerContent: (props: unknown) => unknown;',
      'node_modules/@ark-ui/react/dist/components/drawer/drawer-title.d.ts':
        'export declare const DrawerTitle: (props: unknown) => unknown;',
      'node_modules/@ark-ui/react/dist/components/drawer/drawer-description.d.ts':
        'export declare const DrawerDescription: (props: unknown) => unknown;',
      'node_modules/@ark-ui/react/dist/components/drawer/drawer-grabber.d.ts':
        'export declare const DrawerGrabber: (props: unknown) => unknown;',
      'node_modules/@ark-ui/react/dialog.d.ts':
        'export declare const Dialog: { Root: unknown; Content: unknown; Title: unknown; Description: unknown };',
      'node_modules/@ark-ui/react/portal.d.ts':
        'export declare function Portal(props: unknown): unknown;',
      ...overrides,
    }),
  ).surfaceAnalysis;

const modal = `
  import { Drawer as Sheet } from '@ark-ui/react/drawer';
  import { Dialog } from '@ark-ui/react/dialog';
  import { Portal } from '@ark-ui/react/portal';
  import { toggle, save } from './actions';
  const Modal = ({ mobileSheet = false }) => {
    const Title = mobileSheet ? Sheet.Title : Dialog.Title;
    if (mobileSheet) {
      return <Sheet.Root onOpenChange={toggle}>
        <Portal><Sheet.Content><Title>変更</Title><button onClick={save}/></Sheet.Content></Portal>
      </Sheet.Root>;
    }
    return <Dialog.Root onOpenChange={toggle}>
      <Dialog.Content><Title>変更</Title><button onClick={save}/></Dialog.Content>
    </Dialog.Root>;
  };
  const Confirm = ({ mobileSheet = false }) => <Modal mobileSheet={mobileSheet} />;
`;

describe('実Ark Drawerの描画境界', () => {
  it('明示的な短縮属性を転送してDrawerを選び、Dialogと別の表示面に置く', () => {
    const result = inspect(`${modal}
      export default function Page() {
        return <><Confirm id="drawer" mobileSheet/><Confirm id="dialog" mobileSheet={false}/></>;
      }`);
    expect(result.diagnostics).toEqual([]);
    const mounts = new Map(
      result.sites
        .filter(({ kind }) => kind === 'mount')
        .map((site) => [site.id, site.tag]),
    );
    const tags = result.bindings.map(({ siteId, mountSiteIds, branches }) => ({
      tag: result.sites.find(({ id }) => id === siteId)?.tag,
      drawer: mountSiteIds
        .map((id) => mounts.get(id))
        .filter((tag) => tag?.startsWith('package:@ark-ui/react/drawer#')),
      result: branches[0]?.resolution,
    }));
    expect(tags).toEqual(
      expect.arrayContaining([
        {
          tag: 'package:@ark-ui/react/drawer#Drawer.Root',
          drawer: ['package:@ark-ui/react/drawer#Drawer.Root'],
          result: {
            kind: 'resolved',
            targetIds: ['action:src/app/actions.ts#toggle'],
          },
        },
        {
          tag: 'package:@ark-ui/react/dialog#Dialog.Root',
          drawer: [],
          result: {
            kind: 'resolved',
            targetIds: ['action:src/app/actions.ts#toggle'],
          },
        },
        {
          tag: 'intrinsic:button',
          drawer: [
            'package:@ark-ui/react/drawer#Drawer.Root',
            'package:@ark-ui/react/drawer#Drawer.Content',
          ],
          result: {
            kind: 'resolved',
            targetIds: ['action:src/app/actions.ts#save'],
          },
        },
        {
          tag: 'intrinsic:button',
          drawer: [],
          result: {
            kind: 'resolved',
            targetIds: ['action:src/app/actions.ts#save'],
          },
        },
      ]),
    );
    expect(tags).toHaveLength(4);
  });

  it.each([
    ['mobileSheet', 'package:@ark-ui/react/drawer#Drawer.Description'],
    ['mobileSheet={false}', 'package:@ark-ui/react/dialog#Dialog.Description'],
  ])('確定した分岐でDescriptionが転送するdivの内容を追跡する %s', (mobileSheet, tag) => {
    const result = inspect(`
      import { Drawer as Sheet } from '@ark-ui/react/drawer';
      import { Dialog } from '@ark-ui/react/dialog';
      import { save } from './actions';
      const styles = { description: 'description' };
      const Modal = ({ mobileSheet = false, description }) => {
        const Description = mobileSheet ? Sheet.Description : Dialog.Description;
        const details = <Description asChild>
          <div className={styles.description}>{description}</div>
        </Description>;
        if (mobileSheet) return <Sheet.Root><Sheet.Content>{details}</Sheet.Content></Sheet.Root>;
        return <Dialog.Root><Dialog.Content>{details}</Dialog.Content></Dialog.Root>;
      };
      export default function Page() {
        return <Modal ${mobileSheet} description={<button id="save" onClick={save}/>}/>;
      }`);
    expect(result.diagnostics).toEqual([]);
    expect(result.bindings).toHaveLength(1);
    const mount = result.sites.find(
      (site) => site.kind === 'mount' && site.tag === tag,
    );
    expect(mount).toBeDefined();
    expect(result.bindings[0]?.mountSiteIds).toContain(mount?.id);
    expect(result.bindings[0]?.branches[0]?.resolution).toEqual({
      kind: 'resolved',
      targetIds: ['action:src/app/actions.ts#save'],
    });
  });

  it('確定したasChildで一つのdivに転送し、終了を追跡してドラッグの診断を維持する', () => {
    const result = inspect(`
      import { Drawer } from '@ark-ui/react/drawer';
      import { save, toggle } from './actions';
      export default function Page() {
        return <Drawer.Root onExitComplete={save}>
          <Drawer.Content>
            <Drawer.Grabber><button onClick={save}/></Drawer.Grabber>
            <Drawer.Description asChild={true}><div><button onClick={toggle}/></div></Drawer.Description>
          </Drawer.Content>
        </Drawer.Root>;
      }`);
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_COMPONENT',
    ]);
    expect(
      result.bindings
        .map(({ branches }) => branches[0]?.resolution)
        .map((resolution) =>
          resolution?.kind === 'resolved' ? resolution.targetIds : [],
        )
        .sort(),
    ).toEqual([
      ['action:src/app/actions.ts#save'],
      ['action:src/app/actions.ts#toggle'],
    ]);
  });

  it.each([
    '<Drawer.Description asChild><button onClick={save}/></Drawer.Description>',
    '<Drawer.Description asChild><> <div><button onClick={save}/></div></></Drawer.Description>',
    '<Drawer.Description asChild><div><button onClick={save}/></div><div/></Drawer.Description>',
    '<Drawer.Description asChild> <div><button onClick={save}/></div></Drawer.Description>',
    '<Drawer.Description asChild><div {...opaque}><button onClick={save}/></div></Drawer.Description>',
    '<Drawer.Description asChild><div onClick={save}/></Drawer.Description>',
    '<Drawer.Description asChild onClick={save}><div/></Drawer.Description>',
    '<Drawer.Description asChild={option}><div><button onClick={save}/></div></Drawer.Description>',
  ])('安全性を確認できないDescriptionの子を認定しない %s', (description) => {
    const result = inspect(`
      import { Drawer } from '@ark-ui/react/drawer';
      import { save } from './actions';
      declare const opaque: object;
      declare const option: boolean;
      export default function Page() { return <Drawer.Root>${description}</Drawer.Root>; }
    `);
    expect(result.bindings).toEqual([]);
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_COMPONENT',
    ]);
  });

  it('Drawer Root内でもDescriptionの分岐が不明なら作用を認定しない', () => {
    const result = inspect(`
      import { Drawer } from '@ark-ui/react/drawer';
      import { Dialog } from '@ark-ui/react/dialog';
      import { save } from './actions';
      declare const mobileSheet: boolean;
      const Description = mobileSheet ? Drawer.Description : Dialog.Description;
      export default function Page() {
        return <Drawer.Root><Description asChild><div><button onClick={save}/></div></Description></Drawer.Root>;
      }
    `);
    expect(result.bindings).toEqual([]);
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_COMPONENT',
    ]);
  });

  it('Drawer Rootがない場合や宣言由来の条件を満たさない場合は解析しない', () => {
    const source = `
      import { Drawer } from '@ark-ui/react/drawer';
      import { save } from './actions';
      const details = <Drawer.Description asChild><div><button onClick={save}/></div></Drawer.Description>;
    `;
    const results = [
      inspect(`${source} export default function Page() { return details; }`),
      inspect(
        `${source} export default function Page() { return <Drawer.Root>{details}</Drawer.Root>; }`,
        {
          'node_modules/@ark-ui/react/dist/components/drawer/drawer.d.ts': [
            "export { DrawerRoot as Root } from './drawer-root';",
            "export { DrawerDescription as Description } from './other-description';",
          ].join('\n'),
          'node_modules/@ark-ui/react/dist/components/drawer/other-description.d.ts':
            'export declare const DrawerDescription: (props: unknown) => unknown;',
        },
      ),
    ];
    for (const result of results) {
      expect(result.bindings).toEqual([]);
      expect(result.diagnostics.map(({ code }) => code)).toEqual([
        'SURFACE_UNRESOLVED_COMPONENT',
      ]);
    }
  });

  it('後続の未知spreadで短縮属性を上書きできるときは、どちらか一方に確定しない', () => {
    const result = inspect(`${modal}
      declare const overrides: object;
      export default function Page() { return <Confirm mobileSheet {...overrides}/>; }
    `);
    expect(result.diagnostics.map(({ code }) => code)).toContain(
      'SURFACE_UNRESOLVED_COMPONENT',
    );
    expect(
      result.sites.filter(
        ({ tag, kind }) =>
          kind === 'interaction' && /(?:Dialog|Drawer)\.Root$/u.test(tag),
      ),
    ).toHaveLength(2);
  });

  it.each([
    [
      "import type { Drawer as Sheet } from '@ark-ui/react/drawer';",
      'return <Sheet.Root><button onClick={save}/></Sheet.Root>;',
    ],
    [
      "import { Drawer as Sheet } from '@ark-ui/react/drawer';",
      'consume(Sheet); return <Sheet.Root><button onClick={save}/></Sheet.Root>;',
    ],
    [
      "import { Drawer as Sheet } from '@ark-ui/react/drawer';",
      'return <Sheet.Root {...opaque}><button onClick={save}/></Sheet.Root>;',
    ],
    [
      "import { Drawer as Sheet } from '@ark-ui/react/drawer';",
      'return <Sheet.Root><Sheet.Content asChild><button onClick={save}/></Sheet.Content></Sheet.Root>;',
    ],
    [
      "import { Drawer as Sheet } from '@ark-ui/react/drawer';",
      'return <Sheet.Content><button onClick={save}/></Sheet.Content>;',
    ],
  ])('実体や転送を確認できない子の作用を認定しない', (imports, statement) => {
    const result = inspect(`
      ${imports}
      import { save } from './actions';
      declare function consume(value: unknown): void;
      declare const opaque: object;
      export default function Page() { ${statement} }
    `);
    expect(result.bindings).toEqual([]);
    expect(result.diagnostics.map(({ code }) => code)).toContain(
      'SURFACE_UNRESOLVED_COMPONENT',
    );
  });
});
