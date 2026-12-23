import { isNil } from 'ramda';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { createDiagnosticAnchors } from '../diagnosticAnchors';
import {
  INVALID,
  SAVE,
  SETTINGS,
  createSurfaceCallbackFixture as setup,
} from '../fixtures/surfaceCallbacks';
import { extractRoutes } from './routes';
import { createCallFrames } from './surfaceProps';
import { productSurfaceRoots } from './surfaceRoots';
import { extractSurfaces } from './surfaces';

import type { Frame } from './surfaceTypes';

describe('object戻り値とmountごとのprops供給', () => {
  const inspect = (page: string, extra: Record<string, string> = {}) => {
    const { context, index, resolve } = setup('const observed = [];', {
      'src/app/settings/page.tsx': page,
      ...extra,
    });
    const routes = extractRoutes(context.files.map(({ path }) => path));
    const { roots } = productSurfaceRoots(context, index, routes.nodes);
    const surfaces = extractSurfaces({ context, index, roots });
    expect(surfaces.diagnostics).toEqual([]);
    const callbacks = resolve(surfaces.candidates, surfaces.readProp);
    const byMount = new Map(
      callbacks.bindings.map(({ mountSiteIds, branches }) => [
        surfaces.sites
          .filter(({ id }) => mountSiteIds.includes(id))
          .flatMap(({ locator }) => locator)
          .find((part) => part.startsWith('key=')),
        branches[0]?.resolution,
      ]),
    );
    return { ...callbacks, byMount, index, surfaces };
  };

  it('中継されたstate setter・dispatchと自作関数をmount単位で解決する', () => {
    const { diagnostics, bindings, byMount } = inspect(
      `
      import { useState, useReducer } from 'react';
      import { save } from '../../actions';
      function Sheet({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
        return <button onClick={() => onOpenChange(true)} />;
      }
      function Relay({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
        return <Sheet onOpenChange={onOpenChange} />;
      }
      export default function Page() {
        const [, setIsOpen] = useState(false);
        const [, dispatch] = useReducer((state: boolean, value: boolean) => value, false);
        return <><Relay key="state" onOpenChange={setIsOpen} />
          <Relay key="dispatch" onOpenChange={dispatch} />
          <Relay key="action" onOpenChange={() => save()} /></>;
      }
    `,
      {
        'node_modules/react/index.d.ts': `
        export function useState<T>(value: T): [T, (value: T) => void];
        export function useReducer<S, A>(reducer: (state: S, action: A) => S, initial: S): [S, (action: A) => void];
      `,
      },
    );
    expect(diagnostics).toEqual([]);
    expect(bindings).toHaveLength(3);
    expect(byMount.get('key=state')).toEqual({ kind: 'local' });
    expect(byMount.get('key=dispatch')).toEqual({ kind: 'local' });
    expect(byMount.get('key=action')).toEqual({
      kind: 'resolved',
      targetIds: [SAVE],
    });
  });

  it('独自のuseStateのsetterをpropsで渡しても未解決を残す', () => {
    const { diagnostics, byMount } = inspect(`
      declare function useState(value: boolean): [boolean, (value: boolean) => void];
      function Sheet({ onOpenChange }: { onOpenChange: (value: boolean) => void }) {
        return <button onClick={() => onOpenChange(true)} />;
      }
      export default function Page() {
        const [, setIsOpen] = useState(false);
        return <Sheet key="fake" onOpenChange={setIsOpen} />;
      }
    `);
    expect(byMount.get('key=fake')).toEqual({
      kind: 'unresolved',
      targetIds: [],
      diagnostics: expect.any(Array),
    });
    expect(diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_CALLBACK_UNKNOWN',
    ]);
  });

  it('propsのobjectメンバーは中継先とfactoryの供給元で解決する', () => {
    const { diagnostics, bindings, byMount } = inspect(`
      import { save, invalid } from '../../actions';
      function createDraft() { return { revert: () => save() }; }
      type Props = { draftState: { revert: () => void } };
      function Sheet({ draftState }: Props) {
        return <button onClick={() => draftState.revert()} />;
      }
      function Relay(props: Props) { return <Sheet draftState={props.draftState} />; }
      export default function Page() {
        const draftState = createDraft();
        return <><Relay key="factory" draftState={draftState} />
          <Relay key="literal" draftState={{ revert: invalid }} /></>;
      }
    `);
    expect(diagnostics).toEqual([]);
    expect(bindings).toHaveLength(2);
    expect(byMount.get('key=factory')).toEqual({
      kind: 'resolved',
      targetIds: [SAVE],
    });
    expect(byMount.get('key=literal')).toEqual({
      kind: 'resolved',
      targetIds: [INVALID],
    });
  });

  it.each([
    [
      'objectの再代入',
      'const draftState = { revert: save }; draftState = { revert: invalid };',
    ],
    [
      'objectメンバーの書き換え',
      'const draftState = { revert: save }; draftState.revert = invalid;',
    ],
    [
      'objectのconst別名の循環',
      'const draftState = other; const other = draftState;',
    ],
  ])('%sがあるpropsのobjectメンバーは未解決を残す', (_name, declaration) => {
    const { bindings, diagnostics } = inspect(`
      import { save, invalid } from '../../actions';
      function Sheet({ draftState }: { draftState: { revert: () => void } }) {
        return <button onClick={() => draftState.revert()} />;
      }
      export default function Page() {
        ${declaration}
        return <Sheet draftState={draftState} />;
      }
    `);
    expect(bindings.map(({ branches }) => branches[0]?.resolution)).toEqual([
      { kind: 'unresolved', targetIds: [], diagnostics: expect.any(Array) },
    ]);
    expect(diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_CALLBACK_UNKNOWN',
    ]);
  });

  it('受け取った部品の中でpropsのobjectメンバーを書き換えるときは未解決を残す', () => {
    const { bindings } = inspect(`
      import { save, invalid } from '../../actions';
      function Sheet({ draftState }: { draftState: { revert: () => void } }) {
        draftState.revert = invalid;
        return <button onClick={() => draftState.revert()} />;
      }
      export default function Page() {
        return <Sheet draftState={{ revert: save }} />;
      }
    `);
    expect(
      bindings.map(({ branches }) => branches[0]?.resolution.kind),
    ).toEqual(['unresolved']);
  });

  it('objectの供給が不明なときはメンバー参照でなく呼び出しのanchorを残す', () => {
    const { bindings, diagnostics, index } = inspect(`
      function Sheet({ draftState }: { draftState: { revert: () => void } }) {
        return <button onClick={() => draftState.revert()} />;
      }
      declare const draft: { revert: () => void };
      export default function Page() { return <Sheet draftState={draft} />; }
    `);
    const sheet = index.functions.find(({ name }) => name === 'Sheet')?.node;
    const findCall = (node: ts.Node): ts.CallExpression | undefined =>
      ts.isCallExpression(node) ? node : ts.forEachChild(node, findCall);
    const call = isNil(sheet) ? undefined : findCall(sheet.body);
    if (isNil(call)) throw new Error('fixtureの呼び出しがありません。');
    expect(bindings.map(({ branches }) => branches[0]?.resolution)).toEqual([
      { kind: 'unresolved', targetIds: [], diagnostics: expect.any(Array) },
    ]);
    expect(diagnostics.map(({ anchor }) => anchor)).toEqual([
      createDiagnosticAnchors(index)(call, 'SURFACE_CALLBACK_UNKNOWN'),
    ]);
  });

  it('propsに渡したconstの関数が再代入されていれば初期値へ到達しない', () => {
    const { bindings, diagnostics } = inspect(`
      import { save, invalid } from '../../actions';
      function Sheet({ onSave }: { onSave: () => void }) {
        return <button onClick={() => onSave()} />;
      }
      export default function Page() {
        const handler = save;
        handler = invalid;
        return <Sheet onSave={handler} />;
      }
    `);
    expect(bindings.map(({ branches }) => branches[0]?.resolution)).toEqual([
      { kind: 'unresolved', targetIds: [], diagnostics: expect.any(Array) },
    ]);
    expect(diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_CALLBACK_UNKNOWN',
    ]);
  });

  it('分割代入propsをvarで再宣言した束縛に供給されたActionへ到達しない', () => {
    const { bindings, diagnostics, index, surfaces } = inspect(`
      import { save, invalid } from '../../actions';
      function Sheet({ onSave }: { onSave: () => void }) {
        var onSave = invalid;
        return <button onClick={onSave} />;
      }
      export default function Page() { return <Sheet onSave={save} />; }
    `);
    const candidate = surfaces.candidates[0];
    if (candidate?.value.kind !== 'bound')
      throw new Error('fixtureのcallbackがありません。');
    const { expression, frame } = candidate.value;
    expect(index.valueSymbol(expression)?.declarations).toHaveLength(2);
    expect(surfaces.readProp(frame, expression)?.kind).toBe('bound');
    expect(bindings.map(({ branches }) => branches[0]?.resolution)).toEqual([
      { kind: 'unresolved', targetIds: [], diagnostics: expect.any(Array) },
    ]);
    expect(diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_CALLBACK_UNKNOWN',
    ]);
  });

  it('optionalなobjectメンバーの参照は未解決のままにする', () => {
    const { bindings, diagnostics } = inspect(`
      import { save } from '../../actions';
      function Sheet({ draftState }: { draftState?: { revert: () => void } }) {
        return <button onClick={draftState?.revert} />;
      }
      export default function Page() { return <Sheet draftState={{ revert: save }} />; }
    `);
    expect(bindings.map(({ branches }) => branches[0]?.resolution)).toEqual([
      { kind: 'unresolved', targetIds: [], diagnostics: expect.any(Array) },
    ]);
    expect(diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_CALLBACK_UNKNOWN',
    ]);
  });

  it.each([31, 32])('objectメンバーの探索上限を守る: %i段の中継', (depth) => {
    const { bindings, diagnostics } = inspect(`
      import { save } from '../../actions';
      function Sheet({ draftState }: { draftState: unknown }) {
        return <button onClick={draftState${'.next'.repeat(depth)}.revert} />;
      }
      export default function Page() {
        return <Sheet draftState={${'{ next: '.repeat(depth)}{ revert: save }${'}'.repeat(depth)}} />;
      }
    `);
    const resolutions = bindings.map(({ branches }) => branches[0]?.resolution);
    if (depth === 31) {
      expect(resolutions).toEqual([{ kind: 'resolved', targetIds: [SAVE] }]);
      expect(diagnostics).toEqual([]);
    } else {
      expect(resolutions).toEqual([
        { kind: 'unresolved', targetIds: [], diagnostics: expect.any(Array) },
      ]);
      expect(diagnostics.map(({ code }) => code)).toEqual([
        'SURFACE_CALLBACK_UNKNOWN',
      ]);
    }
  });

  it('object propsの既定値が自分自身を参照する循環を打ち切る', () => {
    const { bindings, diagnostics } = inspect(`
      function Sheet({ draftState = draftState }: { draftState?: { revert: () => void } }) {
        return <button onClick={draftState.revert} />;
      }
      export default function Page() { return <Sheet />; }
    `);
    expect(bindings.map(({ branches }) => branches[0]?.resolution)).toEqual([
      { kind: 'unresolved', targetIds: [], diagnostics: expect.any(Array) },
    ]);
    expect(diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_CALLBACK_UNKNOWN',
    ]);
  });

  it('awaitしたfactoryのメンバーからActionへ到達する', () => {
    const { diagnostics, bindings } = inspect(`
      import { save } from '../../actions';
      async function createDraft() { return { revert: save }; }
      export default function Page() {
        return <button onClick={async () => {
          const { revert } = await createDraft();
          revert();
        }} />;
      }
    `);
    expect(diagnostics).toEqual([]);
    expect(bindings.map(({ branches }) => branches[0]?.resolution)).toEqual([
      { kind: 'resolved', targetIds: [SAVE] },
    ]);
  });

  it('letで受けたfactoryのメンバーは未解決のままにする', () => {
    const { diagnostics, bindings } = inspect(`
      import { save } from '../../actions';
      function createDraft() { return { revert: save }; }
      export default function Page() {
        let { revert } = createDraft();
        return <button onClick={() => revert()} />;
      }
    `);
    expect(bindings.map(({ branches }) => branches[0]?.resolution)).toEqual([
      { kind: 'unresolved', targetIds: [], diagnostics: expect.any(Array) },
    ]);
    expect(diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_CALLBACK_UNKNOWN',
    ]);
  });

  it.each([
    [
      'function createDraft() { if (true) return {}; return { revert: save }; }',
      'createDraft().revert()',
    ],
    [
      'function createDraft() { return { ...{}, revert: save }; }',
      'createDraft().revert()',
    ],
    [
      'function createDraft() { return { ["revert"]: save }; }',
      'createDraft().revert()',
    ],
    [
      'async function createDraft() { return { revert: save }; }',
      'createDraft().revert()',
    ],
  ])('不確かなfactoryのメンバーはActionへ結ばない: %s', (factory, call) => {
    const { diagnostics, bindings } = inspect(`
      import { save } from '../../actions';
      ${factory}
      export default function Page() { return <button onClick={() => ${call}} />; }
    `);
    expect(bindings.map(({ branches }) => branches[0]?.resolution)).toEqual([
      { kind: 'unresolved', targetIds: [], diagnostics: expect.any(Array) },
    ]);
    expect(diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_CALLBACK_UNKNOWN',
    ]);
  });
});

