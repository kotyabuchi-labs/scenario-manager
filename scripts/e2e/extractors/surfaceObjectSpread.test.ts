import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { createSourceIndex } from '../sourceIndex';
import { extractActions } from './actions';
import { resolveSurfaceCallbacks } from './callbacks';
import { extractRoutes } from './routes';
import { productSurfaceRoots } from './surfaceRoots';
import { extractSurfaces } from './surfaces';

const inspect = (page: string, files: Record<string, string> = {}) => {
  const context = createSourceFixture({
    'src/app/page.tsx': page,
    'src/app/about/page.tsx':
      'export default function About() { return <main/>; }',
    'src/app/actions.ts': "'use server'; export async function save() {}",
    ...files,
  });
  const index = createSourceIndex(context);
  const routes = extractRoutes(context.files.map(({ path }) => path));
  const { roots } = productSurfaceRoots(context, index, routes.nodes);
  const { candidates, diagnostics, readProp } = extractSurfaces({
    context,
    index,
    roots,
  });
  const actions = extractActions(context, index);
  const { bindings } = resolveSurfaceCallbacks({
    context,
    index,
    candidates,
    readProp,
    nodes: [...routes.nodes, ...actions.nodes],
    edges: actions.edges,
  });
  return { candidates, diagnostics, readProp, bindings };
};

