import { isNil } from 'ramda';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import {
  createDiagnosticAnchors,
  diagnosticSyntaxHash,
} from './diagnosticAnchors';
import { createHashSyntax } from './extractors/callbackTruth';
import { createSourceFixture } from './fixtures/createSource';
import { diagnosticAnchorSchema } from './inventorySchema';
import { createSourceIndex } from './sourceIndex';

import type { SourceContext } from './source';

const expression = (text: string) => {
  const source = ts.createSourceFile(
    'sample.ts',
    text,
    ts.ScriptTarget.Latest,
    true,
  );
  const statement = source.statements[0];
  if (isNil(statement) || !ts.isExpressionStatement(statement))
    throw new Error('式を指定してください。');
  return statement.expression;
};
const hash = (text: string) => diagnosticSyntaxHash(expression(text));

const SAMPLE_PATH = 'src/sample.tsx';

const hashLastStatement = (context: SourceContext) => {
  const sample = context.files.find(({ path }) => path === SAMPLE_PATH);
  const statement = sample?.sourceFile.statements.at(-1);
  if (isNil(statement)) throw new Error('ハッシュ化する文を指定してください。');
  return createHashSyntax(createSourceIndex(context))(statement);
};

const programHash = (text: string, files: Record<string, string> = {}) =>
  hashLastStatement(createSourceFixture({ ...files, [SAMPLE_PATH]: text }));

const callFixture = (text: string) => {
  const context = createSourceFixture({ 'src/sample.ts': text });
  const calls: ts.CallExpression[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && node.expression.getText() === 'missing')
      calls.push(node);
    ts.forEachChild(node, visit);
  };
  for (const file of context.files) visit(file.sourceFile);
  const first = calls[0];
  const second = calls[1];
  if (isNil(first) || isNil(second))
    throw new Error('呼出を2つ指定してください。');
  return {
    first,
    second,
    anchor: createDiagnosticAnchors(createSourceIndex(context)),
  };
};

describe('diagnosticSyntaxHash', () => {
  it('行・コメント・引用符・空白・末尾comma・終端semicolonの整形差を除く', () => {
    const before = "missing({value:'a  b'}, [1,2], () => { return 1 })";
    const after = `
      // 表示位置だけを動かす
      missing(
        /* 値の間のコメント */ { value: "a  b", },
        [1, 2,],
        () => {
          /** 関数本文のコメント */
          return 1;
        },
      );
    `;
    expect(hash(after)).toBe(hash(before));
  });

  it('型memberのseparator整形でも構文hashを維持する', () => {
    expect(hash('missing<{ value: string, }>({ value: "a" })')).toBe(
      hash("missing<{ value: string; }>({ value: 'a' })"),
    );
  });

  it.each([
    ['missing(value)', 'other(value)'],
    ['missing(value)', 'missing(other)'],
    ["missing('a b')", "missing('a  b')"],
    ['missing(/a b/)', 'missing(/a  b/)'],
    ['missing(/a b/i)', 'missing(/a b/g)'],
    ['missing(`a b`)', 'missing(`a  b`)'],
    [`missing(\`a \${value} b\`)`, `missing(\`a \${value}  b\`)`],
    [`missing(\`a \${value} b\`)`, `missing(\`a \${other} b\`)`],
    ['missing(String.raw`a\\nb`)', 'missing(String.raw`a\nb`)'],
    ['missing?.(value)', 'missing(value)'],
    ['missing([,])', 'missing([])'],
    ['missing([1,,])', 'missing([1,])'],
    ['missing((left,right))', 'missing([left,right])'],
    ['missing(() => { const value = 1 })', 'missing(() => { let value = 1 })'],
    ['missing(() => { for (a;b;) {} })', 'missing(() => { for (;a;b) {} })'],
  ])('構文・値の変更を区別する: %s', (before, after) => {
    expect(hash(after)).not.toBe(hash(before));
  });

  it('import宣言の参照先とtype-only属性を保持する', () => {
    const importHash = (text: string) => {
      const source = ts.createSourceFile(
        'sample.ts',
        text,
        ts.ScriptTarget.Latest,
        true,
      );
      const node = source.statements[0];
      if (isNil(node)) throw new Error('importを指定してください。');
      return diagnosticSyntaxHash(node);
    };
    const before = importHash("import { value } from './missing'");
    expect(importHash('import {value,} from "./missing";')).toBe(before);
    expect(importHash("import { value } from './another'")).not.toBe(before);
    expect(importHash("import { type value } from './missing'")).not.toBe(
      before,
    );
    expect(hash("import('./missing')")).not.toBe(hash("import('./another')"));
  });
});

