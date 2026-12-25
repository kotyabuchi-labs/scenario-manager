import { isNil } from 'ramda';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { createSourceIndex } from '../sourceIndex';
import { createComponentPropSuppliers } from './componentPropSuppliers';
import { collectProgramValueReferences } from './localParameterCallers';

import type { SourceContext } from '../source';

const component = `
  export type Props = { onSave?: () => void };
  export function Child({ onSave }: Props) {
    onSave?.();
    return <div />;
  }
`;
const mount = `
  import { Child } from './child';
  export function save() {}
  export function Host() { return <Child onSave={save} />; }
`;
const reactTypes = {
  'node_modules/@types/react/index.d.ts': `
    export declare function memo<T>(component: T): T;
    export declare function useState<T>(initial: T): [T, (next: T | ((previous: T) => T)) => void];
    export declare function useReducer<T>(reducer: (state: T, action: T) => T, initial: T): [T, (action: T) => void];
    export declare function lazy<T>(load: () => T): T;
    declare const React: { memo: typeof memo };
    export default React;
  `,
};

const resolverFor = (context: SourceContext) => {
  const index = createSourceIndex(context);
  const extractor = createComponentPropSuppliers(context, index);
  const entry = context.files.find(({ path }) => path === 'src/child.tsx');
  if (isNil(entry)) throw new Error('部品のfixtureがありません。');
  const resolve = (text = 'onSave?.()') => {
    const visit = (node: ts.Node): ts.CallExpression | undefined =>
      ts.isCallExpression(node) && node.getText() === text
        ? node
        : ts.forEachChild(node, visit);
    const call = visit(entry.sourceFile);
    if (isNil(call)) throw new Error('呼び出しのfixtureがありません。');
    return extractor
      .resolve(call)
      ?.map((target) =>
        target.kind === 'function' ? target.record.id : target.body.getText(),
      );
  };
  return resolve;
};

const setup = (
  child = component,
  host = mount,
  extra: Record<string, string> = {},
) =>
  resolverFor(
    createSourceFixture({
      'src/child.tsx': child,
      'src/host.tsx': host,
      ...extra,
    }),
  );

