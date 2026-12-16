import { describe, expect, it } from 'vitest';

import {
  buildRunState,
  collectRelevantFiles,
  computeBaseKey,
  computeHeadKeys,
  digestEnvironment,
} from './incremental';

/** `依存先: [依存元...]` の形で preview-stats.json の modules を作る。 */
const stats = (graph: Record<string, string[]>) => ({
  modules: Object.entries(graph).map(([name, importers]) => ({
    name: name.startsWith('./') ? name : `./${name}`,
    reasons: importers.map((importer) => ({ moduleName: `./${importer}` })),
  })),
});

const story = (id: string, file: string) => ({
  id,
  title: `Pages/${id}`,
  name: id,
  importPath: `./${file}`,
  type: 'story',
});

const STATS = stats({
  'src/Button.tsx': ['src/Button.stories.tsx', 'src/Page.tsx'],
  'src/Page.tsx': ['src/Page.stories.tsx'],
  'src/Badge.tsx': ['src/Badge.stories.tsx'],
  'src/icon.svg?react': ['src/Badge.tsx'],
  'src/globals.css': ['.storybook/preview.ts'],
  './node_modules/react/index.js': ['src/Button.tsx'],
  'src/Button.stories.tsx': [],
  'src/Page.stories.tsx': [],
  'src/Badge.stories.tsx': [],
  '.storybook/preview.ts': [],
  'scripts/unused.ts': [],
});

const INDEX = {
  entries: {
    button: story('button', 'src/Button.stories.tsx'),
    page: story('page', 'src/Page.stories.tsx'),
    badge: story('badge', 'src/Badge.stories.tsx'),
  },
};

const BLOBS = new Map([
  ['src/Button.tsx', '1'],
  ['src/Page.tsx', '2'],
  ['src/Badge.tsx', '3'],
  ['src/Button.stories.tsx', '4'],
  ['src/Page.stories.tsx', '5'],
  ['src/Badge.stories.tsx', '6'],
  ['panda.config.ts', '7'],
  ['README.md', '8'],
  ['src/globals.css', '10'],
  ['src/icon.svg', '11'],
]);

const keys = (blobs = BLOBS, environment = 'env') =>
  computeHeadKeys({ stats: STATS, index: INDEX, blobs, environment });

describe('collectRelevantFiles', () => {
  it('Story と preview が依存するリポジトリのファイルだけを集める', () => {
    expect(collectRelevantFiles(STATS, INDEX)).toEqual([
      '.storybook/preview.ts',
      'src/Badge.stories.tsx',
      'src/Badge.tsx',
      'src/Button.stories.tsx',
      'src/Button.tsx',
      'src/Page.stories.tsx',
      'src/Page.tsx',
      'src/globals.css',
      'src/icon.svg',
    ]);
  });
});

describe('computeHeadKeys', () => {
  it('依存するファイルが変わった Story だけ鍵が変わる', () => {
    const before = keys();
    const after = keys(new Map([...BLOBS, ['src/Button.tsx', '9']]));

    expect(after.get('button')).not.toBe(before.get('button'));
    expect(after.get('page')).not.toBe(before.get('page'));
    expect(after.get('badge')).toBe(before.get('badge'));
  });

  it('クエリ付きで読むファイル（?react など）の変更も、その Story の鍵を変える', () => {
    const before = keys();
    const after = keys(new Map([...BLOBS, ['src/icon.svg', '12']]));

    expect(after.get('badge')).not.toBe(before.get('badge'));
    expect(after.get('button')).toBe(before.get('button'));
  });

  it('画面に関わらないファイルの変更では鍵が変わらない', () => {
    const after = keys(new Map([...BLOBS, ['README.md', '9']]));

    expect(after).toEqual(keys());
  });

  it('全件扱いの入力や撮り方が変われば、すべての鍵が変わる', () => {
    const before = keys();
    for (const after of [
      keys(new Map([...BLOBS, ['panda.config.ts', '9']])),
      // preview が読む CSS は全 Story に効く
      keys(new Map([...BLOBS, ['src/globals.css', '9']])),
      keys(BLOBS, 'other'),
    ])
      for (const id of ['button', 'page', 'badge'])
        expect(after.get(id)).not.toBe(before.get(id));
  });
});

describe('computeBaseKey', () => {
  it('比較元の SHA・Story・撮り方で決まる', () => {
    const key = computeBaseKey({
      baseSha: 'a',
      storyId: 'page',
      environment: 'env',
    });

    expect(
      computeBaseKey({ baseSha: 'a', storyId: 'page', environment: 'env' }),
    ).toBe(key);
    expect(
      computeBaseKey({ baseSha: 'b', storyId: 'page', environment: 'env' }),
    ).not.toBe(key);
    expect(
      computeBaseKey({ baseSha: 'a', storyId: 'button', environment: 'env' }),
    ).not.toBe(key);
    expect(
      computeBaseKey({ baseSha: 'a', storyId: 'page', environment: 'x' }),
    ).not.toBe(key);
  });
});

describe('buildRunState', () => {
  it('次の判定に使う正規表現は、全件扱いの入力・Story のファイル・撮影の道具を拾う', () => {
    const state = buildRunState({
      headSha: 'h',
      baseSha: 'b',
      stats: STATS,
      index: INDEX,
      complete: true,
    });
    const patterns = state.triggerPatterns.map((source) => new RegExp(source));

    expect(patterns.some((pattern) => pattern.test('panda.config.ts'))).toBe(
      true,
    );
    expect(
      patterns.some((pattern) => pattern.test('src/New.stories.tsx')),
    ).toBe(true);
    expect(
      patterns.some((pattern) =>
        pattern.test('scripts/e2e/pr-artifacts/visual-diff/capture.ts'),
      ),
    ).toBe(true);
    expect(
      patterns.some((pattern) =>
        pattern.test('.github/workflows/pr-visual-diff.yml'),
      ),
    ).toBe(true);
    expect(patterns.some((pattern) => pattern.test('README.md'))).toBe(false);
  });
});

describe('digestEnvironment', () => {
  it('撮影の道具・lockfile・ランナーのイメージで変わり、ほかのファイルでは変わらない', () => {
    const blobs = new Map([
      ['scripts/e2e/pr-artifacts/visual-diff/capture.ts', '1'],
      ['scripts/e2e/pr-artifacts/visual-diff/compare.ts', '2'],
      ['pnpm-lock.yaml', '3'],
      ['README.md', '4'],
    ]);
    const digest = digestEnvironment(blobs, 'image-1');

    expect(
      digestEnvironment(new Map([...blobs, ['README.md', '9']]), 'image-1'),
    ).toBe(digest);
    expect(digestEnvironment(blobs, 'image-2')).not.toBe(digest);
    for (const path of [
      'scripts/e2e/pr-artifacts/visual-diff/capture.ts',
      'scripts/e2e/pr-artifacts/visual-diff/compare.ts',
      'pnpm-lock.yaml',
    ])
      expect(
        digestEnvironment(new Map([...blobs, [path, '9']]), 'image-1'),
      ).not.toBe(digest);
  });
});
