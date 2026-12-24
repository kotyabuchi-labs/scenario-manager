import { isNil } from 'ramda';

import { gitObjectFormat, gitRead, resolveGitCommit } from './gitObjects';
import { readGitIndex } from './gitRecords';
import { readWorkingFiles } from './gitWorkingFiles';

import { createHash } from 'node:crypto';

import type { SurfaceAnalysis } from './surfaceSchema';

type Hunk = { start: number; count: number };
type FileChange = { isWholeFileChanged: boolean; hunks: Hunk[] };

// raw の NUL 区切りのパスを使い、空白や引用符を含む rename も追う。
const parseChanges = (diff: string) => {
  const boundary = diff.indexOf('\0\0');
  if (diff.length === 0) return new Map<string, FileChange>();
  if (boundary < 0) throw new Error('UIのGit差分を読み取れません。');
  const tokens = diff.slice(0, boundary).split('\0');
  const patches = diff
    .slice(boundary + 2)
    .split(/^diff --git /mu)
    .slice(1);
  const changes = new Map<string, FileChange>();
  let patchIndex = 0;
  for (let index = 0; index < tokens.length; ) {
    const status = tokens[index]?.split(' ').at(-1);
    const oldPath = tokens[index + 1];
    const isRename = status?.startsWith('R') || status?.startsWith('C');
    const path = isRename ? tokens[index + 2] : oldPath;
    const patch = patches[patchIndex];
    if (isNil(status) || isNil(path) || isNil(patch))
      throw new Error('UIのGit差分のパスとhunkが一致しません。');
    index += isRename ? 3 : 2;
    patchIndex += 1;
    const hunks = Array.from(
      patch.matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gmu),
      (match) => ({ start: Number(match[1]), count: Number(match[2] ?? 1) }),
    );
    changes.set(path, {
      isWholeFileChanged:
        status === 'A' ||
        status.startsWith('C') ||
        /^Binary files |^GIT binary patch/mu.test(patch),
      hunks,
    });
  }
  if (patchIndex !== patches.length)
    throw new Error('UIのGit差分のパスとhunkが一致しません。');
  return changes;
};

/** 固定比較元からの行差分を採取する。head を指定した場合はコミットだけを読む。 */
export const captureSurfaceLineChanges = (
  root: string,
  base: string,
  head?: string,
) => {
  const paths = ['--', 'src/', ':(exclude,glob)**/.env*'];
  const diff = gitRead(root, [
    'diff',
    '--raw',
    '-z',
    '--patch',
    '-U0',
    '--find-renames',
    '--no-color',
    '--no-ext-diff',
    '--no-textconv',
    '--diff-algorithm=myers',
    base,
    ...(isNil(head) ? [] : [head]),
    ...paths,
  ]);
  const baseFiles = new Set(
    gitRead(root, ['ls-tree', '-r', '--name-only', '-z', base, '--', 'src/'])
      .toString('utf8')
      .split('\0'),
  );
  const diffText = diff.toString('utf8');
  const changes = parseChanges(diffText);
  // 作業ツリーを観測するときは、index と HEAD の途中変更も検出する。
  const index = isNil(head)
    ? gitRead(root, ['ls-files', '--stage', '-z', ...paths]).toString('utf8')
    : '';
  const revision = isNil(head)
    ? gitRead(root, ['rev-parse', 'HEAD']).toString('utf8').trim()
    : head;
  return {
    base,
    fingerprint: createHash('sha256')
      .update(JSON.stringify([revision, index, diffText]))
      .digest('hex'),
    revision,
    isSiteChanged: (site: SurfaceAnalysis['sites'][number]) => {
      const { file, startLine, endLine } = site.source;
      if (isNil(startLine) || isNil(endLine) || endLine < startLine)
        return true;
      const change = changes.get(file);
      if (isNil(change)) return !baseFiles.has(file);
      if (change.isWholeFileChanged) return true;
      // 削除だけのhunkは現行行の間にあるため、要素の内側なら変更とする。
      return change.hunks.some(({ start, count }) =>
        count === 0
          ? startLine <= start && start < endLine
          : start <= endLine && start + count - 1 >= startLine,
      );
    },
  };
};

/** 抽出前のHEAD・index・作業ファイルを固定し、行差分は初めて必要になった時に採取する。 */
export const createFixedSurfaceLineChanges = (
  root: string,
  revisions: { base: string; head: string },
) => {
  const { base, head } = revisions;
  const format = gitObjectFormat(root);
  const readFingerprint = () => {
    const revision = resolveGitCommit(root, 'HEAD');
    if (revision !== head)
      throw new Error('UI差分のHEADが固定HEADと一致しません。');
    const index = readGitIndex(root, format);
    const { workingFiles } = readWorkingFiles(
      root,
      format,
      index,
      [],
      false,
      (path) => path.startsWith('src/') || path === '.gitattributes',
    );
    if (
      resolveGitCommit(root, 'HEAD') !== head ||
      JSON.stringify(readGitIndex(root, format)) !== JSON.stringify(index)
    )
      throw new Error('UIの固定入力の採取中にHEADまたはindexが変化しました。');
    return createHash('sha256')
      .update(JSON.stringify([revision, index, workingFiles]))
      .digest('hex');
  };
  const fingerprint = readFingerprint();
  const assertUnchanged = () => {
    if (readFingerprint() !== fingerprint)
      throw new Error('検査中にUIの固定入力が変化しました。');
  };
  let changes: ReturnType<typeof captureSurfaceLineChanges> | undefined;
  return {
    base,
    revision: head,
    fingerprint,
    assertUnchanged,
    isSiteChanged: (site: SurfaceAnalysis['sites'][number]) => {
      if (isNil(changes)) {
        assertUnchanged();
        const captured = captureSurfaceLineChanges(root, base);
        if (captured.revision !== head)
          throw new Error('UI差分のHEADが固定HEADと一致しません。');
        assertUnchanged();
        changes = captured;
      }
      return changes.isSiteChanged(site);
    },
  };
};

/** 現行 binding の site と mount の site を照合し、位置を証明できない不足は拒否する。 */
export const changedSurfaceTargets = (
  analysis: SurfaceAnalysis,
  readChanges: () => ReturnType<typeof captureSurfaceLineChanges>,
) => {
  const sites = new Map(analysis.sites.map((site) => [site.id, site]));
  const bindings = new Map(
    analysis.bindings.map((binding) => [binding.id, binding]),
  );
  let changes: ReturnType<typeof captureSurfaceLineChanges> | undefined;
  return (target: string) => {
    const binding = bindings.get(target);
    if (isNil(binding)) return true;
    // 部品の中の要素が同じでも、その部品を置いた行（mount）を書いたなら新しい UI として扱う。
    const related = [binding.siteId, ...binding.mountSiteIds].map((id) =>
      sites.get(id),
    );
    if (related.some(isNil)) return true;
    changes ??= readChanges();
    const current = changes;
    return related.some((site) => !isNil(site) && current.isSiteChanged(site));
  };
};

/** 既に固定した差分を優先し、必要な場合にだけ比較元から採取する。 */
export const createSurfaceTargetChangeCheck = ({
  root,
  base,
  head,
  analysis,
  surfaceChanges,
}: {
  root: string;
  base: string;
  head?: string | undefined;
  analysis: SurfaceAnalysis;
  surfaceChanges?: ReturnType<typeof captureSurfaceLineChanges> | undefined;
}) =>
  changedSurfaceTargets(
    analysis,
    () => surfaceChanges ?? captureSurfaceLineChanges(root, base, head),
  );
