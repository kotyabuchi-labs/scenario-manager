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
    ['{ meta }', 'meta.criteria の有無を静的に読めない'],
    ['{ meta: shared }', 'meta.criteria を静的に読めない'],
    ['{ ...options }', 'meta.criteria の有無を静的に読めない'],
    ['options', 'meta.criteria の有無を静的に読めない'],
    ['{ meta: { criteria } }', 'meta.criteria は文字列リテラルの配列にする'],
    ['{ meta: { ...base } }', 'meta.criteria を静的に読めない'],
    ['{ meta: { ...{ criteria: ids } } }', 'meta.criteria を静的に読めない'],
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
    ).toEqual({ links: [], problems: [] });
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
      problems: [
        { file: FILE, line: 1, message: 'テストファイルを読み込めない' },
      ],
    });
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
      writeFileSync(path, `it('追加', ${OPTIONS}, () => {});`, 'utf8');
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

    const { links, problems } = readCriteriaLinks(root);
    expect(problems).toEqual([]);
    expect(links.map(({ file }) => file).sort()).toEqual(eligible.sort());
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
  });
});
