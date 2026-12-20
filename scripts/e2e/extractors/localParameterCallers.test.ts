import { isNil } from 'ramda';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { createSourceIndex } from '../sourceIndex';
import { inlineFunction } from './callbackTruth';
import {
  collectInlineArguments,
  collectLocalDirectCalls,
  collectProgramDirectCalls,
  createLocalParameterCallers,
  createProgramParameterCallers,
} from './localParameterCallers';

const helper = `
function run(label: string, callback?: () => void) { callback?.(); }
`;
const directCall = `run('first', () => {})`;
type FixtureFunction = Parameters<typeof collectLocalDirectCalls>[1];

const setup = (source: string, extra: Record<string, string> = {}) => {
  const context = createSourceFixture({
    'src/entry.ts': source,
    ...extra,
  });
  const entry = context.files.find(({ path }) => path === 'src/entry.ts');
  if (isNil(entry)) throw new Error('補助関数のファイルがありません。');
  const find = <T extends ts.Node>(match: (node: ts.Node) => node is T) => {
    const visit = (node: ts.Node): T | undefined =>
      match(node) ? node : ts.forEachChild(node, visit);
    const found = visit(entry.sourceFile);
    if (isNil(found)) throw new Error('fixtureの対象ノードがありません。');
    return found;
  };
  const findRun = () =>
    find(
      (node): node is FixtureFunction =>
        (ts.isFunctionDeclaration(node) &&
          node.name?.text === 'run' &&
          !isNil(node.body)) ||
        (inlineFunction(node) &&
          ts.isVariableDeclaration(node.parent) &&
          ts.isIdentifier(node.parent.name) &&
          node.parent.name.text === 'run'),
    );
  const { allForParameter, forCall } = createLocalParameterCallers(context);
  const index = createSourceIndex(context);
  const programCallers = createProgramParameterCallers(context, index);
  return {
    index,
    calls: () => collectLocalDirectCalls(context, findRun()),
    programCalls: () => collectProgramDirectCalls(context, findRun()),
    programCallbacks: (allowAbsent = false) => {
      const parameter = findRun().parameters[1];
      if (isNil(parameter)) throw new Error('補助関数の引数がありません。');
      const declaration = ts.isObjectBindingPattern(parameter.name)
        ? parameter.name.elements[0]
        : parameter;
      if (isNil(declaration)) throw new Error('分割代入の要素がありません。');
      return programCallers.allForParameter(declaration, allowAbsent);
    },
    inlineCalls: () => collectLocalDirectCalls(context, find(inlineFunction)),
    callbacks: (position = 1) => {
      const parameter = findRun().parameters[position];
      if (isNil(parameter)) throw new Error('補助関数の引数がありません。');
      return allForParameter(parameter);
    },
    firstParameter: () => allForParameter(find(ts.isParameter)),
    callBindings: () => {
      const call = find(
        (node): node is ts.CallExpression =>
          ts.isCallExpression(node) &&
          ts.isIdentifier(node.expression) &&
          node.expression.text === 'run',
      );
      return forCall(findRun(), call);
    },
  };
};

