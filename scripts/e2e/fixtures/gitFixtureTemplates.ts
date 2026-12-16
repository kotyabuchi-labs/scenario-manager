import { isNil } from 'ramda';
import { afterAll, beforeAll } from 'vitest';

import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const TEMPLATE_TIMEOUT_MS = 60_000;

/** fixture を置く一時フォルダー。削除先の検証に使うため、実体のパスにそろえる。 */
export const FIXTURE_TEMP = realpathSync.native(tmpdir());

/** 一時フォルダー直下に作った fixture だけを削除する。 */
export const removeFixtureRoot = (root: string) => {
  if (dirname(realpathSync.native(root)) !== FIXTURE_TEMP)
    throw new Error('Git fixtureの削除先が不正です');
  rmSync(root, { recursive: true, force: true });
};

/** 作業ツリーの全体をフックなしで commit し、そのコミットの ID を返す。 */
export const commitGitFixture = (root: string) => {
  const git = (...args: string[]) =>
    execFileSync('git', ['-C', root, ...args], {
      encoding: 'utf8',
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  git('add', '--all');
  git(
    '-c',
    'core.hooksPath=/dev/null',
    'commit',
    '--allow-empty',
    '-m',
    'fixture',
  );
  return git('rev-parse', 'HEAD');
};

/**
 * Git fixture の雛形を種類ごとに beforeAll で1回だけ作り、テストには複製を渡す。
 * git の起動は Windows で重く、テストごとに init から作ると時間切れの原因になるため。
 * replace ref や checkout を書き換えるテストがあるので、状態は複製の中に閉じる。
 */
export const registerGitFixtureTemplates = <
  Key,
  Template extends { root: string },
>(
  prefix: string,
  keys: readonly Key[],
  build: (root: string, key: Key) => Template,
) => {
  const templates = new Map<Key, Template>();
  const createTemplate = (key: Key) => {
    const root = mkdtempSync(join(FIXTURE_TEMP, `${prefix}template-`));
    try {
      return build(root, key);
    } catch (error) {
      // 作りかけの雛形はtemplatesに入らずafterAllで消えないため、ここで回収する。
      removeFixtureRoot(root);
      throw error;
    }
  };
  beforeAll(() => {
    for (const key of keys) templates.set(key, createTemplate(key));
  }, TEMPLATE_TIMEOUT_MS);
  afterAll(() => {
    for (const template of templates.values()) removeFixtureRoot(template.root);
    templates.clear();
  });

  /** 雛形を新しい一時フォルダーへ複製する。後始末は呼び出し側が removeFixtureRoot で行う。 */
  return (key: Key) => {
    const template = templates.get(key);
    if (isNil(template))
      throw new Error(`Git fixtureの雛形がありません: ${String(key)}`);
    const root = mkdtempSync(join(FIXTURE_TEMP, prefix));
    cpSync(template.root, root, { recursive: true });
    return { root, template };
  };
};