describe('エラー境界のretry', () => {
  const inspect = (files: Record<string, string>) => {
    const { context, index, resolve } = setup('const observed = [];', files);
    const routes = extractRoutes(context.files.map(({ path }) => path));
    const { roots } = productSurfaceRoots(context, index, routes.nodes);
    const { candidates, readProp } = extractSurfaces({ context, index, roots });
    return resolve(candidates, readProp);
  };

  it.each([
    ['error', '{ retry }', 'retry'],
    ['global-error', '{ retry: again }', 'again'],
  ])('%sのretryを直接指定しても子に渡してもlocalになる', (route, param, handler) => {
    const { bindings, diagnostics } = inspect({
      [`src/app/${route}.tsx`]: `
        'use client';
        const RouteError = ({ onRetry }: { onRetry: () => void }) =>
          <button onClick={onRetry} />;
        export default (${param}: { retry: () => void }) =>
          <><button onClick={${handler}} /><RouteError onRetry={${handler}} /></>;
      `,
    });
    expect(diagnostics).toEqual([]);
    expect(bindings.map(({ branches }) => branches[0]?.resolution)).toEqual([
      { kind: 'local' },
      { kind: 'local' },
    ]);
    expect(bindings[0]?.branches[0]?.flow.map(({ kind }) => kind)).toEqual([
      'render',
    ]);
    expect(
      bindings[1]?.branches[0]?.flow
        .filter(({ kind }) => kind === 'invoke-prop')
        .map(({ to }) => to),
    ).toEqual([expect.objectContaining({ kind: 'prop', name: 'onRetry' })]);
  });

  it.each([
    [
      'pageルートのretry',
      'page',
      `export default ({ retry }: { retry: () => void }) =>
        <button onClick={retry} />;`,
    ],
    [
      'エラー境界のretryを供給されていない子のretry',
      'error',
      `const RouteError = ({ retry }: { retry: () => void }) =>
        <button onClick={retry} />;
      export default ({ retry: routeRetry, onRetry }: { retry: () => void; onRetry: () => void }) =>
        <RouteError retry={onRetry} />;`,
    ],
    [
      'エラー境界のerrorの呼び出し',
      'error',
      `export default ({ error }: { error: () => void }) =>
        <button onClick={() => error()} />;`,
    ],
  ])('%sを未解決として報告する', (_name, route, source) => {
    const { bindings, diagnostics } = inspect({
      [`src/app/${route}.tsx`]: source,
    });
    expect(bindings.map(({ branches }) => branches[0]?.resolution)).toEqual([
      { kind: 'unresolved', targetIds: [], diagnostics: expect.any(Array) },
    ]);
    expect(diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_CALLBACK_UNKNOWN',
    ]);
  });

  it('エラー境界の構成にかかわらず通常ページの操作のdigestは安定する', () => {
    const page = {
      'src/app/page.tsx': `import { save } from '../actions';
        export default () => <button onClick={save} />;`,
    };
    const { bindings } = inspect(page);
    expect(bindings).toHaveLength(1);
    const [original] = bindings;
    expect(original?.branches[0]?.resolution).toEqual({
      kind: 'resolved',
      targetIds: [SAVE],
    });
    const withBoundary = inspect({
      ...page,
      'src/app/error.tsx': `export default ({ retry }: { retry: () => void }) =>
        <button onClick={retry} />;`,
    }).bindings.find(({ entry }) => entry.id === 'page:src/app/page.tsx');
    expect(withBoundary?.bindingDigest).toBe(original?.bindingDigest);
  });
});

