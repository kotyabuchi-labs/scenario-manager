import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { createSourceIndex } from '../sourceIndex';
import { extractRoutes } from './routes';
import { productSurfaceRoots } from './surfaceRoots';
import { extractSurfaces } from './surfaces';

const inspect = (body: string, imports = '') => {
  const context = createSourceFixture({
    'src/app/page.tsx': `
      import { Dialog } from '@ark-ui/react/dialog';
      import { Drawer } from '@ark-ui/react/drawer';
      import { save } from './actions';
      ${imports}
      ${body}
    `,
    'src/app/actions.ts': "'use server'; export async function save() {}",
    'node_modules/@ark-ui/react/dialog.d.ts': `
      export declare const Dialog: {
        Trigger: (props: unknown) => unknown;
        Title: (props: unknown) => unknown;
        CloseTrigger: (props: unknown) => unknown;
        Description: (props: unknown) => unknown;
      };
    `,
    'node_modules/@ark-ui/react/drawer.d.ts':
      'export declare const Drawer: { Trigger: (props: unknown) => unknown };',
  });
  const index = createSourceIndex(context);
  const routes = extractRoutes(context.files.map(({ path }) => path));
  const { roots } = productSurfaceRoots(context, index, routes.nodes);
  return extractSurfaces({ context, index, roots });
};

describe('条件付きconstを介したArk Dialogの描画', () => {
  it('省略時と明示falseの実Dialogを通り、操作を選択されたslotに結ぶ', () => {
    const result = inspect(`
      const Modal = ({ mobileSheet = false, children }) => {
        const Trigger = mobileSheet ? Drawer.Trigger : Dialog.Trigger;
        return <Trigger asChild>{children}</Trigger>;
      };
      export default function Page() { return <>
        <Modal id="default"><button id="default-action" onClick={save}/></Modal>
        <Modal id="explicit" mobileSheet={false}><button id="explicit-action" onClick={save}/></Modal>
      </>; }
    `);
    expect(result.diagnostics).toEqual([]);
    expect(result.candidates).toHaveLength(2);
    const dialog = result.sites.find(
      ({ tag }) => tag === 'package:@ark-ui/react/dialog#Dialog.Trigger',
    );
    expect(dialog?.kind).toBe('mount');
    for (const { site, frame, value } of result.candidates) {
      expect(site).toMatchObject({ kind: 'interaction', event: 'click' });
      expect(frame.mountSiteIds).toContain(dialog?.id);
      expect(value.kind === 'bound' && value.expression.getText()).toBe('save');
    }
  });

  it.each([
    ['未知props', 'mobileSheet={randomFlag}', ''],
    ['未知spread', 'mobileSheet={false} {...unknownProps}', ''],
    ['省略形の真偽が未解決', 'mobileSheet', ''],
    ['未認定Drawer', 'mobileSheet={true}', ''],
    ['再代入', 'mobileSheet={false}', 'Trigger = Drawer.Trigger;'],
    ['property変更', 'mobileSheet={false}', 'Trigger.defaultProps = {};'],
    ['外への受渡し', 'mobileSheet={false}', 'consume({Trigger});'],
    ['条件props変更', 'mobileSheet={false}', 'mobileSheet = randomFlag;'],
  ])('%sでは子の操作を解決済みにしない', (_name, attributes, extra) => {
    const result = inspect(`
      declare const randomFlag: boolean;
      declare const unknownProps: object;
      declare function consume(value: unknown): void;
      const Modal = ({ mobileSheet = false }) => {
        const Trigger = mobileSheet ? Drawer.Trigger : Dialog.Trigger;
        ${extra}
        return <Trigger asChild><button onClick={save}/></Trigger>;
      };
      export default function Page() { return <Modal ${attributes}/>; }
    `);
    expect(result.candidates).toEqual([]);
    expect(result.diagnostics.map(({ code }) => code)).toContain(
      'SURFACE_UNRESOLVED_COMPONENT',
    );
  });

  it.each([
    ['偽Dialog', 'const Dialog = { Trigger: local };', 'Dialog.Trigger', ''],
    [
      '型だけのimport',
      '',
      'TypeDialog.Trigger',
      "import type { Dialog as TypeDialog } from '@ark-ui/react/dialog';",
    ],
    ['別名経由', 'const Other = Dialog.Trigger;', 'Other', ''],
    ['未認定component', '', 'local', ''],
  ])('%sを実Dialogに置き換えない', (_name, override, expression, imports) => {
    const result = inspect(
      `
      const local = () => null;
      export default function Page() {
        ${override}
        const Trigger = false ? Drawer.Trigger : ${expression};
        return <Trigger><button onClick={save}/></Trigger>;
      }
    `,
      imports,
    );
    expect(result.candidates).toEqual([]);
    expect(result.diagnostics.map(({ code }) => code)).toContain(
      'SURFACE_UNRESOLVED_COMPONENT',
    );
  });
});
