import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { buildInventory } from '../inventory';

const inspect = (page: string, files: Record<string, string> = {}) =>
  buildInventory(
    createSourceFixture({
      'node_modules/react/index.d.ts':
        'export declare function forwardRef<P>(render: (props: P, ref: unknown) => unknown): (props: P) => unknown;',
      'src/app/actions.ts':
        "'use server'; export async function confirm() {}; export async function cancel() {}",
      'src/app/page.tsx': `
        import { confirm, cancel } from './actions';
        ${page}
      `,
      ...files,
    }),
  ).surfaceAnalysis;

const expectHandlers = (
  result: ReturnType<typeof inspect>,
  expected: readonly (readonly [string, string, string])[],
) => {
  expect(result.diagnostics).toEqual([]);
  const sites = new Map(result.sites.map((site) => [site.id, site]));
  const handlers = result.bindings.flatMap((binding) =>
    binding.branches.map(({ resolution }) => [
      sites.get(binding.mountSiteIds[0] ?? '')?.locator.at(-1),
      sites.get(binding.siteId)?.tag,
      resolution.kind === 'resolved' ? resolution.targetIds : resolution.kind,
    ]),
  );
  expect(handlers).toHaveLength(expected.length);
  expect(handlers).toEqual(
    expect.arrayContaining(
      expected.map(([mount, tag, action]) => [
        `id=${mount}`,
        tag,
        [`action:src/app/actions.ts#${action}`],
      ]),
    ),
  );
};

