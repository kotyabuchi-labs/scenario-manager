import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { buildInventory } from '../inventory';
import { createSourceIndex } from '../sourceIndex';
import { extractRoutes } from './routes';
import { productSurfaceRoots, storySurfaceRoots } from './surfaceRoots';
import { extractSurfaces } from './surfaces';

import { readFileSync } from 'node:fs';
import path from 'node:path';

import type { Candidate } from './surfaceTypes';

const PAGE = 'src/app/page.tsx';
const analyze = (input: Record<string, string>) => {
  const context = createSourceFixture(input);
  const index = createSourceIndex(context);
  const routes = extractRoutes(context.files.map(({ path }) => path));
  const entries = productSurfaceRoots(context, index, routes.nodes);
  const surfaces = extractSurfaces({ context, index, roots: entries.roots });
  return { ...surfaces, rootDiagnostics: entries.diagnostics };
};

const bound = (candidate: Candidate | undefined) => {
  if (candidate?.value.kind !== 'bound')
    throw new Error('fixtureの値がありません。');
  return candidate.value;
};

const inspect = (page: string, files: Record<string, string> = {}) =>
  buildInventory(
    createSourceFixture({
      'src/app/actions.ts':
        "'use server'; export async function confirm() {}; export async function cancel() {}",
      'src/app/page.tsx': `
        import { confirm, cancel } from './actions';
        ${page}
      `,
      ...files,
    }),
  ).surfaceAnalysis;

describe('パッケージの描画部品', () => {
  const packages = {
    'node_modules/next/image.d.ts':
      'declare function Image(props: unknown): unknown; export default Image;',
    'node_modules/next/script.d.ts':
      'declare function Script(props: unknown): unknown; export default Script;',
    'node_modules/react-hook-form/index.d.ts':
      'export declare function FormProvider(props: unknown): unknown;',
    'node_modules/jotai/index.d.ts':
      'export declare function Provider(props: unknown): unknown;',
  };

  it('描画のみの部品とProviderの子にある操作を読む', () => {
    const result = inspect(
      `
        import Picture from 'next/image';
        import Script from 'next/script';
        import { FormProvider as Form } from 'react-hook-form';
        import { Provider as Store } from 'jotai';
        declare const methods: { register: () => void };
        export default function Page() {
          return <Form {...methods}><Store>
            <Picture src="/image.png" alt="" />
            <Script src="/script.js" />
            <button id="save" onClick={confirm} />
          </Store></Form>;
        }
      `,
      packages,
    );
    expect(result.diagnostics).toEqual([]);
    expect(
      result.bindings.map(({ branches }) => branches[0]?.resolution),
    ).toEqual([
      { kind: 'resolved', targetIds: ['action:src/app/actions.ts#confirm'] },
    ]);
  });

  it('DragDropProviderのonDragEndと、子にある操作を読む', () => {
    const result = inspect(
      `
        import { DragDropProvider } from '@dnd-kit/react';
        import { isSortable } from '@dnd-kit/react/sortable';
        export default function Page() {
          return <DragDropProvider onDragEnd={({ operation: { source } }) => {
            if (isSortable(source)) confirm();
          }}>
            <button onClick={cancel} />
          </DragDropProvider>;
        }
      `,
      {
        'node_modules/@dnd-kit/react/index.d.ts':
          'export declare function DragDropProvider(props: { children: unknown; onDragEnd: (event: { operation: { source: unknown } }) => void }): unknown;',
        'node_modules/@dnd-kit/react/sortable/index.d.ts':
          'export declare function isSortable(value: unknown): boolean;',
      },
    );
    expect(result.diagnostics).toEqual([]);
    expect(
      result.sites.flatMap((site) =>
        site.kind === 'interaction' ? [site.event] : [],
      ),
    ).toEqual(expect.arrayContaining(['drag-end', 'click']));
    expect(
      result.bindings
        .flatMap(({ branches }) => branches)
        .flatMap(({ resolution }) =>
          resolution.kind === 'resolved' ? resolution.targetIds : [],
        )
        .sort(),
    ).toEqual([
      'action:src/app/actions.ts#cancel',
      'action:src/app/actions.ts#confirm',
    ]);
  });

  it('next/linkのonClickとonNavigateを、遷移とは別の操作として読む', () => {
    const result = inspect(
      `
        import Link from 'next/link';
        export default function Page() {
          return <Link href="/" onClick={confirm} onNavigate={cancel}>次へ</Link>;
        }
      `,
      {
        'node_modules/next/link.d.ts':
          'declare function Link(props: unknown): unknown; export default Link;',
      },
    );
    expect(result.diagnostics).toEqual([]);
    expect(
      result.bindings
        .map(({ siteId, branches }) => {
          const site = result.sites.find(({ id }) => id === siteId);
          const resolution = branches[0]?.resolution;
          return [
            site?.kind === 'interaction' ? site.event : undefined,
            resolution?.kind === 'resolved' ? resolution.targetIds : [],
          ];
        })
        .sort(),
    ).toEqual([
      ['before-navigate', ['action:src/app/actions.ts#cancel']],
      ['click', ['action:src/app/actions.ts#confirm']],
      ['navigate', ['page:src/app/page.tsx']],
    ]);
  });

  it.each([
    ['next/image', 'onLoad'],
    ['next/script', 'onReady'],
  ])('%sの%sは診断を残す', (moduleName, event) => {
    const result = inspect(
      `
        import Display from '${moduleName}';
        export default function Page() { return <Display src="/file" ${event}={confirm} />; }
      `,
      packages,
    );
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNSUPPORTED_EVENT',
    ]);
    expect(result.bindings).toEqual([]);
  });

  describe('next/imageのonError', () => {
    const failing = (handler: string) =>
      inspect(
        `
          import { useState } from 'react';
          import Image from 'next/image';
          export default function Page() {
            const [failed, setFailed] = useState(false);
            return <Image src="/file" onError={${handler}} />;
          }
        `,
        {
          ...packages,
          'node_modules/react/index.d.ts':
            'export declare function useState<T>(value: T): [T, (next: T) => void];',
        },
      );

    it('useStateに決まった値を入れるだけなら、利用者の操作ではないので診断しない', () => {
      const result = failing('() => setFailed(true)');
      expect(result.diagnostics).toEqual([]);
      expect(result.bindings).toEqual([]);
    });

    it.each([
      ['Actionを呼ぶ', '() => confirm()'],
      ['入れる値が式', '() => setFailed(confirm())'],
      ['複数の文がある', '() => { setFailed(true); confirm(); }'],
    ])('%sなら診断を残す', (_, handler) => {
      expect(failing(handler).diagnostics.map(({ code }) => code)).toEqual([
        'SURFACE_UNSUPPORTED_EVENT',
      ]);
    });
  });
});