describe('フックが返すonClickハンドラー', () => {
  const inspect = (source: string, extra: Record<string, string> = {}) => {
    const { context, index, resolve } = setup('const observed = [];', {
      'node_modules/react/index.d.ts': `
        export function useCallback<T>(callback: T, deps: readonly unknown[]): T;
        export function useEffectEvent<T>(callback: T): T;
      `,
      'node_modules/other-package/index.d.ts': `
        export function useCallback<T>(callback: T, deps: readonly unknown[]): T;
        export function useEffectEvent<T>(callback: T): T;
      `,
      'src/app/settings/page.tsx': source,
      ...extra,
    });
    const routes = extractRoutes(context.files.map(({ path }) => path));
    const { roots } = productSurfaceRoots(context, index, routes.nodes);
    const { candidates, readProp } = extractSurfaces({ context, index, roots });
    return resolve(candidates, readProp);
  };

  it.each([
    ['useCallback', 'useCallback(() => save(), [])'],
    ['useEffectEvent', 'useEffectEvent(function () { return save(); })'],
  ])('Reactの%sに直接渡した関数からActionに到達する', (hook, call) => {
    const { bindings, diagnostics } = inspect(`
      'use client';
      import { ${hook} } from 'react';
      import { save } from '../../actions';
      export default function Page() {
        const handleSave = ${call};
        return <button onClick={handleSave}>保存</button>;
      }
    `);
    expect(diagnostics).toEqual([]);
    expect(bindings.map(({ branches }) => branches[0]?.resolution)).toEqual([
      { kind: 'resolved', targetIds: [SAVE] },
    ]);
  });

  it('別ファイルのフックから分割代入で受け取ったハンドラーをActionに解決する', () => {
    const { bindings, diagnostics } = inspect(
      `
        'use client';
        import { useSave } from '../../useSave';
        export default function Page() {
          const { handleSave: onSave } = useSave();
          return <button onClick={onSave}>保存</button>;
        }
      `,
      {
        'src/useSave.ts': `
          import { useCallback } from 'react';
          import { save } from './actions';
          export function useSave() {
            const handleSave = useCallback(() => save(), []);
            return { handleSave };
          }
        `,
      },
    );
    expect(diagnostics).toEqual([]);
    expect(bindings.map(({ branches }) => branches[0]?.resolution)).toEqual([
      { kind: 'resolved', targetIds: [SAVE] },
    ]);
  });

  it.each([
    ['識別子を渡した', 'useCallback', 'react', 'handler, []'],
    ['importした関数を渡した', 'useEffectEvent', 'react', 'save'],
    ['別パッケージの', 'useCallback', 'other-package', '() => save(), []'],
    ['別パッケージの', 'useEffectEvent', 'other-package', '() => save()'],
  ])('%s%sからハンドラーを確定しない', (_name, hook, module, args) => {
    const { bindings, diagnostics } = inspect(`
      'use client';
      import { ${hook} } from '${module}';
      import { save } from '../../actions';
      export default function Page() {
        const handler = () => save();
        const handleSave = ${hook}(${args});
        return <button onClick={handleSave}>保存</button>;
      }
    `);
    expect(bindings.map(({ branches }) => branches[0]?.resolution)).toEqual([
      { kind: 'unresolved', targetIds: [], diagnostics: expect.any(Array) },
    ]);
    expect(diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_CALLBACK_UNKNOWN',
    ]);
  });
});

