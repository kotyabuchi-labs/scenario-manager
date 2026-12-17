import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { buildInventory } from '../inventory';

const inspect = (source: string) =>
  buildInventory(
    createSourceFixture({
      'src/app/page.tsx': source,
      'src/app/actions.ts': "'use server'; export async function save() {}",
      'node_modules/@ark-ui/react/switch.d.ts':
        'export declare const Switch: { Root: unknown; Control: unknown; Thumb: unknown; Label: unknown; HiddenInput: unknown };',
      'node_modules/react-hook-form/index.d.ts': `type Field = { value: string; onChange(value: string): void; onBlur(): void };
export declare function Controller(props: { name: string; control?: unknown; render: (value: { field: Field }) => unknown }): unknown;
export declare function useController(): { field: Field };`,
    }),
  ).surfaceAnalysis;

describe('正規React Hook Form Controllerの描画', () => {
  it('実renderを別の供給枠として追い、外側のcallbackと同期する', () => {
    const result = inspect(`
      import { Controller as Field } from 'react-hook-form';
      import { save } from './actions';
      const Form = ({ onSave }) => (
        <Field name="amount" control={formControl} render={({field}) => (
          <button id="save-amount" onClick={onSave}>{field.value}</button>
        )} />
      );
      export default function Page() { return <Form onSave={save} />; }
    `);
    const mounts = result.sites.filter((site) => site.kind === 'mount');
    expect(mounts.map((site) => site.locator.slice(-2))).toContainEqual([
      'name=amount',
      'slot:render',
    ]);
    expect(result.bindings[0]?.branches[0]?.resolution).toEqual({
      kind: 'resolved',
      targetIds: ['action:src/app/actions.ts#save'],
    });
  });

  it('Controllerが渡したfield callbackは保存処理とみなさない', () => {
    const result = inspect(`
      import { Controller } from 'react-hook-form';
      export default function Page() {
        return <Controller name="amount" render={({field}) => (
          <input id="amount" onChange={field.onChange} />
        )} />;
      }
    `);
    expect(result.bindings[0]?.branches[0]?.resolution).toMatchObject({
      kind: 'unresolved',
      targetIds: [],
    });
  });

  it.each([
    `import { Controller as Field } from 'react-hook-form';
      export default function Page() {
        return <Field name="amount" render={({field: amount}) => (
          <button onClick={() => { amount.onChange('1'); amount.onBlur(); }} />
        )} />;
      }`,
    `import { useController } from 'react-hook-form';
      export default function Page() {
        const { field } = useController();
        return <button onClick={() => { field.onChange('1'); field.onBlur(); }} />;
      }`,
  ])('RHFが供給するfieldの操作はlocalになる', (source) => {
    const result = inspect(source);
    expect(result.diagnostics).toEqual([]);
    expect(result.bindings[0]?.branches[0]?.resolution).toEqual({
      kind: 'local',
    });
  });

  it('自作オブジェクトのfieldにはRHFの操作を推定しない', () => {
    const result = inspect(`
      declare const custom: { field: { onChange(value: string): void } };
      export default function Page() {
        const { field } = custom;
        return <button onClick={() => field.onChange('1')} />;
      }
    `);
    expect(result.bindings[0]?.branches[0]?.resolution).toMatchObject({
      kind: 'unresolved',
      targetIds: [],
    });
  });

  it('自作useControllerの戻り値のfield.onChangeは未解決に残す', () => {
    const result = inspect(`
      function useController() {
        return { field: { onChange(_value: string) {} } };
      }
      export default function Page() {
        return <button onClick={() => useController().field.onChange('1')} />;
      }
    `);
    expect(result.bindings[0]?.branches[0]?.resolution).toMatchObject({
      kind: 'unresolved',
      targetIds: [],
    });
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_CALLBACK_UNKNOWN',
    ]);
  });

  it.each([
    [
      '未知spread',
      'name="amount" {...opaque} render={({field}) => <button onClick={save}/>}',
    ],
    [
      '動的な名前',
      'name={variable} render={({field}) => <button onClick={save}/>}',
    ],
    ['外から受けるrender', 'name="amount" render={renderer}'],
    [
      'async',
      'name="amount" render={async ({field}) => <button onClick={save}/>}',
    ],
    [
      'ref',
      'name="amount" ref={callback} render={({field}) => <button onClick={save}/>}',
    ],
    [
      'field既定値',
      'name="amount" render={({field = unknown}) => <button onClick={save}/>}',
    ],
  ])('%sを実際の描画として確定しない', (_kind, attributes) => {
    const result = inspect(`
      import { Controller } from 'react-hook-form';
      import { save } from './actions';
      export default function Page() { return <Controller ${attributes} />; }
    `);
    expect(result.bindings).toEqual([]);
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_COMPONENT',
    ]);
  });

  it('type-only importに実装上のrender経路を付けない', () => {
    const result = inspect(`
      import type { Controller } from 'react-hook-form';
      import { save } from './actions';
      export default function Page() {
        return <Controller name="amount" render={({field}) => <button onClick={save} />} />;
      }
    `);
    expect(result.bindings).toEqual([]);
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_COMPONENT',
    ]);
  });
});

describe('Ark Switchの描画と切り替え', () => {
  it('条件付きidsと制御された変更を区別し、実コールバックへ結ぶ', () => {
    const result = inspect(`
      import { Switch } from '@ark-ui/react/switch';
      import { save } from './actions';
      declare const inputId: string | undefined;
      export default function Page() {
        return <Switch.Root name="status" onCheckedChange={save}
          {...(inputId ? { ids: { hiddenInput: inputId } } : {})}>
          <Switch.Control><Switch.Thumb /></Switch.Control>
          <Switch.Label>公開状態</Switch.Label>
          <Switch.HiddenInput />
        </Switch.Root>;
      }
    `);
    expect(result.diagnostics).toEqual([]);
    expect(result.bindings[0]?.branches[0]?.resolution).toEqual({
      kind: 'resolved',
      targetIds: ['action:src/app/actions.ts#save'],
    });
  });

  it.each([
    '{...unknown}',
    'asChild',
  ])('描画先や変更イベントを決められない %s は診断を残す', (attributes) => {
    const result = inspect(`
      import { Switch } from '@ark-ui/react/switch';
      import { save } from './actions';
      export default function Page() {
        return <Switch.Root onCheckedChange={save} ${attributes} />;
      }
    `);
    expect(result.bindings).toEqual([]);
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_COMPONENT',
    ]);
  });

  it('条件付きのspreadで変更イベントを上書きしうるときは、callbackを未解決に残す', () => {
    const result = inspect(`
      import { Switch } from '@ark-ui/react/switch';
      import { save } from './actions';
      export default function Page() {
        return <Switch.Root onCheckedChange={save} {...(inputId ? { onCheckedChange: unknown } : {})} />;
      }
    `);
    expect(
      result.bindings.map(({ branches }) =>
        branches.map(({ resolution }) => resolution.kind),
      ),
    ).toEqual([['unresolved']]);
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_CALLBACK_UNKNOWN',
    ]);
  });
});
