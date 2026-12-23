import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { buildInventory } from '../inventory';

const save = 'action:src/app/actions.ts#save';
const inspect = (source: string) =>
  buildInventory(
    createSourceFixture({
      'src/app/page.tsx': source,
      'src/app/actions.ts':
        "'use server'; export async function save() {} export async function invalid() {}",
      'node_modules/react-hook-form/index.d.ts': `export declare function useForm(): { handleSubmit(valid: () => void, invalid?: () => void): (event?: unknown) => Promise<void> };
        export declare function useFormContext(): ReturnType<typeof useForm>;
        export declare function useFormState(): ReturnType<typeof useForm>;`,
    }),
  ).surfaceAnalysis;

const form = ({
  body = 'void handleSubmit(() => save())();',
  initializer = 'useForm()',
  element = '<form onSubmit={submit}/>',
}: {
  body?: string;
  initializer?: string;
  element?: string;
} = {}) => `
  import { useForm, useFormState } from 'react-hook-form';
  import { save, invalid } from './actions';
  declare const pending: boolean;
  declare function capture(value: unknown): void;
  export default function Page() {
    const { handleSubmit } = ${initializer};
    const submit = (event: { preventDefault(): void; stopPropagation(): void }) => {
      ${body}
    };
    return ${element};
  }
`;

