// 依存パッケージを入れる前の軽いジョブで `node skipCheck.ts` として動かすため、Node の組み込みのほかは import しない。
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { parseArgs, promisify } from 'node:util';

/** 前回、公開まで済んだ実行の状態。 */
type RunState = {
  headSha: string;
  /** 比較元（merge-base） */
  baseSha: string;
  /** Story と preview が依存するリポジトリのファイル */
  relevantFiles: string[];
  /** 依存グラフに出ないが結果に効くファイル（全件扱いの入力・Story のファイル・撮影の道具）の正規表現 */
  triggerPatterns: string[];
  /** すべての Story を撮れたか。撮れなかった Story があれば、次の push で撮り直す */
  complete: boolean;
};

type Decision = { skip: boolean; reason: string };

/** ramda を入れずに動かすため、isNil と同じ判定をここで持つ。 */
const isMissing = (value: unknown): value is null | undefined =>
  value === null || value === undefined;

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

/** キャッシュから読んだ状態の形を確かめる。形が違えば無いものとして扱う（撮り直すだけで済む）。 */
export const parseRunState = (value: unknown): RunState | null => {
  if (typeof value !== 'object' || isMissing(value)) return null;
  const record = value as Record<string, unknown>;
  const { headSha, baseSha, relevantFiles, triggerPatterns, complete } = record;
  if (
    typeof complete !== 'boolean' ||
    typeof headSha !== 'string' ||
    typeof baseSha !== 'string' ||
    !isStringArray(relevantFiles) ||
    !isStringArray(triggerPatterns)
  )
    return null;
  return { headSha, baseSha, relevantFiles, triggerPatterns, complete };
};

/**
 * 前回の公開から画面に関わる変更が無ければ、撮らずに終える（タブは前回の版を出し続ける）。
 * `changedFiles` は前回の head から今の head までの差分。前回の head が今の履歴に無いときは null。
 */
export const decideSkip = (input: {
  state: RunState | null;
  baseSha: string;
  changedFiles: readonly string[] | null;
}): Decision => {
  const { state, changedFiles } = input;
  if (isMissing(state)) return { skip: false, reason: '前回の状態が無い' };
  if (!state.complete)
    return { skip: false, reason: '前回は撮れなかった Story があった' };
  if (state.baseSha !== input.baseSha)
    return { skip: false, reason: '比較元（main との分岐点）が変わった' };
  if (isMissing(changedFiles))
    return { skip: false, reason: '前回の head が今の履歴に無い' };
  const relevant = new Set(state.relevantFiles);
  const patterns = state.triggerPatterns.map((source) => new RegExp(source));
  const hit = changedFiles.find(
    (file) =>
      relevant.has(file) || patterns.some((pattern) => pattern.test(file)),
  );
  return isMissing(hit)
    ? { skip: true, reason: '前回の公開から画面に関わる変更が無い' }
    : { skip: false, reason: `画面に関わる変更がある（${hit}）` };
};

const run = promisify(execFile);

const git = async (...args: string[]) =>
  (await run('git', args, { maxBuffer: 16 * 1024 * 1024 })).stdout;

/** 前回の head から HEAD までの変更。前回の head が HEAD の祖先でなければ null。 */
const changedSince = async (headSha: string) => {
  try {
    await git('merge-base', '--is-ancestor', headSha, 'HEAD');
  } catch {
    return null;
  }
  // 移動は消えたパスでも気づけるよう両方を出し、パスは引用符を付けずに NUL で区切る
  const output = await git(
    '-c',
    'core.quotepath=off',
    'diff',
    '--name-only',
    '--no-renames',
    '-z',
    headSha,
    'HEAD',
  );
  return output.split('\0').filter((path) => path.length > 0);
};

const readState = async (path: string) => {
  try {
    return parseRunState(JSON.parse(await readFile(path, 'utf8')));
  } catch {
    return null;
  }
};

/**
 * `--state <file> --base-sha <sha>` を受け取り、`skip=<true|false>` を標準出力に書く。
 * 判定できないときは省かない（撮り直すだけで済む）。
 */
const main = async () => {
  const { values } = parseArgs({
    options: {
      state: { type: 'string' },
      'base-sha': { type: 'string' },
    },
  });
  const state = isMissing(values.state) ? null : await readState(values.state);
  const decision = decideSkip({
    state,
    baseSha: values['base-sha'] ?? '',
    changedFiles: isMissing(state) ? null : await changedSince(state.headSha),
  });
  process.stderr.write(`${decision.reason}\n`);
  process.stdout.write(`reason=${decision.reason}\n`);
  process.stdout.write(`skip=${decision.skip}\n`);
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href)
  main().catch((error: unknown) => {
    process.stderr.write(`判定できなかったので省かない: ${String(error)}\n`);
    process.stdout.write('skip=false\n');
  });

export type { RunState };
