import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { buildInventory } from '../inventory';

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const arrayLibrary = readFileSync(
  require.resolve('typescript/lib/lib.es5.d.ts'),
  'utf8',
);

const inspect = (source: string) =>
  buildInventory(
    createSourceFixture({
      'lib.d.ts': arrayLibrary,
      'lib.es2015.core.d.ts': readFileSync(
        require.resolve('typescript/lib/lib.es2015.core.d.ts'),
        'utf8',
      ),
      'src/app/page.tsx': `
      import { save, reset } from './actions';
      ${source}
    `,
      'src/app/actions.ts':
        "'use server'; export async function save() {} export async function reset() {}",
      'src/app/items.ts': "export const shared = ['save', 'reset'] as const;",
    }),
  ).surfaceAnalysis;

describe('固定配列の標準mapによるJSX', () => {
  it.each([
    ['オブジェクト', "[{ id: 'a' }, { id: 'b' }]", '{ id }'],
    ['スカラー', "['a', 'b']", 'id'],
    ['型アサーション付き', "(['a', 'b'] as const)", 'id'],
  ])('その場の%s配列からkeyごとの描画箇所を作る', (_name, source, param) => {
    const result = inspect(`
      const Item = () => <button onClick={save} />;
      export default function Page() {
        return <main>{${source}.map((${param}) => <Item key={id} />)}</main>;
      }
    `);
    expect(result.diagnostics).toEqual([]);
    expect(result.bindings).toHaveLength(2);
    const sites = new Map(result.sites.map((site) => [site.id, site]));
    expect(
      result.bindings.map(({ mountSiteIds: [id] }) => {
        const site = sites.get(id ?? '');
        return [site?.tag, site?.locator.at(-1)];
      }),
    ).toEqual(
      expect.arrayContaining([
        ['array:map:[]', 'key=a'],
        ['array:map:[]', 'key=b'],
      ]),
    );
  });

  it('その場の配列と並べても変数の配列のsite IDは安定する', () => {
    const sitesFor = (extra: string) =>
      inspect(`
        const ITEMS = ['a', 'b'] as const;
        const Item = () => <button onClick={save} />;
        export default function Page() {
          return <main>{ITEMS.map((id) => <Item key={id} />)}${extra}</main>;
        }
      `).sites.filter(({ tag }) => tag === 'array:map:ITEMS');
    const ids = sitesFor('').map(({ id }) => id);
    expect(ids).toHaveLength(2);
    const withLiteral = sitesFor("{['a', 'b'].map((id) => <Item key={id} />)}");
    expect(withLiteral.map(({ id }) => id)).toEqual(ids);
  });

  it.each([
    [
      'オブジェクト要素へのプロパティアクセス',
      "[{ id: 'a' }]",
      '(item) => <Item key={item.id} />',
    ],
    ['配列要素のspread', "['a', ...['b']]", '(id) => <Item key={id} />'],
    [
      'オブジェクト要素のspread',
      "[{ id: 'a', ...{ label: 'A' } }]",
      '({ id }) => <Item key={id} />',
    ],
    ['重複key', "['a', 'a']", '(id) => <Item key={id} />'],
    [
      '17件の配列',
      JSON.stringify(Array.from({ length: 17 }, (_, index) => String(index))),
      '(id) => <Item key={id} />',
    ],
    ['ブロック本文', "['a']", '(id) => { return <Item key={id} />; }'],
    ['引数から受け取った配列', 'items', '(id) => <Item key={id} />'],
    ['関数から取得した配列', 'getItems()', '(id) => <Item key={id} />'],
  ])('%sのmapを未解決の描画として報告する', (_name, source, callback) => {
    const result = inspect(`
      const Item = () => <button onClick={save} />;
      declare function getItems(): string[];
      export default function Page(items: string[]) {
        return <main>{${source}.map(${callback})}</main>;
      }
    `);
    expect(result.bindings).toEqual([]);
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_RENDER_VALUE',
    ]);
  });

  it.each([
    ['primitive', "const ITEMS = ['save', 'reset'] as const;", 'name', 'name'],
    [
      'object',
      "const ITEMS = [{key: 'save', label: '保存'}, {key: 'reset', label: '復帰'}] as const;",
      '{key: name, label}',
      'label',
    ],
  ])('%sの各keyと固有の作用先を結び付ける', (_kind, setup, parameter, label) => {
    const result = inspect(`
      ${setup}
      export default function Page() {
        return <main>{ITEMS.map((${parameter}) => (
          <button key={name} onClick={() => {
            if (name === 'save') return save();
            return reset();
          }}>${label === 'label' ? '{label}' : '{name}'}</button>
        ))}</main>;
      }
    `);
    expect(result.diagnostics).toEqual([]);
    const sites = new Map(result.sites.map((site) => [site.id, site]));
    const effects = result.bindings.map((binding) => {
      const mount = sites.get(binding.mountSiteIds[0] ?? '');
      return [mount?.locator.at(-1), binding.branches[0]?.resolution];
    });
    expect(effects).toEqual(
      expect.arrayContaining([
        [
          'key=save',
          { kind: 'resolved', targetIds: ['action:src/app/actions.ts#save'] },
        ],
        [
          'key=reset',
          { kind: 'resolved', targetIds: ['action:src/app/actions.ts#reset'] },
        ],
      ]),
    );
    expect(effects).toHaveLength(2);
  });

  it('同じkeyを持つ別々の配列の操作を取り違えない', () => {
    const result = inspect(`
      type Details = Array<string>;
      const buttons = ['go'] as const;
      const extra = ['go'] as const;
      export default function Page() {
        return <main>
          {buttons.map((name) => <button key={name} onClick={save}/>)}
          {extra.map((name) => <button key={name} onClick={reset}/>)}
        </main>;
      }
    `);
    expect(result.diagnostics).toEqual([]);
    expect(
      result.bindings.map(({ branches }) => branches[0]?.resolution),
    ).toEqual(
      expect.arrayContaining([
        { kind: 'resolved', targetIds: ['action:src/app/actions.ts#save'] },
        { kind: 'resolved', targetIds: ['action:src/app/actions.ts#reset'] },
      ]),
    );
  });

  it('同じスカラー配列を異なる描画箇所で使える', () => {
    const result = inspect(`
      const keys = ['go'] as const;
      export default function Page() {
        return <main>
          <aside>{keys.map((name) => <button key={name} onClick={save}/>)}</aside>
          <section>{keys.map((name) => <button key={name} onClick={reset}/>)}</section>
        </main>;
      }
    `);
    expect(result.diagnostics).toEqual([]);
    expect(
      result.bindings.flatMap(({ branches }) =>
        branches.flatMap(({ resolution }) =>
          'targetIds' in resolution ? resolution.targetIds : [],
        ),
      ),
    ).toEqual(
      expect.arrayContaining([
        'action:src/app/actions.ts#save',
        'action:src/app/actions.ts#reset',
      ]),
    );
  });

  it.each([
    ['型だけの配列', 'declare const ITEMS: string[];', 'ITEMS.map(render)'],
    [
      '組み込みのmapへの代入',
      "const ITEMS = ['save']; Array.prototype.map = unknown;",
      'ITEMS.map((name) => <button key={name} onClick={save}/>)',
    ],
    [
      '同名メソッド',
      'const ITEMS = { map: (callback) => callback("key") };',
      'ITEMS.map((name) => <button key={name} onClick={save}/>)',
    ],
    [
      '輸出済みの配列',
      "export const ITEMS = ['save', 'reset'];",
      'ITEMS.map((name) => <button key={name} onClick={save}/>)',
    ],
    [
      'importした配列',
      "import { shared as ITEMS } from './items';",
      'ITEMS.map((name) => <button key={name} onClick={save}/>)',
    ],
    [
      '配列の書き換え',
      "const ITEMS = ['save']; ITEMS[0] = 'reset';",
      'ITEMS.map((name) => <button key={name} onClick={save}/>)',
    ],
    [
      '逃げる配列',
      "const ITEMS = ['save']; declare function use(a: object): void; use({ITEMS});",
      'ITEMS.map((name) => <button key={name} onClick={save}/>)',
    ],
    [
      '別のmapからの配列露出',
      "const ITEMS = ['save']; ITEMS.map((_value, _index, array) => array.reverse());",
      'ITEMS.map((name) => <button key={name} onClick={save}/>)',
    ],
    [
      '項目の書き換え',
      "const ITEMS = ['save'];",
      'ITEMS.map((name) => <button key={name} onClick={() => name = "reset"}/>)',
    ],
    [
      '重複key',
      "const ITEMS = ['same', 'same'];",
      'ITEMS.map((name) => <button key={name} onClick={save}/>)',
    ],
    [
      '数値と文字列の重複key',
      "const ITEMS = [1, '1'];",
      'ITEMS.map((name) => <button key={name} onClick={save}/>)',
    ],
    [
      'spreadと穴',
      "const more = ['reset']; const ITEMS = ['save', , ...more];",
      'ITEMS.map((name) => <button key={name} onClick={save}/>)',
    ],
    [
      'optional call',
      "const ITEMS = ['save'];",
      'ITEMS.map?.((name) => <button key={name} onClick={save}/>)',
    ],
    [
      '未知のJSX属性',
      "const ITEMS = ['save']; declare const value: object;",
      'ITEMS.map((name) => <button key={name} {...value} onClick={save}/>)',
    ],
  ])('%sを解決済みの描画とみなさない', (_name, setup, jsx) => {
    const result = inspect(`
      const render = (name: string) => <button key={name} onClick={save} />;
      ${setup}
      export default function Page() { return <main>{${jsx}}</main>; }
    `);
    expect(result.bindings).toEqual([]);
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_RENDER_VALUE',
    ]);
  });
});