describe('自作の値の識別子を抜いた構文ハッシュ', () => {
  it.each([
    [
      'const',
      'const before = 1; observe(before);',
      'const after = 1; observe(after);',
    ],
    [
      '関数宣言',
      'function before() { before(); }',
      'function after() { after(); }',
    ],
    [
      'JSXの部品',
      'const Before = () => null; <Before></Before>;',
      'const After = () => null; <After></After>;',
    ],
    [
      '引数',
      'observe((before: number) => before);',
      'observe((after: number) => after);',
    ],
    [
      'ローカル変数',
      'observe(() => { const before = 1; return before; });',
      'observe(() => { const after = 1; return after; });',
    ],
    [
      '分割代入の別名',
      'observe(({ item: before }: { item: number }) => before);',
      'observe(({ item: after }: { item: number }) => after);',
    ],
  ])('%sの名前を変更してもハッシュを維持する', (_label, before, after) => {
    expect(programHash(after)).toBe(programHash(before));
  });

  it('importした自作のconstと別名の変更でハッシュを維持する', () => {
    const imported = (name: string) =>
      programHash(`import { ${name} } from './values'; observe(${name});`, {
        'src/values.ts': `export const ${name} = 1;`,
      });
    expect(imported('after')).toBe(imported('before'));

    const alias = (name: string) =>
      programHash(`import { value as ${name} } from './values';`, {
        'src/values.ts': 'export const value = 1;',
      });
    expect(alias('after')).toBe(alias('before'));
  });

  it.each([
    ['プロパティアクセス', 'const a = { foo: 1, bar: 1 };', 'a.foo;', 'a.bar;'],
    ['オブジェクトのキー', '', 'observe({ foo: 1 });', 'observe({ bar: 1 });'],
    [
      'オブジェクトの省略記法',
      'const onSave = 1; const onClose = 1;',
      'observe({ onSave });',
      'observe({ onClose });',
    ],
    [
      '分割代入の省略記法',
      'type Props = { onSave: number; onClose: number };',
      'observe(({ onSave }: Props) => onSave);',
      'observe(({ onClose }: Props) => onClose);',
    ],
    [
      'JSXの属性',
      'const Panel = (_props: { onSave?: number; onClose?: number }) => null;',
      '<Panel onSave={1} />;',
      '<Panel onClose={1} />;',
    ],
    [
      '型の参照',
      'const before = 1; const after = 1;',
      'observe<typeof before>();',
      'observe<typeof after>();',
    ],
    [
      'implementsの型名',
      `namespace Before { export interface Item {} }
       namespace After { export interface Item {} }`,
      'class Panel implements Before.Item {}',
      'class Panel implements After.Item {}',
    ],
    [
      '配列のメソッド',
      'const values = [1, 2];',
      'values.map(Boolean);',
      'values.filter(Boolean);',
    ],
    ['文字列', '', "observe('before');", "observe('after');"],
    ['シンボルのない参照', '', 'observe(before);', 'observe(after);'],
    [
      '引数の数',
      'const value = 1;',
      'observe(value);',
      'observe(value, value);',
    ],
    [
      '呼び出しの入れ子',
      'const value = 1;',
      'observe(value);',
      'observe(observe(value));',
    ],
  ])('%sの変更でハッシュが変わる', (_label, prefix, before, after) => {
    expect(programHash(`${prefix}\n${after}`)).not.toBe(
      programHash(`${prefix}\n${before}`),
    );
  });

  it('ReactとNext.jsのimport名を保持する', () => {
    const files = {
      'node_modules/react/index.d.ts': `
        export declare function useState(): unknown;
        export declare function useReducer(): unknown;
      `,
      'node_modules/next/link.d.ts': 'export default function Link(): unknown;',
    };
    const hook = (name: string) =>
      programHash(`import { ${name} } from 'react'; ${name}();`, files);
    expect(hook('useState')).not.toBe(hook('useReducer'));

    const tag = (name: string) =>
      programHash(`import Link from 'next/link'; <${name} />;`, files);
    expect(tag('Link')).not.toBe(tag('a'));
  });

  it('styled-systemのファイルが抽出対象に含まれていてもimport名を保持する', () => {
    const generatedPath = 'styled-system/css.ts';
    const inspect = (name: string) => {
      const context = createSourceFixture({
        [SAMPLE_PATH]: `import { css as ${name} } from '../styled-system/css'; ${name}();`,
        [generatedPath]: 'export const css = () => "";',
      });
      const sourceFile = context.program.getSourceFile(
        `${context.root}/${generatedPath}`,
      );
      if (isNil(sourceFile)) throw new Error('生成物のfixtureがありません。');
      return hashLastStatement({
        ...context,
        files: [...context.files, { path: generatedPath, sourceFile }],
      });
    };
    expect(inspect('css')).not.toBe(inspect('renamedCss'));
  });

  it('宣言の一部が抽出対象外にあるシンボルの名前を保持する', () => {
    const inspect = (name: string) =>
      programHash(
        `declare function ${name}(value: number): void; ${name}(1);`,
        {
          'lib.d.ts': `declare function ${name}(value: string): void;`,
        },
      );
    expect(inspect('after')).not.toBe(inspect('before'));
  });
});