describe('同じファイルの直接呼び出し', () => {
  it('補助関数のシンボルを参照する2か所の直接呼び出しを集める', () => {
    const secondCall = `run('second', function () {})`;
    const { calls, callbacks } = setup(`
      ${helper}
      function unrelated(run: () => void) { return run; }
      ${directCall};
      ${secondCall};
    `);
    expect(calls()?.map((call) => call.getText())).toEqual([
      directCall,
      secondCall,
    ]);
    expect(callbacks()?.map((callback) => callback.getText())).toEqual([
      '() => {}',
      'function () {}',
    ]);
  });

  it.each([
    ['宣言にexportがある', `export ${helper}`],
    ['exportリストに含まれる', `${helper} export { run as invoke };`],
    [
      '値として渡される',
      `${helper}
       const items = { forEach(_callback: (label: string) => void) {} };
       items.forEach(run);`,
    ],
  ])('%s補助関数の呼び出し元は確定しない', (_name, source) => {
    const { calls, callbacks } = setup(`${source}\n${directCall};`);
    expect(calls()).toBeUndefined();
    expect(callbacks()).toBeUndefined();
  });

  const called = 'function run() {} run();';
  it.each([
    ['export付きの変数宣言', 'export const run = () => {}; run();'],
    ['複数の宣言', `function run(): void; ${called}`],
    ['呼び出し元がない宣言', 'function run() {}'],
    ['.call による呼び出し', `${called} run.call(undefined);`],
    ['.bind による束縛', `${called} run.bind(undefined);`],
    ['タグ付きテンプレート', `${called} run\`\`;`],
    ['new による呼び出し', `${called} new run();`],
    ['省略記法での値渡し', `${called} const options = { run };`],
  ])('%sがある場合は直接呼び出しに限定できない', (_name, source) => {
    expect(setup(source).calls()).toBeUndefined();
  });

  it.each([
    ['即時実行される関数', '(() => {})();'],
    [
      'オブジェクトのプロパティに入る関数',
      'const obj = { run: () => {} }; obj.run();',
    ],
    ['let に代入される関数', 'let run = () => {}; run();'],
    ['宣言名が分割代入の関数', 'const { run } = () => {}; run();'],
  ])('%sの直接呼び出し元は確定しない', (_name, source) => {
    expect(setup(source).inlineCalls()).toBeUndefined();
  });

  it('別ファイルが非公開の補助関数をimportしている場合は確定しない', () => {
    const { calls, callbacks } = setup(`${helper}\n${directCall}; export {};`, {
      'src/consumer.ts': `import { run as invoke } from './entry';`,
    });
    expect(calls()).toBeUndefined();
    expect(callbacks()).toBeUndefined();
  });

  it('別ファイルからscriptの補助関数を直接呼ぶ場合は確定しない', () => {
    const { calls } = setup(called, { 'src/consumer.ts': 'run();' });
    expect(calls()).toBeUndefined();
  });

  it('関数式の内側の名前による再帰呼び出しも集める', () => {
    const { calls, callbacks } = setup(`
      const run = function repeat(callback: () => void) { repeat(callback); };
      run(() => {});
    `);
    expect(calls()?.map((call) => call.getText())).toEqual([
      'repeat(callback)',
      'run(() => {})',
    ]);
    expect(callbacks(0)).toBeUndefined();
  });

  it('括弧付きのcalleeも直接呼び出しとして扱う', () => {
    const call = `(run)('first', () => {});`;
    const { calls, callbacks } = setup(`${helper}\n${call}`);
    expect(calls()).toHaveLength(1);
    expect(callbacks()?.map((callback) => callback.getText())).toEqual([
      '() => {}',
    ]);
  });
});