describe('JSXの供給元', () => {
  it('別ファイル・importの別名・型参照を含む全JSX属性から実宣言を返す', () => {
    const resolve = setup(component, mount, {
      'src/other.tsx': `
        import { Child as Alias } from './child';
        import { save as importedSave } from './host';
        type Component = typeof Alias;
        const localSave = () => {};
        export const Other = () => <><Alias onSave={localSave} /><Alias onSave={importedSave}></Alias></>;
      `,
    });
    expect(resolve()?.sort()).toEqual([
      'function:src/host.tsx#save',
      'function:src/host.tsx#save',
      'function:src/other.tsx#localSave',
    ]);
  });

  it('標準libの.bindで束ねた関数は、束ねた元の関数を返す', () => {
    const bindLib = {
      'lib.d.ts': `/// <reference no-default-lib="true"/>
        interface Function { bind(this: Function, thisArg: unknown, ...args: unknown[]): any }
        interface CallableFunction extends Function {}
        interface NewableFunction extends Function {}
        interface Object {} interface RegExp {} interface Number {} interface IArguments {}
        interface Boolean {} interface String {} interface Array<T> { length: number }`,
    };
    const direct = setup(
      component,
      `import { Child } from './child';
       function save(id: string) {}
       export function Host() { return <Child onSave={save.bind(null, 'a')} />; }`,
      bindLib,
    );
    expect(direct()).toEqual(['function:src/host.tsx#save']);
    const named = setup(
      component,
      `import { Child } from './child';
       function save(id: string) {}
       export function Host() {
         const bound = save.bind(null, 'a');
         return <Child onSave={bound} />;
       }`,
      bindLib,
    );
    expect(named()).toEqual(['function:src/host.tsx#save']);
  });

  it('namespaceのJSXタグからも実宣言を逆引きする', () => {
    const resolve = setup(
      component,
      `import * as Components from './child';
       function save() {}
       const host = <Components.Child onSave={save}></Components.Child>;`,
    );
    expect(resolve()).toEqual(['function:src/host.tsx#save']);
  });

  it.each([
    `export default function Child({ onSave }: { onSave?: () => void }) {
       onSave?.();
       return <div />;
     }`,
    `export default function ({ onSave }: { onSave?: () => void }) {
       onSave?.();
       return <div />;
     }`,
    `function Child({ onSave }: { onSave?: () => void }) {
       onSave?.();
       return <div />;
     }
     export default Child;`,
  ])('default exportの部品を別名でmountできる (%s)', (source) => {
    const resolve = setup(
      source,
      `import Alias from './child';
       function save() {}
       const host = <Alias onSave={save} />;`,
    );
    expect(resolve()).toEqual(['function:src/host.tsx#save']);
  });

  it('propsのobject literalのメンバーと中継のメンバーを対応付ける', () => {
    const resolve = setup(
      `type Actions = { onSave: () => void };
       export function Child(props: { actions: Actions }) {
         props.actions.onSave();
         return <div />;
       }
       export function Relay({ actions: forwarded }: { actions: Actions }) {
         return <Child actions={forwarded} />;
       }`,
      `import { Relay } from './child';
       function save() {}
       const host = <Relay actions={{ onSave: save }} />;`,
    );
    expect(resolve('props.actions.onSave()')).toEqual([
      'function:src/host.tsx#save',
    ]);
  });

  it('object literalの省略記法から値のsymbolを読む', () => {
    const resolve = setup(
      `export function Child(props: { actions: { onSave: () => void } }) {
         props.actions.onSave();
         return <div />;
       }`,
      `import { Child } from './child';
       const onSave = () => {};
       const host = <Child actions={{ onSave }} />;`,
    );
    expect(resolve('props.actions.onSave()')).toEqual([
      'function:src/host.tsx#onSave',
    ]);
  });

  it('その場の関数式とアロー関数を供給元にできる', () => {
    const resolve = setup(
      component,
      `import { Child } from './child';
       const host = <><Child onSave={() => {}} /><Child onSave={function () {}} /></>;`,
    );
    expect(resolve()).toEqual(['() => {}', 'function () {}']);
  });

  it.each([
    [
      'その場の関数',
      `import { memo as wrap } from 'react';
       export const Child = wrap(function View({ onSave }: { onSave?: () => void }) {
         onSave?.();
         return <div />;
       });`,
    ],
    [
      '既存の関数',
      `import * as React from 'react';
       function View({ onSave }: { onSave?: () => void }) {
         onSave?.();
         return <div />;
       }
       export const Child = React.memo(View);`,
    ],
    [
      '無名のアロー関数',
      `import { memo } from 'react';
       export const Child = memo(({ onSave }: { onSave?: () => void }) => {
         onSave?.();
         return <div />;
       });`,
    ],
    [
      'default import',
      `import React from 'react';
       export const Child = React.memo(({ onSave }: { onSave?: () => void }) => {
         onSave?.();
         return <div />;
       });`,
    ],
  ])('Reactのmemoで包んだ%sを解決する', (_name, source) => {
    expect(setup(source, mount, reactTypes)()).toEqual([
      'function:src/host.tsx#save',
    ]);
  });

  it('信頼できるuseStateとuseReducerの供給元を解決する', () => {
    const resolve = setup(
      `export function Child({ onSave }: { onSave: (next: number) => void }) {
         onSave(1);
         return <div />;
       }`,
      `import { useState, useReducer } from 'react';
       import { Child } from './child';
       function Host() {
         const [state, setState] = useState(0);
         const [count, dispatch] = useReducer((n: number, action: number) => n + action, 0);
         return <><Child onSave={setState} /><Child onSave={dispatch} /></>;
       }`,
      reactTypes,
    );
    expect(resolve('onSave(1)')).toEqual([]);
  });

  it.each([
    { argument: '(previous: number) => previous + 1', expected: [] },
    { argument: 'update', expected: undefined },
  ])('useStateのsetterへ$argumentを渡す場合の引数を検査する', ({
    argument,
    expected,
  }) => {
    const resolve = setup(
      `function update(previous: number) { return previous + 1; }
       export function Child({ onSave }: { onSave: (next: (previous: number) => number) => void }) {
         onSave(${argument});
         return <div />;
       }`,
      `import { useState } from 'react';
       import { Child } from './child';
       function Host() {
         const [state, setState] = useState(0);
         return <Child onSave={setState} />;
       }`,
      reactTypes,
    );
    expect(resolve(`onSave(${argument})`)).toEqual(expected);
  });

  it('再代入されないconstの別名から供給関数の実宣言を解決する', () => {
    const resolve = setup(
      component,
      `import { Child } from './child';
       function save() {}
       const supplied = save;
       const host = <Child onSave={supplied} />;`,
    );
    expect(resolve()).toEqual(['function:src/host.tsx#save']);
  });

  it.each([
    '',
    "import { Child } from './child'; const host = <Child />;",
  ])('属性の供給元がない場合は空の解決結果を返す (%s)', (host) => {
    expect(setup(component, host)()).toEqual([]);
  });

  it('spreadより後ろの明示属性で供給元を確定する', () => {
    const resolve = setup(
      component,
      `import { Child, type Props } from './child';
       function save() {}
       function Host(rest: Props) { return <Child {...rest} onSave={save} />; }`,
    );
    expect(resolve()).toEqual(['function:src/host.tsx#save']);
  });
});

