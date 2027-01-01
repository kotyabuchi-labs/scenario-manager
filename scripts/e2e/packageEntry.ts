import { isNil } from 'ramda';

import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

/**
 * worktree に入っているパッケージの実行ファイルの絶対パスを返す。
 * `exports` で bin や package.json を公開しないパッケージ（tsrs・vitest・knip 等）もあるため、
 * import の解決を使わず、パッケージが置かれている場所を探してパスを組み立てる。
 */
export const resolvePackageEntry = (root: string, entry: string) => {
  const segments = entry.split('/');
  const name = segments.slice(0, entry.startsWith('@') ? 2 : 1).join('/');
  const require = createRequire(join(root, 'package.json'));
  const directory = require.resolve
    .paths(name)
    ?.map((path) => join(path, name))
    .find((path) => existsSync(join(path, 'package.json')));
  if (isNil(directory))
    throw new Error(`パッケージ ${name} が見つかりません。`);
  return join(directory, entry.slice(name.length + 1));
};
