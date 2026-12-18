import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { runCachedBuild } from './cachedBuild';
import { computeBuildKey } from './cachedBuildKey';
import { storybookTestServerMarker } from './storybookTestServer';

import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import type { BuildEnvironment, BuildTarget } from './cachedBuildKey';

const NEXT_ENV = { SCENARIO_E2E_BUILD: '1', NODE_ENV: 'production' };
const NEXT_KEY = '.next-e2e/e2e-build-key.json';
const STORYBOOK_KEY =
  'node_modules/.cache/storybook-browser-tests.build-key.json';

let root: string;

const put = async (path: string, contents: string) => {
  await mkdir(dirname(join(root, path)), { recursive: true });
  await writeFile(join(root, path), contents);
};

const exists = async (path: string) => {
  try {
    await readFile(join(root, path));
    return true;
  } catch {
    return false;
  }
};

/** ビルドの代わりに成果物だけを書く。 */
const fakeBuild = (buildId = 'build-1') =>
  vi.fn(async (target: BuildTarget) => {
    if (target === 'next') await put('.next-e2e/BUILD_ID', buildId);
    else
      await put('node_modules/.cache/storybook-browser-tests/index.json', '{}');
    return 0;
  });

const run = (
  target: BuildTarget,
  build: ReturnType<typeof fakeBuild>,
  env: BuildEnvironment = NEXT_ENV,
) => runCachedBuild({ root, target, env, build, write: () => undefined });

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'cached-build-'));
  await put('package.json', '{}');
  await put('src/app/page.tsx', 'export default 1;');
  await put('e2e/home.spec.ts', 'test');
  await put('scripts/e2e/tool.ts', 'tool');
  await put('scripts/e2e/verificationContext.ts', 'context');
  await put('.storybook/preview.ts', 'preview');
  await put('.storybook/tests/home.spec.ts', 'story test');
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('ビルドの鍵', () => {
  const keyAfter = async (
    target: BuildTarget,
    change: () => Promise<void>,
    env: BuildEnvironment = NEXT_ENV,
  ) => {
    const before = await computeBuildKey(root, target, NEXT_ENV);
    await change();
    return [before, await computeBuildKey(root, target, env)] as const;
  };

  it('アプリのソースを変えると変わる', async () => {
    const [before, after] = await keyAfter('next', () =>
      put('src/app/page.tsx', 'export default 2;'),
    );
    expect(after).not.toBe(before);
  });

  it.each([
    ['e2e/home.spec.ts', 'next'],
    ['scripts/e2e/tool.ts', 'next'],
    ['scripts/e2e/tool.ts', 'storybook'],
    ['.storybook/preview.ts', 'next'],
    ['.storybook/tests/home.spec.ts', 'storybook'],
  ] as const)('%s の変更では %s の鍵は変わらない', async (path, target) => {
    const [before, after] = await keyAfter(target, () => put(path, '変更'));
    expect(after).toBe(before);
  });

  it.each([
    '.storybook/preview.ts',
    'scripts/e2e/verificationContext.ts',
  ])('Storybookの設定 %s を変えるとstorybookの鍵が変わる', async (path) => {
    const [before, after] = await keyAfter('storybook', () =>
      put(path, '変更'),
    );
    expect(after).not.toBe(before);
  });

  it('dotenvの内容や公開する環境変数の値を変えると変わる', async () => {
    const [before, withDotenv] = await keyAfter('next', () =>
      put('.env.local', 'NEXT_PUBLIC_SUPABASE_URL=http://a'),
    );
    expect(withDotenv).not.toBe(before);
    const withVariable = await computeBuildKey(root, 'next', {
      ...NEXT_ENV,
      NEXT_PUBLIC_SUPABASE_URL: 'http://b',
    });
    expect(withVariable).not.toBe(withDotenv);
    const withOther = await computeBuildKey(root, 'next', {
      ...NEXT_ENV,
      UNRELATED: 'x',
    });
    expect(withOther).toBe(withDotenv);
  });

  it('入力にシンボリックリンクがあれば止める', async (context) => {
    try {
      await symlink(join(root, 'package.json'), join(root, 'src/link.ts'));
    } catch {
      context.skip();
    }
    await expect(computeBuildKey(root, 'next', NEXT_ENV)).rejects.toThrow(
      'symlink',
    );
  });
});

