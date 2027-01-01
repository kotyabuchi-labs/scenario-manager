import { afterEach, describe, expect, it } from 'vitest';

import { readCriteriaLinks, readCriteriaLinksFromFiles } from './criteriaLinks';
import { getTestProjects } from './testClassification';

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FILE = 'example.test.tsx';
const OPTIONS = "{ meta: { criteria: ['sample.feature.add'] } }";
const roots: string[] = [];

const createRoot = () => {
  const root = mkdtempSync(join(tmpdir(), 'e2e-criteria-links-'));
  roots.push(root);
  return root;
};

const readFixture = (source: string) => {
  const root = createRoot();
  writeFileSync(join(root, FILE), source, 'utf8');
  return readCriteriaLinksFromFiles(root, [FILE]);
};

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true });
});

describe('meta.criteria の読み取り', () => {
  it('criteriaを付けたitとtestの場所と名前をIDごとに返す', () => {
    const { links, problems } = readFixture(`
describe('グループ', () => {
  it('追加', { meta: { ledger: {}, criteria: ['sample.feature.add', 'sample.feature.add.saved'] } }, () => <div />);
  test('再追加', ${OPTIONS}, () => {});
  it.skip(dynamicName, { meta: { ledger: {} } }, () => {});
  test('指定なし', () => {});
});`);

    expect(problems).toEqual([]);
    expect(links).toEqual([
      { file: FILE, line: 3, name: '追加', id: 'sample.feature.add' },
      { file: FILE, line: 3, name: '追加', id: 'sample.feature.add.saved' },
      { file: FILE, line: 4, name: '再追加', id: 'sample.feature.add' },
    ]);
  });

  it.each([
    'ids',
    "['sample.feature.add', ...ids]",
    '[`sample.feature.add`]',
    '[id]',
  ])('criteriaの値 %s を拒否する', (value) => {
    const { links, problems } = readFixture(
      `\nit('追加', { meta: { criteria: ${value} } }, () => {});`,
    );

    expect(links).toEqual([]);
    expect(problems).toEqual([
      {
        file: FILE,
        line: 2,
        message: 'meta.criteria は文字列リテラルの配列にする',
      },
    ]);
  });

  it.each([
    'it.skip',
    'it.only',
    'it.todo',
    'it.fails',
    'it.each([1])',
    'it.each`value\n${1}`',
    'it.skipIf(true)',
    'it.runIf(false)',
    "it['skip']",
    'test.skip',
    'test.only',
    'test.todo',
    'test.fails',
    'test.each([1])',
    'test.skipIf(true)',
    'test.runIf(false)',
    'describe',
    'describe.skip',
    'describe.each([1])',
    'suite',
  ])('%s に付いたcriteriaを拒否する', (callee) => {
    const { links, problems } = readFixture(
      `\n${callee}('追加', ${OPTIONS}, () => {});`,
    );

    expect(links).toEqual([]);
    expect(problems).toEqual([
      {
        file: FILE,
        line: 2,
        message:
          'meta.criteria は修飾なしの it または test に付ける: sample.feature.add',
      },
    ]);
  });

  it('skipされたsuiteの中ではcriteriaを数えない', () => {
    const { links, problems } = readFixture(
      `describe.skip('グループ', () => {\n  it('追加', ${OPTIONS}, () => {});\n});`,
    );

    expect(links).toEqual([]);
    expect(problems).toEqual([
      {
        file: FILE,
        line: 2,
        message:
          'meta.criteria は実行対象の it または test に付ける: sample.feature.add',
      },
    ]);
  });

  it.each([
    [
      '別名の suite の中',
      `const describeIfKey = hasKey ? describe : describe.skip;
describeIfKey('グループ', () => { it('追加', ${OPTIONS}, () => {}); });`,
    ],
    ['条件の中', `if (hasKey) {\n it('追加', ${OPTIONS}, () => {}); }`],
    [
      '繰り返しの中',
      `for (const item of items) {\n it('追加', ${OPTIONS}, () => {}); }`,
    ],
    [
      'ほかの関数の中',
      `const define = () => {\n it('追加', ${OPTIONS}, () => {}); };`,
    ],
    [
      '途中で抜ける suite の、抜けたあと',
      `describe('グループ', () => { if (!hasKey) return;\n it('追加', ${OPTIONS}, () => {}); });`,
    ],
    [
      'options で止めた suite の中',
      `describe('グループ', { skip: true }, () => {\n it('追加', ${OPTIONS}, () => {}); });`,
    ],
    [
      '条件付きの suite の内側の suite の中',
      `describe.runIf(hasKey)('外', () => { describe('内', () => {
it('追加', ${OPTIONS}, () => {}); }); });`,
    ],
  ])('%sのcriteriaは、流れないことがあるので数えない', (_case, source) => {
    const { links, problems } = readFixture(source);

    expect(links).toEqual([]);
    expect(problems).toEqual([
      {
        file: FILE,
        line: 2,
        message:
          'meta.criteria は実行対象の it または test に付ける: sample.feature.add',
      },
    ]);
  });

  it.each([
    'skip',
    'todo',
    'fails',
    'only',
  ])('optionsに %s を付けたテストは数えない', (option) => {
    const { links, problems } = readFixture(
      `it('追加', { ${option}: true, meta: { criteria: ['sample.feature.add'] } }, () => {});`,
    );

    expect(links).toEqual([]);
    expect(problems).toMatchObject([
      { line: 1, message: expect.stringContaining('実行対象') },
    ]);
  });

  it.each([
    '(ctx) => { ctx.skip(); }',
    '(ctx) => { if (!hasKey) ctx.skip(hasKey); }',
    "(ctx) => { ctx['skip'](); }",
    '({ skip }) => { skip(); }',
    '({ skip: stop }) => { stop(); }',
    '({ ...rest }) => { rest.skip(); }',
    'function (ctx) { ctx.skip(); }',
    '(ctx) => { const { skip } = ctx; skip(); }',
    '(ctx) => { stopWithoutKey(ctx); }',
    'run',
  ])('途中で止まりうる実行関数 %s のテストは数えない', (body) => {
    const { links, problems } = readFixture(`it('追加', ${OPTIONS}, ${body});`);

    expect(links).toEqual([]);
    expect(problems).toEqual([
      {
        file: FILE,
        line: 1,
        message:
          'meta.criteria を付けるテストは、途中で skip しない関数を直接書く',
      },
    ]);
  });

  it('skip以外のcontextを使うテストは数える', () => {
    const { links, problems } = readFixture(`
it('追加', ${OPTIONS}, ({ expect }) => { expect(1).toBe(1); });
it('再追加', ${OPTIONS}, (ctx) => { ctx.expect(list.skip).toBe(1); });
describe('準備のある suite', () => {
  const build = () => { return 1; };
  it('削除', ${OPTIONS}, () => { build(); });
});`);

    expect(problems).toEqual([]);
    expect(links).toHaveLength(3);
  });

  it.each([
    ['{ meta }', 'meta を静的に読めない'],
    ['{ meta: shared }', 'meta を静的に読めない'],
    ['{ ...options }', 'meta を静的に読めない'],
    ['options', 'meta を静的に読めない'],
    ['{ meta: { criteria } }', 'meta.criteria は文字列リテラルの配列にする'],
    ['{ meta: { ...base } }', 'meta を静的に読めない'],
    ['{ meta: { ...{ criteria: ids } } }', 'meta を静的に読めない'],
  ])('静的に読めない options の %s を報告する', (options, message) => {
    const { links, problems } = readFixture(
      `\nit('項目を追加する', ${options}, () => {});`,
    );

    expect(links).toEqual([]);
    expect(problems).toEqual([
      {
        file: FILE,
        line: 2,
        message: expect.stringContaining(message),
      },
    ]);
  });

  it('実行関数やcriteriaを含まないリテラルのoptionsを許す', () => {
    expect(
      readFixture(`
it('実行関数', callback);
it('タイムアウト指定', callback, 1000);
it('metaなし', { timeout: 1000 }, callback);
it('metaなしの展開', { ...{ timeout: 1000 } }, callback);
it('metaにほかの項目がある', { meta: { ledger: {} } }, callback);
it('metaにほかの項目だけを展開', { meta: { ...{ ledger: {} } } }, callback);
it('optionsにcriteria以外のmetaだけを展開', { ...{ meta: { ledger: {} } } }, callback);
it('metaに値が無い', { meta: undefined }, callback);
`),
    ).toEqual({ links: [], evidence: [], problems: [] });
  });

  it('文字列リテラルでないテスト名を拒否する', () => {
    const { links, problems } = readFixture(
      `\nit(dynamicName, ${OPTIONS}, () => {});`,
    );

    expect(links).toEqual([]);
    expect(problems).toEqual([
      {
        file: FILE,
        line: 2,
        message: 'meta.criteria を付けるテストの名前は文字列リテラルにする',
      },
    ]);
  });

  it('実行関数のないテストに付いたcriteriaを拒否する', () => {
    const { links, problems } = readFixture(`it('追加', ${OPTIONS});`);

    expect(links).toEqual([]);
    expect(problems).toEqual([
      {
        file: FILE,
        line: 1,
        message: 'meta.criteria を付けるテストに実行関数が必要',
      },
    ]);
  });

  it('形式違反のIDと同じテスト内の重複IDをそれぞれの行で報告する', () => {
    const { links, problems } = readFixture(`it('追加', { meta: { criteria: [
  'sample.feature.add',
  'sample.feature.add',
  'sample.feature',
] } }, () => {});
it('有効', ${OPTIONS}, () => {});`);

    expect(links).toEqual([
      { file: FILE, line: 6, name: '有効', id: 'sample.feature.add' },
    ]);
    expect(problems).toEqual([
      {
        file: FILE,
        line: 3,
        message: 'meta.criteria に重複した ID がある: sample.feature.add',
      },
      {
        file: FILE,
        line: 4,
        message: 'meta.criteria の ID の形式が不正: sample.feature',
      },
    ]);
  });

  it('読み込めないテストファイルを問題として返す', () => {
    expect(readCriteriaLinksFromFiles(createRoot(), [FILE])).toEqual({
      links: [],
      evidence: [],
      problems: [
        { file: FILE, line: 1, message: 'テストファイルを読み込めない' },
      ],
    });
  });
});

