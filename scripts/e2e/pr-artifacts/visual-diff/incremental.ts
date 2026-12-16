import { isNil } from 'ramda';

import {
  FULL_RUN_PATTERNS,
  PREVIEW_MODULE,
  STORY_FILE_PATTERN,
} from './affectedStories';

import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { promisify } from 'node:util';

import type { PreviewStats, StoryIndex } from './affectedStories';
import type { RunState } from './skipCheck';

/** モジュール名の `?inline` などのクエリを外す（`./x.css?inline` も実ファイルの `x.css` の変更で変わる）。 */
const stripQuery = (name: string) => name.split('?')[0] ?? name;

/** リポジトリのファイル（`./` で始まり、依存パッケージを除く）だけを数える。仮想モジュールは `./` で始まらない。 */
const isRepositoryFile = (name: string) =>
  name.startsWith('./') && !name.includes('/node_modules/');

const toPath = (name: string) => stripQuery(name).slice('./'.length);

/** モジュールの集まりを、リポジトリのファイルのパスの一覧にする。 */
const toRepositoryPaths = (names: Iterable<string>) =>
  [...new Set([...names].filter(isRepositoryFile).map(toPath))].sort();

/** import している側 → import している先、の向きの辺を作る。 */
const buildDependencies = (stats: PreviewStats) => {
  const dependencies = new Map<string, string[]>();
  for (const module of stats.modules)
    for (const { moduleName } of module.reasons) {
      const list = dependencies.get(moduleName) ?? [];
      list.push(module.name);
      dependencies.set(moduleName, list);
    }
  return dependencies;
};

/** 1つのモジュールから import をたどり、届くモジュールをすべて集める。 */
const collectDependencies = (
  dependencies: Map<string, string[]>,
  start: string,
): Set<string> => {
  const reached = new Set([start]);
  const queue = [start];
  for (let current = queue.shift(); !isNil(current); current = queue.shift())
    for (const dependency of dependencies.get(current) ?? []) {
      if (reached.has(dependency)) continue;
      reached.add(dependency);
      queue.push(dependency);
    }
  return reached;
};

/** 撮り方を決めるファイル。撮影の道具（撮り直しの判定に使う比較を含む）と、ブラウザーの版を決める lockfile。 */
const CAPTURE_INPUTS = [
  'scripts/e2e/pr-artifacts/visual-diff/capture.ts',
  'scripts/e2e/pr-artifacts/visual-diff/compare.ts',
  'scripts/e2e/pr-artifacts/visual-diff/resolveViewport.ts',
  'pnpm-lock.yaml',
];

const execFileAsync = promisify(execFile);

/** リポジトリのファイル → 中身のハッシュ（index の blob）。パスは引用符を付けずに出させる。 */
export const readBlobs = async (): Promise<Map<string, string>> => {
  const { stdout } = await execFileAsync(
    'git',
    ['-c', 'core.quotepath=off', 'ls-files', '-s', '-z'],
    { maxBuffer: 64 * 1024 * 1024 },
  );
  const blobs = new Map<string, string>();
  for (const entry of stdout.split('\0')) {
    const match = /^\d+ ([0-9a-f]+) \d+\t([\s\S]+)$/.exec(entry);
    if (!isNil(match?.[1]) && !isNil(match[2])) blobs.set(match[2], match[1]);
  }
  return blobs;
};

const sha256 = (lines: readonly string[]) =>
  createHash('sha256').update(lines.join('\n')).digest('hex');

/**
 * Story（と全 Story に効く preview）が依存するリポジトリのファイル。次の push の差分にこれが1つも無く、
 * Story のファイルの追加・全件扱いの入力の変更も無ければ、画面は前回から変わっていない。
 */
export const collectRelevantFiles = (
  stats: PreviewStats,
  index: StoryIndex,
): string[] => {
  const dependencies = buildDependencies(stats);
  const roots = new Set([
    PREVIEW_MODULE,
    ...Object.values(index.entries).map(({ importPath }) => importPath),
  ]);
  return toRepositoryPaths(
    [...roots].flatMap((root) => [...collectDependencies(dependencies, root)]),
  );
};

/** 全件扱いの入力（設定・トークン・依存の版）の中身をまとめたハッシュ。 */
export const digestFullRunInputs = (blobs: ReadonlyMap<string, string>) =>
  sha256(
    [...blobs]
      .filter(([path]) =>
        FULL_RUN_PATTERNS.some((pattern) => pattern.test(path)),
      )
      .map(([path, blob]) => `${path} ${blob}`)
      .sort(),
  );

/**
 * head の Story ごとの撮影の鍵。Story が依存するファイルの中身・全件扱いの入力・撮り方が同じなら、
 * 同じ鍵になり、前回の画像をそのまま使える。
 */
export const computeHeadKeys = (input: {
  stats: PreviewStats;
  index: StoryIndex;
  /** リポジトリのファイル → 中身のハッシュ（`git ls-files -s` の blob） */
  blobs: ReadonlyMap<string, string>;
  /** 撮り方のハッシュ（`digestEnvironment`） */
  environment: string;
}): Map<string, string> => {
  const dependencies = buildDependencies(input.stats);
  // preview（と、それが読む globals.css など）は全 Story の見た目に効く
  const preview = collectDependencies(dependencies, PREVIEW_MODULE);
  const fullRun = digestFullRunInputs(input.blobs);
  const keys = new Map<string, string>();
  for (const story of Object.values(input.index.entries)) {
    const files = toRepositoryPaths([
      ...preview,
      ...collectDependencies(dependencies, story.importPath),
    ]).map((path) => `${path} ${input.blobs.get(path) ?? 'missing'}`);
    keys.set(
      story.id,
      sha256(['head', story.id, input.environment, fullRun, ...files]),
    );
  }
  return keys;
};

/**
 * 撮り方のハッシュ。撮影の道具・ブラウザーの版・ランナーのイメージ（フォントなど。CI の `ImageVersion`）が
 * 変われば、前回の撮影は使わない。
 */
export const digestEnvironment = (
  blobs: ReadonlyMap<string, string>,
  imageVersion: string,
) =>
  sha256([
    `image ${imageVersion}`,
    ...CAPTURE_INPUTS.map((path) => `${path} ${blobs.get(path) ?? 'missing'}`),
  ]);

/** 比較元の撮影の鍵。比較元は merge-base の SHA で中身が決まる。 */
export const computeBaseKey = (input: {
  baseSha: string;
  storyId: string;
  environment: string;
}) => sha256(['base', input.baseSha, input.storyId, input.environment]);

/** 撮影・比較・報告の道具。変わったら、画面が同じでも結果が変わりうるので撮り直す。 */
const TOOL_PATTERNS = [
  /^scripts\/e2e\/pr-artifacts\/visual-diff\//,
  /^\.github\/workflows\/pr-visual-diff\.yml$/,
];

/** 次の実行で「前回から画面に関わる変更が無い」かを判定するための状態。 */
export const buildRunState = (input: {
  headSha: string;
  baseSha: string;
  stats: PreviewStats;
  index: StoryIndex;
  complete: boolean;
}): RunState => ({
  complete: input.complete,
  headSha: input.headSha,
  baseSha: input.baseSha,
  relevantFiles: collectRelevantFiles(input.stats, input.index),
  triggerPatterns: [
    ...FULL_RUN_PATTERNS,
    STORY_FILE_PATTERN,
    ...TOOL_PATTERNS,
  ].map(({ source }) => source),
});