describe('JSX供給元の探索上限', () => {
  const relays = (count: number) =>
    Array.from({ length: count }, (_, offset) => {
      const position = offset + 1;
      const child = offset === 0 ? 'Child' : `Relay${offset}`;
      return `export function Relay${position}({ onSave }: Props) {
        return <${child} onSave={onSave} />;
      }`;
    }).join('\n');

  it.each([4, 5])('中継が%d段のとき深さ上限を適用する', (count) => {
    const resolve = setup(
      component + relays(count),
      `import { Relay${count} } from './child';
       function save() {}
       const host = <Relay${count} onSave={save} />;`,
    );
    expect(resolve()).toEqual(
      count === 4 ? ['function:src/host.tsx#save'] : undefined,
    );
  });

  it('循環する中継が1つでもあると全供給元を未解決にする', () => {
    const resolve = setup(
      `
        export function Child({ onSave }: { onSave?: () => void }) {
          onSave?.();
          return <Relay onSave={onSave} />;
        }
        function Relay(props: { onSave?: () => void }) {
          return <Child onSave={props.onSave} />;
        }
      `,
      mount,
    );
    expect(resolve()).toBeUndefined();
  });

  it.each([32, 33])('候補が%d件のとき件数上限を適用する', (count) => {
    const resolve = setup(
      component,
      `import { Child } from './child';
       function save() {}
       const host = <>${'<Child onSave={save} />'.repeat(count)}</>;`,
    );
    if (count === 32) expect(resolve()).toHaveLength(32);
    else expect(resolve()).toBeUndefined();
  });
});