describe('ReactのforwardRefの描画', () => {
  it('Inputの分割代入とrestからmount別のonChangeを解決する', () => {
    const result = inspect(
      `
        import { Input as Field } from './fields';
        export default function Page() {
          return <>
            <Field id="first" onChange={confirm} />
            <Field id="second" onChange={cancel} />
          </>;
        }
      `,
      {
        'src/app/fields.tsx': `
          import { forwardRef as withRef } from 'react';
          type Props = { prefix?: string; onChange: () => void; id: string };
          export const Input = withRef<Props>(({ prefix, ...rest }, ref) => {
            if (!prefix) return <input {...rest} ref={ref} />;
            return <div>{prefix}<input {...rest} ref={ref} /></div>;
          });
          Input.displayName = 'Input';
        `,
      },
    );
    expectHandlers(result, [
      ['first', 'intrinsic:input', 'confirm'],
      ['second', 'intrinsic:input', 'cancel'],
    ]);
  });

  it.each([
    [
      'restを渡さない外枠',
      true,
      '() => {}',
      '<div onMouseDown={focusInner}><input {...rest} ref={ref} /></div>',
    ],
    [
      'restを渡す同じ要素',
      false,
      '() => {}',
      '<input onMouseDown={focusInner} {...rest} ref={ref} />',
    ],
    [
      'propsを読むhandler',
      false,
      '() => label',
      '<div onMouseDown={focusInner}><input {...rest} ref={ref} /></div>',
    ],
    [
      '外から渡す操作のイベント',
      false,
      '() => {}',
      '<div onClick={focusInner}><input {...rest} ref={ref} /></div>',
    ],
  ])('部品の中の補助の操作が%sにあると、中をたどる=%s', (_name, traced, handler, body) => {
    const result = inspect(
      `
        import { Input as Field } from './fields';
        export default function Page() { return <Field id="first" onChange={confirm} />; }
      `,
      {
        'src/app/fields.tsx': `
          import { forwardRef } from 'react';
          type Props = { onChange: () => void; id: string; label?: string };
          export const Input = forwardRef<Props>(({ label, ...rest }, ref) => {
            const focusInner = ${handler};
            return ${body};
          });
        `,
      },
    );
    expect(
      result.bindings.some(({ branches }) =>
        branches.some(
          ({ resolution }) =>
            resolution.kind === 'resolved' &&
            resolution.targetIds.includes('action:src/app/actions.ts#confirm'),
        ),
      ),
    ).toBe(traced);
  });

  it('Textareaのprops全体の転送と直接参照を読む', () => {
    const result = inspect(`
      import { forwardRef } from 'react';
      type Props = { id: string; onChange: () => void };
      const Textarea = forwardRef<Props>((props, ref) => <textarea {...props} ref={ref} />);
      const Direct = forwardRef<Props>(function (props, ref) {
        return <textarea ref={ref} onChange={props.onChange} />;
      });
      export default function Page() {
        return <>
          <Textarea id="spread" onChange={confirm} />
          <Direct id="direct" onChange={cancel} />
        </>;
      }
    `);
    expectHandlers(result, [
      ['spread', 'intrinsic:textarea', 'confirm'],
      ['direct', 'intrinsic:textarea', 'cancel'],
    ]);
  });

  it('IconButtonのローカルrestとModalCloseButtonの入れ子の転送を読む', () => {
    const result = inspect(
      `
      import * as React from 'react';
      import { ark } from '@ark-ui/react/factory';
      import { styled } from 'styled-system/jsx';
      type Props = { id?: string; onClick?: () => void; children?: unknown; loading?: boolean; asChild?: boolean };
      const Styled = styled(ark.button);
      const IconButton = React.forwardRef<Props>((props, ref) => {
        const { loading, children, ...rest } = props;
        return <Styled {...rest} disabled={loading} ref={ref}>
          {loading ? '待機中' : children}
        </Styled>;
      });
      const ModalCloseButton = React.forwardRef<Props>((props, ref) =>
        <IconButton ref={ref} asChild><button {...props} /></IconButton>
      );
      export default function Page() {
        return <>
          <IconButton id="icon" onClick={confirm} />
          <ModalCloseButton id="modal" onClick={cancel} />
        </>;
      }
    `,
      {
        'node_modules/@ark-ui/react/factory/index.d.ts':
          'export declare const ark: { button: unknown };',
        'styled-system/jsx/index.d.ts':
          'export declare function styled(tag: unknown): unknown;',
      },
    );
    expectHandlers(result, [
      ['icon', 'styled:src/app/page.tsx#Styled', 'confirm'],
      ['modal', 'intrinsic:button', 'cancel'],
    ]);
  });

  it.each([
    ['加工したhandler', '', 'onChange={wrap(props.onChange)}'],
    ['propsの変更', 'props.onChange = cancel;', 'onChange={props.onChange}'],
    ['propsのescape', 'consume(props);', 'onChange={props.onChange}'],
  ])('%sは未解決のままにする', (_name, setup, attribute) => {
    const result = inspect(`
      import { forwardRef } from 'react';
      type Props = { onChange: () => void };
      declare function wrap(handler: () => void): () => void;
      declare function consume(value: unknown): void;
      const Field = forwardRef<Props>((props, ref) => {
        ${setup}
        return <input ref={ref} ${attribute} />;
      });
      export default function Page() { return <Field onChange={confirm} />; }
    `);
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_COMPONENT',
    ]);
    expect(result.bindings).toEqual([]);
  });

  it('文字だけのchildrenを渡した部品の条件付き操作を読む', () => {
    const result = inspect(`
      import { forwardRef } from 'react';
      type Props = { id: string; children?: unknown; save: () => void };
      const IconButton = forwardRef<Props>(({ children, save }, ref) =>
        <>{children ? <button ref={ref} onClick={save} /> : null}</>
      );
      export default function Page() {
        return <IconButton id="text" save={confirm}>保存</IconButton>;
      }
    `);
    expectHandlers(result, [['text', 'intrinsic:button', 'confirm']]);
  });

  it('同名のローカルforwardRefをReactの宣言とみなさない', () => {
    const result = inspect(`
      const forwardRef = (render: unknown) => render;
      const Field = forwardRef((props: { onChange: () => void }, ref: unknown) =>
        <input ref={ref} onChange={props.onChange} />
      );
      export default function Page() { return <Field onChange={confirm} />; }
    `);
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_COMPONENT',
    ]);
    expect(result.bindings).toEqual([]);
  });
});
