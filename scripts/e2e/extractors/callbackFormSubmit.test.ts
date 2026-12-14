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
      'node_modules/react-hook-form/index.d.ts':
        'export declare function useForm(): { handleSubmit(valid: () => void, invalid?: () => void): (event?: unknown) => Promise<void> };',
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
  import { useForm } from 'react-hook-form';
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
    { body: 'void handleSubmit(() => save(), invalid)();' },
    { body: 'void handleSubmit?.(() => save())();' },
    { body: 'void handleSubmit(() => save())?.();' },
    { body: 'void handleSubmit(() => save())(event);' },
    { body: 'void handleSubmit(save)();' },
    { body: 'void handleSubmit(() => save())(); event.preventDefault();' },
    {
      body: 'handleSubmit = (_valid) => async () => {}; void handleSubmit(() => save())();',
    },
    { initializer: '({ handleSubmit: (valid: () => void) => valid })' },
    { element: '<button onClick={submit}/>' },
  ])('確定できない送信には検証枝をつけない %j', (options) => {
    const result = inspect(form(options));
    expect(result.bindings[0]?.branches).toHaveLength(1);
    expect(result.bindings[0]?.branches[0]).toMatchObject({
      role: 'handler',
      resolution: { kind: 'unresolved', targetIds: [] },
    });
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
