import { isNil } from 'ramda';
import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { buildInventory } from '../inventory';
import { createStaticConstantReader } from './surfaceObjectSpread';

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const arrayLibrary = readFileSync(
  require.resolve('typescript/lib/lib.es5.d.ts'),
  'utf8',
);

const inspect = (source: string, files: Record<string, string> = {}) =>
  buildInventory(
    createSourceFixture({
      'lib.d.ts': arrayLibrary,
      'lib.es2015.core.d.ts': readFileSync(
        require.resolve('typescript/lib/lib.es2015.core.d.ts'),
        'utf8',
      ),
      'lib.es2017.object.d.ts': readFileSync(
        require.resolve('typescript/lib/lib.es2017.object.d.ts'),
        'utf8',
      ),
      'src/app/page.tsx': `
      import { save, reset } from './actions';
      ${source}
    `,
      'src/app/actions.ts':
        "'use server'; export async function save() {} export async function reset() {}",
      'src/app/items.ts': "export const shared = ['save', 'reset'] as const;",
      ...files,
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

describe('データ配列の標準mapによる代表描画', () => {
  const scenarioType =
    'type Scenario = { id: string; slug: string; title: string };';
  const linkFiles = {
    'lib.es2015.collection.d.ts': readFileSync(
      require.resolve('typescript/lib/lib.es2015.collection.d.ts'),
      'utf8',
    ),
    'node_modules/next/link.d.ts':
      'export default function Link(props: { href: string }): unknown;',
    'src/app/scenarios/[id]/page.tsx':
      'export default function ScenarioPage() { return <main/>; }',
  };
  const render = (setup: string, expression: string) =>
    inspect(
      `
      import Link from 'next/link';
      ${scenarioType}
      ${setup}
      export default function Page() {
        return <main>{${expression}}</main>;
      }
      `,
      linkFiles,
    );
  const link =
    '(s: Scenario) => <Link key={s.id} href={`/scenarios/${s.id}`}>{s.title}</Link>';

  it.each([
    'Scenario[]',
    'readonly Scenario[]',
  ])('%sのLinkを1件だけ描画する', (type) => {
    const result = render(
      `declare const scenarios: ${type};`,
      `scenarios.map(${link})`,
    );
    expect(result.diagnostics).toEqual([]);
    expect(result.bindings).toHaveLength(1);
    expect(result.bindings[0]?.branches[0]?.resolution).toEqual({
      kind: 'resolved',
      targetIds: ['page:src/app/scenarios/[id]/page.tsx'],
    });
    expect(
      result.sites.filter(({ tag }) => tag === 'array:map:@item[*]'),
    ).toEqual([
      expect.objectContaining({
        locator: expect.arrayContaining(['key=.id']),
      }),
    ]);
    expect(
      result.sites.filter(({ tag }) => tag === 'package:next/link#default'),
    ).toHaveLength(1);
  });

  it.each([
    [
      'callbackが識別子',
      `declare const scenarios: Scenario[]; const renderRow = ${link};`,
      'scenarios.map(renderRow)',
    ],
    // Mapにも配列と同じmapのシグネチャを渡し、受け手の型だけを変える。
    [
      'Map',
      "declare const scenarios: Map<string, Scenario> & Pick<Scenario[], 'map'>;",
      `scenarios.map(${link})`,
    ],
    [
      '独自のmap',
      'declare const scenarios: { map<T>(callback: (s: Scenario) => T): T[] };',
      `scenarios.map(${link})`,
    ],
  ])('%sでは描画値を未解決のままにする', (_name, setup, expression) => {
    const result = render(setup, expression);
    expect(result.bindings).toEqual([]);
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_RENDER_VALUE',
    ]);
  });

  it('配列と要素の名前の変更でsiteとbindingのIDを変えない', () => {
    const original = render(
      'declare const scenarios: Scenario[];',
      `scenarios.map(${link})`,
    );
    const renamed = render(
      'declare const records: Scenario[];',
      'records.map((row: Scenario) => <Link key={row.id} href={`/scenarios/${row.id}`}>{row.title}</Link>)',
    );
    expect(original.diagnostics).toEqual([]);
    expect(renamed.diagnostics).toEqual([]);
    expect(original.sites.map(({ id }) => id)).toEqual(
      renamed.sites.map(({ id }) => id),
    );
    expect(original.bindings.map(({ id }) => id)).toEqual(
      renamed.bindings.map(({ id }) => id),
    );
  });

  it('同じ親の下のmapをkeyのプロパティの道筋で区別する', () => {
    const result = inspect(`
      declare const items: { id: string; slug: string }[];
      export default function Page() {
        return <main>
          {items.map((row) => <button key={row.id} onClick={save}/>)}
          {items.map((row) => <button key={row.slug} onClick={reset}/>)}
        </main>;
      }
    `);
    expect(result.diagnostics).toEqual([]);
    expect(result.bindings).toHaveLength(2);
    expect(
      result.sites
        .filter(({ tag }) => tag === 'array:map:@item[*]')
        .map(({ locator }) => locator.at(-1)),
    ).toEqual(expect.arrayContaining(['key=.id', 'key=.slug']));
  });

  it('mountごとに関数式の本文を1件描画する', () => {
    const result = inspect(`
      declare function load(): readonly { id: string }[];
      const Rows = ({ action }: { action: () => void }) => (
        <main>{load().map(function (row) { return <button key={row.id} onClick={action}/>; })}</main>
      );
      export default function Page() {
        return <><Rows key="save" action={save}/><Rows key="reset" action={reset}/></>;
      }
    `);
    expect(result.diagnostics).toEqual([]);
    expect(result.bindings).toHaveLength(2);
    expect(
      result.bindings.map(({ branches }) => branches[0]?.resolution),
    ).toEqual(
      expect.arrayContaining([
        { kind: 'resolved', targetIds: ['action:src/app/actions.ts#save'] },
        { kind: 'resolved', targetIds: ['action:src/app/actions.ts#reset'] },
      ]),
    );
  });

  it('propsのデータ配列もそのmountで1件描画する', () => {
    const result = inspect(`
      const Rows = ({ items }: { items: readonly { id: string }[] }) => (
        <main>{items.map((row) => <button key={row.id} onClick={save}/>)}</main>
      );
      declare const data: readonly { id: string }[];
      export default function Page() { return <Rows items={data}/>; }
    `);
    expect(result.diagnostics).toEqual([]);
    expect(result.bindings).toHaveLength(1);
    expect(result.sites.map(({ tag }) => tag)).toContain('array:map:@item[*]');
  });

  it('keyの書き方が違っても、keyの道筋が同じmapは同じ組で区別する', () => {
    const result = inspect(`
      declare const first: { id: string }[];
      declare const second: { id: string }[];
      export default function Page() {
        return <main>
          {first.map((row) => <button key={row.id} onClick={save}/>)}
          {second.map((item) => <button key={item.id} onClick={reset}/>)}
        </main>;
      }
    `);
    expect(result.bindings).toHaveLength(2);
    expect(result.diagnostics.map(({ code }) => code)).not.toContain(
      'SURFACE_SITE_AMBIGUOUS',
    );
  });

  it('同じ親とkeyの道筋で衝突するmapは、順番で区別する', () => {
    const result = inspect(`
      declare const first: { id: string }[];
      declare const second: { id: string }[];
      export default function Page() {
        return <main>
          {first.map((row) => <button key={row.id} onClick={save}/>)}
          {second.map((row) => <button key={row.id} onClick={reset}/>)}
        </main>;
      }
    `);
    expect(result.bindings).toHaveLength(2);
    expect(result.diagnostics.map(({ code }) => code)).not.toContain(
      'SURFACE_SITE_AMBIGUOUS',
    );
  });

  it('動的な値を含む配列では要素のhrefを固定値として供給しない', () => {
    const result = render(
      `declare function readTitle(): string;
      const rows = [
        { id: 'a', href: '/scenarios/a', title: readTitle() },
        { id: 'b', href: '/scenarios/b', title: readTitle() },
      ];`,
      'rows.map((row) => <Link key={row.id} href={row.href}>{row.title}</Link>)',
    );
    expect(result.bindings).toHaveLength(1);
    expect(result.bindings[0]?.branches[0]?.resolution).toMatchObject({
      kind: 'unresolved',
    });
    expect(result.diagnostics.map(({ code }) => code)).not.toContain(
      'SURFACE_UNRESOLVED_RENDER_VALUE',
    );
  });

  it('固定配列の隣にデータ配列を足しても既存のsiteとbindingのIDを保つ', () => {
    const withData = (extra: string) =>
      inspect(`
        const fixed = ['a', 'b'] as const;
        declare const data: { id: string }[];
        export default function Page() {
          return <main>
            {fixed.map((id) => <button key={id} onClick={save}/>)}
            ${extra}
          </main>;
        }
      `);
    const original = withData('');
    const added = withData(
      '{data.map((row) => <button key={row.id} onClick={reset}/>)}',
    );
    expect(original.diagnostics).toEqual([]);
    expect(added.diagnostics).toEqual([]);
    expect(original.bindings).toHaveLength(2);
    expect(added.bindings).toHaveLength(3);
    expect(added.sites.map(({ id }) => id)).toEqual(
      expect.arrayContaining(original.sites.map(({ id }) => id)),
    );
    expect(added.bindings.map(({ id }) => id)).toEqual(
      expect.arrayContaining(original.bindings.map(({ id }) => id)),
    );
  });
});

describe('importした固定データの描画', () => {
  it('objectの行をkeyと供給元のhrefで描画し、定数名と別名の変更でもIDを保つ', () => {
    const render = (name: string, alias: string) =>
      inspect(
        `
        import { ${name} as ${alias} } from './items';
        const FeatureCard = ({ feature: { href, title } }: {
          feature: (typeof ${alias})[number]
        }) =>
          <a href={href}>{title}</a>;
        export default function Page() {
          return <main>{${alias}.map((feature) => (
            <li key={feature.href}><FeatureCard feature={feature}/></li>
          ))}</main>;
        }
        `,
        {
          'src/app/items.ts': `export const ${name} = [
            { href: '/about', title: '説明' },
            { href: '/help', title: 'ヘルプ' },
          ] as const;`,
          'src/app/about/page.tsx':
            'export default function About() { return <main/>; }',
          'src/app/help/page.tsx':
            'export default function Help() { return <main/>; }',
        },
      );
    const result = render('ABOUT_FEATURES', 'features');
    const renamed = render('CARDS', 'renamed');
    expect(result.diagnostics).toEqual([]);
    expect(renamed.diagnostics).toEqual([]);
    expect(
      result.bindings.map(({ branches }) => branches[0]?.resolution),
    ).toEqual(
      expect.arrayContaining([
        { kind: 'resolved', targetIds: ['page:src/app/about/page.tsx'] },
        { kind: 'resolved', targetIds: ['page:src/app/help/page.tsx'] },
      ]),
    );
    expect(result.bindings).toHaveLength(2);
    expect(result.sites.map(({ id }) => id)).toEqual(
      renamed.sites.map(({ id }) => id),
    );
    expect(result.bindings.map(({ id }) => id)).toEqual(
      renamed.bindings.map(({ id }) => id),
    );
    expect(result.sites.map(({ tag }) => tag)).toContain(
      'array:map:@import:src/app/items.ts',
    );
  });

  it('Object.valuesの行を読み、定数名と別名が変わってもIDを保つ', () => {
    const render = (name: string, alias: string) =>
      inspect(
        `
        import { ${name} as ${alias} } from './items';
        export default function Page() {
          return <main>{Object.values(${alias}).map(({ id }) =>
            <button key={id} onClick={save}/>)}</main>;
        }
        `,
        {
          'src/app/items.ts': `export const ${name} = {
          basic: { id: 'basic' }, detail: { id: 'detail' },
        };`,
          'src/app/sidebar.ts': `
            import { ${name} as sections } from './items';
            const { id } = sections.basic;
            const values = Object.values(sections);
            values[0]?.id;
          `,
        },
      );
    const result = render('creationSections', 'sections');
    const renamed = render('renamedSections', 'renamed');
    expect(result.diagnostics).toEqual([]);
    expect(renamed.diagnostics).toEqual([]);
    expect(result.bindings).toHaveLength(2);
    expect(
      result.bindings.map(({ branches }) => branches[0]?.resolution),
    ).toEqual([
      { kind: 'resolved', targetIds: ['action:src/app/actions.ts#save'] },
      { kind: 'resolved', targetIds: ['action:src/app/actions.ts#save'] },
    ]);
    expect(result.sites.map(({ id }) => id)).toEqual(
      renamed.sites.map(({ id }) => id),
    );
    expect(result.bindings.map(({ id }) => id)).toEqual(
      renamed.bindings.map(({ id }) => id),
    );
    expect(result.sites.map(({ tag }) => tag)).toContain(
      'array:values:@import:src/app/items.ts',
    );
  });

  const mutableArray = "export const shared = ['save', 'reset'];";
  const renderImported = (declaration: string, other = '') =>
    inspect(
      `
      import { shared as ITEMS } from './items';
      export default function Page() {
        return <main>{ITEMS.map((name) =>
          <button key={name} onClick={save}/>)}</main>;
      }
      `,
      {
        'src/app/items.ts': declaration,
        'src/app/consumer.ts': `import { shared as values } from './items'; ${other}`,
      },
    );

  it.each([
    '',
    "values.filter((name) => name === 'save');",
    'values[0];',
  ])('全参照が読み取りである可変型のconstを描画する %s', (other) => {
    const result = renderImported(mutableArray, other);
    expect(result.diagnostics).toEqual([]);
    expect(result.bindings).toHaveLength(2);
  });

  it.each([
    ['readonly string[]', true],
    ['string[]', false],
  ])('同じconstを引数型 %s に渡した場合を検証する', (parameterType, expected) => {
    const result = renderImported(
      mutableArray,
      `declare function consume(items: ${parameterType}): void; consume(values);`,
    );
    expect(result.bindings).toHaveLength(expected ? 2 : 0);
    expect(result.diagnostics.map(({ code }) => code)).toEqual(
      expected ? [] : ['SURFACE_UNRESOLVED_RENDER_VALUE'],
    );
  });

  it.each([
    ['values;', true],
    ['values[0];', true],
    [
      'declare function read(items: readonly string[]): void; read(values);',
      true,
    ],
    ['declare function read(items: unknown): void; read(values);', false],
    ["(values as string[]).push('x');", false],
    ['values as string[];', false],
    ['values satisfies readonly string[];', false],
    ['(values);', false],
    ['values!;', false],
  ])('readonly型のscalar配列も参照 %s の読み取りを検証する', (use, expected) => {
    const result = renderImported(
      "export const shared: readonly string[] = ['save', 'reset'];",
      use,
    );
    expect(result.bindings).toHaveLength(expected ? 2 : 0);
    expect(result.diagnostics.map(({ code }) => code)).toEqual(
      expected ? [] : ['SURFACE_UNRESOLVED_RENDER_VALUE'],
    );
  });

  it('export文で公開された配列をimport元の実ファイルで区別する', () => {
    const result = inspect(
      `
      import { shared as ITEMS } from './items';
      import { shared as OTHER } from './other';
      export default function Page() {
        return <main>
          {ITEMS.map((name) => <button key={name} onClick={save}/>)}
          {OTHER.map((name) => <button key={name} onClick={reset}/>)}
        </main>;
      }
      `,
      {
        'src/app/items.ts':
          "const first = ['same']; export { first as shared };",
        'src/app/other.ts': "export const shared = ['same'];",
      },
    );
    expect(result.diagnostics).toEqual([]);
    expect(result.bindings).toHaveLength(2);
    expect(result.sites.map(({ tag }) => tag)).toEqual(
      expect.arrayContaining([
        'array:map:@import:src/app/items.ts',
        'array:map:@import:src/app/other.ts',
      ]),
    );
  });

  it('同じimport元とkeyで衝突する描画は、順番で区別する', () => {
    const result = inspect(
      `
      import { first, second } from './items';
      export default function Page() {
        return <main>
          {first.map((name) => <button key={name} onClick={save}/>)}
          {second.map((name) => <button key={name} onClick={reset}/>)}
        </main>;
      }
      `,
      {
        'src/app/items.ts':
          "export const first = ['same']; export const second = ['same'];",
      },
    );
    expect(result.bindings).toHaveLength(2);
    expect(result.diagnostics.map(({ code }) => code)).not.toContain(
      'SURFACE_SITE_AMBIGUOUS',
    );
  });

  it.each([
    "values.push('other');",
    'values.sort();',
    'values.reverse();',
    'values.splice(0, 1);',
    "values[0] = 'other';",
  ])('別ファイルで配列が変更され得る場合は未解決にする %s', (other) => {
    const result = renderImported(mutableArray, other);
    expect(result.bindings).toEqual([]);
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_RENDER_VALUE',
    ]);
  });

  it('読み取りだけでも固定配列がletで宣言されていれば未解決にする', () => {
    const result = renderImported("export let shared = ['save', 'reset'];");
    expect(result.bindings).toEqual([]);
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_RENDER_VALUE',
    ]);
  });

  it('実行時の値を含む配列は代表の1件で描画する', () => {
    const result = renderImported(
      "declare function value(): string; export const shared = ['save', value()];",
    );
    expect(result.diagnostics).toEqual([]);
    expect(result.bindings).toHaveLength(1);
    expect(result.sites.map(({ tag }) => tag)).toContain('array:map:@item[*]');
  });

  it.each([
    ['標準Object.values', '', true],
    [
      '要素アクセスで差し替えたObject.values',
      "Object['values'] = () => [];",
      false,
    ],
    [
      '同じ型の別のObject',
      'declare const fake: ObjectConstructor; const Object = fake;',
      false,
    ],
  ])('%sのmapを検証する', (_name, setup, expected) => {
    const result = inspect(
      `
      import { sections } from './items';
      ${setup}
      export default function Page() {
        return <main>{Object.values(sections).map(({ id }) =>
          <button key={id} onClick={save}/>)}</main>;
      }
      `,
      {
        'src/app/items.ts':
          "export const sections = { basic: { id: 'basic' } } as const;",
      },
    );
    expect(result.bindings).toHaveLength(expected ? 1 : 0);
    expect(result.diagnostics.map(({ code }) => code)).toEqual(
      expected ? [] : ['SURFACE_UNRESOLVED_RENDER_VALUE'],
    );
  });

  it.each([
    ['静的な行', "'説明'", '', true],
    ['動的な値', 'readLabel()', '', true],
    [
      '別のmapで行を変更',
      "'説明'",
      "rows.map((row) => row.label = '変更');",
      false,
    ],
  ])('%sのobject配列を検証する', (_name, label, use, expected) => {
    const result = inspect(
      `
      import { rows } from './items';
      export default function Page() {
        return <main>{rows.map((row) =>
          <button key={row.id} onClick={save}>{row.label}</button>)}</main>;
      }
      `,
      {
        'src/app/items.ts': `declare function readLabel(): string;
          export const rows = [{ id: 'first', label: ${label} }];`,
        'src/app/consumer.ts': `import { rows } from './items'; ${use}`,
      },
    );
    expect(result.bindings).toHaveLength(expected ? 1 : 0);
    expect(result.diagnostics.map(({ code }) => code)).toEqual(
      expected ? [] : ['SURFACE_UNRESOLVED_RENDER_VALUE'],
    );
  });

  const renderRows = (declaration: string, use: string) =>
    inspect(
      `
      import { rows } from './items';
      export default function Page() {
        return <main>{rows.map((row) =>
          <button key={row.id} onClick={save}>{row.label}</button>)}</main>;
      }
      `,
      {
        'src/app/items.ts': declaration,
        'src/app/consumer.tsx': `import { rows } from './items'; ${use}`,
      },
    );

  it.each([
    [
      "const hit = rows.find((row) => row.id === 'first'); if (hit) hit.label;",
      true,
    ],
    [
      "const hit = rows.find((row) => row.id === 'first'); if (hit) hit.label = '変更';",
      false,
    ],
    ["rows.filter((row) => row.id === 'first')[0].label;", true],
    ["rows.filter((row) => row.id === 'first')[0].label = '変更';", false],
    ['rows.slice().forEach((row) => row.label);', true],
    ["rows.slice().forEach((row) => { row.label = '変更'; });", false],
    ['rows.reduce((a, b) => b).label;', true],
    ["rows.reduce((a, b) => b).label = 'x';", false],
    ['rows.reduceRight((a, b) => b).label;', true],
    ["rows.reduceRight((a, b) => b).label = 'x';", false],
  ])('参照を返す配列メソッドの結果 %s を検証する', (use, expected) => {
    const result = renderRows(
      "export const rows = [{ id: 'first', label: '説明' }];",
      use,
    );
    expect(result.bindings).toHaveLength(expected ? 1 : 0);
    expect(result.diagnostics.map(({ code }) => code)).toEqual(
      expected ? [] : ['SURFACE_UNRESOLVED_RENDER_VALUE'],
    );
  });

  it.each([
    ['div', true],
    ['Card', false],
  ])('行のspreadを渡すJSX要素 %s を検証する', (tag, expected) => {
    const result = renderRows(
      "export const rows = [{ id: 'first', label: '説明' }];",
      `
      const Card = ({ label }: { label: string }) => <div>{label}</div>;
      rows.map((row) => <${tag} {...row}/>);
      `,
    );
    expect(result.bindings).toHaveLength(expected ? 1 : 0);
    expect(result.diagnostics.map(({ code }) => code)).toEqual(
      expected ? [] : ['SURFACE_UNRESOLVED_RENDER_VALUE'],
    );
  });

  it.each([
    ['values[0].id;', true],
    ["values[0].id = '変更';", false],
    ['values.forEach((row) => row.id);', true],
    ["values.forEach((row) => { row.id = '変更'; });", false],
  ])('Object.valuesを保存したconstの利用 %s を検証する', (use, expected) => {
    const result = inspect(
      `
      import { sections } from './items';
      export default function Page() {
        return <main>{Object.values(sections).map(({ id }) =>
          <button key={id} onClick={save}/>)}</main>;
      }
      `,
      {
        'src/app/items.ts':
          "export const sections = { basic: { id: 'basic' } };",
        'src/app/consumer.ts': `
          import { sections } from './items';
          const values = Object.values(sections);
          ${use}
        `,
      },
    );
    expect(result.bindings).toHaveLength(expected ? 1 : 0);
    expect(result.diagnostics.map(({ code }) => code)).toEqual(
      expected ? [] : ['SURFACE_UNRESOLVED_RENDER_VALUE'],
    );
  });

  it.each([
    ['rows[0].label;', true],
    ["rows[0].label = '変更';", false],
    ['rows.map((row) => row.label);', true],
    ["rows.map((row) => row.label = '変更');", false],
  ])('readonly配列の行の利用 %s を検証する', (use, expected) => {
    const result = renderRows(
      "export const rows: readonly { id: string; label: string }[] = [{ id: 'first', label: '説明' }];",
      use,
    );
    expect(result.bindings).toHaveLength(expected ? 1 : 0);
    expect(result.diagnostics.map(({ code }) => code)).toEqual(
      expected ? [] : ['SURFACE_UNRESOLVED_RENDER_VALUE'],
    );
  });

  it('配列とobjectの参照検査を別々にキャッシュする', () => {
    const context = createSourceFixture({
      'lib.d.ts': arrayLibrary,
      'src/items.ts': "export const rows = ['first']; rows.map((row) => row);",
    });
    const source = context.files[0]?.sourceFile;
    if (isNil(source)) throw new Error('fixtureのsourceがありません。');
    const module = context.checker.getSymbolAtLocation(source);
    if (isNil(module)) throw new Error('fixtureのmoduleがありません。');
    const symbol = context.checker.getExportsOfModule(module)[0];
    if (isNil(symbol)) throw new Error('fixtureのexportがありません。');
    const reader = createStaticConstantReader(context);
    expect(reader.onlyReadUses(symbol, true)).toBe(true);
    expect(reader.onlyReadUses(symbol, false)).toBe(false);
    const reversed = createStaticConstantReader(context);
    expect(reversed.onlyReadUses(symbol, false)).toBe(false);
    expect(reversed.onlyReadUses(symbol, true)).toBe(true);
  });

  it('関数の中のobject配列リテラルとプロパティkeyを描画する', () => {
    const result = inspect(`
      export default function Page() {
        const rows = [{ id: 'first', label: '先頭' }, { id: 'last', label: '末尾' }];
        return <main>{rows.map((row) =>
          <button key={row.id} onClick={save}>{row.label}</button>)}</main>;
      }
    `);
    expect(result.diagnostics).toEqual([]);
    expect(result.bindings).toHaveLength(2);
    expect(result.sites.map(({ tag }) => tag)).toContain('array:map:rows');
  });

  it('その場のobject配列のプロパティkeyも従来の配列site名を使う', () => {
    const result = inspect(`
      export default function Page() {
        return <main>{[{ id: 'first' }].map((row) =>
          <button key={row.id} onClick={save}/>)}</main>;
      }
    `);
    expect(result.diagnostics).toEqual([]);
    expect(result.bindings).toHaveLength(1);
    expect(result.sites.map(({ tag }) => tag)).toContain('array:map:[]');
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

describe('データのmapの要素から渡すイベント', () => {
  const group = `
    type Item = { value: string; onPick?: () => void };
    const Group = ({ items }: { items: readonly Item[] }) => (
      <ul>{items.map((item) => <button key={item.value} onClick={item.onPick} />)}</ul>
    );
  `;
  const mounts = (result: ReturnType<typeof inspect>) => {
    const sites = new Map(result.sites.map((site) => [site.id, site]));
    return result.bindings
      .map((binding) =>
        sites.get(binding.mountSiteIds[0] ?? '')?.locator.at(-1),
      )
      .sort();
  };

  it('渡した配列の要素の型がキーを持たなければ、イベントを数えない', () => {
    const result = inspect(`${group}
      const BASE = { value: 'base' } as const;
      const OPTIONS = [{ ...BASE }, { value: 'b' }] as const;
      declare const counts: Record<string, number> | undefined;
      declare const values: readonly string[];
      export default function Page() {
        const mapped = values.map((value) => ({
          value,
          ...(counts === undefined ? {} : { count: counts[value] }),
        }));
        return <>
          <Group id="literal" items={OPTIONS} />
          <Group id="mapped" items={mapped} />
          <Group id="inline" items={values.map((value) => counts === undefined ? { value } : { value, count: 1 })} />
        </>;
      }
    `);
    expect(mounts(result)).toEqual([]);
  });

  it('キーを持つ要素の型や、型にキーがある配列なら数える', () => {
    const result = inspect(`${group}
      declare const data: readonly Item[];
      declare const extra: Item;
      declare const indexed: readonly { value: string; [key: string]: string | (() => void) }[];
      declare const blank: readonly {}[];
      export default function Page() {
        return <>
          <Group id="some" items={[{ value: 'a' }, { value: 'b', onPick: save }]} />
          <Group id="data" items={data} />
          <Group id="spread" items={[{ ...extra }]} />
          <Group id="indexed" items={indexed as unknown as readonly Item[]} />
          <Group id="blank" items={blank as unknown as readonly Item[]} />
        </>;
      }
    `);
    expect(mounts(result)).toEqual([
      'id=blank',
      'id=data',
      'id=indexed',
      'id=some',
      'id=spread',
    ]);
  });
});