describe('描画箇所をentryとmountへ結び付ける', () => {
  it('siteのIDを維持し、イベント属性以外も含む要素全体の行範囲を記録する', () => {
    const source = [
      'export default function Page() { return (',
      '<button',
      '  onClick={() => {}}',
      '  >保存',
      '</button>',
      '); }',
    ].join('\n');
    const first = analyze({ [PAGE]: source }).candidates[0]?.site;
    const shifted = analyze({ [PAGE]: `\n${source}` }).candidates[0]?.site;
    expect(first?.source).toMatchObject({ line: 3, startLine: 2, endLine: 5 });
    expect(shifted?.source).toMatchObject({
      line: 4,
      startLine: 3,
      endLine: 6,
    });
    expect(shifted?.id).toBe(first?.id);
  });
  it('数値のpropsは描画siteを持たないので、深い受け渡しでも出どころを辿らず後ろの操作を見つける', () => {
    // 数値の count を15段の部品で受け渡し、葉で表示してから、その後ろにボタンを置く。
    const levels = Array.from({ length: 15 }, (_, i) => i);
    const components = levels
      .map((i) =>
        i === levels.length - 1
          ? `function L${i}({ count }: { count: number }) { return <div><span>{count}</span><button onClick={save} /></div>; }`
          : `function L${i}({ count }: { count: number }) { return <div><L${i + 1} count={count} /></div>; }`,
      )
      .join('\n');
    const result = analyze({
      [PAGE]: `declare const save: () => void; declare const total: number;
${components}
export default function Page() { return <L0 count={total} />; }`,
    });
    expect(result.diagnostics.map(({ code }) => code)).not.toContain(
      'SURFACE_RENDER_LIMIT',
    );
    expect(result.candidates.map((c) => bound(c).expression.getText())).toEqual(
      ['save'],
    );
  });

  it('childrenを深く受け渡しても、循環でも部品の暴走でもなければ後ろの操作を見つける', () => {
    // children を15段の部品で受け渡し、葉で描いてから、その後ろにボタンを置く。
    const levels = Array.from({ length: 15 }, (_, i) => i);
    const components = levels
      .map((i) =>
        i === levels.length - 1
          ? `function L${i}({ children }: { children: React.ReactNode }) { return <div>{children}<button onClick={save} /></div>; }`
          : `function L${i}({ children }: { children: React.ReactNode }) { return <div><L${i + 1}>{children}</L${i + 1}></div>; }`,
      )
      .join('\n');
    const result = analyze({
      [PAGE]: `declare const save: () => void; declare const note: React.ReactNode;
${components}
export default function Page() { return <L0>{note}</L0>; }`,
    });
    expect(result.diagnostics.map(({ code }) => code)).not.toContain(
      'SURFACE_RENDER_LIMIT',
    );
    expect(result.candidates.map((c) => bound(c).expression.getText())).toEqual(
      ['save'],
    );
  });

  it('ReactのContext.Providerをnamed importと再exportから追い、子の操作を保持する', () => {
    const result = analyze({
      'node_modules/react/index.d.ts':
        'export declare function createContext<T>(value: T): { Provider: unknown }; export declare function useContext<T>(context: T): unknown;',
      'src/context.ts':
        'import { createContext as make, useContext as consume } from "react"; export const Context = make(null); export const read = () => consume(Context);',
      'src/context-barrel.ts':
        'export { Context as PublishedContext } from "./context";',
      [PAGE]:
        'import { PublishedContext as LocalContext } from "../context-barrel"; export default function Page() { return <LocalContext.Provider value={current}><button onClick={save} /></LocalContext.Provider>; }',
    });
    expect(result.diagnostics).toEqual([]);
    expect(result.candidates).toHaveLength(1);
    expect(bound(result.candidates[0]).expression.getText()).toBe('save');
  });

  it.each([
    [
      '局所で同名providerを上書き',
      '',
      'const Context = { Provider: () => null };',
      'Context.Provider',
      'value={null}',
    ],
    [
      'providerの直接代入',
      'Context.Provider = replacement;',
      '',
      'Context.Provider',
      'value={null}',
    ],
    [
      'providerへの計算名による代入',
      'Context[property] = replacement;',
      '',
      'Context.Provider',
      'value={null}',
    ],
    [
      'Contextの再代入',
      'Context = createContext(null);',
      '',
      'Context.Provider',
      'value={null}',
    ],
    [
      'providerの別名',
      'const Provider = Context.Provider;',
      '',
      'Provider',
      'value={null}',
    ],
    [
      'Contextの別名',
      'const Alias = Context;',
      '',
      'Alias.Provider',
      'value={null}',
    ],
    [
      '未知関数へContextを引き渡す',
      'mutate(Context);',
      '',
      'Context.Provider',
      'value={null}',
    ],
    [
      '未知関数へContextを含むobjectを引き渡す',
      'mutate({ Context });',
      '',
      'Context.Provider',
      'value={null}',
    ],
    [
      '未知のprops spread',
      '',
      '',
      'Context.Provider',
      'value={null} {...props}',
    ],
    [
      '直接形式Providerの未知のprops spread',
      '',
      '',
      'Context',
      'value={null} {...props}',
    ],
    [
      'Providerの複数のvalue属性',
      '',
      '',
      'Context.Provider',
      'value={null} value={current}',
    ],
    [
      '直接形式Providerの複数のvalue属性',
      '',
      '',
      'Context',
      'value={null} value={current}',
    ],
    ['Providerのvalue属性なし', '', '', 'Context.Provider', ''],
    ['直接形式Providerのvalue属性なし', '', '', 'Context', ''],
    [
      'Reactのfactoryの局所shadow',
      '',
      'const createContext = () => ({ Provider: unknown }); const Context = createContext();',
      'Context.Provider',
      'value={null}',
    ],
  ])('%sでは提供側の子描画を確定しない', (_, setup, shadow, tag, props) => {
    const result = analyze({
      'node_modules/react/index.d.ts':
        'export declare function createContext<T>(value: T): { Provider: unknown };',
      [PAGE]: `import { createContext } from 'react'; ${setup.startsWith('Context =') ? 'let' : 'const'} Context = createContext(null); ${setup} export default function Page() { ${shadow} return <${tag} ${props}><button onClick={save}/></${tag}>; }`,
    });
    expect(result.candidates).toEqual([]);
    expect(result.diagnostics.map(({ code }) => code)).toContain(
      'SURFACE_UNRESOLVED_COMPONENT',
    );
  });

  it.each([
    'import type { createContext } from "react";',
    'import { type createContext } from "react";',
  ])('型専用のReact importを実装とみなさない: %s', (setup) => {
    const result = analyze({
      'node_modules/react/index.d.ts':
        'export declare function createContext<T>(value: T): { Provider: unknown };',
      [PAGE]: `${setup} const Context = createContext(null); export default function Page() { return <Context.Provider value={null}><button onClick={save}/></Context.Provider>; }`,
    });
    expect(result.candidates).toEqual([]);
    expect(result.diagnostics.map(({ code }) => code)).toContain(
      'SURFACE_UNRESOLVED_COMPONENT',
    );
  });

  it.each([
    'import * as context from "../context"; escape(context);',
    'export * as contexts from "../context";',
    'void import("../context").then(escape);',
  ])('モジュール経由でContextが外へ渡る場合を確定しない: %s', (setup) => {
    const result = analyze({
      'node_modules/react/index.d.ts':
        'export declare function createContext<T>(value: T): { Provider: unknown };',
      'src/context.ts':
        'import { createContext } from "react"; export const Context = createContext(null);',
      [PAGE]: `import { Context } from '../context'; ${setup} export default function Page() { return <Context.Provider value={null}><button onClick={save}/></Context.Provider>; }`,
    });
    expect(result.candidates).toEqual([]);
    expect(result.diagnostics.map(({ code }) => code)).toContain(
      'SURFACE_UNRESOLVED_COMPONENT',
    );
  });

  it('実ReactのSuspenseで同じ子の通常表示とfallbackの操作を別mountへ結ぶ', () => {
    const result = analyze({
      'node_modules/react/index.d.ts':
        'export declare const Suspense: unknown;',
      [PAGE]: `import { Suspense as Boundary } from 'react';
const Child = ({run}: {run: () => void}) => <button onClick={run}/>;
function normal() {}
function waiting() {}
export default function Page() {
  return <Boundary fallback={<Child run={waiting}/>}><Child run={normal}/></Boundary>;
}`,
    });
    expect(result.diagnostics).toEqual([]);
    expect(result.candidates).toHaveLength(2);
    expect(result.candidates[0]?.site.id).toBe(result.candidates[1]?.site.id);
    expect(
      result.candidates.map((candidate) => {
        const initial = bound(candidate);
        const handler = result.readProp(initial.frame, initial.expression);
        const slot = result.sites.find(
          ({ id, tag }) =>
            tag === 'package:react#Suspense' &&
            candidate.frame.mountSiteIds.includes(id),
        );
        return [
          slot?.locator.at(-1),
          handler?.kind === 'bound'
            ? handler.expression.getText()
            : handler?.kind,
        ];
      }),
    ).toEqual([
      ['slot:children', 'normal'],
      ['slot:fallback', 'waiting'],
    ]);
  });

  it('Suspenseのspreadで根拠が不明な側だけを未確定にし、明示されたJSXを追う', () => {
    const result = analyze({
      'node_modules/react/index.d.ts':
        'export declare const Suspense: unknown;',
      [PAGE]: `import { Suspense } from 'react';
declare const props: object;
export default function Page() {
  return <>
    <Suspense id="first" fallback={<button onClick={opaque}/>} {...props}>
      <button id="normal" onClick={normal}/>
    </Suspense>
    <Suspense id="second" {...props} fallback={<button id="waiting" onClick={waiting}/>}/>
    <Suspense id="third" fallback={null} children={<button id="declared-children" onClick={declared}/>}/>
  </>;
}`,
    });
    expect(result.candidates.map(({ site }) => site.locator.at(-1))).toEqual([
      'id=normal',
      'id=waiting',
      'id=declared-children',
    ]);
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_CHILDREN',
      'SURFACE_UNRESOLVED_CHILDREN',
    ]);
    expect(
      result.diagnostics.map(({ mountSiteIds }) =>
        result.sites
          .find(({ id }) => id === mountSiteIds.at(-1))
          ?.locator.at(-1),
      ),
    ).toEqual(['slot:fallback', 'slot:children']);
  });

  it.each([
    ['同名の局所値', 'const Suspense = opaque;', 'Suspense'],
    ['型専用import', 'import type { Suspense } from "react";', 'Suspense'],
    [
      'ローカルalias',
      'import { Suspense } from "react"; const Copy = Suspense;',
      'Copy',
    ],
    [
      'importを未知の処理へ渡す',
      'import { Suspense } from "react"; escape(Suspense);',
      'Suspense',
    ],
    [
      'importを含むobjectを未知の処理へ渡す',
      'import { Suspense } from "react"; escape({ Suspense });',
      'Suspense',
    ],
  ])('%sからSuspenseの描画を確定しない', (_, setup, tag) => {
    const result = analyze({
      'node_modules/react/index.d.ts':
        'export declare const Suspense: unknown;',
      [PAGE]: `${setup} export default function Page() { return <${tag} fallback={<button onClick={waiting}/> }><button onClick={normal}/></${tag}>; }`,
    });
    expect(result.candidates).toEqual([]);
    expect(result.diagnostics.map(({ code }) => code)).toContain(
      'SURFACE_UNRESOLVED_COMPONENT',
    );
  });

  it('ReactNode slot内の同じ子を、供給側の別々のmountから追う', () => {
    const result = analyze({
      [PAGE]: `type Props = { run?: () => void };
const Child = ({run: invoke}: Props) => <button onClick={invoke} />;
const Layout = ({ desktop, sticky }: { desktop: unknown; sticky: unknown }) => <>{desktop}{sticky}</>;
const dead = () => <button id="dead" onClick={() => {}} />;
function desktopAction() {}
function stickyAction() {}
export default function Page() {
  return <Layout desktop={<Child run={desktopAction} />} sticky={<Child run={stickyAction} />} />;
}`,
    });
    expect(result.diagnostics).toEqual([]);
    expect(result.candidates).toHaveLength(2);
    const values = result.candidates.map((candidate) => {
      const initial = bound(candidate);
      return result.readProp(initial.frame, initial.expression);
    });
    expect(
      values.map((value) =>
        value?.kind === 'bound' ? value.expression.getText() : value?.kind,
      ),
    ).toEqual(['desktopAction', 'stickyAction']);
    expect(result.candidates[0]?.site.id).toBe(result.candidates[1]?.site.id);
    expect(result.candidates[0]?.frame.mountSiteIds).not.toEqual(
      result.candidates[1]?.frame.mountSiteIds,
    );
    expect(
      result.candidates.every(({ renderFlow }) =>
        renderFlow.some(({ kind }) => kind === 'pass-prop'),
      ),
    ).toBe(true);
  });

  it('確定した条件分岐だけをたどり、spreadで上書きされるときは両方を調べる', () => {
    const result = analyze({
      [PAGE]: `declare const dynamic: { compact?: boolean };
const Panel = ({ compact, as = 'section' }: { compact?: boolean; as?: 'nav' | 'section' }) =>
  as === 'nav' ? <nav><button id="navigation" onClick={() => {}} /></nav> :
  compact ? <button id="compact" onClick={() => {}} /> : <button id="normal" onClick={() => {}} />;
export default function Page() {
  return <>
    <Panel id="exact" compact={false} />
    <Panel id="unknown" compact={false} {...dynamic} />
    <Panel id="navigation" as="nav" compact={false} />
  </>;
}`,
    });
    expect(result.diagnostics).toEqual([]);
    const observed = result.candidates.map(({ site }) => site.locator.at(-1));
    expect(observed).toEqual([
      'id=normal',
      'id=navigation',
      'id=compact',
      'id=normal',
      'id=navigation',
    ]);
  });

  it('returnに到達できるかをリテラルの分岐条件で判定する', () => {
    const result = analyze({
      [PAGE]: `declare const dynamic: number;
const Piece = ({ variant = 'text', lines = 1 }: { variant?: string; lines?: number }) => {
  if (variant === 'text' && lines > 1) return <button id="many" onClick={() => {}} />;
  else return <button id="one" onClick={() => {}} />;
};
export default function Page() { return <>
  <Piece id="default" />
  <Piece id="many" variant="text" lines={3} />
  <Piece id="rectangle" variant="rectangle" lines={3} />
  <Piece id="unknown" lines={dynamic} />
</>; }`,
    });
    expect(result.diagnostics).toEqual([]);
    expect(result.candidates.map(({ site }) => site.locator.at(-1))).toEqual([
      'id=one',
      'id=many',
      'id=one',
      'id=many',
      'id=one',
    ]);
  });

  it('returnが確定した後の操作を除き、未知の分岐の続きを保持する', () => {
    const result = analyze({
      [PAGE]: `declare const dynamic: boolean;
const Stops = ({ enabled }) => {
  if (enabled) return null;
  return <button id="maybe" onClick={save} />;
};
const BothReturn = () => {
  if (dynamic) return <button id="unknown-true" onClick={save} />;
  else return;
  return <button id="unreachable-in-either-case" onClick={save} />;
};
export default function Page() {
  if (false) return <button id="unreachable-false" onClick={save} />;
  if (true) return <>
    <Stops id="definite" enabled={true} />
    <Stops id="unknown" enabled={dynamic} />
    <BothReturn />
  </>;
  return <button id="unreachable-after-return" onClick={save} />;
}`,
    });
    expect(result.diagnostics).toEqual([]);
    expect(result.candidates.map(({ site }) => site.locator.at(-1))).toEqual([
      'id=maybe',
      'id=unknown-true',
    ]);
  });

  it('JSXの要素名を渡されたリテラルから解決し、型だけでは確定しない', () => {
    const result = analyze({
      [PAGE]: `declare const dynamic: 'div';
const Wrapper = ({ as: Element = 'div', children }: { as?: 'div' | 'nav'; children: unknown }) =>
  <Element>{children}</Element>;
export default function Page() { return <>
  <Wrapper id="known" as="nav"><button id="proved" onClick={() => {}} /></Wrapper>
  <Wrapper id="default"><button id="default-child" onClick={() => {}} /></Wrapper>
  <Wrapper id="unknown" as={dynamic}><button id="unproved" onClick={() => {}} /></Wrapper>
</>; }`,
    });
    expect(result.candidates.map(({ site }) => site.locator.at(-1))).toEqual([
      'id=proved',
      'id=default-child',
    ]);
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_COMPONENT',
    ]);
  });

  it('同じslot値の描画参照を分け、props識別子の有無を判定する', () => {
    const result = analyze({
      [PAGE]: `const Child = (props: { run?: () => void }) => <button onClick={props.run} />;
const Layout = ({ children }: { children: unknown }) => <section>{children}</section>;
export default function Page() { return <Layout><Child id="missing"/><Child id="provided" run={() => {}}/></Layout>; }`,
    });
    expect(result.candidates).toHaveLength(2);
    const values = result.candidates.map((candidate) => {
      const initial = bound(candidate);
      return result.readProp(initial.frame, initial.expression)?.kind;
    });
    expect(values).toEqual(['absent', 'bound']);
  });

  it('明示属性の後のspreadを未確定とし、後続属性なら上書きを確定する', () => {
    const result = analyze({
      [PAGE]: `declare const dynamic: object;
function known() {}
export default function Page() { return <>
  <button onClick={known} {...dynamic} id="unknown" />
  <button {...dynamic} onClick={known} id="known" />
</>; }`,
    });
    const clicks = result.candidates.filter(
      ({ site }) => site.kind === 'interaction' && site.event === 'click',
    );
    expect(clicks.map(({ value }) => value.kind)).toEqual(['unknown', 'bound']);
    expect(bound(clicks[1]).expression.getText()).toBe('known');
  });

  it('由来が確定したprops restを伝え、spreadや代入のある経路は未解決にする', () => {
    const result = analyze({
      [PAGE]: `declare const unknownProps: object;
type Props = { children?: unknown; onClick?: () => void };
function save() {}
const Label = ({ children, ...attributes }: Props) => <span {...attributes}>{children}</span>;
const ChangedLabel = ({ children, ...attributes }: Props) => {
  attributes.onClick = save;
  return <span {...attributes}>{children}</span>;
};
export default function Page() { return <>
  <Label id="label">表示だけ</Label>
  <Label id="known" onClick={save}>保存</Label>
  <Label id="spread" {...unknownProps} />
  <ChangedLabel id="mutation" />
</>; }`,
    });
    const clicks = result.candidates.filter(
      ({ site }) => site.kind === 'interaction' && site.event === 'click',
    );
    expect(clicks.map(({ value }) => value.kind)).toEqual([
      'bound',
      'unknown',
      'unknown',
    ]);
    expect(bound(clicks[0]).expression.getText()).toBe('save');
  });

  it('props restのchildren属性を供給したコンポーネントのframeで読む', () => {
    const result = analyze({
      [PAGE]: `function save() {}
const Rest = ({ ...attributes }) => <div {...attributes}/>;
const Outer = ({ slot }) => <Rest children={slot}/>;
export default function Page() {
  return <Outer slot={<button id="forwarded" onClick={save}/>}/>;
}`,
    });
    expect(result.diagnostics).toEqual([]);
    expect(result.candidates.map(({ site }) => site.locator.at(-1))).toEqual([
      'id=forwarded',
    ]);
    expect(bound(result.candidates[0]).expression.getText()).toBe('save');
  });

  it('HTML要素のフォーカス・キー・マウス・入力変換・読み込みのイベントを操作のsiteにする', () => {
    const result = analyze({
      [PAGE]: `function save() {}
export default function Page() { return <>
  <div onMouseDown={save} onMouseLeave={save} onDoubleClick={save} />
  <section onClick={save} onClickCapture={save} onScroll={save} />
  <input onBlur={save} onKeyDown={save} onKeyUp={save} onCompositionStart={save} onCompositionEnd={save} />
  <img alt="" onError={save} />
</>; }`,
    });
    expect(result.diagnostics).toEqual([]);
    expect(
      result.candidates
        .map(({ site }) =>
          site.kind === 'interaction'
            ? `${site.source.line}:${site.event}`
            : '',
        )
        .sort(),
    ).toEqual([
      '3:double-click',
      '3:mouse-down',
      '3:mouse-leave',
      '4:click',
      '4:click-capture',
      '4:scroll',
      '5:blur',
      '5:composition-end',
      '5:composition-start',
      '5:key-down',
      '5:key-up',
      '6:error',
    ]);
  });

  it('中身の分からないspreadだけから来うる補助のイベントは、操作のsiteにしない', () => {
    const result = analyze({
      [PAGE]: `function save() {}
declare const opaque: object;
export default function Page() { return <textarea {...opaque} onKeyDown={save} />; }`,
    });
    expect(
      result.candidates
        .map(({ site }) => (site.kind === 'interaction' ? site.event : ''))
        .sort(),
    ).toEqual(['change', 'click', 'key-down', 'select']);
  });

  it('明示した補助のイベントは、後ろに中身の分からないspreadがあっても操作のsiteにする', () => {
    const result = analyze({
      [PAGE]: `function save() {}
declare const opaque: object;
export default function Page() { return <textarea onKeyDown={save} {...opaque} />; }`,
    });
    expect(
      result.candidates
        .map(({ site }) => (site.kind === 'interaction' ? site.event : ''))
        .sort(),
    ).toEqual(['change', 'click', 'key-down', 'select']);
  });

  it('props restで届いた未対応イベントを宣言位置つきで報告する', () => {
    const result = analyze({
      [PAGE]: `function save() {}
const Rest = ({ ...attributes }) => <button {...attributes} />;
export default function Page() { return <>
  <Rest id="forwarded" onPointerEnter={save} />
  <button id="direct" onPointerEnter={save} />
</>; }`,
    });
    expect(result.candidates).toEqual([]);
    expect(
      result.diagnostics.map(({ code, source }) => [code, source.line]),
    ).toEqual([
      ['SURFACE_UNSUPPORTED_EVENT', 4],
      ['SURFACE_UNSUPPORTED_EVENT', 5],
    ]);
    expect(result.diagnostics[0]?.mountSiteIds).toHaveLength(1);
  });

  it('偽と確定した論理積の右側だけを除き、条件不明の操作は保持する', () => {
    const result = analyze({
      [PAGE]: `declare const typed: false;
const ShortCircuit = ({ enabled }) =>
  enabled && <button id="maybe" onClick={save}/>;
const Reassigned = ({ enabled }) => {
  enabled = unknownValue;
  return enabled && <button id="reassigned" onClick={save}/>;
};
export default function Page() { return <>
  {false && <button id="never" onClick={save}/>}
  {0 && <button id="also-never" onClick={save}/>}
  {true && <button id="always" onClick={save}/>}
  <ShortCircuit id="false" enabled={false}/>
  <ShortCircuit id="unknown" enabled={typed}/>
  <Reassigned enabled={false}/>
</>; }`,
    });
    expect(result.candidates.map(({ site }) => site.locator.at(-1))).toEqual([
      'id=always',
      'id=maybe',
      'id=reassigned',
    ]);
  });

  it('操作本文の変更でsite IDを変えない', () => {
    const one = (body: string) =>
      analyze({
        [PAGE]: `export default function Page() { return <button onClick={() => ${body}} />; }`,
      });
    const original = one('first()');
    const changed = one('/* note */ second()');
    expect(original.candidates).toHaveLength(1);
    expect(changed.candidates[0]?.site.id).toBe(
      original.candidates[0]?.site.id,
    );
  });

  it('区別できる固定値の無い同形の兄弟は、衝突したsiteにだけ順番を足す', () => {
    const collision = analyze({
      [PAGE]: `export default function Page() { return <><button onClick={first}/><button onClick={second}/></>; }`,
    });
    expect(collision.diagnostics).toEqual([]);
    expect(collision.candidates.map(({ site }) => site.locator.at(-1))).toEqual(
      ['nth:0', 'nth:1'],
    );
  });

  it('同形の兄弟は、すべてで違う固定の属性値があればその値で区別する', () => {
    const collision = analyze({
      [PAGE]: `export default function Page() { return <><button aria-label="保存" onClick={first}/><button aria-label="戻す" onClick={second}/></>; }`,
    });
    expect(collision.diagnostics).toEqual([]);
    expect(collision.candidates.map(({ site }) => site.locator.at(-1))).toEqual(
      ['attr:aria-label=保存', 'attr:aria-label=戻す'],
    );
  });

  it('順番は、位置の桁が変わる所をまたいでもソースの順に付ける', () => {
    const template = (pad: string) =>
      `export default function Page() { /*${pad}*/ return <><button onClick={first}/><button onClick={second}/></>; }`;
    const offset = template('').indexOf('<button');
    // 1つ目のボタンが 990 文字目、2つ目が 1000 文字目より後ろに来るように詰める。
    const source = template('x'.repeat(990 - offset));
    expect(source.indexOf('<button')).toBe(990);
    const result = analyze({ [PAGE]: source });
    const nth = new Map(
      result.candidates.map(({ site }) => [
        site.source.column,
        site.locator.at(-1),
      ]),
    );
    expect(
      [...nth].sort(([left], [right]) => left - right).map(([, id]) => id),
    ).toEqual(['nth:0', 'nth:1']);
  });

  it('slotに渡した同形の要素は、slotを持つ部品のタグと識別の属性で見分ける', () => {
    const result = analyze({
      [PAGE]: `const Input = ({ suffix }: { id: string; suffix: unknown }) => <div>{suffix as never}</div>;
export default function Page() { return <><Input id="first" suffix={<button onClick={first}/>}/><Input id="second" suffix={<button onClick={second}/>}/></>; }`,
    });
    expect(result.diagnostics).toEqual([]);
    expect(
      result.candidates.map(({ site }) => site.locator.at(-1)).sort(),
    ).toEqual(['owner:Input id=first', 'owner:Input id=second']);
  });

  it('同形の兄弟は、子の固定の文字で見分け、aria-hiddenの子の文字は使わない', () => {
    const result = analyze({
      [PAGE]: `export default function Page() { return <><button onClick={first}><span aria-hidden="true">★</span><span>保存</span></button><button onClick={second}><span aria-hidden="true">★</span>戻す</button></>; }`,
    });
    expect(result.diagnostics).toEqual([]);
    expect(result.candidates.map(({ site }) => site.locator.at(-1))).toEqual([
      'text:保存',
      'text:戻す',
    ]);
  });

  it('同じイベントの属性を持つ双子が無ければ、操作のsiteに区別を付けない', () => {
    const result = analyze({
      [PAGE]: `export default function Page() { return <form><div><button onClick={reset}>戻す</button><button type="submit">保存</button></div></form>; }`,
    });
    expect(result.diagnostics).toEqual([]);
    expect(result.candidates.map(({ site }) => site.locator)).toEqual([
      ['render', 'intrinsic:form', 'intrinsic:div'],
    ]);
  });

  it('render propの別々の関数の中の同形の要素も、同じ組で見分ける', () => {
    const result = analyze({
      'node_modules/react-hook-form/index.d.ts': `type Field = { value: string; onChange(value: string): void };
export declare function Controller(props: { name: string; render: (value: { field: Field }) => unknown }): unknown;`,
      [PAGE]: `import { Controller } from 'react-hook-form';
export default function Page() { return <>
  <Controller name="status" render={({ field }) => <button aria-label="状態" onClick={first}/>}/>
  <Controller name="priority" render={({ field }) => <button aria-label="優先度" onClick={second}/>}/>
</>; }`,
    });
    expect(result.diagnostics).toEqual([]);
    expect(
      result.candidates.map(({ site }) => site.locator.at(-1)).sort(),
    ).toEqual(['attr:aria-label=優先度', 'attr:aria-label=状態']);
  });

  it('探索で一部にしか届かない兄弟も、届くかに関係なく同じ番号を付ける', () => {
    const result = analyze({
      'src/app/Panel.tsx': `export const Panel = ({ mode }: { mode: 'full' | 'short' }) => {
  if (mode === 'full') return <><button onClick={first}/><button onClick={second}/><button onClick={third}/></>;
  return <><button onClick={second}/><button onClick={third}/></>;
};`,
      [PAGE]: `import { Panel } from './Panel';
export default function Page() { return <Panel mode="short"/>; }`,
    });
    expect(result.diagnostics).toEqual([]);
    expect(result.candidates.map(({ site }) => site.locator.at(-1))).toEqual([
      'nth:3',
      'nth:4',
    ]);
  });

  it('contextごとにたどる兄弟が違っても、同じノードに同じ区別を付ける', () => {
    const context = createSourceFixture({
      'src/app/Panel.tsx': `export const Panel = ({ mode }: { mode: 'full' | 'short' }) => {
  if (mode === 'short') return <><button onClick={second}/><button onClick={third}/></>;
  return <><button onClick={first}/><button onClick={second}/><button onClick={third}/></>;
};`,
      'src/app/full/page.tsx': `import { Panel } from '../Panel';
export default function Page() { return <Panel mode="full"/>; }`,
      'src/app/short/page.tsx': `import { Panel } from '../Panel';
export default function Page() { return <Panel mode="short"/>; }`,
    });
    const index = createSourceIndex(context);
    const routes = extractRoutes(context.files.map(({ path }) => path));
    const { roots } = productSurfaceRoots(context, index, routes.nodes);
    const extractions = roots.map((root) =>
      extractSurfaces({ context, index, roots: [root] }),
    );
    const sources = new Map<string, string>();
    for (const { sites } of extractions)
      for (const site of sites) {
        const source = `${site.source.file}:${site.source.line}:${site.source.column}`;
        expect(sources.get(site.id) ?? source).toBe(source);
        sources.set(site.id, source);
      }
    expect(extractions.flatMap(({ diagnostics }) => diagnostics)).toEqual([]);
  });

  it('衝突しないsiteのIDは、同じ親の下で兄弟が衝突しても変わらない', () => {
    const alone = analyze({
      [PAGE]: `export default function Page() { return <><form onSubmit={submit}/></>; }`,
    });
    const withTwins = analyze({
      [PAGE]: `export default function Page() { return <><form onSubmit={submit}/><button onClick={first}/><button onClick={second}/></>; }`,
    });
    const formSite = (result: typeof alone) =>
      result.candidates.find(({ site }) => site.tag === 'intrinsic:form')?.site
        .id;
    expect(formSite(alone)).toBeDefined();
    expect(formSite(withTwins)).toBe(formSite(alone));
  });

  it('同形の部品の中の操作と未解決の子を、順番で区別して残す', () => {
    const observe = (body: string) =>
      analyze({
        [PAGE]: `declare const Unknown: () => unknown;
const Piece = () => ${body};
export default function Page() { return <><Piece/><Piece/></>; }`,
      });
    expect(observe('<span aria-hidden="true">…</span>').diagnostics).toEqual(
      [],
    );
    const withClick = observe('<button onClick={() => {}} />');
    expect(withClick.diagnostics).toEqual([]);
    expect(
      withClick.candidates.map(({ frame }) => frame.mountSiteIds.at(-1)),
    ).toHaveLength(2);
    expect(
      new Set(
        withClick.candidates.map(({ frame }) => frame.mountSiteIds.at(-1)),
      ).size,
    ).toBe(2);
    expect(observe('<Unknown/>').diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_COMPONENT',
      'SURFACE_UNRESOLVED_COMPONENT',
    ]);
  });

  it('未観測の同一JSXを別mountごとに保持し、内側の操作追加でanchorを変える', () => {
    const get = (inner: string, second = '') =>
      analyze({
        [PAGE]: `declare const Registry: { Item: () => unknown };
const Panel = () => <Registry.Item>${inner}</Registry.Item>;
export default function Page() { return <><Panel id="first" />${second}</>; }`,
      }).diagnostics.filter(
        ({ code }) => code === 'SURFACE_UNRESOLVED_COMPONENT',
      );
    const one = get('');
    const two = get('', '<Panel id="second" />');
    expect(one).toHaveLength(1);
    expect(two).toHaveLength(2);
    expect(two[0]?.anchor).toEqual(two[1]?.anchor);
    expect(two[0]?.mountSiteIds).not.toEqual(two[1]?.mountSiteIds);
    expect(get('<button onClick={save}/>')[0]?.anchor.syntaxHash).not.toBe(
      one[0]?.anchor.syntaxHash,
    );
    const twins = get('', '<Panel id="first" />');
    expect(twins).toHaveLength(2);
    expect(twins[0]?.mountSiteIds).toHaveLength(1);
    expect(twins[0]?.mountSiteIds).not.toEqual(twins[1]?.mountSiteIds);
  });

  it('propsの再代入や引数経由の変更があり得る場合は供給値を確定しない', () => {
    const result = analyze({
      [PAGE]: `function original() {}
function replacement() {}
declare function change(input: unknown): void;
const Reassign = ({ run }: { run: () => void }) => { run = replacement; return <button onClick={run}/>; };
const Escape = (props: { run: () => void }) => { change(props); return <button onClick={props.run}/>; };
const Alias = (props: { run: () => void }) => { const alias = props; alias.run = replacement; return <button onClick={props.run}/>; };
export default function Page() { return <><Reassign run={original}/><Escape run={original}/><Alias run={original}/></>; }`,
    });
    expect(result.candidates).toHaveLength(3);
    expect(
      result.candidates.map((candidate) => {
        const initial = bound(candidate);
        return result.readProp(initial.frame, initial.expression)?.kind;
      }),
    ).toEqual(['unknown', 'unknown', 'unknown']);
  });

  it('children属性、undefinedの既定slot、定数の別々の利用箇所を追う', () => {
    const result = analyze({
      [PAGE]: `const Panel = ({slot = <button id="default" onClick={save}/>} : {slot?: unknown}) => <div>{slot}</div>;
const panel = <Panel slot={undefined}/>;
export default function Page() { return <>
  <header children={<button id="children" onClick={save}/>} />
  <main>{panel}</main><aside>{panel}</aside>
</>; }`,
    });
    expect(result.diagnostics).toEqual([]);
    expect(result.candidates).toHaveLength(3);
    expect(result.candidates[0]?.site.locator).toContain('id=children');
    expect(result.candidates[1]?.site.locator).toContain('id=default');
    expect(result.candidates[1]?.site.id).toBe(result.candidates[2]?.site.id);
    expect(result.candidates[1]?.frame.mountSiteIds).not.toEqual(
      result.candidates[2]?.frame.mountSiteIds,
    );
  });

  it('classのconstructorをrenderへ読み替えず、awaitした動的描画を診断する', () => {
    const result = analyze({
      [PAGE]: `interface Element { props: unknown; type: unknown; key: unknown }
declare function getElement(): Promise<Element>;
class Component { constructor(){} render(){ return <button onClick={hidden}/>; } }
export default async function Page() { return <><Component/>{await getElement()}</>; }`,
      'src/app/loading.tsx':
        'export default class Loading { constructor(){} render(){return <button onClick={hidden}/>;} }',
    });
    expect(result.candidates).toEqual([]);
    expect(result.rootDiagnostics.map(({ code }) => code)).toContain(
      'SURFACE_UNRESOLVED_PRODUCT_ROOT',
    );
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_COMPONENT',
      'SURFACE_UNRESOLVED_RENDER_VALUE',
    ]);
  });

  it('任意Ark exportや変更可能なmemberをchildren転送扱いにしない', () => {
    const packageSource =
      'export const Dialog = { Root: (_props: unknown) => null }; export const Unknown = (_props: unknown) => null;';
    const run = (body: string) =>
      analyze({
        'node_modules/@ark-ui/react/index.ts': packageSource,
        [PAGE]: `import { Dialog, Unknown } from '@ark-ui/react';${body}`,
      });
    const known = run(
      'export default function Page(){return <Dialog.Root><button onClick={save}/></Dialog.Root>;}',
    );
    expect(known.candidates).toHaveLength(1);
    const unknown = run(`const alias = Dialog; alias.Root = () => null;
export default function Page(){return <><Dialog.Root><button onClick={hidden}/></Dialog.Root><Unknown><button onClick={hidden}/></Unknown></>;}`);
    expect(unknown.candidates).toEqual([]);
    expect(unknown.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_COMPONENT',
      'SURFACE_UNRESOLVED_COMPONENT',
    ]);
  });

  it('ButtonのforwardRefを既知形でだけ認定し、転送前のprops変更を拒否する', () => {
    const check = (body: string) =>
      analyze({
        'node_modules/react/index.d.ts':
          'export declare function forwardRef(render: (props: any, ref: unknown) => unknown): any;',
        'node_modules/@ark-ui/react/factory/index.d.ts':
          'export declare const ark: {button: unknown};',
        'styled-system/jsx/index.d.ts':
          'export declare function styled(tag: unknown, recipe: unknown): any;',
        'src/components/elements/button/button.tsx': `import {forwardRef} from 'react';
import {ark} from '@ark-ui/react/factory';
import {styled} from 'styled-system/jsx';
const StyledButton = styled(ark.button, null);
export const Button = forwardRef((props, ref) => { ${body} const {children, ...rest} = props; return <StyledButton {...rest} ref={ref}>{children}</StyledButton>; });`,
        [PAGE]:
          'import {Button} from "@/components/elements/button/button"; export default function Page() { return <Button onClick={save}/>; }',
      });
    expect(check('').candidates).toHaveLength(1);
    const changed = check('props.onClick = replacement;');
    expect(changed.candidates).toEqual([]);
    expect(changed.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_COMPONENT',
    ]);
  });

  it('既知Buttonのchildren属性にある操作を追う', () => {
    const result = analyze({
      'node_modules/react/index.d.ts':
        'export declare function forwardRef(render: (props: any, ref: unknown) => unknown): any;',
      'node_modules/@ark-ui/react/factory/index.d.ts':
        'export declare const ark: {button: unknown};',
      'styled-system/jsx/index.d.ts':
        'export declare function styled(tag: unknown, recipe: unknown): any;',
      'src/components/elements/button/button.tsx': `import {forwardRef} from 'react';
import {ark} from '@ark-ui/react/factory';
import {styled} from 'styled-system/jsx';
const StyledButton = styled(ark.button, null);
export const Button = forwardRef((props, ref) => { const {children, ...rest} = props; return <StyledButton {...rest} ref={ref}>{children}</StyledButton>; });`,
      [PAGE]: `import {Button} from "@/components/elements/button/button";
const Child = ({run}: {run: () => void}) => <span id="component" onClick={run}/>;
export default function Page() { return <>
  <Button children={<span id="intrinsic" onClick={save}/>} />
  <Button><Child run={save}/></Button>
</>; }`,
    });
    expect(result.diagnostics).toEqual([]);
    expect(result.candidates).toHaveLength(2);
    expect(result.candidates.map(({ site }) => site.locator.at(-1))).toEqual([
      'id=intrinsic',
      'id=component',
    ]);
  });

  it('実Buttonのreturn括弧付きJSXからchildren操作を観測する', () => {
    const buttonSource = readFileSync(
      path.join(process.cwd(), 'src/components/elements/button/button.tsx'),
      'utf8',
    );
    const result = analyze({
      'node_modules/react/index.d.ts':
        'export type ReactNode = unknown; export declare function forwardRef<T, P>(render: (props: P, ref: unknown) => unknown): any;',
      'node_modules/@ark-ui/react/factory/index.d.ts':
        'export declare const ark: {button: unknown};',
      'styled-system/jsx/index.d.ts':
        'export declare function styled(tag: unknown, recipe: unknown): any;',
      'styled-system/types/index.d.ts':
        'export type ComponentProps<T> = {children?: unknown};',
      'src/styled-system/jsx/index.ts':
        "export { styled } from '../../../styled-system/jsx';",
      'src/styled-system/types/index.ts':
        "export type { ComponentProps } from '../../../styled-system/types';",
      'src/components/elements/button/button.tsx': buttonSource,
      [PAGE]: `import {Button} from "@/components/elements/button/button";
const Child = ({run}: {run: () => void}) => <span id="component" onClick={run}/>;
export default function Page() { return <>
  <Button children={<span id="intrinsic" onClick={save}/>} />
  <Button><Child run={save}/></Button>
  <Button id="blocked" loading onClick={save} />
  <Button id="blocked-literal" loading={true} onClick={save} />
  <Button id="blocked-truthy" loading={'yes' as unknown as boolean} onClick={save} />
  <Button id="ready-falsy" loading={0 as unknown as boolean} onClick={save}>
    <span id="ready-child" onClick={save}/>
  </Button>
  <Button id="ready" loading={false} onClick={save} />
  <Button id="potential" loading={pending} onClick={save} />
  <Button id="polymorphic" as={() => null} onClick={save} />
</>; }`,
    });
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_BUTTON_SLOT',
    ]);
    expect(result.candidates.map(({ site }) => site.locator.at(-1))).toEqual([
      'id=intrinsic',
      'id=component',
      'id=ready-falsy',
      'id=ready-child',
      'id=ready',
      'id=potential',
    ]);
  });

  it.each([
    ['loadingなし', '', true],
    ['falseのloading', 'loading={false}', true],
    ['動的なloading', 'loading={isPending}', true],
    ['値を省略したloading', 'loading', false],
    ['trueのloading', 'loading={true}', false],
  ])('Buttonが%sの場合の子の操作を判定する', (_name, attribute, readsChild) => {
    const result = analyze({
      'node_modules/react/index.d.ts':
        'export declare function forwardRef(render: (props: { [key: string]: unknown }, ref: unknown) => unknown): unknown;',
      'node_modules/@ark-ui/react/factory/index.d.ts':
        'export declare const ark: {button: unknown};',
      'styled-system/jsx/index.d.ts':
        'export declare function styled(tag: unknown, recipe: unknown): unknown;',
      'src/components/elements/button/button.tsx': `import {forwardRef} from 'react';
import {ark} from '@ark-ui/react/factory';
import {styled} from 'styled-system/jsx';
const StyledButton = styled(ark.button, null);
export const Button = forwardRef((props, ref) => {
  const {loading, loadingText, children, ...rest} = props;
  const label = typeof children === 'string' ? <span>{children}</span> : children;
  if (rest.asChild) return <StyledButton {...rest} ref={ref}>{children}</StyledButton>;
  return <StyledButton {...rest} ref={ref}>{loading ? loadingText : label}</StyledButton>;
});`,
      [PAGE]: `import {Button} from "@/components/elements/button/button";
declare const isPending: boolean;
export default function Page() {
  return <Button ${attribute}><span id="child" onClick={save}/></Button>;
}`,
    });
    expect(result.candidates.map(({ site }) => site.locator.at(-1))).toEqual(
      readsChild ? ['id=child'] : [],
    );
    expect(result.diagnostics.map(({ code }) => code)).toEqual(
      readsChild ? [] : ['SURFACE_UNRESOLVED_CHILDREN'],
    );
  });

  it('loading分岐の非loading側だけでchildrenを確定する', () => {
    const result = analyze({
      'node_modules/react/index.d.ts':
        'export declare function forwardRef(render: (props: any, ref: unknown) => unknown): any;',
      'node_modules/@ark-ui/react/factory/index.d.ts':
        'export declare const ark: {button: unknown};',
      'styled-system/jsx/index.d.ts':
        'export declare function styled(tag: unknown, recipe: unknown): any;',
      'src/components/elements/button/button.tsx': `import {forwardRef} from 'react';
import {ark} from '@ark-ui/react/factory';
import {styled} from 'styled-system/jsx';
const StyledButton = styled(ark.button, null);
export const Button = forwardRef((props, ref) => {
  const {loading, loadingText, children, ...rest} = props;
  const label = typeof children === 'string' ? <span>{children}</span> : children;
  if (rest.asChild) return <StyledButton {...rest} ref={ref}>{children}</StyledButton>;
  return <StyledButton {...rest} ref={ref}>{loading ? loadingText : label}</StyledButton>;
});`,
      [PAGE]: `import {Button} from "@/components/elements/button/button";
export default function Page() { return <>
  <Button><span id="shown" onClick={save}/></Button>
  <Button loading={true} loadingText="待機中"><span id="hidden" onClick={save}/></Button>
</>; }`,
    });
    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0]?.site.locator).toContain('id=shown');
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_CHILDREN',
    ]);
  });

  it('Buttonの非表示childrenとasChildを確定描画にしない', () => {
    const result = analyze({
      'node_modules/react/index.d.ts':
        'export declare function forwardRef(render: (props: any, ref: unknown) => unknown): any;',
      'node_modules/@ark-ui/react/factory/index.d.ts':
        'export declare const ark: {button: unknown};',
      'styled-system/jsx/index.d.ts':
        'export declare function styled(tag: unknown, recipe: unknown): any;',
      'src/components/elements/button/button.tsx': `import {forwardRef} from 'react';
import {ark} from '@ark-ui/react/factory';
import {styled} from 'styled-system/jsx';
const StyledButton = styled(ark.button, null);
export const Button = forwardRef((props, ref) => { const {children, ...rest} = props; return <StyledButton {...rest} ref={ref}>{children}</StyledButton>; });`,
      [PAGE]: `import {Button} from "@/components/elements/button/button";
export default function Page() { return <>
  <Button loading={true} loadingText="待機中"><span onClick={hidden}/></Button>
  <Button asChild={true}><span onClick={hidden}/></Button>
</>; }`,
    });
    expect(result.candidates).toEqual([]);
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_CHILDREN',
      'SURFACE_UNRESOLVED_BUTTON_SLOT',
    ]);
  });

  it.each([
    [
      '子のLinkだけを渡す',
      '<Button asChild><Link href="/">次へ</Link></Button>',
      true,
    ],
    [
      'loadingを渡す',
      '<Button asChild loading={isPending}><Link href="/">次へ</Link></Button>',
      false,
    ],
    [
      '中身の分からないspreadを渡す',
      '<Button {...opaque} asChild loading={false}><Link href="/">次へ</Link></Button>',
      false,
    ],
    [
      'Linkのほかにも子を渡す',
      '<Button asChild><Link href="/">次へ</Link><span /></Button>',
      false,
    ],
  ])('ButtonのasChildで%sと、Linkの遷移として読む=%s', (_case, jsx, reads) => {
    const result = analyze({
      'node_modules/react/index.d.ts':
        'export declare function forwardRef(render: (props: any, ref: unknown) => unknown): any;',
      'node_modules/@ark-ui/react/factory/index.d.ts':
        'export declare const ark: {button: unknown};',
      'node_modules/next/link.d.ts':
        'declare function Link(props: unknown): unknown; export default Link;',
      'styled-system/jsx/index.d.ts':
        'export declare function styled(tag: unknown, recipe: unknown): any;',
      'src/components/elements/button/button.tsx': `import {forwardRef} from 'react';
import {ark} from '@ark-ui/react/factory';
import {styled} from 'styled-system/jsx';
const StyledButton = styled(ark.button, null);
export const Button = forwardRef((props, ref) => {
  const {loading, loadingText, children, ...rest} = props;
  if (rest.asChild) return <StyledButton {...rest} ref={ref}>{children}</StyledButton>;
  return <StyledButton {...rest} ref={ref}>{loading ? loadingText : children}</StyledButton>;
});`,
      [PAGE]: `import Link from 'next/link';
import {Button} from "@/components/elements/button/button";
declare const isPending: boolean;
declare const opaque: object;
export default function Page() { return ${jsx}; }`,
    });
    expect(
      result.candidates.map(({ site }) =>
        site.kind === 'interaction' ? site.event : site.kind,
      ),
    ).toEqual(reads ? ['navigate'] : []);
    expect(result.diagnostics.map(({ code }) => code)).toEqual(
      reads ? [] : ['SURFACE_UNRESOLVED_BUTTON_SLOT'],
    );
  });

  it('Button内の不透明componentや片側だけのchildrenを転送確定しない', () => {
    const run = (children: string, declaration = 'const', mutation = '') =>
      analyze({
        'node_modules/react/index.d.ts':
          'export declare function forwardRef(render: (props: any, ref: unknown) => unknown): any;',
        'node_modules/@ark-ui/react/factory/index.d.ts':
          'export declare const ark: {button: unknown};',
        'styled-system/jsx/index.d.ts':
          'export declare function styled(tag: unknown, recipe: unknown): any;',
        'src/components/elements/button/button.tsx': `import {forwardRef} from 'react';
import {ark} from '@ark-ui/react/factory';
import {styled} from 'styled-system/jsx';
const StyledButton = styled(ark.button, null);
const Unknown = (_props) => null;
export const Button = forwardRef((props, ref) => {
  ${declaration} {children, ...rest} = props;
  ${mutation}
  return <StyledButton {...rest} ref={ref}>{${children}}</StyledButton>;
});`,
        [PAGE]:
          'import {Button} from "@/components/elements/button/button"; export default function Page() { return <Button><span onClick={save}/></Button>; }',
      });
    for (const expression of [
      '<Unknown>{children}</Unknown>',
      'flag ? children : null',
    ]) {
      const result = run(expression);
      expect(result.candidates).toEqual([]);
      expect(result.diagnostics.map(({ code }) => code)).toEqual([
        'SURFACE_UNRESOLVED_COMPONENT',
      ]);
    }
    const reassigned = run('children', 'let', 'children = <span/>;');
    expect(reassigned.candidates).toEqual([]);
    expect(reassigned.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_COMPONENT',
    ]);
  });

  it('別名importでPortalの子を描画し、同名ローカル関数の子を結ばない', () => {
    const result = analyze({
      'node_modules/react-dom/index.d.ts':
        'export declare function createPortal(children: unknown, target: unknown): unknown;',
      [PAGE]: `import { createPortal as portal } from 'react-dom';
const createPortal = (_children: unknown) => null;
const Real = ({ children }: {children: unknown}) => portal(children, null);
const Fake = ({ children }: {children: unknown}) => createPortal(children);
export default function Page() { return <>
  <Real><button id="real" onClick={() => {}} /></Real>
  <Fake><button id="fake" onClick={() => {}} /></Fake>
</>; }`,
    });
    expect(
      result.candidates.map(({ site }) => site.locator.includes('id=real')),
    ).toEqual([true]);
  });

  it('通常画面以外の表示ルートも採り、defaultが未解決なら診断する', () => {
    const result = analyze({
      [PAGE]: 'export const helper = () => <button onClick={missing} />;',
      'src/app/loading.tsx':
        'export default function Loading() { return <button onClick={retry} />; }',
      'src/app/not-found.tsx':
        'export default function NotFound() { return <a href="/" />; }',
    });
    expect(result.rootDiagnostics).toEqual([
      expect.objectContaining({ code: 'SURFACE_UNRESOLVED_PRODUCT_ROOT' }),
    ]);
    expect(result.candidates.map(({ entry }) => entry.id)).toEqual([
      'loading:src/app/loading.tsx',
      'not-found:src/app/not-found.tsx',
    ]);
  });
});

