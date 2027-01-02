import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { createSourceIndex } from '../sourceIndex';
import { extractRoutes } from './routes';
import { productSurfaceRoots } from './surfaceRoots';
import { extractSurfaces } from './surfaces';

const extract = (page: string, modules: Record<string, string> = {}) => {
  const context = createSourceFixture({
    'node_modules/react/index.d.ts':
      'export declare function createContext<T>(value: T): { Provider: unknown };',
    'src/contexts.ts': `import { createContext } from 'react';
      export const A = createContext(null);
      export const B = createContext(null);`,
    'src/app/page.tsx': page,
    ...modules,
  });
  const index = createSourceIndex(context);
  const routes = extractRoutes(context.files.map(({ path }) => path));
  const { roots } = productSurfaceRoots(context, index, routes.nodes);
  return extractSurfaces({ context, index, roots });
};

describe('React Context.Providerの宣言位置', () => {
  it('同じ構造で並ぶProviderを宣言から区別し、import名を変えても描画位置を保つ', () => {
    const render = (first: string, second: string) =>
      extract(`import { A as ${first}, B as ${second} } from '../contexts';
      export default function Page() {
        return <>
          <${first}.Provider value={null}><button onClick={first}/></${first}.Provider>
          <${second}.Provider value={null}><button onClick={second}/></${second}.Provider>
        </>;
      }`);
    const original = render('First', 'Second');
    const aliases = render('Primary', 'Secondary');

    expect(original.diagnostics).toEqual([]);
    expect(original.candidates).toHaveLength(2);
    expect(original.candidates[0]?.site.id).not.toBe(
      original.candidates[1]?.site.id,
    );
    expect(aliases.diagnostics).toEqual([]);
    expect(aliases.candidates.map(({ site }) => site.id)).toEqual(
      original.candidates.map(({ site }) => site.id),
    );
  });

  it('React 19の<Context value>を<Context.Provider value>と同じtagで読み、別名でも安定する', () => {
    const render = (alias: string) =>
      extract(`import { A as ${alias} } from '../contexts';
      export default function Page() {
        return <>
          <${alias}.Provider value={null}><button id="legacy" onClick={save}/></${alias}.Provider>
          <${alias} value={null}><button id="direct" onClick={save}/></${alias}>
        </>;
      }`);
    const original = render('First');
    const renamed = render('Renamed');
    expect(original.diagnostics).toEqual([]);
    expect(original.candidates).toHaveLength(2);
    for (const { site } of original.candidates) {
      expect(site.locator).toContain(
        'package:react#Context.Provider:module:src/contexts.ts:A:0',
      );
    }
    expect(renamed.candidates.map(({ site }) => site.id)).toEqual(
      original.candidates.map(({ site }) => site.id),
    );
  });

  it('同じ関数の別のブロックにある同名Contextを区別する', () => {
    const result = extract(`import { createContext } from 'react';
      declare const choose: boolean;
      export default function Page() {
        if (choose) {
          const Context = createContext(null);
          return <Context.Provider value={null}><button onClick={first}/></Context.Provider>;
        }
        {
          const Context = createContext(null);
          return <Context.Provider value={null}><button onClick={second}/></Context.Provider>;
        }
      }`);
    expect(result.diagnostics).toEqual([]);
    expect(result.candidates).toHaveLength(2);
    expect(result.candidates[0]?.site.id).not.toBe(
      result.candidates[1]?.site.id,
    );
  });

  it.each([
    'import type { A as TypesOnly } from "../contexts";',
    'import { type A as TypesOnly } from "../contexts";',
    'import { TypeA as TypesOnly } from "../type-barrel";',
  ])('型専用のContextを実importと同じ証拠として使わない: %s', (importType) => {
    const result = extract(
      `import { A as Runtime } from '../contexts';
        ${importType}
        export default function Page() {
          return <>
            <Runtime.Provider value={null}><button id="runtime" onClick={save}/></Runtime.Provider>
            <TypesOnly.Provider value={null}><button id="not-a-value" onClick={save}/></TypesOnly.Provider>
            <TypesOnly value={null}><button id="not-a-value-direct" onClick={save}/></TypesOnly>
          </>;
        }`,
      {
        'src/type-barrel.ts': 'export type { A as TypeA } from "./contexts";',
      },
    );
    expect(result.candidates.map(({ site }) => site.locator.at(-1))).toEqual([
      'id=runtime',
    ]);
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_COMPONENT',
      'SURFACE_UNRESOLVED_COMPONENT',
    ]);
  });
});