describe('静的なオブジェクトliteralから供給される描画属性', () => {
  it('importした見出しobjectのspreadからリテラルと遷移先を読む', () => {
    const render = (name: string, alias: string) =>
      inspect(
        `
        import { ${name} as ${alias} } from './heading';
        const Panel = ({ title, description, href }) =>
          <h2>{title}<a href={href}>{description}</a></h2>;
        export default function Page() {
          return <Panel {...${alias}}/>;
        }
        `,
        {
          'src/app/heading.ts': `export const ${name} = {
            title: '募集', description: '参加するセッションを見つける', href: '/about',
          };`,
        },
      );
    const result = render('RECRUITMENT_PAGE_HEADING', 'heading');
    const renamed = render('HEADING', 'attributes');
    expect(result.diagnostics).toEqual([]);
    expect(renamed.diagnostics).toEqual([]);
    expect(
      result.bindings.map(({ branches }) => branches[0]?.resolution),
    ).toEqual([
      { kind: 'resolved', targetIds: ['page:src/app/about/page.tsx'] },
    ]);
    expect(result.bindings.map(({ siteId }) => siteId)).toEqual(
      renamed.bindings.map(({ siteId }) => siteId),
    );
    expect(result.bindings.map(({ id }) => id)).toEqual(
      renamed.bindings.map(({ id }) => id),
    );
  });

  it.each([
    ['読み取りだけ', 'heading.href;', true],
    ['書き換え', "heading.href = '/elsewhere';", false],
  ])('別ファイルでの%sを含むobjectのspreadを検証する', (_name, use, expected) => {
    const result = inspect(
      `
      import { heading } from './heading';
      export default function Page() { return <a {...heading}/>; }
      `,
      {
        'src/app/heading.ts': "export const heading = { href: '/about' };",
        'src/app/change.ts': `import { heading } from './heading'; ${use}`,
      },
    );
    expect(result.candidates.some(({ value }) => value.kind === 'bound')).toBe(
      expected,
    );
    expect(
      result.candidates.some(({ value }) => value.kind === 'unknown'),
    ).toBe(!expected);
  });

  it.each([
    ["'/about'", true],
    ['readHref()', false],
  ])('importしたobjectの値が静的かを検証する %s', (href, expected) => {
    const result = inspect(
      `
      import { heading } from './heading';
      export default function Page() { return <a {...heading}/>; }
      `,
      {
        'src/app/heading.ts': `declare function readHref(): string;
          export const heading = { href: ${href} } as const;`,
      },
    );
    expect(result.candidates.some(({ value }) => value.kind === 'bound')).toBe(
      expected,
    );
    expect(
      result.candidates.some(({ value }) => value.kind === 'unknown'),
    ).toBe(!expected);
  });

  it('属性とspreadの順番で上書きし、未知spreadのないキーだけを確定する', () => {
    const result = inspect(`
declare const unknown: object;
const first = () => {};
const last = () => {};
export default function Page() { return <>
  <button id="spread-last" onClick={first} {...{ 'onClick': last }} />
  <button id="attribute-last" {...{ onClick: first }} onClick={last} />
  <button id="unknown-last" {...{ onClick: first }} {...unknown} />
  <button id="known-last" {...unknown} {...{ onClick: last }} />
  <button id="no-click" {...{ title: '説明' }} />
</>; }`);
    const clicks = result.candidates.filter(
      ({ site }) => site.kind === 'interaction' && site.event === 'click',
    );
    expect(
      clicks.map(({ site, value }) => [
        site.locator.at(-1),
        value.kind === 'bound' ? value.expression.getText() : value.kind,
      ]),
    ).toEqual([
      ['id=spread-last', 'last'],
      ['id=attribute-last', 'last'],
      ['id=unknown-last', 'unknown'],
      ['id=known-last', 'last'],
    ]);
  });

  it('条件付きの説明文だけを未確定にし、見出しの既定値と元の操作を保つ', () => {
    const result = inspect(`
import { save } from './actions';
declare const include: boolean;
declare const description: string;
const Header = ({ level: Heading = 'h2', title, description, onClick }) =>
  <Heading>{title}{description}<button onClick={onClick}>保存</button></Heading>;
export default function Page() {
  return <Header title='日程' onClick={save} {...(include ? { description } : {})} />;
}`);
    expect(result.diagnostics).toEqual([]);
    expect(result.bindings).toHaveLength(1);
    expect(result.bindings[0]?.branches[0]?.resolution).toEqual({
      kind: 'resolved',
      targetIds: ['action:src/app/actions.ts#save'],
    });
  });

  it('同じキーのJSX値を条件付きspreadで未確定にし、後から明示された値だけを描画する', () => {
    const result = inspect(`
import { save } from './actions';
declare const include: boolean;
const Note = ({ description }) => <div>{description}</div>;
export default function Page() { return <>
  <Note id='first-note' description={<button id='uncertain' onClick={save} />} {...(include ? { description: '説明' } : {})} />
  <Note id='second-note' {...(include ? {} : { description: <button id='unproven' onClick={save} /> })} {...{ description: <button id='last' onClick={save} /> }} />
</>; }`);
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_RENDER_VALUE',
    ]);
    expect(result.candidates.map(({ site }) => site.locator.at(-1))).toEqual([
      'id=last',
    ]);
    expect(result.bindings[0]?.branches[0]?.resolution).toEqual({
      kind: 'resolved',
      targetIds: ['action:src/app/actions.ts#save'],
    });
  });

  it('条件付きspreadのoptionalな値は常に存在する値として扱わない', () => {
    const result = inspect(`
      import { save } from './actions';
      declare const include: boolean;
      const Panel = ({ title = '既定の説明', onClick }: { title?: string; onClick: () => void }) =>
        <div>{title
          ? <button id="present" onClick={onClick}/>
          : <button id="absent" onClick={onClick}/>}
          <button id="always" onClick={onClick}/>
        </div>;
      export default function Page() {
        return <Panel onClick={save} {...(include ? { title: '' } : {})}/>;
      }
    `);
    expect(result.diagnostics).toEqual([]);
    expect(result.candidates.map(({ site }) => site.locator.at(-1))).toEqual([
      'id=present',
      'id=absent',
      'id=always',
    ]);
    expect(
      result.bindings.map(({ branches }) => branches[0]?.resolution),
    ).toEqual(
      Array.from({ length: 3 }, () => ({
        kind: 'resolved',
        targetIds: ['action:src/app/actions.ts#save'],
      })),
    );
  });

  it('データobjectのspreadから型のメンバーだけを未知の値として供給する', () => {
    const result = inspect(`
      import { save } from './actions';
      declare function load(): { title: string; href: string; count?: number };
      const Panel = ({ title, href, count, onClick }: {
        title: string; href: string; count?: number; onClick: () => void;
      }) => <div>
        <h2>{title}{count}</h2>
        <a href={href}>詳細</a>
        <button onClick={onClick}>保存</button>
      </div>;
      export default function Page() {
        const viewModel = load();
        return <Panel {...viewModel} onClick={save}/>;
      }
    `);
    expect(result.diagnostics).toEqual([]);
    const link = result.candidates.find(
      ({ site }) => site.kind === 'interaction' && site.event === 'navigate',
    );
    if (link?.value.kind !== 'bound')
      throw new Error('hrefの供給がありません。');
    expect(result.readProp(link.value.frame, link.value.expression)?.kind).toBe(
      'unknown',
    );
    expect(
      result.bindings.map(({ branches }) => branches[0]?.resolution.kind),
    ).toEqual(expect.arrayContaining(['resolved', 'unresolved']));
    expect(result.bindings).toHaveLength(2);
    expect(
      result.bindings.map(({ branches }) => branches[0]?.resolution),
    ).toContainEqual({
      kind: 'resolved',
      targetIds: ['action:src/app/actions.ts#save'],
    });
  });

  it.each([
    ['有限のobject', '{ title: string }', []],
    [
      'union型',
      '{ title: string } | { title: string; count: number }',
      ['SURFACE_UNRESOLVED_RENDER_VALUE'],
    ],
    [
      'index signature',
      '{ title: string; [key: string]: string }',
      ['SURFACE_UNRESOLVED_RENDER_VALUE'],
    ],
  ])('%sのデータspreadでメンバーの範囲を検査する', (_name, type, expected) => {
    const result = inspect(`
      import { save } from './actions';
      declare function load(): ${type};
      const Panel = ({ title, onClick }: { title: string; onClick: () => void }) =>
        <button onClick={onClick}>{title}</button>;
      export default function Page() {
        const data = load();
        return <Panel onClick={save} {...data}/>;
      }
    `);
    const candidate = result.candidates[0];
    if (candidate?.value.kind !== 'bound')
      throw new Error('onClickの属性がありません。');
    expect(
      result.readProp(candidate.value.frame, candidate.value.expression)?.kind,
    ).toBe('unknown');
    expect(result.diagnostics.map(({ code }) => code)).toEqual(expected);
  });

  it('型にないキーも上書きできるので、spread前の属性を確定しない', () => {
    const result = inspect(`
      import { save } from './actions';
      function load(): { title: string } {
        const data = { title: '説明', onClick: () => {} };
        return data;
      }
      const Panel = ({ onClick }: { onClick?: () => void; id?: string }) =>
        <button onClick={onClick}/>;
      export default function Page() {
        const data = load();
        return <>
          <Panel onClick={save} {...data} id="before"/>
          <Panel {...data} onClick={save} id="after"/>
          <Panel {...data} id="only"/>
        </>;
      }
    `);
    expect(result.candidates).toHaveLength(3);
    expect(
      result.candidates.map(({ value }) =>
        value.kind === 'bound'
          ? result.readProp(value.frame, value.expression)?.kind
          : value.kind,
      ),
    ).toEqual(['unknown', 'bound', 'unknown']);
  });

  it('データspreadより前の描画値が残る可能性を型だけで除外しない', () => {
    const result = inspect(`
      import { save } from './actions';
      declare function load(): { description?: string };
      const Note = ({ description }: { description?: unknown; id?: string }) =>
        <div>{description}</div>;
      export default function Page() {
        const data = load();
        return <>
          <Note description={<button onClick={save}/>} {...data} id="before"/>
          <Note {...data} id="only"/>
        </>;
      }
    `);
    expect(result.candidates).toEqual([]);
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_RENDER_VALUE',
    ]);
  });

  it.each([
    ['string', []],
    ["'説明'", []],
    ['number | null | undefined', []],
    ['() => void', []],
    ['object', ['SURFACE_UNRESOLVED_RENDER_VALUE']],
    ['{}', ['SURFACE_UNRESOLVED_RENDER_VALUE']],
    ['unknown', ['SURFACE_UNRESOLVED_RENDER_VALUE']],
    ['string | object', ['SURFACE_UNRESOLVED_RENDER_VALUE']],
  ])('データspreadのメンバー型%sから描画siteの可能性を検査する', (type, expected) => {
    const result = inspect(`
      declare function load(): { description: ${type} };
      const Note = ({ description }: { description: ${type} }) =>
        <div>{description}</div>;
      export default function Page() {
        const data = load();
        return <Note {...data}/>;
      }
    `);
    expect(result.diagnostics.map(({ code }) => code)).toEqual(expected);
  });

  it('条件付きspreadから受け取るcallbackの存在は未確定のままにする', () => {
    const result = inspect(`
      import { save } from './actions';
      declare const include: boolean;
      const Panel = ({ onClick }: { onClick?: () => void }) =>
        <button onClick={onClick}/>;
      export default function Page() {
        return <Panel {...(include ? { onClick: save } : {})}/>;
      }
    `);
    const candidate = result.candidates[0];
    if (candidate?.value.kind !== 'bound')
      throw new Error('onClickの属性がありません。');
    expect(
      result.readProp(candidate.value.frame, candidate.value.expression),
    ).toMatchObject({ kind: 'unknown', optional: true });
  });

  it('条件付きの上書きはcallbackを未確定にし、後続spreadと属性を順番に適用する', () => {
    const result = inspect(`
declare const include: boolean;
declare const external: object;
function save() {}
const TestButton = ({ onClick, id }) => <button id={id} onClick={onClick} />;
export default function Page() { return <>
  <TestButton id='uncertain' onClick={save} {...(include ? {} : { onClick: () => {} })} />
  <TestButton id='later-spread' {...(include ? { onClick: () => {} } : {})} {...{ onClick: save }} />
  <TestButton id='later-attribute' {...(include ? { onClick: () => {} } : {})} onClick={save} />
  <TestButton id='later-opaque' onClick={save} {...(include ? { title: '詳細' } : {})} {...external} />
  <TestButton id='earlier-opaque' {...external} {...(include ? { title: '詳細' } : {})} />
</>; }`);
    expect(
      result.candidates
        .filter(
          ({ site }) => site.kind === 'interaction' && site.event === 'click',
        )
        .map(({ value }) => {
          const supplied =
            value.kind === 'bound'
              ? result.readProp(value.frame, value.expression)
              : value;
          return supplied?.kind === 'bound'
            ? supplied.expression.getText()
            : supplied?.kind;
        }),
    ).toEqual(['unknown', 'save', 'save', 'unknown', 'unknown']);
  });

  it.each([
    "{ [dynamic]: '説明' }",
    '{ ...dynamic }',
    "{ get description() { return '説明' } }",
    "{ key: '別の識別子' }",
    '{ children: <button onClick={save} /> }',
  ])('不明なキー・転送・特殊属性のspreadを未確定にする %s', (branch) => {
    const result = inspect(`
declare const include: boolean;
declare const dynamic: string;
function save() {}
const Header = ({ level: Heading = 'h2' }) => <Heading />;
export default function Page() { return <Header {...(include ? ${branch} : {})} />; }`);
    expect(result.diagnostics.map(({ code }) => code)).toContain(
      'SURFACE_UNRESOLVED_COMPONENT',
    );
    expect(result.bindings).toEqual([]);
  });

  it('ローカルconstのshorthandを提供元frameから正規Actionへ結ぶ', () => {
    const result = inspect(`
import { save } from './actions';
const SaveButton = ({ onClick: handle }) => {
  const attributes = { onClick: handle };
  return <button {...attributes} />;
};
const ShorthandButton = ({ onClick }) => {
  const attributes = { onClick } as const;
  return <button {...(attributes)} />;
};
export default function Page(){
  return <><SaveButton onClick={save}/><ShorthandButton onClick={save}/></>;
}`);
    expect(result.diagnostics).toEqual([]);
    expect(result.candidates).toHaveLength(2);
    for (const { value } of result.candidates) {
      if (value.kind !== 'bound')
        throw new Error('供給されたcallbackがありません。');
      const handler = result.readProp(value.frame, value.expression);
      expect(handler?.kind).toBe('bound');
      expect(handler?.kind === 'bound' && handler.expression.getText()).toBe(
        'save',
      );
      expect(value.source.file).toBe('src/app/page.tsx');
    }
    expect(
      result.bindings.map(({ branches }) => branches[0]?.resolution),
    ).toEqual(
      Array.from({ length: 2 }, () => ({
        kind: 'resolved',
        targetIds: ['action:src/app/actions.ts#save'],
      })),
    );
  });

  it('直接のshorthand importと、const hrefをそれぞれの値として扱う', () => {
    const result = inspect(`
import { save as onClick } from './actions';
export default function Page() {
  const href = '/about';
  return <><button {...{onClick}}/><a {...{href}}>About</a></>;
}`);
    expect(result.diagnostics).toEqual([]);
    expect(
      result.bindings.map(({ branches }) => branches[0]?.resolution),
    ).toEqual([
      { kind: 'resolved', targetIds: ['action:src/app/actions.ts#save'] },
      { kind: 'resolved', targetIds: ['page:src/app/about/page.tsx'] },
    ]);
  });

  it('未知オブジェクトの後の明示childrenは、その供給frameのまま描画する', () => {
    const result = inspect(`
declare const unknown: object;
const Wrapper = ({ child, children }) =>
  <div {...{children: child}} {...unknown}>{children}</div>;
export default function Page() {
  return <Wrapper
    child={<button id="overwritten" onClick={ghost}/>}
    children={<button id="displayed" onClick={accepted}/>}
  />;
}`);
    const boundClicks = result.candidates.filter(
      ({ site, value }) =>
        site.kind === 'interaction' &&
        site.event === 'click' &&
        value.kind === 'bound',
    );
    expect(boundClicks.map(({ site }) => site.locator.at(-1))).toEqual([
      'id=displayed',
    ]);
  });

  it.each([
    '{ [field]: save, onChange: save }',
    '{ ...unknown, onClick: save }',
    '{ onClick() { return save(); } }',
    '{ get onClick() { return save; } }',
    '{ set onClick(callback) { save(callback); } }',
    '{ "__proto__": proto, onClick: save }',
    '(await { onClick: save })',
  ])('不明なproperty形の %s は確定しない', (attributes) => {
    const result = inspect(`export default async function Page() {
      return <button {...${attributes}/>;
    }`);
    expect(result.candidates.some(({ value }) => value.kind === 'bound')).toBe(
      false,
    );
    expect(
      result.candidates.some(({ value }) => value.kind === 'unknown'),
    ).toBe(true);
  });

  it.each([
    'let attributes = { onClick: save };',
    'const attributes = { onClick: save }; attributes.onClick = replacement;',
    'const attributes = { onClick: save }; Object.assign(attributes, { onClick: replacement });',
    'const attributes = { onClick: save }; capture({ attributes });',
    'const attributes = { onClick: save }; const alias = attributes; alias.onClick = replacement;',
    'const attributes = { onClick: save }; const mutate = () => { attributes.onClick = replacement; };',
    'const attributes = { onClick: save }; delete attributes.onClick;',
  ])('外部用途や変更のある %s は確定しない', (statements) => {
    const result = inspect(`export default function Page() {
      ${statements}
      return <button {...attributes}/>;
    }`);
    expect(result.candidates.some(({ value }) => value.kind === 'bound')).toBe(
      false,
    );
    expect(
      result.candidates.some(({ value }) => value.kind === 'unknown'),
    ).toBe(true);
  });

  it('JSXの属性にも渡すローカルconstを、spreadの供給として読む', () => {
    const result = inspect(`
import { save } from './actions';
const Panel = ({ onClick, variant = 'panel' }) =>
  variant === 'sheet' ? <button id="sheet" onClick={onClick}/> : <button id="panel" onClick={onClick}/>;
const Holder = ({ filters }) => <main/>;
export default function Page({ isOpen }) {
  const filters = { onClick: save };
  if (isOpen) return <Holder filters={filters}/>;
  return <Panel {...filters}/>;
}
`);
    expect(result.diagnostics).toEqual([]);
    expect(
      result.bindings.map(({ branches }) => branches[0]?.resolution),
    ).toEqual([
      { kind: 'resolved', targetIds: ['action:src/app/actions.ts#save'] },
    ]);
  });

  it('関数の引数に渡すローカルconstは、書き換えうるのでspreadの供給に使わない', () => {
    const result = inspect(`
import { save } from './actions';
declare const consume: (value: object) => void;
export default function Page() {
  const attributes = { onClick: save };
  consume(attributes);
  return <button {...attributes}/>;
}
`);
    expect(
      result.candidates
        .filter(
          ({ site }) => site.kind === 'interaction' && site.event === 'click',
        )
        .map(({ value }) => value.kind),
    ).toEqual(['unknown']);
  });

  it('モジュールまたは外部レンダー関数で作ったconstは証明に使わない', () => {
    const result = inspect(`
const attributes = { onClick: save };
export default function Page() {
  const captured = { onClick: save };
  const Nested = () => <button id="other-function" {...captured}/>;
  return <><Nested/><button id="module" {...attributes}/></>;
}
`);
    expect(
      result.candidates
        .filter(
          ({ site }) => site.kind === 'interaction' && site.event === 'click',
        )
        .map(({ value }) => value.kind),
    ).toEqual(['unknown', 'unknown']);
  });

  it.each([
    ['({ onClick } = input);', '<button onClick={onClick}/>'],
    ['({ onClick } = input);', '<button {...{ onClick }}/>'],
    ['({ handler: onClick } = input);', '<button {...{ onClick: onClick }}/>'],
    [
      '({ handler: [onClick = fallback] } = input);',
      '<button {...{ onClick }}/>',
    ],
    ['([, ...onClick] = input);', '<button {...{ onClick }}/>'],
    ['({ ...onClick } = input);', '<button {...{ onClick }}/>'],
  ])('分割代入 %s 後のcallbackは確定しない', (assignment, button) => {
    const result = inspect(`
import { save } from './actions';
export default function Page() {
  function onClick() { save(); }
  ${assignment}
  return ${button};
}
`);
    expect(result.bindings).toHaveLength(1);
    expect(result.bindings[0]?.branches[0]?.resolution.kind).toBe('unresolved');
  });

  it('同名の局所変数、宣言、プロパティへの書き込みはcallback変数を変えない', () => {
    const result = inspect(`
import { save } from './actions';
export default function Page() {
  function onClick() { save(); }
  function local(onClick) { ({ onClick } = input); }
  const { onClick: localClick } = input;
  const holder = {};
  ({ onClick: holder.onClick } = input);
  onClick.helper = input;
  const attributes = { onClick };
  return <button {...attributes}/>;
}
`);
    expect(
      result.bindings.map(({ branches }) => branches[0]?.resolution),
    ).toEqual([
      { kind: 'resolved', targetIds: ['action:src/app/actions.ts#save'] },
    ]);
  });

  it('spreadの未対応イベントを宣言位置つきで報告する', () => {
    const result = inspect(`
const onPointerEnter = () => {};
export default function Page(){
  const attributes = { onPointerEnter };
  return <button {...attributes}/>;
}
`);
    expect(result.candidates).toEqual([]);
    expect(
      result.diagnostics.map(({ code, source }) => [code, source.line]),
    ).toEqual([['SURFACE_UNSUPPORTED_EVENT', 4]]);
  });

  it('HTML要素への複数キー・文字列キーの条件付きspreadは、そのキーだけを未確定にしイベントを作らない', () => {
    const result = inspect(`
declare const labelled: boolean;
declare const label: string;
export default function Page() { return <>
  <span id="avatar" {...(labelled ? { role: 'img', 'aria-label': label } : {})} />
  <a id="row" href="/about" {...(labelled ? {} : { 'aria-current': 'page' as const })}>About</a>
</>; }`);
    expect(result.diagnostics).toEqual([]);
    expect(
      result.candidates.map(({ site }) => [
        site.locator.at(-1),
        site.kind === 'interaction' ? site.event : site.kind,
      ]),
    ).toEqual([['id=row', 'navigate']]);
    expect(
      result.bindings.map(({ branches }) => branches[0]?.resolution),
    ).toEqual([
      { kind: 'resolved', targetIds: ['page:src/app/about/page.tsx'] },
    ]);
  });

  it.each([
    "{ role: 'img', onClick: () => {} }",
    "{ title: '一', title: '二' }",
    "{ 'aria-label': label, [dynamic]: '説明' }",
  ])('HTML要素への条件付きspreadに読めないキーがあれば全体を未確定にする %s', (branch) => {
    const result = inspect(`
declare const include: boolean;
declare const label: string;
declare const dynamic: string;
export default function Page() { return <span {...(include ? ${branch} : {})} />; }`);
    expect(
      result.candidates.map(({ site, value }) => [
        site.kind === 'interaction' ? site.event : site.kind,
        value.kind,
      ]),
    ).toContainEqual(['click', 'unknown']);
  });
});