describe('program全体の直接呼び出し', () => {
  const exported = `export ${helper}`;
  const consumers = {
    'src/first.ts': `import { run } from './entry';
      type Run = typeof run;
      run('first', () => {});`,
    'src/barrel.ts': `export { run as invoke } from './entry';`,
    'src/second.ts': `import { invoke as execute } from './barrel';
      const named = () => {};
      execute('second', named);`,
  };

  it('別ファイルのimport・再export・型参照を許し、全呼び出しを集める', () => {
    const { programCalls, programCallbacks } = setup(exported, consumers);
    expect(
      programCalls()
        ?.map((call) => call.getText())
        .sort(),
    ).toEqual(["execute('second', named)", "run('first', () => {})"]);
    expect(
      programCallbacks()
        ?.map((callback) => callback.getText())
        .sort(),
    ).toEqual(['() => {}', 'named']);
  });

  it('namespaceの静的なメンバー呼び出しも同じ実宣言へ結ぶ', () => {
    const { programCalls } = setup(exported, {
      'src/first.ts': `import * as helpers from './entry';
        helpers.run('first', () => {});`,
      'src/barrel.ts': `export * as helpers from './entry';`,
      'src/second.ts': `import { helpers } from './barrel';
        helpers.run('second', () => {});`,
    });
    expect(
      programCalls()
        ?.map((call) => call.getText())
        .sort(),
    ).toEqual([
      "helpers.run('first', () => {})",
      "helpers.run('second', () => {})",
    ]);
  });

  it.each([
    ['値の代入', "import { run } from './entry'; const f = run;"],
    [
      '別名の値渡し',
      "import { run as invoke } from './entry'; const box = { invoke };",
    ],
    [
      '引数として渡す',
      "import { run } from './entry'; declare function take(f: typeof run): void; take(run);",
    ],
    [
      'namespaceの値渡し',
      "import * as helpers from './entry'; const box = { helpers };",
    ],
    [
      '型のみimportした識別子の直接呼び出し',
      "import { type run } from './entry'; run('third', () => {});",
    ],
    [
      '型のみimportしたnamespaceの直接呼び出し',
      "import type * as helpers from './entry'; helpers.run('third', () => {});",
    ],
    ['動的import', "void import('./entry');"],
    ['再export元の動的import', "void import('./barrel');"],
    [
      'next/dynamic',
      "import dynamic from 'next/dynamic'; dynamic(() => import('./entry'));",
    ],
    [
      'React.lazy',
      "import { lazy } from 'react'; lazy(() => import('./entry'));",
    ],
  ])('%sがある場合はprogram全体の呼び出しを確定しない', (_name, source) => {
    const { programCalls, programCallbacks } = setup(exported, {
      ...consumers,
      'src/unknown.ts': source,
    });
    expect(programCalls()).toBeUndefined();
    expect(programCallbacks()).toBeUndefined();
  });

  it('動的importされたファイルの非公開関数も確定しない', () => {
    const source = `${helper}\n${directCall}; export const marker = 1;`;
    expect(setup(source).programCalls()).toHaveLength(1);
    expect(
      setup(source, {
        'src/consumer.ts': "void import('./entry');",
      }).programCalls(),
    ).toBeUndefined();
  });
});

