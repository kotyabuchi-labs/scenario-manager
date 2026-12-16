import { isNil } from 'ramda';
import { z } from 'zod';

const storyEntrySchema = z.object({
  id: z.string(),
  title: z.string(),
  name: z.string(),
  importPath: z.string(),
  type: z.string(),
});

/** Storybook の静的ビルドの `index.json`。 */
export const storyIndexSchema = z.object({
  entries: z.record(z.string(), storyEntrySchema),
});

/** `storybook build --stats-json` の `preview-stats.json`（依存先ごとに、import している側を持つ）。 */
export const previewStatsSchema = z.object({
  modules: z.array(
    z.object({
      name: z.string(),
      reasons: z.array(z.object({ moduleName: z.string() })),
    }),
  ),
});

type StoryEntry = z.infer<typeof storyEntrySchema>;
type StoryIndex = z.infer<typeof storyIndexSchema>;
type PreviewStats = z.infer<typeof previewStatsSchema>;

type Selection = {
  /** 全件扱いにした理由のファイル。依存グラフで絞ったときは null */
  fullRun: string | null;
  /** head で撮る Story（比較元に無ければ「追加」になる） */
  selected: StoryEntry[];
  /** 上限を超えて撮らなかった Story */
  skipped: StoryEntry[];
  /** 比較元にだけある Story */
  removed: StoryEntry[];
};

export const PREVIEW_MODULE = './.storybook/preview.ts';
export const STORY_FILE_PATTERN = /\.stories\.[jt]sx?$/;

/**
 * 依存グラフに出ないが、全画面の見た目に効く入力。トークン・レシピは CSS の生成を通り、
 * public や設定（パスの別名を決める tsconfig を含む）はビルドに直接効くため、変わったら全件扱いにする。
 */
export const FULL_RUN_PATTERNS = [
  /^\.storybook\//,
  /^panda\.config\.ts$/,
  /^src\/styles\//,
  /^postcss\.config\.cjs$/,
  /^public\//,
  /^next\.config\.ts$/,
  /^package\.json$/,
  /^pnpm-lock\.yaml$/,
  /^tsconfig[^/]*\.json$/,
];

/** 画面（ページ全体）の Story か。部品の Story は `Pages/<機能>/<画面>/Components/...`。 */
const isPageStory = (entry: StoryEntry) =>
  entry.title.startsWith('Pages/') && !entry.title.includes('/Components/');

const toModuleName = (path: string) => `./${path}`;

/** 依存先 → それを import しているモジュール、の逆向きの辺を作る。 */
const buildImporters = (stats: PreviewStats) => {
  const importers = new Map<string, string[]>();
  for (const module of stats.modules)
    importers.set(
      module.name,
      module.reasons.map(({ moduleName }) => moduleName),
    );
  return importers;
};

/** 1つのファイルから import をさかのぼり、届くモジュールをすべて集める。 */
const collectDependents = (
  importers: Map<string, string[]>,
  start: string,
): Set<string> => {
  const reached = new Set([start]);
  const queue = [start];
  for (let current = queue.shift(); !isNil(current); current = queue.shift()) {
    for (const importer of importers.get(current) ?? []) {
      if (reached.has(importer)) continue;
      reached.add(importer);
      queue.push(importer);
    }
  }
  return reached;
};

const compareStories = (a: StoryEntry, b: StoryEntry) =>
  Number(isPageStory(b)) - Number(isPageStory(a)) ||
  a.title.localeCompare(b.title) ||
  a.id.localeCompare(b.id);

const storiesOf = (index: StoryIndex) =>
  Object.values(index.entries).filter((entry) => entry.type === 'story');

/**
 * PR の変更で見た目が変わりうる Story を選ぶ。見たいのは画面の変化なので、ページの Story を撮り、
 * 部品の Story は、その変更がどのページの Story にも届かないときだけ補う。
 */
export const selectAffectedStories = (input: {
  /** merge-base からの変更（リポジトリのルートからの相対パス） */
  changedFiles: readonly string[];
  stats: PreviewStats;
  headIndex: StoryIndex;
  baseIndex: StoryIndex;
  maxStories: number;
}): Selection => {
  const importers = buildImporters(input.stats);
  const headStories = storiesOf(input.headIndex);
  const headIds = new Set(headStories.map(({ id }) => id));
  const removed = storiesOf(input.baseIndex)
    .filter(({ id }) => !headIds.has(id))
    .sort(compareStories);
  const storiesByFile = Map.groupBy(headStories, (entry) => entry.importPath);

  let fullRun: string | null = null;
  const chosen = new Set<StoryEntry>();
  for (const file of input.changedFiles) {
    const dependents = collectDependents(importers, toModuleName(file));
    if (
      FULL_RUN_PATTERNS.some((pattern) => pattern.test(file)) ||
      dependents.has(PREVIEW_MODULE)
    ) {
      fullRun ??= file;
      continue;
    }
    const reached = [...dependents]
      .filter((name) => STORY_FILE_PATTERN.test(name))
      .flatMap((name) => storiesByFile.get(name) ?? []);
    const pages = reached.filter(isPageStory);
    for (const entry of pages.length > 0 ? pages : reached) chosen.add(entry);
  }

  const candidates = (
    isNil(fullRun) ? [...chosen] : headStories.filter(isPageStory)
  ).sort(compareStories);
  return {
    fullRun,
    selected: candidates.slice(0, input.maxStories),
    skipped: candidates.slice(input.maxStories),
    removed,
  };
};

export type { PreviewStats, Selection, StoryEntry, StoryIndex };
