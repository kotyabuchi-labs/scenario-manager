import { chromium } from 'playwright';
import { isNil } from 'ramda';
import { preview } from 'vite';

import {
  previewStatsSchema,
  selectAffectedStories,
  storyIndexSchema,
} from './affectedStories';
import { captureStory } from './capture';
import { classifyCaptures } from './classify';
import { buildReport } from './report';

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

import type { Browser } from 'playwright';
import type { StoryEntry, StoryIndex } from './affectedStories';
import type { ReportItem } from './report';

/** 撮る Story の上限。ページの Story を先に数える。 */
const MAX_STORIES = 80;
/** Artifacts の本文の上限（実測で 14MB まで通る）より十分小さくする。 */
const MAX_REPORT_BYTES = 8 * 1024 * 1024;
/** 同時に開くページの数。CI のランナーは 4 コア。 */
const CONCURRENCY = 4;
const SHA_PATTERN = /^[0-9a-f]{40}$/;

type Summary = {
  /**
   * publish: 見比べを公開する。delete: PR 全体で画面に関わる変更が無いので、前に公開したものがあれば消す
   * （画面に関わる変更を取り除いた push のあとに、古い見比べを残さないため）
   */
  action: 'publish' | 'delete';
  fullRun: string | null;
  selected: number;
  skipped: number;
  changed: number;
  added: number;
  removed: number;
  failed: number;
  unchanged: number;
};

const readJson = async (path: string): Promise<unknown> =>
  JSON.parse(await readFile(path, 'utf8'));

const readIndex = async (dir: string) =>
  storyIndexSchema.parse(await readJson(join(dir, 'index.json')));

/** Storybook の静的ビルドを空いているポートで配信する。 */
const serve = async (dir: string) => {
  const server = await preview({
    configFile: false,
    logLevel: 'silent',
    root: dir,
    build: { outDir: dir },
    preview: { host: '127.0.0.1', port: 0, strictPort: false, open: false },
  });
  const url = server.resolvedUrls?.local[0];
  if (isNil(url)) throw new Error(`${dir} を配信できなかった`);
  return { url: url.replace(/\/$/, ''), close: () => server.close() };
};

/** 決まった数の並びで、順に処理する。 */
const runPool = async <T, R>(
  items: readonly T[],
  worker: (item: T) => Promise<R>,
): Promise<R[]> => {
  const results: R[] = new Array(items.length);
  let next = 0;
  const lanes = Array.from(
    { length: Math.min(CONCURRENCY, items.length) },
    async () => {
      for (let index = next++; index < items.length; index = next++) {
        const item = items[index];
        if (!isNil(item)) results[index] = await worker(item);
      }
    },
  );
  await Promise.all(lanes);
  return results;
};

const hasStory = (index: StoryIndex, story: StoryEntry) =>
  !isNil(index.entries[story.id]);

/** 1つの Story を両側で撮り、報告の項目にする。撮った画像はここで手放す。 */
const captureAndClassify = async (input: {
  browser: Browser;
  story: StoryEntry;
  base: { url: string; index: StoryIndex };
  head: { url: string; index: StoryIndex };
}): Promise<ReportItem | null> => {
  const { browser, story, base, head } = input;
  const [baseResult, headResult] = await Promise.all([
    hasStory(base.index, story)
      ? captureStory(browser, base.url, story.id)
      : Promise.resolve(null),
    hasStory(head.index, story)
      ? captureStory(browser, head.url, story.id)
      : Promise.resolve(null),
  ]);
  return classifyCaptures(story, baseResult, headResult);
};

const writeSummary = (outDir: string, summary: Summary) =>
  writeFile(
    join(outDir, 'summary.json'),
    `${JSON.stringify(summary, null, 2)}\n`,
  );

const countBy = (items: readonly ReportItem[], status: ReportItem['status']) =>
  items.filter((item) => item.status === status).length;