describe('intrinsic formの末尾にあるRHF送信', () => {
  it('実フォームのイベントと早期終了を保ち、検証後のpropを解決する', () => {
    const result = inspect(`
      import { useForm } from 'react-hook-form';
      import { save } from './actions';
      declare const disabled: boolean;
      function Confirm({ pending, onConfirm }: { pending: boolean; onConfirm: () => void }) {
        const { handleSubmit } = useForm();
        const submit = (event: { preventDefault(): void; stopPropagation(): void }) => {
          event.preventDefault();
          event.stopPropagation();
          if (pending || disabled) return;
          void handleSubmit(() => onConfirm())();
        };
        return <form onSubmit={submit}/>;
      }
      export default function Page() {
        return <Confirm onConfirm={save} pending={false}/>;
      }
    `);
    expect(result.diagnostics).toEqual([]);
    const routes = result.bindings.map(({ branches }) =>
      branches.map(({ role, resolution }) => [role, resolution]),
    );
    expect(routes).toEqual([
      [
        ['valid', { kind: 'resolved', targetIds: [save] }],
        ['invalid', { kind: 'local' }],
      ],
    ]);
    expect(
      result.bindings
        .flatMap(({ branches }) => branches)
        .find(({ role }) => role === 'valid')?.flow,
    ).toContainEqual(
      expect.objectContaining({
        kind: 'invoke-prop',
        to: expect.objectContaining({ kind: 'prop', name: 'onConfirm' }),
      }),
    );
  });

  it.each([
    { body: 'void handleSubmit(() => save());' },
    { body: 'void handleSubmit?.(() => save())();' },
    { body: 'void handleSubmit(() => save())?.();' },
    {
      body: 'handleSubmit = (_valid) => async () => {}; void handleSubmit(() => save())();',
    },
    { initializer: '({ handleSubmit: (valid: () => void) => valid })' },
    { initializer: 'useFormState()' },
  ])('確定できない送信には検証枝をつけない %j', (options) => {
    const result = inspect(form(options));
    expect(result.bindings[0]?.branches).toHaveLength(1);
    expect(result.bindings[0]?.branches[0]).toMatchObject({
      role: 'handler',
      resolution: { kind: 'unresolved', targetIds: [] },
    });
  });

  it.each([
    'const submitForm = handleSubmit(save); void submitForm(event);',
    'void handleSubmit(save)(event);',
    'void handleSubmit(() => save())(event);',
    'void handleSubmit(save)();',
  ])('送信関数を実際に呼ぶ場合は検証枝を追う %s', (body) => {
    const result = inspect(form({ body }));
    expect(result.diagnostics).toEqual([]);
    expect(result.bindings[0]?.branches).toMatchObject([
      { role: 'valid', resolution: { kind: 'resolved', targetIds: [save] } },
      { role: 'invalid', resolution: { kind: 'local' } },
    ]);
  });

  it.each([
    ['分割代入', 'const { handleSubmit } = useFormContext();', 'handleSubmit'],
    ['戻り値のメソッド', 'const form = useFormContext();', 'form.handleSubmit'],
  ])('FormProvider から受け取った送信関数も検証枝を追う（%s）', (_, hook, handleSubmit) => {
    const result = inspect(`
      import { useFormContext } from 'react-hook-form';
      import { save } from './actions';
      export default function Page() {
        ${hook}
        return <form onSubmit={(event) => { void ${handleSubmit}(save)(event); }}/>;
      }
    `);
    expect(result.diagnostics).toEqual([]);
    expect(result.bindings[0]?.branches).toMatchObject([
      { role: 'valid', resolution: { kind: 'resolved', targetIds: [save] } },
      { role: 'invalid', resolution: { kind: 'local' } },
    ]);
  });

  it('その場のRHF送信でも成功と失敗を別の枝にする', () => {
    const result = inspect(
      form({
        body: 'void handleSubmit(() => save(), invalid)();',
      }),
    );
    expect(result.diagnostics).toEqual([]);
    expect(result.bindings[0]?.branches).toMatchObject([
      { role: 'valid', resolution: { kind: 'resolved', targetIds: [save] } },
      {
        role: 'invalid',
        resolution: {
          kind: 'resolved',
          targetIds: ['action:src/app/actions.ts#invalid'],
        },
      },
    ]);
  });

  it('送信後の未解決のイベント操作も両方の枝で診断する', () => {
    const result = inspect(
      form({
        body: 'void handleSubmit(() => save())(); event.preventDefault();',
      }),
    );
    expect(result.bindings[0]?.branches).toMatchObject([
      { role: 'valid', resolution: { kind: 'unresolved', targetIds: [save] } },
      {
        role: 'invalid',
        resolution: { kind: 'unresolved', targetIds: [] },
      },
    ]);
  });

  it('formに直接指定するRHF送信の検証枝を維持する', () => {
    const result = inspect(
      form({ element: '<form onSubmit={handleSubmit(save, invalid)}/>' }),
    );
    expect(result.diagnostics).toEqual([]);
    expect(result.bindings[0]?.branches).toMatchObject([
      { role: 'valid', resolution: { kind: 'resolved', targetIds: [save] } },
      {
        role: 'invalid',
        resolution: {
          kind: 'resolved',
          targetIds: ['action:src/app/actions.ts#invalid'],
        },
      },
    ]);
  });

  it('form以外の操作から保存した送信関数を呼ぶ場合も追う', () => {
    const result = inspect(`
      import { useForm } from 'react-hook-form';
      import { save } from './actions';
      export default function Page() {
        const { handleSubmit } = useForm();
        const submit = handleSubmit(save);
        return <button onClick={async (event) => await submit(event)} />;
      }
    `);
    expect(result.diagnostics).toEqual([]);
    expect(result.bindings[0]?.branches).toMatchObject([
      { role: 'valid', resolution: { kind: 'resolved', targetIds: [save] } },
      { role: 'invalid', resolution: { kind: 'local' } },
    ]);
  });

  it('送信関数を再代入した場合は検証枝を付けない', () => {
    const result = inspect(
      form({
        body: 'let send = handleSubmit(save); send = replacement; void send(event);',
      }),
    );
    expect(result.bindings[0]?.branches).toMatchObject([
      { role: 'handler', resolution: { kind: 'unresolved', targetIds: [] } },
    ]);
  });

  it('letに保存した送信関数は生成と呼出の両方を診断する', () => {
    const result = inspect(
      form({ body: 'let send = handleSubmit(save); void send(event);' }),
    );
    expect(result.bindings[0]?.branches).toMatchObject([
      { role: 'handler', resolution: { kind: 'unresolved', targetIds: [] } },
    ]);
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_CALLBACK_CALL_UNKNOWN',
      'SURFACE_CALLBACK_UNKNOWN',
    ]);
  });

  it('同じ送信関数を2回呼ぶと両方の検証枝に未解決を残す', () => {
    const result = inspect(
      form({
        body: 'const send = handleSubmit(save); void send(event); void send(event);',
      }),
    );
    expect(result.bindings[0]?.branches).toMatchObject([
      {
        role: 'valid',
        resolution: { kind: 'unresolved', targetIds: [save] },
      },
      {
        role: 'invalid',
        resolution: { kind: 'unresolved', targetIds: [] },
      },
    ]);
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_CALLBACK_UNKNOWN',
    ]);
  });

  it('早期returnが選ばれると検証もActionも追わない', () => {
    const result = inspect(
      form({
        body: 'event.preventDefault(); if (true) return; void handleSubmit(() => save())();',
      }),
    );
    expect(result.diagnostics).toEqual([]);
    expect(result.bindings[0]?.branches).toMatchObject([
      { role: 'handler', resolution: { kind: 'local' } },
    ]);
  });

  it('form以外のonSubmitは解析対象外のままにする', () => {
    const result = inspect(form({ element: '<div onSubmit={submit}/>' }));
    expect(result.bindings).toEqual([]);
  });

  it.each([
    'capture(event);',
    'eval("event = replacement");',
    'const { preventDefault } = event;',
    'event.preventDefault = () => {};',
    'event = { preventDefault() {}, stopPropagation() {} };',
  ])('受け取ったイベントの供給を証明できないメソッドを消さない %s', (effect) => {
    const result = inspect(
      form({
        body: `${effect} event.preventDefault(); void handleSubmit(() => save())();`,
      }),
    );
    expect(result.bindings[0]?.branches).toMatchObject([
      { role: 'valid', resolution: { kind: 'unresolved', targetIds: [save] } },
      { role: 'invalid', resolution: { kind: 'unresolved', targetIds: [] } },
    ]);
    expect(result.diagnostics.length).toBeGreaterThan(0);
  });
});