describe('全供給元を証明できないprops', () => {
  it('抽出対象外のファイルで属性を省略したJSXも供給元の検査対象にする', () => {
    const resolve = setup(component, mount, {
      'src/excluded.test.tsx': `
        import { Child } from './child';
        const omitted = <Child />;
      `,
    });
    expect(resolve()).toBeUndefined();
  });

  it('オーバーロード宣言がある部品はJSXだけで参照されても未解決にする', () => {
    const resolve = setup(
      `export type Props = { onSave?: () => void };
       export function Child(props: Props): unknown;
       export function Child({ onSave }: Props) {
         onSave?.();
         return <div />;
       }`,
      mount,
    );
    expect(resolve()).toBeUndefined();
  });

  it('重複したdefault exportを通るmemoの参照が循環しても未解決にする', () => {
    const context = createSourceFixture({
      ...reactTypes,
      'src/child.tsx': `import { memo } from 'react';
       import Self from './child';
       export default memo(({ onSave }: { onSave?: () => void }) => {
         onSave?.();
         return <div />;
       });
       export default memo(Self);`,
      'src/host.tsx': `import Child from './child';
       function save() {}
       const host = <Child onSave={save} />;`,
    });
    // 重複宣言の検査では止まらず、memo(Self)が最初のdefaultへ戻ることを確かめる。
    const child = context.files.find(({ path }) => path === 'src/child.tsx');
    if (isNil(child)) throw new Error('部品のfixtureがありません。');
    const moduleSymbol = context.checker.getSymbolAtLocation(child.sourceFile);
    if (isNil(moduleSymbol)) throw new Error('moduleのsymbolがありません。');
    const exported = context.checker
      .getExportsOfModule(moduleSymbol)
      .find(({ name }) => name === 'default');
    if (isNil(exported)) throw new Error('defaultのsymbolがありません。');
    expect(exported.declarations).toHaveLength(1);
    expect(
      collectProgramValueReferences(context, exported)?.map((reference) =>
        reference.getText(),
      ),
    ).toContain('Self');
    expect(resolverFor(context)()).toBeUndefined();
  });

  it.each([
    [
      '部品の値渡し',
      `declare const Registry: (props: unknown) => unknown;
       const registry = <Registry components={{ Child }} />;`,
    ],
    [
      'memo以外のHOC',
      `declare function hoc<T>(fn: T): T;
       const wrapped = hoc(Child);`,
    ],
    [
      '名前だけ同じmemo',
      `function memo<T>(fn: T) { return fn; }
       const wrapped = memo(Child);`,
    ],
    ['関数を直接呼び出す', 'Child({ onSave: save });'],
    [
      'spreadによる上書き',
      `function Spread(rest: { onSave?: () => void }) {
         return <Child onSave={save} {...rest} />;
       }`,
    ],
    [
      'spreadからの補完',
      `function Spread(rest: { onSave?: () => void }) {
         return <Child {...rest} />;
       }`,
    ],
    [
      '実装が不明な1つの属性',
      `declare function unknownCallback(): void;
       const other = <Child onSave={unknownCallback} />;`,
    ],
    [
      '名前だけ同じuseState',
      `declare function useState(initial: number): [number, () => void];
       const [value, setValue] = useState(0);
       const other = <Child onSave={setValue} />;`,
    ],
  ])('%sがあれば既知の属性も採用しない', (_name, source) => {
    expect(setup(component, mount + source)()).toBeUndefined();
  });

  it.each([
    ['import()', "const loaded = import('./child');"],
    [
      'next/dynamic',
      "import dynamic from 'next/dynamic'; const Loaded = dynamic(() => import('./child'));",
    ],
    [
      'React.lazy',
      "import * as React from 'react'; const Loaded = React.lazy(() => import('./child'));",
    ],
  ])('%sで読む部品は供給元が見えなくても未解決にする', (_name, source) => {
    expect(setup(component, source, reactTypes)()).toBeUndefined();
    expect(setup(component, mount + source, reactTypes)()).toBeUndefined();
  });

  it('別のsymbolの同名部品に渡す属性は供給元に混ぜない', () => {
    const resolve = setup(component, mount, {
      'src/unrelated.tsx': `
        function Child({ onSave }: { onSave: () => void }) { return <div />; }
        declare function unknownCallback(): void;
        const host = <Child onSave={unknownCallback} />;
      `,
    });
    expect(resolve()).toEqual(['function:src/host.tsx#save']);
  });

  it('型専用importの供給元を関数として扱わない', () => {
    const resolve = setup(
      component,
      `import { Child } from './child';
       import type { save } from './actions';
       const host = <Child onSave={save} />;`,
      { 'src/actions.ts': 'export function save() {}' },
    );
    expect(resolve()).toBeUndefined();
  });

  it('memoで包んだ結果を値として渡す場合は未解決にする', () => {
    const resolve = setup(
      component,
      mount +
        `import { memo } from 'react';
         const Wrapped = memo(Child);
         const registry = { Wrapped };`,
      reactTypes,
    );
    expect(resolve()).toBeUndefined();
  });

  it('別ファイルで供給関数が書き換えられる場合は未解決にする', () => {
    const resolve = setup(component, mount, {
      'src/other.ts': `import { save } from './host'; save = () => {};`,
    });
    expect(resolve()).toBeUndefined();
  });

  it('実装宣言は不変でも供給側のconst別名に再代入があれば未解決にする', () => {
    const resolve = setup(
      component,
      `import { Child } from './child';
       function save() {}
       const supplied = save;
       supplied = () => {};
       const host = <Child onSave={supplied} />;`,
    );
    expect(resolve()).toBeUndefined();
  });

  it('供給側のconst別名は不変でも元の関数宣言に再代入があれば未解決にする', () => {
    const resolve = setup(
      component,
      `import { Child } from './child';
       function save() {}
       save = () => {};
       const supplied = save;
       const host = <Child onSave={supplied} />;`,
    );
    expect(resolve()).toBeUndefined();
  });

  it('部品内でpropsが書き換えられる場合は未解決にする', () => {
    const resolve = setup(
      `export function Child({ onSave }: { onSave?: () => void }) {
         onSave = () => {};
         onSave?.();
         return <div />;
       }`,
      mount,
    );
    expect(resolve()).toBeUndefined();
  });

  it('JSXの供給元が0件のdefault exportはフレームワークが渡すので未解決にする', () => {
    const declared = setup(
      `export default function Child({ onSave }: { onSave?: () => void }) {
         onSave?.();
         return <div />;
       }`,
      '',
    );
    expect(declared()).toBeUndefined();
    const assigned = setup(
      `function Child({ onSave }: { onSave?: () => void }) {
         onSave?.();
         return <div />;
       }
       export default Child;`,
      '',
    );
    expect(assigned()).toBeUndefined();
    const named = setup(
      `export function Child({ onSave }: { onSave?: () => void }) {
         onSave?.();
         return <div />;
       }`,
      '',
    );
    expect(named()).toEqual([]);
  });

  describe('エラー境界の error.tsx が中継する retry', () => {
    const setupBoundary = (
      path: string,
      prop: string,
      extra: Record<string, string> = {},
    ) =>
      setup(component, `export const unused = 1;`, {
        [path]: `
          import { Child } from '@/child';
          export default function ErrorPage({ ${prop} }: { ${prop}: () => void }) {
            return <Child onSave={${prop}} />;
          }
        `,
        ...extra,
      });

    it('Next が渡す retry は、アプリの関数を呼ばないものとして解決する', () => {
      expect(setupBoundary('src/app/error.tsx', 'retry')()).toEqual([]);
      expect(setupBoundary('src/app/global-error.tsx', 'retry')()).toEqual([]);
    });

    it('error.tsx を直接描画する側が渡す関数も供給元に含める', () => {
      const host = (retry: string) => ({
        'src/story.tsx': `
          import ErrorPage from '@/app/error';
          export function again() {}
          export const Story = () => <ErrorPage retry={${retry}} />;
        `,
      });
      expect(
        setupBoundary('src/app/error.tsx', 'retry', host('again'))(),
      ).toEqual(['function:src/story.tsx#again']);
      expect(
        setupBoundary('src/app/error.tsx', 'retry', host('make()'))(),
      ).toBeUndefined();
    });

    it('retry 以外の props と、error.tsx でないファイルの retry は未解決にする', () => {
      expect(setupBoundary('src/app/error.tsx', 'reset')()).toBeUndefined();
      expect(setupBoundary('src/app/page.tsx', 'retry')()).toBeUndefined();
      expect(setupBoundary('src/lib/error.tsx', 'retry')()).toBeUndefined();
    });
  });

  it('JSXの供給元が0件でも書き換えられたprops呼出は未解決にする', () => {
    const resolve = setup(
      `export function Child({ onSave }: { onSave?: () => void }) {
         onSave = () => {};
         onSave?.();
         return <div />;
       }`,
      '',
    );
    expect(resolve()).toBeUndefined();
  });

  it('関数式の外側はJSXだけでも内側の名前を値渡しする場合は未解決にする', () => {
    const resolve = setup(
      `export const Child = function Inner({ onSave }: { onSave?: () => void }) {
         const registry = { Inner };
         onSave?.();
         return <div />;
       };`,
      mount,
    );
    expect(resolve()).toBeUndefined();
  });

  it('object literalのメンバーがspreadで上書きされる場合は未解決にする', () => {
    const resolve = setup(
      `export function Child(props: { actions: { onSave: () => void } }) {
         props.actions.onSave();
         return <div />;
       }`,
      `import { Child } from './child';
       function save() {}
       function Host(rest: { onSave: () => void }) {
         return <Child actions={{ onSave: save, ...rest }} />;
       }`,
    );
    expect(resolve('props.actions.onSave()')).toBeUndefined();
  });
});