describe('非公開の補助関数に渡すコールバック', () => {
  const inspect = (source: string) => {
    const { context, index, resolve } = setup('const observed = [];', {
      'src/app/settings/page.tsx': source,
    });
    const routes = extractRoutes(context.files.map(({ path }) => path));
    const { roots } = productSurfaceRoots(context, index, routes.nodes);
    const { candidates, diagnostics, readProp } = extractSurfaces({
      context,
      index,
      roots,
    });
    expect(diagnostics).toEqual([]);
    return resolve(candidates, readProp);
  };

  it('各操作で渡したコールバックのActionだけに解決する', () => {
    const { bindings, diagnostics } = inspect(`
      import { save, invalid } from '../../actions';
      function run(callback: () => Promise<void>) { return callback(); }
      const handleSave = () => run(() => save());
      const handleInvalid = () => run(function () { return invalid(); });
      export default function Page() {
        return (
          <>
            <button id="save" onClick={handleSave} />
            <button id="invalid" onClick={handleInvalid} />
          </>
        );
      }
    `);
    expect(diagnostics).toEqual([]);
    expect(bindings.map(({ branches }) => branches[0]?.resolution)).toEqual([
      { kind: 'resolved', targetIds: [SAVE] },
      { kind: 'resolved', targetIds: [INVALID] },
    ]);
  });

  it('識別子で渡した呼び出しが混ざると、その分だけ未解決として残る', () => {
    const { bindings, diagnostics } = inspect(`
      import { save } from '../../actions';
      function run(callback: () => Promise<void>) { return callback(); }
      export default function Page() {
        return <button onClick={() => { run(() => save()); run(save); }} />;
      }
    `);
    expect(bindings.map(({ branches }) => branches[0]?.resolution)).toEqual([
      { kind: 'unresolved', targetIds: [SAVE], diagnostics: expect.any(Array) },
    ]);
    expect(diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_CALLBACK_UNKNOWN',
    ]);
  });

  it('コールバックの引数と本文で呼ぶActionの両方に到達する', () => {
    const { bindings, diagnostics } = inspect(`
      import { save, invalid } from '../../actions';
      function run(callback: (pending: Promise<void>) => Promise<void>) {
        return callback(save());
      }
      export default function Page() {
        return <button onClick={() => run(() => invalid())} />;
      }
    `);
    expect(diagnostics).toEqual([]);
    expect(bindings.map(({ branches }) => branches[0]?.resolution)).toEqual([
      { kind: 'resolved', targetIds: [INVALID, SAVE] },
    ]);
  });

  it('公開された補助関数には呼び出し元のコールバックを結ばない', () => {
    const { bindings, diagnostics } = inspect(`
      import { save } from '../../actions';
      export function run(callback: () => Promise<void>) { return callback(); }
      export default function Page() {
        return <button onClick={() => run(() => save())} />;
      }
    `);
    expect(bindings.map(({ branches }) => branches[0]?.resolution)).toEqual([
      { kind: 'unresolved', targetIds: [], diagnostics: expect.any(Array) },
    ]);
    expect(diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_CALLBACK_UNKNOWN',
    ]);
  });

  it('補助関数の引数を結んでいる間も、コンポーネントのprops経由のActionを解決できる', () => {
    const { bindings } = inspect(`
      import { save } from '../../actions';
      function run(callback: () => void) { callback(); }
      function Other({ onSave }: { onSave: () => void }) {
        return <button onClick={() => run(() => onSave())} />;
      }
      export default function Page() {
        return <><button onClick={() => run(() => {})} /><Other onSave={save} /></>;
      }
    `);
    const page = bindings.filter(
      ({ mountSiteIds }) => mountSiteIds.length === 0,
    );
    expect(page.map(({ branches }) => branches[0]?.resolution)).toEqual([
      { kind: 'local' },
    ]);
    const other = bindings.filter(
      ({ mountSiteIds }) => mountSiteIds.length > 0,
    );
    expect(other.map(({ branches }) => branches[0]?.resolution)).toEqual([
      { kind: 'resolved', targetIds: [SAVE] },
    ]);
  });
});

describe('別ファイルの関数に渡すコールバック', () => {
  const inspect = (page: string, extra: Record<string, string>) => {
    const { context, index, resolve } = setup('const observed = [];', {
      'src/app/settings/page.tsx': page,
      ...extra,
    });
    const routes = extractRoutes(context.files.map(({ path }) => path));
    const { roots } = productSurfaceRoots(context, index, routes.nodes);
    const surfaces = extractSurfaces({ context, index, roots });
    expect(surfaces.diagnostics).toEqual([]);
    return {
      surfaces,
      callbacks: resolve(surfaces.candidates, surfaces.readProp),
    };
  };

  it('直接呼び出す補助関数は供給された識別子だけに到達する', () => {
    const { callbacks } = inspect(
      `import { run } from '../../run'; import { save, invalid } from '../../actions';
        export default function Page() {
          return <><button id="save" onClick={() => run(save)} />
            <button id="invalid" onClick={() => run(invalid)} /></>;
        }`,
      {
        'src/run.ts': `export function run(callback: () => Promise<void>) { return callback(); }`,
      },
    );
    expect(callbacks.diagnostics).toEqual([]);
    expect(
      callbacks.bindings.map(({ branches }) => branches[0]?.resolution),
    ).toEqual([
      { kind: 'resolved', targetIds: [SAVE] },
      { kind: 'resolved', targetIds: [INVALID] },
    ]);
  });

  it('フックが返すハンドラーは呼び出し元とmountごとの供給だけを使う', () => {
    const { surfaces, callbacks } = inspect(
      `import { Search } from '../../Search'; import { Other } from '../../Other';
        import { save, invalid } from '../../actions';
        declare const external: (value: string) => void;
        export default function Page() {
          return <><Search key="first" onChange={save} />
            <Search key="second" onChange={invalid} />
            <Other key="other" />
            <Search key="unknown" onChange={external} /></>;
        }`,
      {
        'src/useSearchCompletion.ts': `
          export const useSearchCompletion = ({ onChange }: { onChange: (value: string) => void }) => {
            const handleChange = (input: { value: string }) => onChange(input.value);
            return { handleChange };
          };`,
        'src/Search.tsx': `import { useSearchCompletion } from './useSearchCompletion';
          export function Search({ onChange }: { onChange: (value: string) => void }) {
            const { handleChange } = useSearchCompletion({ onChange });
            return <button onClick={() => handleChange({ value: 'text' })} />;
          }`,
        'src/Other.tsx': `import { useSearchCompletion } from './useSearchCompletion';
          import { invalid } from './actions';
          export function Other() {
            const { handleChange } = useSearchCompletion({ onChange: invalid });
            return <button onClick={() => handleChange({ value: 'text' })} />;
          }`,
      },
    );
    const targetsByMount = new Map(
      callbacks.bindings.map(({ mountSiteIds, branches }) => {
        const locators = surfaces.sites
          .filter(({ id }) => mountSiteIds.includes(id))
          .flatMap(({ locator }) => locator);
        const key = locators.find((part) =>
          ['key=first', 'key=second', 'key=other', 'key=unknown'].includes(
            part,
          ),
        );
        return [key, branches[0]?.resolution];
      }),
    );
    expect(callbacks.bindings).toHaveLength(4);
    expect(targetsByMount.get('key=first')).toEqual({
      kind: 'resolved',
      targetIds: [SAVE],
    });
    expect(targetsByMount.get('key=second')).toEqual({
      kind: 'resolved',
      targetIds: [INVALID],
    });
    expect(targetsByMount.get('key=other')).toEqual({
      kind: 'resolved',
      targetIds: [INVALID],
    });
    expect(targetsByMount.get('key=unknown')).toEqual({
      kind: 'unresolved',
      targetIds: [],
      diagnostics: expect.any(Array),
    });
    expect(callbacks.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_CALLBACK_UNKNOWN',
    ]);
  });
});

