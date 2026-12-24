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

import type { BuildEnvironment } from './cachedBuildKey';

const ENV = { NODE_ENV: 'production' };
const OUTPUT = 'node_modules/.cache/storybook-browser-tests';
const KEY = `${OUTPUT}.build-key.json`;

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
const fakeBuild = () =>
  vi.fn(async () => {
    await put(`${OUTPUT}/index.json`, '{}');
    return 0;
  });

const run = (
  build: ReturnType<typeof fakeBuild>,
  env: BuildEnvironment = ENV,
) => runCachedBuild({ root, env, build, write: () => undefined });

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
  const keyAfter = async (change: () => Promise<void>) => {
    const before = await computeBuildKey(root, ENV);
    await change();
    return [before, await computeBuildKey(root, ENV)] as const;
  };

  it.each([
    'e2e/home.spec.ts',
    'scripts/e2e/tool.ts',
    '.storybook/tests/home.spec.ts',
  ])('%s の変更では変わらない', async (path) => {
    const [before, after] = await keyAfter(() => put(path, '変更'));
    expect(after).toBe(before);
  });

  it.each([
    'src/app/page.tsx',
    '.storybook/preview.ts',
    'scripts/e2e/verificationContext.ts',
  ])('%s を変えると変わる', async (path) => {
    const [before, after] = await keyAfter(() => put(path, '変更'));
    expect(after).not.toBe(before);
  });

  it('dotenvの内容や公開する環境変数の値を変えると変わる', async () => {
    const [before, withDotenv] = await keyAfter(() =>
      put('.env.local', 'NEXT_PUBLIC_SUPABASE_URL=http://a'),
    );
    expect(withDotenv).not.toBe(before);
    const withVariable = await computeBuildKey(root, {
      ...ENV,
      NEXT_PUBLIC_SUPABASE_URL: 'http://b',
    });
    expect(withVariable).not.toBe(withDotenv);
    const withOther = await computeBuildKey(root, {
      ...ENV,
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
    await expect(computeBuildKey(root, ENV)).rejects.toThrow('symlink');
  });
});

describe('ビルドの使い回し', () => {
  it('入力と成果物が前回と同じならビルドしない', async () => {
    await run(fakeBuild());
    const build = fakeBuild();
    expect(await run(build)).toBe(0);
    expect(build).not.toHaveBeenCalled();
  });

  it.each([
    ['入力が変わった', () => put('src/app/page.tsx', 'export default 3;')],
    ['成果物が無い', () => rm(join(root, `${OUTPUT}/index.json`))],
    ['記録が壊れている', () => put(KEY, '{')],
    ['記録の形式が違う', () => put(KEY, JSON.stringify({ schemaVersion: 0 }))],
  ])('%sときはビルドする', async (_, change) => {
    await run(fakeBuild());
    await change();
    const build = fakeBuild();
    await run(build);
    expect(build).toHaveBeenCalledOnce();
  });

  it.each([
    { CI: 'true' },
    { E2E_FORCE_BUILD: '1' },
  ])('%o のときは必ずビルドする', async (extra) => {
    await run(fakeBuild());
    const build = fakeBuild();
    await run(build, { ...ENV, ...extra });
    expect(build).toHaveBeenCalledOnce();
  });

  it('ビルドが失敗したら終了コードを返し、前回の記録も残さない', async () => {
    await run(fakeBuild());
    await put('src/app/page.tsx', 'export default 4;');
    const failed = vi.fn(async () => 2);
    expect(await run(failed)).toBe(2);
    expect(await exists(KEY)).toBe(false);
  });

  it('ビルド中に入力が変わったら記録を残さない', async () => {
    const build = vi.fn(async () => {
      await fakeBuild()();
      await put('src/app/page.tsx', 'ビルド中の変更');
      return 0;
    });
    expect(await run(build)).toBe(0);
    expect(await exists(KEY)).toBe(false);
  });

  it('記録には環境変数やdotenvの値を書かない', async () => {
    await put('.env.local', 'SECRET_VALUE=do-not-store');
    await run(fakeBuild(), {
      ...ENV,
      NEXT_PUBLIC_SUPABASE_URL: 'http://public-value',
    });
    const record = await readFile(join(root, KEY), 'utf8');
    expect(record).not.toContain('do-not-store');
    expect(record).not.toContain('public-value');
  });
});

describe('Storybookのテスト用サーバーの印', () => {
  const marker = () => `${OUTPUT}/${storybookTestServerMarker(root)}`;

  it('ビルドしたあと、出力にこのworktreeの印を書く', async () => {
    await run(fakeBuild(), {});
    expect(await exists(marker())).toBe(true);
  });

  it('出力を使い回すときも、消えた印を書き直す', async () => {
    await run(fakeBuild(), {});
    await rm(join(root, marker()));
    const build = fakeBuild();
    await run(build, {});
    expect(build).not.toHaveBeenCalled();
    expect(await exists(marker())).toBe(true);
  });

  it('ビルドが失敗したら印を書かない', async () => {
    await run(
      vi.fn(async () => 1),
      {},
    );
    expect(await exists(marker())).toBe(false);
  });
});