describe('部品の描画の循環', () => {
  const run = (body: string) =>
    analyze({
      [PAGE]: `function save() {}
${body}`,
    });
  const codes = (result: ReturnType<typeof run>) =>
    result.diagnostics.map(({ code }) => code);

  it('外から渡した入れ子の同じ部品は循環とみなさない', () => {
    const result = run(`function Inner({ children }: { children: unknown }) {
  return <div>{children}</div>;
}
function Panel({ children }: { children: unknown }) {
  return <section><Inner>{children}</Inner></section>;
}
export default function Page() {
  return <Panel><Panel><button id="inner" onClick={save} /></Panel></Panel>;
}`);
    expect(codes(result)).toEqual([]);
    expect(result.candidates.map(({ site }) => site.locator.at(-1))).toEqual([
      'id=inner',
    ]);
  });

  it.each([
    [
      '自分を描画する部品',
      `function Tree({ depth }: { depth: number }) {
  return <div>{depth > 0 ? <Tree depth={depth - 1} /> : null}</div>;
}
export default function Page() { return <Tree depth={2} />; }`,
    ],
    [
      '互いに描画し合う部品',
      `function Even({ n }: { n: number }) { return <div>{n > 0 ? <Odd n={n - 1} /> : null}</div>; }
function Odd({ n }: { n: number }) { return <div>{n > 0 ? <Even n={n - 1} /> : null}</div>; }
export default function Page() { return <Even n={2} />; }`,
    ],
  ])('%sは循環として診断する', (_case, body) => {
    expect(codes(run(body))).toContain('SURFACE_COMPONENT_RECURSION');
  });
});

