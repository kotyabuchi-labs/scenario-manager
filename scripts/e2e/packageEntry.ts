import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

/**
 * worktree に入っているパッケージの実行ファイルの絶対パスを返す。
 * `exports` で bin を公開しないパッケージ（tsrs・vitest 等）もあるため、
 * package.json の位置からパスを組み立てる。
 */
export const resolvePackageEntry = (root: string, entry: string) => {
  const segments = entry.split('/');
  const name = segments.slice(0, entry.startsWith('@') ? 2 : 1).join('/');
  const require = createRequire(join(root, 'package.json'));
  return join(
    dirname(require.resolve(`${name}/package.json`)),
    entry.slice(name.length + 1),
  );
};
