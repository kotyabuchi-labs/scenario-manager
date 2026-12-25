import { describe, expect, it } from 'vitest';

import { isE2eToolsTestPath } from './e2eToolsScope';
import {
  findRepositoryRootAccess,
  REPOSITORY_ROOT_TESTS_WITHOUT_SOURCE,
  SOURCE_READING_TESTS,
} from './e2eToolsSourceReaders';

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const TEST_FILE = 'scripts/e2e/example.test.ts';

// vitest.config.ts の include・exclude と同じファイルを作業ツリーから集める。
const listTestFiles = (directory: string): string[] =>
  readdirSync(join(ROOT, directory), { withFileTypes: true }).flatMap(
    (entry) => {
      const path = `${directory}/${entry.name}`;
      if (entry.isDirectory()) return listTestFiles(path);
      return entry.isFile() && isE2eToolsTestPath(path) ? [path] : [];
    },
  );

describe('findRepositoryRootAccess', () => {
  it.each([
    'const root = process.cwd();',
    "new URL('../../package.json', import.meta.url);",
    'new URL(`../../package.json`, import.meta.url);',
    'new URL(`../../${REQUIREMENTS_DIR}/${VOTE_FILE}`, import.meta.url);',
    'new URL(`./${unknownPath}`, import.meta.url);',
    "await import('../../vitest.setup');",
    "vi.mock('../../e2e/fixtures/sharedSeedContext', factory);",
    "await vi.importActual<typeof moduleType>('../../vitest.setup');",
    "vi.doMock('../../next.config', factory);",
  ])('ルートを参照する書き方を拾う (%s)', (source) => {
    expect(findRepositoryRootAccess(TEST_FILE, source)).toBe(true);
  });

  it.each([
    "new URL('./ci.ts', import.meta.url);",
    'new URL(`./${`ci`}.ts`, import.meta.url);',
    "new URL('../../package.json', fixtureUrl);",
    "await import('./source');",
    "await import('node:fs/promises');",
    "vi.mock('@supabase/supabase-js', factory);",
    "vi.mock('./gateQueue', factory);",
    "await vi.importActual('./ledger');",
    "vi.doMock('./source', factory);",
  ])('ルートを参照しない書き方は拾わない (%s)', (source) => {
    expect(findRepositoryRootAccess(TEST_FILE, source)).toBe(false);
  });

  it('ネストしたテストのディレクトリから参照先を解決する', () => {
    expect(
      findRepositoryRootAccess(
        'scripts/e2e/extractors/example.test.ts',
        "new URL('../ci.ts', import.meta.url);",
      ),
    ).toBe(false);
    expect(
      findRepositoryRootAccess(
        'scripts/e2e/extractors/example.test.ts',
        "new URL('../../e2e-other/example.ts', import.meta.url);",
      ),
    ).toBe(true);
  });
});

describe('リポジトリを参照するテストの宣言', () => {
  const testFiles = listTestFiles('scripts/e2e');
  const knownTestFiles = new Set(testFiles);
  const sourceTests = SOURCE_READING_TESTS.map(({ file }) => file);
  const otherRootTests = REPOSITORY_ROOT_TESTS_WITHOUT_SOURCE.map(
    ({ file }) => file,
  );

  it('両方の宣言が対象のテストを重複なしでパス順に並べている', () => {
    for (const entries of [
      SOURCE_READING_TESTS,
      REPOSITORY_ROOT_TESTS_WITHOUT_SOURCE,
    ]) {
      const paths = entries.map(({ file }) => file);
      expect(paths).toEqual([...new Set(paths)].sort());
      for (const { file, reason } of entries) {
        expect(
          knownTestFiles.has(file),
          `${file} は検査の対象に含まれていません。`,
        ).toBe(true);
        expect(reason.trim(), `${file} の宣言に理由がありません。`).not.toBe(
          '',
        );
      }
    }
    expect(sourceTests.filter((file) => otherRootTests.includes(file))).toEqual(
      [],
    );
  });

  it('ルートを参照するテストをちょうど一方の一覧に載せる', () => {
    const accessed = new Set(
      testFiles.filter((file) =>
        findRepositoryRootAccess(file, readFileSync(join(ROOT, file), 'utf8')),
      ),
    );
    for (const file of accessed) {
      expect(
        Number(sourceTests.includes(file)) +
          Number(otherRootTests.includes(file)),
        `${file} はリポジトリのルートを参照しています。src/ か docs/ を読むなら SOURCE_READING_TESTS に、読まないなら REPOSITORY_ROOT_TESTS_WITHOUT_SOURCE に理由を添えて足してください。`,
      ).toBe(1);
    }
    for (const file of otherRootTests) {
      expect(
        accessed.has(file),
        `${file} はリポジトリのルートを参照していません。REPOSITORY_ROOT_TESTS_WITHOUT_SOURCE から削除してください。`,
      ).toBe(true);
    }
  });
});