describe('program全体の呼び出しから渡された引数', () => {
  const exported = `export ${helper}`;
  const first = {
    'src/first.ts': `import { run } from './entry'; ${directCall};`,
  };
  const objectParameter = `
    export function run(label: string, { callback }: { callback?: () => void }) {
      callback?.();
    }
  `;
  const firstObject = {
    'src/first.ts': `import { run } from './entry'; run('first', { callback: () => {} });`,
  };

  it.each([
    {
      name: '型のみimportした関数',
      source: "import { type save } from './actions'; run('second', save);",
      targetKind: ts.SyntaxKind.FunctionDeclaration,
    },
    {
      name: 'constructorを持つclass',
      source: "class Save { constructor() {} } run('second', Save);",
      targetKind: ts.SyntaxKind.Constructor,
    },
  ])('$nameを1か所でも渡すと全供給元を確定しない', ({ source, targetKind }) => {
    const { index, programCalls, programCallbacks } = setup(exported, {
      ...first,
      'src/actions.ts': 'export function save() {}',
      'src/second.ts': `import { run } from './entry'; ${source}`,
    });
    const calls = programCalls();
    expect(calls).toHaveLength(2);
    const value = calls?.find((call) =>
      call.getSourceFile().fileName.endsWith('/src/second.ts'),
    )?.arguments[1];
    if (isNil(value)) throw new Error('供給元の引数がありません。');
    const symbol = index.valueSymbol(value);
    const target = isNil(symbol) ? undefined : index.resolveSymbol(symbol);
    expect(target?.node.kind).toBe(targetKind);
    expect(programCallbacks()).toBeUndefined();
  });

  it('関数でも識別子でもない値を1か所でも渡すと全供給元を確定しない', () => {
    const { programCalls, programCallbacks } = setup(exported, {
      ...first,
      'src/second.ts': "import { run } from './entry'; run('second', 42);",
    });
    expect(programCalls()).toHaveLength(2);
    expect(programCallbacks()).toBeUndefined();
  });

  it('1か所でもobject literal以外の分割代入元があると全供給元を確定しない', () => {
    const { programCalls, programCallbacks } = setup(objectParameter, {
      ...firstObject,
      'src/second.ts': `import { run } from './entry';
        const options = { callback: () => {} };
        run('second', options);`,
    });
    expect(programCalls()).toHaveLength(2);
    expect(programCallbacks(true)).toBeUndefined();
  });

  it('引数を省略できるのはoptional callとして読んだ場合だけ', () => {
    const { programCalls, programCallbacks } = setup(exported, {
      ...first,
      'src/second.ts': "import { run } from './entry'; run('second');",
    });
    expect(programCalls()).toHaveLength(2);
    expect(programCallbacks()).toBeUndefined();
    expect(programCallbacks(true)?.map((value) => value.getText())).toEqual([
      '() => {}',
    ]);
  });

  it('対象位置の後ろにだけspread引数があっても供給元を確定しない', () => {
    const { programCalls, programCallbacks } = setup(
      `export function run(label: string, callback?: () => void, ...extra: string[]) { callback?.(); }`,
      {
        ...first,
        'src/second.ts': `import { run } from './entry';
          const extra = ['tail'] as const;
          run('second', () => {}, ...extra);`,
      },
    );
    expect(programCalls()).toHaveLength(2);
    expect(programCallbacks()).toBeUndefined();
  });

  it('分割代入のobject引数自体が省略される場合はoptional callでも確定しない', () => {
    const { programCalls, programCallbacks } = setup(objectParameter, {
      ...firstObject,
      'src/second.ts': "import { run } from './entry'; run('second');",
    });
    expect(programCalls()).toHaveLength(2);
    expect(programCallbacks(true)).toBeUndefined();
  });

  it('全ての値が関数でも分割代入元に同じキーが重複すると確定しない', () => {
    const { programCalls, programCallbacks } = setup(objectParameter, {
      ...firstObject,
      'src/second.ts': `import { run } from './entry';
        run('second', { callback: () => {}, callback: function () {} });`,
    });
    expect(programCalls()).toHaveLength(2);
    expect(programCallbacks()).toBeUndefined();
  });
});

describe('直接呼び出しの引数', () => {
  it('指定位置のアロー関数と関数式を集める', () => {
    const { calls } = setup(`
      ${helper}
      ${directCall};
      run('second', function () {});
    `);
    const sites = calls();
    if (isNil(sites)) throw new Error('直接呼び出しがありません。');
    expect(collectInlineArguments(sites, 1)?.map((node) => node.kind)).toEqual([
      ts.SyntaxKind.ArrowFunction,
      ts.SyntaxKind.FunctionExpression,
    ]);
  });

  it.each([
    ['変数の識別子を渡す', `const named = () => {}; run('second', named);`],
    [
      '引数をそのまま渡す',
      `function forward(next: () => void) { run('second', next); }`,
    ],
    ['指定位置の引数がない', `run('second');`],
    [
      'spread引数がある',
      `const labels = ['second'] as const; run(...labels, () => {});`,
    ],
    [
      'awaitの結果を渡す',
      `async function second() { run('second', await (() => {})); }`,
    ],
  ])('1か所でも%s場合は引数を確定しない', (_name, source) => {
    const { calls, callbacks } = setup(`${helper}\n${directCall};\n${source}`);
    const sites = calls();
    expect(sites).toHaveLength(2);
    if (isNil(sites)) throw new Error('直接呼び出しがありません。');
    expect(collectInlineArguments(sites, 1)).toBeUndefined();
    expect(callbacks()).toBeUndefined();
  });
});