/** 両方のビルドを配信し、対象の Story を並べて撮る。 */
const captureTargets = async (
  options: { baseDir: string; headDir: string },
  targets: readonly StoryEntry[],
  baseIndex: StoryIndex,
  headIndex: StoryIndex,
) => {
  const [baseServer, headServer] = await Promise.all([
    serve(options.baseDir),
    serve(options.headDir),
  ]);
  const browser = await chromium.launch();
  try {
    return await runPool(targets, (story) =>
      captureAndClassify({
        browser,
        story,
        base: { url: baseServer.url, index: baseIndex },
        head: { url: headServer.url, index: headIndex },
      }),
    );
  } finally {
    await browser.close();
    await Promise.all([baseServer.close(), headServer.close()]);
  }
};

const parseOptions = () => {
  const { values } = parseArgs({
    options: {
      base: { type: 'string' },
      head: { type: 'string' },
      'changed-files': { type: 'string' },
      'base-sha': { type: 'string' },
      'head-sha': { type: 'string' },
      out: { type: 'string' },
    },
  });
  const required = [
    'base',
    'head',
    'changed-files',
    'base-sha',
    'head-sha',
    'out',
  ] as const;
  const missing = required.filter((key) => isNil(values[key]));
  if (missing.length > 0)
    throw new Error(
      `引数が足りない: ${missing.map((key) => `--${key}`).join(' ')}`,
    );
  for (const key of ['base-sha', 'head-sha'] as const)
    if (!SHA_PATTERN.test(values[key] ?? ''))
      throw new Error(`--${key} は 40 桁の SHA を渡す`);
  return {
    baseDir: values.base ?? '',
    headDir: values.head ?? '',
    changedFilesPath: values['changed-files'] ?? '',
    baseSha: values['base-sha'] ?? '',
    headSha: values['head-sha'] ?? '',
    outDir: values.out ?? '',
  };
};

/**
 * 比較元（merge-base）と head の Storybook の静的ビルドから、変更に関わる Story を撮って見比べの HTML を作る。
 * 出力: `<out>/visual-diff.html`（公開するときだけ）と `<out>/summary.json`。
 */
const main = async () => {
  const options = parseOptions();
  const changedFiles = (await readFile(options.changedFilesPath, 'utf8'))
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  const [baseIndex, headIndex, stats] = await Promise.all([
    readIndex(options.baseDir),
    readIndex(options.headDir),
    readJson(join(options.headDir, 'preview-stats.json')).then((value) =>
      previewStatsSchema.parse(value),
    ),
  ]);
  const selection = selectAffectedStories({
    changedFiles,
    stats,
    headIndex,
    baseIndex,
    maxStories: MAX_STORIES,
  });
  await mkdir(options.outDir, { recursive: true });

  const targets = [...selection.selected, ...selection.removed];
  if (targets.length === 0) {
    await writeSummary(options.outDir, {
      action: 'delete',
      fullRun: selection.fullRun,
      selected: 0,
      skipped: selection.skipped.length,
      changed: 0,
      added: 0,
      removed: 0,
      failed: 0,
      unchanged: 0,
    });
    process.stdout.write('画面に関わる変更が無いため、撮らずに終える\n');
    return;
  }

  const classified = await captureTargets(
    options,
    targets,
    baseIndex,
    headIndex,
  );
  const items = classified.filter((item): item is ReportItem => !isNil(item));
  const unchangedCount = classified.length - items.length;
  const html = buildReport({
    items,
    unchangedCount,
    skipped: selection.skipped,
    fullRun: selection.fullRun,
    headSha: options.headSha,
    baseSha: options.baseSha,
    maxBytes: MAX_REPORT_BYTES,
  });
  await writeFile(join(options.outDir, 'visual-diff.html'), html);
  const summary: Summary = {
    action: 'publish',
    fullRun: selection.fullRun,
    selected: selection.selected.length,
    skipped: selection.skipped.length,
    changed: countBy(items, 'changed'),
    added: countBy(items, 'added'),
    removed: countBy(items, 'removed'),
    failed: countBy(items, 'failed'),
    unchanged: unchangedCount,
  };
  await writeSummary(options.outDir, summary);
  process.stdout.write(
    `撮った: ${targets.length} 件（変化 ${summary.changed}・追加 ${summary.added}・削除 ${summary.removed}・撮れなかった ${summary.failed}・差なし ${summary.unchanged}）\n`,
  );
};

main().catch((error: unknown) => {
  process.stderr.write(
    `Visual Diff を作れなかった: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
  );
  process.exitCode = 1;
});