describe('呼び出しごとのframe', () => {
  const setupFrames = () => {
    const { context, index } = setup('const observed = [];', {
      'src/run.ts': `export function run(callback?: () => void) { callback?.(); }`,
      'src/consumer.ts': `import { run } from './run';
        function save() {}
        run(save);
        run();`,
    });
    const fn = index.functions.find(
      ({ id }) => id === 'function:src/run.ts#run',
    )?.node;
    const consumer = context.files.find(
      ({ path }) => path === 'src/consumer.ts',
    )?.sourceFile;
    if (isNil(fn) || !ts.isBlock(fn.body) || isNil(consumer))
      throw new Error('呼び出しframeのfixtureがありません。');
    const statement = fn.body.statements[0];
    if (
      isNil(statement) ||
      !ts.isExpressionStatement(statement) ||
      !ts.isCallExpression(statement.expression)
    )
      throw new Error('コールバックの呼び出しがありません。');
    const [supplied, missing] = consumer.statements.flatMap((item) =>
      ts.isExpressionStatement(item) && ts.isCallExpression(item.expression)
        ? [item.expression]
        : [],
    );
    if (isNil(supplied) || isNil(missing))
      throw new Error('供給元の呼び出しがありません。');
    const mount: Frame = {
      ownerId: 'module:src/consumer.ts',
      mountSiteIds: ['mount'],
    };
    const frames = createCallFrames(context, index);
    const outer = frames.forCall(mount, fn, supplied);
    const inner = frames.forCall(outer, fn, missing);
    expect(outer).not.toBe(mount);
    expect(inner).not.toBe(outer);
    return {
      frames,
      mount,
      outer,
      inner,
      reference: statement.expression.expression,
    };
  };

  it('内側の供給が未解決なら外側の同じ引数の値を流用しない', () => {
    const { frames, mount, outer, inner, reference } = setupFrames();
    const value = frames.readParameter(outer, reference);
    expect(value?.expression.getText()).toBe('save');
    expect(value?.frame).toBe(mount);
    expect(frames.readParameter(inner, reference)).toBeUndefined();
  });

  it('入れ子の呼び出しframeから元のmountのframeまで遡る', () => {
    const { frames, mount, outer, inner } = setupFrames();
    expect(frames.mountFrame(outer)).toBe(mount);
    expect(frames.mountFrame(inner)).toBe(mount);
  });
});