describe('meta.commonEvidence の読み取り', () => {
  it('criteriaとは別に、証拠のIDを場所と名前付きで返す', () => {
    const { links, evidence, problems } = readFixture(`
describe('グループ', () => {
  it('両方', { meta: { criteria: ['sample.feature.add'], commonEvidence: ['api-unavailable'] } }, () => {});
  it('2つの入口', { meta: { commonEvidence: ['home-signed-out', 'list-signed-out'] } }, () => {});
});`);

    expect(problems).toEqual([]);
    expect(links).toEqual([
      { file: FILE, line: 3, name: '両方', id: 'sample.feature.add' },
    ]);
    expect(evidence).toEqual([
      { file: FILE, line: 3, name: '両方', id: 'api-unavailable' },
      { file: FILE, line: 4, name: '2つの入口', id: 'home-signed-out' },
      { file: FILE, line: 4, name: '2つの入口', id: 'list-signed-out' },
    ]);
  });

  it.each([
    [
      "it('追加', { meta: { commonEvidence: ['api down'] } }, () => {});",
      'meta.commonEvidence の ID の形式が不正: api down',
    ],
    [
      "it('追加', { meta: { commonEvidence: ids } }, () => {});",
      'meta.commonEvidence は文字列リテラルの配列にする',
    ],
    [
      "it.each([1])('追加', { meta: { commonEvidence: ['api-down'] } }, () => {});",
      'meta.commonEvidence は修飾なしの it または test に付ける: api-down',
    ],
  ])('criteriaと同じ規則で %s を拒否する', (source, message) => {
    const { evidence, problems } = readFixture(source);

    expect(evidence).toEqual([]);
    expect(problems).toEqual([{ file: FILE, line: 1, message }]);
  });
});