describe('呼び出し元から確定できる引数の宣言', () => {
  it.each([
    [
      '分割代入の引数',
      `function run({ callback }: (() => void) & { callback?: () => void }) {}
       run(() => {});`,
    ],
    [
      'rest引数',
      'function run(...callbacks: (() => void)[]) {} run(() => {});',
    ],
    [
      'メソッドの引数',
      `const runner = { run(callback: () => void) {} }; runner.run(() => {});`,
    ],
    [
      '本体のない関数の引数',
      'declare function run(callback: () => void): void; run(() => {});',
    ],
    [
      'this引数',
      'function run(this: void, callback: () => void) {} run(() => {});',
    ],
    [
      'var で再宣言される引数',
      `function run(callback: () => void) { var callback = () => {}; }
       run(() => {});`,
    ],
  ])('%sは渡された関数に解決しない', (_name, source) => {
    expect(setup(source).firstParameter()).toBeUndefined();
  });

  it('this引数を数えずにコールバックの位置を特定する', () => {
    const { callbacks } = setup(`
      function run(this: void, callback: () => void) { callback(); }
      run(() => {});
    `);
    expect(callbacks()?.map((callback) => callback.getText())).toEqual([
      '() => {}',
    ]);
  });

  it('入れ子の同名引数への代入があっても外側の引数を解決する', () => {
    const { callbacks } = setup(`
      const f = () => {};
      function run(label: string, callback: () => void) {
        function inner(callback: () => void) { callback = f; }
        callback();
      }
      ${directCall};
    `);
    expect(callbacks()?.map((callback) => callback.getText())).toEqual([
      '() => {}',
    ]);
  });

  it.each([
    ['通常の代入', 'callback = f;'],
    ['null合体代入', 'callback ??= f;'],
    ['配列の分割代入', '[callback] = [f];'],
    [
      'オブジェクトの省略記法による分割代入',
      '({ callback } = { callback: f });',
    ],
    ['入れ子の関数内での代入', 'function replace() { callback = f; }'],
    ['後置インクリメント', 'callback++;'],
  ])('%sで書き換わる引数は渡された関数に解決しない', (_name, write) => {
    const { calls, callbacks } = setup(`
      const f = () => {};
      function run(label: string, callback?: () => void) {
        ${write}
        callback?.();
      }
      ${directCall};
    `);
    const sites = calls();
    if (isNil(sites)) throw new Error('直接呼び出しがありません。');
    expect(collectInlineArguments(sites, 1)).toHaveLength(1);
    expect(callbacks()).toBeUndefined();
  });
});

describe('forCall', () => {
  it('その場の関数を引数に持たない直接呼び出しでは結び付けを作らない', () => {
    const { callBindings } = setup(`
      function run(callback: () => void) { callback(); }
      const named = () => {};
      run(named);
    `);
    expect(callBindings()).toBeUndefined();
  });

  it('公開された補助関数では、直接渡されたその場の関数を結び付けない', () => {
    const { callBindings } = setup(`
      export function run(callback: () => void) { callback(); }
      run(() => {});
    `);
    expect(callBindings()).toBeUndefined();
  });

  it('thisを除いた引数位置でその場の関数を結び付ける', () => {
    const { callBindings } = setup(`
      function run(this: void, label: string, callback: () => void) { callback(); }
      run('label', () => {});
    `);
    expect(
      Array.from(callBindings() ?? [], ([symbol, callback]) => [
        symbol.getName(),
        callback.getText(),
      ]),
    ).toEqual([['callback', '() => {}']]);
  });

  it('同じ呼び出しでも書き込まれる引数には結び付けを作らない', () => {
    const { callBindings } = setup(`
      function run(stable: () => void, replaced: () => void) {
        replaced = () => {};
        stable();
        replaced();
      }
      run(() => 1, () => 2);
    `);
    expect(
      Array.from(callBindings() ?? [], ([symbol, callback]) => [
        symbol.getName(),
        callback.getText(),
      ]),
    ).toEqual([['stable', '() => 1']]);
  });
});