describe('CSF root', () => {
  it('明示renderだけをstory entryへ結び、その他を診断する', () => {
    const path = 'src/Fixture.stories.tsx';
    const context = createSourceFixture({
      [path]: `export default {title: 'Fixture'};
export const Rendered = { render() { return <button onClick={() => {}}/>; } };
export const PropsOnly = { args: {} };
declare const property: string;
export const UnknownOverride = { render: () => <button onClick={() => {}}/>, [property]: null };`,
    });
    const file = context.program
      .getSourceFiles()
      .find(({ fileName }) => fileName.endsWith(path));
    if (!file) throw new Error('story fixtureがありません。');
    context.files.push({ path, sourceFile: file });
    const index = createSourceIndex(context);
    const { roots, diagnostics } = storySurfaceRoots(context, index);
    const result = extractSurfaces({ context, index, roots });
    expect(result.candidates.map(({ entry }) => entry)).toEqual([
      { kind: 'storybook', id: `${path}#Rendered` },
    ]);
    expect(diagnostics.map(({ entry, code }) => [entry.id, code])).toEqual([
      [`${path}#PropsOnly`, 'SURFACE_UNRESOLVED_STORY_RENDER'],
      [`${path}#UnknownOverride`, 'SURFACE_UNRESOLVED_STORY_RENDER'],
    ]);
  });
});