describe('ビルドの使い回し', () => {
  it('入力と成果物が前回と同じならビルドしない', async () => {
    await run('next', fakeBuild());
    const build = fakeBuild();
    expect(await run('next', build)).toBe(0);
    expect(build).not.toHaveBeenCalled();
  });

  it('storybookも同じ入力ならビルドしない', async () => {
    await run('storybook', fakeBuild());
    const build = fakeBuild();
    await run('storybook', build);
    expect(build).not.toHaveBeenCalled();
    expect(await exists(STORYBOOK_KEY)).toBe(true);
  });

  it.each([
    ['入力が変わった', () => put('src/app/page.tsx', 'export default 3;')],
    ['成果物が無い', () => rm(join(root, '.next-e2e/BUILD_ID'))],
    ['BUILD_IDが記録と違う', () => put('.next-e2e/BUILD_ID', 'other')],
    ['記録が壊れている', () => put(NEXT_KEY, '{')],
    [
      '記録の形式が違う',
      () => put(NEXT_KEY, JSON.stringify({ schemaVersion: 0 })),
    ],
  ])('%sときはビルドする', async (_, change) => {
    await run('next', fakeBuild());
    await change();
    const build = fakeBuild();
    await run('next', build);
    expect(build).toHaveBeenCalledOnce();
  });

  it.each([
    { CI: 'true' },
    { E2E_FORCE_BUILD: '1' },
  ])('%o のときは必ずビルドする', async (extra) => {
    await run('next', fakeBuild());
    const build = fakeBuild();
    await run('next', build, { ...NEXT_ENV, ...extra });
    expect(build).toHaveBeenCalledOnce();
  });

  it('ビルドが失敗したら終了コードを返し、前回の記録も残さない', async () => {
    await run('next', fakeBuild());
    await put('src/app/page.tsx', 'export default 4;');
    const failed = vi.fn(async () => 2);
    expect(await run('next', failed)).toBe(2);
    expect(await exists(NEXT_KEY)).toBe(false);
  });

  it('ビルド中に入力が変わったら記録を残さない', async () => {
    const build = vi.fn(async (target: BuildTarget) => {
      await fakeBuild()(target);
      await put('src/app/page.tsx', 'ビルド中の変更');
      return 0;
    });
    expect(await run('next', build)).toBe(0);
    expect(await exists(NEXT_KEY)).toBe(false);
  });

  it('記録には環境変数やdotenvの値を書かない', async () => {
    await put('.env.local', 'SECRET_VALUE=do-not-store');
    await run('next', fakeBuild(), {
      ...NEXT_ENV,
      NEXT_PUBLIC_SUPABASE_URL: 'http://public-value',
    });
    const record = await readFile(join(root, NEXT_KEY), 'utf8');
    expect(record).not.toContain('do-not-store');
    expect(record).not.toContain('public-value');
  });

  const wrongOutputs: [BuildEnvironment, string][] = [
    [{ NODE_ENV: 'production' }, 'SCENARIO_E2E_BUILDが無い'],
    [{ ...NEXT_ENV, SCENARIO_E2E_RUN_ID: 'abcdef012345' }, '隔離実行の中'],
  ];
  it.each(
    wrongOutputs,
  )('nextは出力先が違う %o （%s）では止める', async (env) => {
    const build = fakeBuild();
    await expect(run('next', build, env)).rejects.toThrow('SCENARIO_E2E_BUILD');
    expect(build).not.toHaveBeenCalled();
  });
});

describe('Storybookのテスト用サーバーの印', () => {
  const marker = () =>
    `node_modules/.cache/storybook-browser-tests/${storybookTestServerMarker(root)}`;

  it('ビルドしたあと、出力にこのworktreeの印を書く', async () => {
    await run('storybook', fakeBuild(), {});
    expect(await exists(marker())).toBe(true);
  });

  it('出力を使い回すときも、消えた印を書き直す', async () => {
    await run('storybook', fakeBuild(), {});
    await rm(join(root, marker()));
    const build = fakeBuild();
    await run('storybook', build, {});
    expect(build).not.toHaveBeenCalled();
    expect(await exists(marker())).toBe(true);
  });

  it('ビルドが失敗したら印を書かない', async () => {
    await run(
      'storybook',
      vi.fn(async () => 1),
      {},
    );
    expect(await exists(marker())).toBe(false);
  });

  it('nextのビルドには印を書かない', async () => {
    await run('next', fakeBuild());
    expect(await exists(marker())).toBe(false);
  });
});