describe('操作callbackの静的追跡', () => {
  it('正規のAction export、import alias、const alias、組み込みbindを同じ実体へ解決する', () => {
    const { candidate, resolve } = setup(`
import { save as saveAlias } from './actions';
import { second } from './second-actions';
const wrapped = saveAlias.bind(null, 'id');
const alias = wrapped;
const fake = { bind: () => saveAlias };
const observed = [alias, second, fake.bind(null), saveAlias.bind({})];`);
    const { bindings } = resolve(
      [0, 1, 2, 3].map((position) => candidate(position)),
    );
    expect(bindings.map(({ branches }) => branches[0]?.resolution)).toEqual([
      { kind: 'resolved', targetIds: [SAVE] },
      { kind: 'resolved', targetIds: ['action:src/second-actions.ts#second'] },
      { kind: 'unresolved', targetIds: [], diagnostics: expect.any(Array) },
      { kind: 'unresolved', targetIds: [], diagnostics: expect.any(Array) },
    ]);
  });

  it('実ハンドラーの早期終了とtransitionを供給元のmount単位で分ける', () => {
    const { context, find, index, candidate, owner, resolve } = setup(`
import { save } from './actions';
import { useOptimistic, useState, useTransition as useReactTransition } from 'react';
function Owner({ onConfirm: confirm }: { onConfirm?: () => Promise<void> }) {
  const [, startTransition] = useReactTransition();
  const [, setMessage] = useState('');
  const [, setOptimistic] = useOptimistic(false);
  const handler = () => {
    if (!confirm) { setMessage('story'); return; }
    setOptimistic(true);
    startTransition(async () => { await confirm(); setMessage('saved'); });
  };
  const mock = async () => {};
  const observed = [handler, save, mock];
  return observed;
}`);
    const prop = find(
      (node): node is ts.BindingElement =>
        ts.isBindingElement(node) &&
        ts.isIdentifier(node.name) &&
        node.name.text === 'confirm',
    );
    const symbol = context.checker.getSymbolAtLocation(prop.name);
    if (!symbol) throw new Error('fixtureのprop symbolがありません。');
    const desktop: Frame = {
      ...owner,
      mountSiteIds: ['surface-site:desktop-mount'],
    };
    const mobile: Frame = {
      ...owner,
      mountSiteIds: ['surface-site:mobile-mount'],
    };
    const omitted: Frame = {
      ...owner,
      mountSiteIds: ['surface-site:omitted-mount'],
    };
    const mock: Frame = { ...owner, mountSiteIds: ['surface-site:mock-mount'] };
    const { bindings, diagnostics } = resolve(
      [
        candidate(0, { frame: desktop }),
        candidate(0, { frame: mobile, siteId: 'surface-site:mobile' }),
        candidate(0, { frame: omitted, entryKind: 'storybook' }),
        candidate(0, { frame: mock, entryKind: 'storybook' }),
      ],
      (frame, reference) => {
        if (context.checker.getSymbolAtLocation(reference) !== symbol)
          return undefined;
        if (frame === omitted) return { kind: 'absent' };
        const bound = candidate(frame === mock ? 2 : 1).value;
        if (bound.kind !== 'bound')
          throw new Error('fixtureの供給値がありません。');
        return { ...bound, source: index.location(bound.expression) };
      },
    );
    expect(diagnostics).toEqual([]);
    expect(bindings.map(({ branches }) => branches[0]?.resolution)).toEqual([
      { kind: 'resolved', targetIds: [SAVE] },
      { kind: 'resolved', targetIds: [SAVE] },
      { kind: 'optional-absent' },
      { kind: 'local' },
    ]);
    expect(new Set(bindings.map(({ id }) => id)).size).toBe(4);
    expect(bindings[0]?.branches[0]?.flow).toContainEqual(
      expect.objectContaining({
        kind: 'invoke-prop',
        to: { kind: 'prop', ownerId: owner.ownerId, name: 'onConfirm' },
      }),
    );
  });

  it('実React transitionを介したnamed Actionだけを特定する', () => {
    const { candidate, resolve } = setup(`
import { useTransition as realTransition } from 'react';
import { save as realAction } from './actions';
import type { save as typeOnly } from './actions';
const local = () => realAction();
const [, transition] = realTransition();
const fake = () => [false, () => {}];
const [, fakeTransition] = fake();
const changed = () => {
  const [, start] = realTransition();
  start = () => {};
  return start(realAction);
};
const transitionAlias = transition;
const observed = [
  () => transition(realAction),
  () => fakeTransition(realAction),
  () => transition(typeOnly),
  () => transition?.(realAction),
  () => transition(local),
  () => transitionAlias(realAction),
  changed,
];
`);
    const { bindings } = resolve(
      [0, 1, 2, 3, 4, 5, 6].map((i) => candidate(i)),
    );
    expect(bindings.map(({ branches }) => branches[0]?.resolution)).toEqual([
      { kind: 'resolved', targetIds: [SAVE] },
      ...Array.from({ length: 6 }, () => ({
        kind: 'unresolved',
        targetIds: [],
        diagnostics: expect.any(Array),
      })),
    ]);
  });

  it('RHFのvalidとinvalidを別枝にし、同名のローカル関数をRHFと扱わない', () => {
    const { candidate, resolve } = setup(`
import { save, invalid } from './actions';
import * as rhf from 'react-hook-form';
const form = rhf.useForm();
const { handleSubmit: bindSubmit } = rhf.useForm();
const aliased = form.handleSubmit(save, invalid);
const useForm = () => ({ handleSubmit: (fn: () => void) => fn });
const fake = useForm();
const observed = [aliased, bindSubmit(save), fake.handleSubmit(save)];`);
    const { bindings } = resolve(
      [0, 1, 2].map((position) => candidate(position, { event: 'submit' })),
    );
    expect(
      bindings.map(({ branches }) =>
        branches.map(({ role, resolution }) => [role, resolution]),
      ),
    ).toEqual([
      [
        ['valid', { kind: 'resolved', targetIds: [SAVE] }],
        ['invalid', { kind: 'resolved', targetIds: [INVALID] }],
      ],
      [['valid', { kind: 'resolved', targetIds: [SAVE] }]],
      [
        [
          'handler',
          { kind: 'unresolved', targetIds: [], diagnostics: expect.any(Array) },
        ],
      ],
    ]);
  });

  it('Nextのliteral遷移と未知の呼出を区別し、同居する既知Actionを保持する', () => {
    const { candidate, resolve } = setup(`
import { save } from './actions';
import { useRouter as useNextRouter } from 'next/navigation';
const router = useNextRouter();
declare const runtimePath: string;
declare function unknown(cb: () => void): void;
const only = () => router.push('/settings');
const mixed = () => { save(); unknown(() => router.push('/settings')); router.replace(runtimePath); };
const observed = [only, mixed, 'https://example.test/', '/settings' as string];`);
    const { bindings } = resolve([
      candidate(0),
      candidate(1),
      candidate(2, { event: 'navigate' }),
      candidate(3, { event: 'navigate' }),
    ]);
    expect(bindings.map(({ branches }) => branches[0]?.resolution)).toEqual([
      { kind: 'resolved', targetIds: [SETTINGS] },
      { kind: 'unresolved', targetIds: [SAVE], diagnostics: expect.any(Array) },
      { kind: 'external-navigation' },
      { kind: 'unresolved', targetIds: [], diagnostics: expect.any(Array) },
    ]);
  });

  it('IDは位置と本文から独立し、digestは整形差を無視して意味の変更を記録する', () => {
    const source = `import { save, invalid } from './actions';
const handler = () => { save(); }; const observed = [handler];`;
    const inspect = (source: string) => {
      const { candidate, resolve } = setup(source);
      return resolve([candidate(0)]).bindings[0];
    };
    const original = inspect(source);
    const formatted = inspect(
      `\n\n${source.replace('save();', '\n  save ( ); \n')}`,
    );
    const changed = inspect(source.replace('save();', 'invalid();'));
    expect(original?.id).toBe(formatted?.id);
    expect(original?.id).toBe(changed?.id);
    expect(original?.bindingDigest).toBe(formatted?.bindingDigest);
    expect(original?.bindingDigest).not.toBe(changed?.bindingDigest);
  });

  it('再帰と未知呼出を診断しても、既知Actionを消さない', () => {
    const { candidate, resolve } = setup(`
import { save } from './actions';
declare function unknown(): void;
function loop() { save(); unknown(); loop(); }
const observed = [loop];`);
    const { bindings, diagnostics } = resolve([candidate(0)]);
    expect(bindings[0]?.branches[0]?.resolution).toMatchObject({
      kind: 'unresolved',
      targetIds: [SAVE],
    });
    expect(diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_CALLBACK_UNKNOWN',
      'SURFACE_CALLBACK_TRUNCATED',
    ]);
  });

  it('型だけのimportや書き換えられたbind・router methodから実体を推測しない', () => {
    const { candidate, resolve } = setup(`
import { save } from './actions';
import type { invalid } from './actions';
import { useRouter } from 'next/navigation';
const alias = save;
alias.bind = () => {};
const router = useRouter();
const other = router;
declare const key: string;
other[key] = () => {};
const navigate = () => router.push('/settings');
const observed = [invalid, save.bind(null), navigate, save];`);
    const { bindings } = resolve(
      [0, 1, 2, 3].map((position) => candidate(position)),
    );
    const unresolved = {
      kind: 'unresolved',
      targetIds: [],
      diagnostics: expect.any(Array),
    };
    expect(bindings.map(({ branches }) => branches[0]?.resolution)).toEqual([
      unresolved,
      unresolved,
      unresolved,
      { kind: 'resolved', targetIds: [SAVE] },
    ]);
  });

  it('再export経由の公開Actionを元の実装と区別する', () => {
    const { candidate, resolve } = setup(
      `import { useSave } from './barrel'; const observed = [useSave];`,
      {
        'src/public-actions.ts': `'use server'; export { save as publicSave } from './actions';`,
        'src/barrel.ts': `export { publicSave as useSave } from './public-actions';`,
      },
    );
    expect(
      resolve([candidate(0)]).bindings[0]?.branches[0]?.resolution,
    ).toEqual({
      kind: 'resolved',
      targetIds: ['action:src/public-actions.ts#publicSave'],
    });
  });

  it('再代入された関数宣言を旧Actionとして認定しない', () => {
    const { candidate, resolve } = setup(
      `import { save } from './actions'; const observed = [save];`,
      {
        'src/actions.ts': `'use server'; export async function save() {}; save = async () => {};`,
      },
    );
    expect(
      resolve([candidate(0)]).bindings[0]?.branches[0]?.resolution,
    ).toMatchObject({
      kind: 'unresolved',
      targetIds: [],
    });
  });

  it('外部呼出へ渡ったreceiverのbind・RHF・router推定を止める', () => {
    const { candidate, resolve } = setup(`
import { save } from './actions';
import { useForm } from 'react-hook-form';
import { useRouter } from 'next/navigation';
declare function mutate(value: unknown): void;
Object.assign(save, { bind: () => () => {} });
const form = useForm(); Object.assign(form, { handleSubmit: () => () => {} });
const router = useRouter(); mutate(router);
const navigate = () => router.push('/settings');
const observed = [save.bind(null), form.handleSubmit(save), navigate];`);
    const result = resolve([
      candidate(0),
      candidate(1, { event: 'submit' }),
      candidate(2),
    ]);
    expect(
      result.bindings.map(({ branches }) => branches[0]?.resolution),
    ).toEqual([
      { kind: 'unresolved', targetIds: [], diagnostics: expect.any(Array) },
      { kind: 'unresolved', targetIds: [], diagnostics: expect.any(Array) },
      { kind: 'unresolved', targetIds: [], diagnostics: expect.any(Array) },
    ]);
  });

  it('定数条件の到達不能枝からActionを収集しない', () => {
    const { candidate, resolve } = setup(`
import { save, invalid } from './actions';
const handler = () => { false && save(); true || save(); false ?? save(); null ?? invalid(); return true ? invalid() : save(); };
const observed = [handler, true ? invalid : save];`);
    expect(
      resolve([candidate(0), candidate(1)]).bindings.map(
        ({ branches }) => branches[0]?.resolution,
      ),
    ).toEqual([
      { kind: 'resolved', targetIds: [INVALID] },
      { kind: 'resolved', targetIds: [INVALID] },
    ]);
  });

  it('省略済みoptional callの引数は評価しない', () => {
    const { context, find, candidate, resolve, owner } = setup(`
import { save } from './actions';
function Owner({ run }: { run?: () => void }) {
  const handler = () => run?.(save());
  const observed = [handler];
  return observed;
}`);
    const prop = find(
      (node): node is ts.Identifier =>
        ts.isIdentifier(node) &&
        node.text === 'run' &&
        ts.isCallExpression(node.parent),
    );
    const symbol = context.checker.getSymbolAtLocation(prop);
    expect(symbol).toBeDefined();
    const result = resolve(
      [candidate(0, { frame: owner })],
      (_frame, reference) =>
        context.checker.getSymbolAtLocation(reference) === symbol
          ? { kind: 'absent' }
          : undefined,
    );
    expect(result.bindings[0]?.branches[0]?.resolution).toEqual({
      kind: 'optional-absent',
    });
  });

  it('optional property receiverの省略時は引数を評価しない', () => {
    const { context, find, candidate, resolve, owner } = setup(`
import { save } from './actions';
function Owner({ run }: { run?: { method: () => void } }) {
  const handler = () => run?.method(save());
  const observed = [handler];
  return observed;
}`);
    const prop = find(
      (node): node is ts.Identifier =>
        ts.isIdentifier(node) &&
        node.text === 'run' &&
        ts.isPropertyAccessExpression(node.parent),
    );
    const symbol = context.checker.getSymbolAtLocation(prop);
    expect(symbol).toBeDefined();
    const result = resolve(
      [candidate(0, { frame: owner })],
      (_frame, reference) =>
        context.checker.getSymbolAtLocation(reference) === symbol
          ? { kind: 'absent' }
          : undefined,
    );
    expect(result.bindings[0]?.branches[0]?.resolution).toEqual({
      kind: 'optional-absent',
    });
  });

  it('class constructorをcallbackとして実行しない', () => {
    const { candidate, resolve } = setup(`
import { save } from './actions';
class Handler { constructor() { save(); } }
const observed = [Handler];`);
    expect(
      resolve([candidate(0)]).bindings[0]?.branches[0]?.resolution,
    ).toMatchObject({
      kind: 'unresolved',
      targetIds: [],
    });
  });

  it('同一entry・同一siteの未解決を別mount同士で合成しない', () => {
    const { candidate, owner, resolve } = setup(`
declare const callback: () => void;
const observed = [callback];`);
    const mountSiteIds = [['surface-site:first'], ['surface-site:second']];
    const { bindings, diagnostics } = resolve(
      mountSiteIds.map((mountSiteIds) =>
        candidate(0, { frame: { ...owner, mountSiteIds } }),
      ),
    );
    expect(bindings.map((binding) => binding.mountSiteIds)).toEqual(
      mountSiteIds,
    );
    expect(diagnostics.map((diagnostic) => diagnostic.mountSiteIds)).toEqual(
      mountSiteIds,
    );
    expect(diagnostics[0]?.anchor).toEqual(diagnostics[1]?.anchor);
  });

  it('未知の関数値を呼ぶ前に評価される既知Actionを保持する', () => {
    const { candidate, resolve } = setup(`
import { save, invalid } from './actions';
declare const unknown: () => void;
const getCallback = () => { save(); return unknown; };
const handler = () => {
  if (false) invalid();
  getCallback()();
};
const observed = [handler];`);
    const { bindings } = resolve([candidate(0)]);
    expect(bindings[0]?.branches[0]?.resolution).toMatchObject({
      kind: 'unresolved',
      targetIds: [SAVE],
    });
  });
});