describe('固定長の装飾divを描画する標準Array.from', () => {
  it('供給済みの長さと、操作のない空divを確認する', () => {
    const result = inspect(`
      const Rows = ({ length }) => (
        <div>{Array.from({length}).map((_, index) => (
          <div key={index} className="row" />
        ))}</div>
      );
      export default function Page() { return <Rows length={2} />; }
    `);
    expect(result.diagnostics).toEqual([]);
    expect(result.bindings).toEqual([]);
  });

  it.each([
    ['不明な長さ', 'declared', '', 'className="row"'],
    ['操作付き', '2', '', 'onClick={save}'],
    ['属性が未知', '2', '', '{...maybe}'],
    [
      '同名の偽物',
      '2',
      'const Array: ArrayConstructor = mocked;',
      'className="row"',
    ],
    ['fromの書き換え', '2', 'Array.from = mocked;', 'className="row"'],
  ])('%sは描画診断を保持する', (_name, count, setup, attrs) => {
    const result = inspect(`
      declare const declared: number;
      declare const maybe: object;
      declare const mocked: ArrayConstructor;
      ${setup}
      export default function Page() {
        return <main>{Array.from({length: ${count}}).map((_, index) => (
          <div key={index} ${attrs} />
        ))}</main>;
      }
    `);
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_RENDER_VALUE',
    ]);
  });
});