describe('createDiagnosticAnchors', () => {
  it('同じnode/codeの再通知は同一anchorで、別の同一構文だけoccurrenceを増やす', () => {
    const { first, second, anchor } = callFixture(`
      export function run() { missing('a'); missing('a'); }
    `);
    const original = anchor(first, 'UNRESOLVED_CALL');
    expect(anchor(first, 'UNRESOLVED_CALL')).toBe(original);
    expect(anchor(first, 'OTHER_CODE').occurrence).toBe(0);
    expect(anchor(second, 'UNRESOLVED_CALL')).toEqual({
      ...original,
      occurrence: 1,
    });
    expect(original.ownerId).toBe('function:src/sample.ts#run');
    expect(diagnosticAnchorSchema.parse(original)).toEqual(original);
  });

  it('値の名前だけが違う同じ形の式に同じハッシュと別の連番を付ける', () => {
    const { first, second, anchor } = callFixture(`
      export function run() {
        const first = 1;
        const second = 2;
        missing(first);
        missing(second);
      }
    `);
    const original = anchor(first, 'UNRESOLVED_CALL');
    expect(original.occurrence).toBe(0);
    expect(anchor(second, 'UNRESOLVED_CALL')).toEqual({
      ...original,
      occurrence: 1,
    });
  });

  it('未登録の匿名関数を越えて最寄りの安定関数IDを所有者にする', () => {
    const { first, second, anchor } = callFixture(`
      export function run() {
        missing('a');
        queue(() => { missing('a'); });
      }
    `);
    expect(anchor(first, 'CALL').ownerId).toBe('function:src/sample.ts#run');
    expect(anchor(second, 'CALL')).toEqual({
      ...anchor(first, 'CALL'),
      occurrence: 1,
    });
  });

  it('同一構文でも所有関数が変われば別anchorで各連番は0から始まる', () => {
    const { first, second, anchor } = callFixture(`
      export function first() { missing('a'); }
      export function second() { missing('a'); }
    `);
    const left = anchor(first, 'CALL');
    const right = anchor(second, 'CALL');
    expect(left.ownerId).not.toBe(right.ownerId);
    expect(left.syntaxHash).toBe(right.syntaxHash);
    expect([left.occurrence, right.occurrence]).toEqual([0, 0]);
  });

  it('関数IDのない呼出はmoduleへ所属し、未登録sourceへanchorを捏造しない', () => {
    const { first, second, anchor } = callFixture(
      "missing('a'); missing('a');",
    );
    expect(anchor(first, 'CALL').ownerId).toBe('module:src/sample.ts');
    expect(anchor(second, 'CALL').occurrence).toBe(1);
    expect(() => anchor(expression("missing('a')"), 'CALL')).toThrow(
      '抽出対象外',
    );
  });
});