describe('mountごとのReact Contextの値', () => {
  const inspect = (page: string, extra: Record<string, string> = {}) => {
    const { context, index, resolve } = setup('const observed = [];', {
      'node_modules/react/index.d.ts': `
        export interface Context<T> { Provider: unknown; (props: { value: T }): unknown }
        export function createContext<T>(value: T): Context<T>;
        export function useContext<T>(context: Context<T>): T;
      `,
      'src/context.tsx': `import { createContext, useContext } from 'react';
        import { save } from './actions';
        export const Prompt = createContext(save);
        export const useAuthPrompt = () => useContext(Prompt);
        export function Child() { const open = useAuthPrompt(); return <button onClick={() => open()}/>; }
      `,
      'src/app/settings/page.tsx': page,
      ...extra,
    });
    const routes = extractRoutes(context.files.map(({ path }) => path));
    const { roots } = productSurfaceRoots(context, index, routes.nodes);
    const surfaces = extractSurfaces({ context, index, roots });
    return {
      surfaces,
      callbacks: resolve(surfaces.candidates, surfaces.readProp),
    };
  };
  const imports = `import { Prompt, Child } from '../../context'; import { save, invalid } from '../../actions';`;

  it('別経路と入れ子のProviderをそれぞれ解決する', () => {
    const { surfaces, callbacks } = inspect(`${imports}
      export default function Page() {
        return <>
          <Prompt.Provider value={save} key="first"><Child/></Prompt.Provider>
          <Prompt.Provider value={invalid} key="second"><Child/></Prompt.Provider>
          <Prompt.Provider value={save} key="outer"><Prompt.Provider value={invalid}><Child/></Prompt.Provider></Prompt.Provider>
        </>;
      }
    `);
    expect(surfaces.diagnostics).toEqual([]);
    expect(callbacks.diagnostics).toEqual([]);
    const targetsByMount = new Map(
      callbacks.bindings.map(({ mountSiteIds, branches }) => {
        const locators = surfaces.sites
          .filter(({ id }) => mountSiteIds.includes(id))
          .flatMap(({ locator }) => locator);
        const key = locators.find((part) =>
          ['key=first', 'key=second', 'key=outer'].includes(part),
        );
        return [key, branches[0]?.resolution];
      }),
    );
    expect(callbacks.bindings).toHaveLength(3);
    expect(targetsByMount.get('key=first')).toEqual({
      kind: 'resolved',
      targetIds: [SAVE],
    });
    expect(targetsByMount.get('key=second')).toEqual({
      kind: 'resolved',
      targetIds: [INVALID],
    });
    expect(targetsByMount.get('key=outer')).toEqual({
      kind: 'resolved',
      targetIds: [INVALID],
    });
  });

  it('別entryのlayoutにだけProviderがある場合はpageを既定値に結ばない', () => {
    const { callbacks } = inspect(`${imports} export default () => <Child/>;`, {
      'src/app/settings/layout.tsx': `${imports} export default ({ children }: { children: unknown }) => <Prompt.Provider value={invalid}>{children}</Prompt.Provider>;`,
    });
    expect(
      callbacks.bindings
        .filter(({ entry }) => entry.id === SETTINGS)
        .map(({ branches }) => branches[0]?.resolution),
    ).toEqual([
      { kind: 'unresolved', targetIds: [], diagnostics: expect.any(Array) },
    ]);
    expect(
      callbacks.diagnostics.some(
        ({ code }) => code === 'SURFACE_CALLBACK_UNKNOWN',
      ),
    ).toBe(true);
  });

  it('祖先のProviderのvalueが不明なら既定値に結ばない', () => {
    const { surfaces, callbacks } = inspect(`${imports}
      declare const unknownValue: () => void;
      export default () => <Prompt.Provider value={unknownValue}><Child/></Prompt.Provider>;
    `);
    expect(surfaces.diagnostics).toEqual([]);
    expect(
      callbacks.bindings.map(({ branches }) => branches[0]?.resolution),
    ).toEqual([
      { kind: 'unresolved', targetIds: [], diagnostics: expect.any(Array) },
    ]);
  });

  it('ProviderがProgram内に存在しない場合だけ既定値を使う', () => {
    const { surfaces, callbacks } = inspect(
      `${imports} export default () => <Child/>;`,
    );
    expect(surfaces.diagnostics).toEqual([]);
    expect(callbacks.diagnostics).toEqual([]);
    expect(
      callbacks.bindings.map(({ branches }) => branches[0]?.resolution),
    ).toEqual([{ kind: 'resolved', targetIds: [SAVE] }]);
  });

  it('オブジェクト値のメンバーを分割代入と直接呼出で解決する', () => {
    const { surfaces, callbacks } = inspect(
      `${imports}
      const value = { open: invalid };
      export default () => <Prompt.Provider value={value}><Child/></Prompt.Provider>;
    `,
      {
        'src/context.tsx': `import { createContext, useContext } from 'react';
        import { save } from './actions';
        export const Prompt = createContext({ open: save });
        function usePrompt() { const value = useContext(Prompt); if (!value) throw 'missing'; return value; }
        export function Child() {
          const { open } = usePrompt();
          const direct = useContext(Prompt);
          return <><button id="destructured" onClick={open}/><button id="direct" onClick={() => direct.open()}/></>;
        }
      `,
      },
    );
    expect(surfaces.diagnostics).toEqual([]);
    expect(callbacks.diagnostics).toEqual([]);
    expect(
      callbacks.bindings.map(({ branches }) => branches[0]?.resolution),
    ).toEqual([
      { kind: 'resolved', targetIds: [INVALID] },
      { kind: 'resolved', targetIds: [INVALID] },
    ]);
  });

  it('childrenを受け渡す際も描画先のProviderを引き継ぐ', () => {
    const { surfaces, callbacks } = inspect(`${imports}
      const Wrapper = ({ children }: { children: unknown }) => <Prompt.Provider value={invalid}>{children}</Prompt.Provider>;
      export default () => <Wrapper><Child/></Wrapper>;
    `);
    expect(surfaces.diagnostics).toEqual([]);
    expect(callbacks.diagnostics).toEqual([]);
    expect(
      callbacks.bindings.map(({ branches }) => branches[0]?.resolution),
    ).toEqual([{ kind: 'resolved', targetIds: [INVALID] }]);
  });
});
