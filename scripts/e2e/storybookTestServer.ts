import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

/** `pnpm test:storybook` がビルドし、vite preview で配信する出力先。 */
export const STORYBOOK_TEST_OUTPUT =
  'node_modules/.cache/storybook-browser-tests';

const MARKER_ID_LENGTH = 16;

/**
 * worktree ごとに名前の違う印のファイル名を返す。
 * 固定ポートを複数の worktree で取り合うと、Playwright は先に応答した別の worktree の
 * preview を自分のサーバーとみなす。名前に worktree を入れ、ほかの preview では 404 にする。
 */
export const storybookTestServerMarker = (root: string) => {
  const path = resolve(root);
  // Windows はドライブ文字や大小文字の違いで同じ場所を別の文字列で表せる。
  const normalized = process.platform === 'win32' ? path.toLowerCase() : path;
  const id = createHash('sha256')
    .update(normalized)
    .digest('hex')
    .slice(0, MARKER_ID_LENGTH);
  return `__storybook-test-server-${id}.json`;
};

/** Playwright の webServer が、自分の worktree の preview が立つのを待つ URL。 */
export const storybookTestServerUrl = (root: string, port: number) =>
  `http://127.0.0.1:${port}/${storybookTestServerMarker(root)}`;

/** ビルドの出力に印を書く。出力を使い回すときも、ビルドで消えたときも書き直す。 */
export const writeStorybookTestServerMarker = async (root: string) => {
  const directory = join(root, STORYBOOK_TEST_OUTPUT);
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, storybookTestServerMarker(root)), '{}\n');
};