describe('src のテストからの収集', () => {
  it('unit・unit-dom・componentだけを収集する', () => {
    const root = createRoot();
    const eligible = [
      'src/unit.test.ts',
      'src/components/blocks/SpeedDialFAB/__tests__/focus.test.ts',
      'src/component.test.tsx',
    ];
    const legacy = 'src/legacy.test.ts';
    const verified = 'src/verified.test.ts';
    const manifest = join(root, 'scripts/e2e/db-test-files.json');
    for (const file of [...eligible, legacy, verified]) {
      const path = join(root, file);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(
        path,
        `it('追加', { meta: { criteria: ['sample.feature.add'], commonEvidence: ['api-down'] } }, () => {});`,
        'utf8',
      );
    }
    mkdirSync(dirname(manifest), { recursive: true });
    writeFileSync(
      manifest,
      JSON.stringify({
        schemaVersion: 1,
        files: [{ path: legacy, reason: '既存の統合テスト', legacyRisks: [] }],
        verifiedFiles: [{ path: verified, reason: '台帳にある統合テスト' }],
        mockedFiles: [],
      }),
      'utf8',
    );

    const { links, evidence, problems } = readCriteriaLinks(root);
    expect(problems).toEqual([]);
    expect(links.map(({ file }) => file).sort()).toEqual(eligible.sort());
    expect(evidence.map(({ file, layer }) => [file, layer]).sort()).toEqual(
      links.map(({ file, layer }) => [file, layer]).sort(),
    );
  });

  it('リポジトリのsrc配下の全テストを問題なく読み取る', () => {
    const root = fileURLToPath(new URL('../../', import.meta.url));
    const start = performance.now();
    const files = Object.values(getTestProjects(root)).flat();
    const { problems } = readCriteriaLinksFromFiles(root, files);
    const elapsedMs = (performance.now() - start).toFixed(1);
    process.stdout.write(
      `criteriaLinks の全件収集（分類込み）: ${elapsedMs} ms\n`,
    );

    expect(problems).toEqual([]);
    // src の全テストを構文解析するので、混み合った CI では既定の5秒を超える
  }, 30_000);
});

it('meta.criteria で検証条件を指すときだけ # と条件 ID を認める', () => {
  const ref = 'sample.feature.add#signed-in';
  const result = readFixture(
    `it('追加', { meta: { criteria: ['${ref}'] } }, () => {});`,
  );
  expect(result.links.map((l) => l.id)).toEqual([ref]);
  expect(result.problems).toEqual([]);
  const invalid = readFixture(
    `it('追加', { meta: { criteria: ['${ref}#unknown'] } }, () => {});`,
  );
  expect(invalid.problems).toHaveLength(1);
});
