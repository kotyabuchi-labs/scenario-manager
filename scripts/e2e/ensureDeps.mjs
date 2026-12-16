/**
 * worktree の依存（node_modules）を pnpm-lock.yaml にそろえる。
 *
 * `node scripts/e2e/ensureDeps.mjs [フォルダー]`。フォルダーを省くと、Claude Code のフックが
 * stdin に渡す JSON の `cwd` を使う（`CLAUDE_PROJECT_DIR` はセッションを始めたフォルダーのままで、
 * Desktop が切った worktree を指さないため）。
 *
 * pnpm-lock.yaml と node_modules/.pnpm/lock.yaml（install のたびに pnpm が lockfile と同じ中身で
 * 書き出す）を比べ、片方が無い・中身が違うときだけ `pnpm install --frozen-lockfile` を流す。
 * その worktree で品質ゲートなどが実行中・待機中のときは、入力が変わって止まるので install せず警告する。
 *
 * node_modules が無い worktree でも動くよう、依存パッケージを使わない。
 * stdout は SessionStart フックではそのまま Claude の文脈に入るので、結果の1行だけを出し、
 * pnpm の出力は stderr に回す。
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const INSTALL_COMMAND = 'pnpm install --frozen-lockfile';

/** ramda を読めない状況（node_modules が無い）でも使えるよう、ここで定義する。 */
const isNil = (value) => value === null || value === undefined;

/**
 * `pnpm gate:queue --json` の札（active・waiting）のうち、ここで使う項目。
 * @typedef {{ worktreeRoot: string, command: string, pid: number, health: string }} GateEntry
 */

const normalizeNewlines = (text) => text.replace(/\r\n/g, '\n');

/**
 * @param {string | null} lockfile pnpm-lock.yaml の中身
 * @param {string | null} installedLock node_modules/.pnpm/lock.yaml の中身
 * @returns {'in-sync' | 'missing' | 'differs' | 'no-lockfile'}
 */
const lockState = (lockfile, installedLock) => {
  if (isNil(lockfile)) return 'no-lockfile';
  if (isNil(installedLock)) return 'missing';
  return normalizeNewlines(lockfile) === normalizeNewlines(installedLock)
    ? 'in-sync'
    : 'differs';
};

/** 引数 → フックの stdin JSON の cwd → 実行中のフォルダー、の順に対象を決める。 */
const resolveTargetDir = ({ args, stdinText, fallback }) => {
  if (args.length > 0) return args[0];
  try {
    const input = JSON.parse(stdinText);
    if (typeof input?.cwd === 'string' && input.cwd.length > 0)
      return input.cwd;
  } catch {
    // JSON でない（フック以外から呼ばれた）ときは実行中のフォルダーを使う
  }
  return fallback;
};

const pathKey = (path, platform) => {
  const slashed = path.replace(/\\/g, '/').replace(/\/+$/, '');
  return platform === 'win32' ? slashed.toLowerCase() : slashed;
};

/**
 * `pnpm gate:queue --json` の出力から、実行中と待機中の札を並べて返す。
 * 形式が違う・読めない札（書き込み中で持ち主が分からない）があるときは、確かめられないので null。
 * @param {unknown} json `gate:queue --json` を JSON.parse した値（形式はここで確かめる）
 * @returns {GateEntry[] | null}
 */
const gateEntriesFromJson = (json) => {
  if (json?.schemaVersion !== 1 || !Array.isArray(json.waiting)) return null;
  if (json.unreadable !== 0) return null;
  return isNil(json.active) ? json.waiting : [json.active, ...json.waiting];
};

/**
 * キューの札のうち、対象の worktree のもので、持ち主が終わっていないものを返す。
 * @param {GateEntry[]} entries
 * @param {string} worktreeRoot
 * @param {NodeJS.Platform} platform
 * @returns {GateEntry[]}
 */
const findGateRunsFor = (entries, worktreeRoot, platform) => {
  const target = pathKey(worktreeRoot, platform);
  return entries.filter(
    (entry) =>
      entry.health !== 'owner-dead' &&
      pathKey(entry.worktreeRoot, platform) === target,
  );
};

/**
 * @param {{ state: ReturnType<typeof lockState>, gateRuns?: GateEntry[] | null }} input
 *   gateRuns は state が differs のときだけ使う。null はキューを確かめられなかったことを表す。
 */
const decideEnsureDeps = ({ state, gateRuns }) => {
  if (state === 'in-sync' || state === 'no-lockfile') return { action: 'skip' };
  // node_modules が無ければ品質ゲートは動かせないので、キューを見ずに install してよい
  if (state === 'missing') return { action: 'install' };
  if (isNil(gateRuns))
    return {
      action: 'warn',
      message: `依存が pnpm-lock.yaml と違いますが、品質ゲートのキューを確かめられなかったため install していません。ゲートが動いていないことを確かめてから ${INSTALL_COMMAND} を流してください。`,
    };
  if (gateRuns.length > 0) {
    const runs = gateRuns
      .map((run) => `${run.command}（pid ${run.pid}）`)
      .join('、');
    return {
      action: 'warn',
      message: `依存が pnpm-lock.yaml と違いますが、この worktree で ${runs} が実行中・待機中のため install していません（入力が変わると止まるため）。終わってから ${INSTALL_COMMAND} を流してください。`,
    };
  }
  return { action: 'install' };
};

const readOrNull = (path) =>
  existsSync(path) ? readFileSync(path, 'utf8') : null;

/** このスクリプトのあるチェックアウトの tsx で `gate:queue --json` を読む。読めなければ null。 */
const readGateQueue = (scriptRoot) => {
  try {
    const tsxCli = createRequire(join(scriptRoot, 'package.json')).resolve(
      'tsx/cli',
    );
    const result = spawnSync(
      process.execPath,
      [tsxCli, join(scriptRoot, 'scripts/e2e/gateQueueCli.ts'), '--json'],
      { cwd: scriptRoot, encoding: 'utf8', timeout: 60_000 },
    );
    if (result.status !== 0) return null;
    return gateEntriesFromJson(JSON.parse(result.stdout));
  } catch {
    return null;
  }
};

const readStdin = () => {
  if (process.stdin.isTTY) return '';
  try {
    return readFileSync(0, 'utf8');
  } catch {
    return '';
  }
};

const main = () => {
  const args = process.argv.slice(2);
  const target = resolve(
    resolveTargetDir({
      args,
      stdinText: args.length > 0 ? '' : readStdin(),
      fallback: process.cwd(),
    }),
  );
  const state = lockState(
    readOrNull(join(target, 'pnpm-lock.yaml')),
    readOrNull(join(target, 'node_modules/.pnpm/lock.yaml')),
  );
  const scriptRoot = fileURLToPath(new URL('../../', import.meta.url));
  const decision = decideEnsureDeps({
    state,
    gateRuns:
      state === 'differs'
        ? (() => {
            const entries = readGateQueue(scriptRoot);
            return isNil(entries)
              ? null
              : findGateRunsFor(
                  entries,
                  realpathSync(target),
                  process.platform,
                );
          })()
        : undefined,
  });
  if (decision.action === 'skip') return;
  if (decision.action === 'warn') {
    process.stdout.write(`${decision.message}\n`);
    return;
  }
  process.stderr.write(
    `依存が pnpm-lock.yaml とそろっていないため ${INSTALL_COMMAND} を流します（${target}）\n`,
  );
  // Windows の pnpm は .cmd なのでシェル経由で起動する。コマンドは固定の文字列だけ
  const result = spawnSync(INSTALL_COMMAND, {
    cwd: target,
    stdio: ['ignore', 2, 2],
    shell: true,
  });
  if (result.status !== 0) {
    process.stdout.write(
      `依存のインストールに失敗しました（${target}）。手で ${INSTALL_COMMAND} を流してください。\n`,
    );
    process.exitCode = 1;
    return;
  }
  process.stdout.write(
    `依存を pnpm-lock.yaml にそろえました（${INSTALL_COMMAND}、${target}）。\n`,
  );
};

if (
  !isNil(process.argv[1]) &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  main();

export {
  decideEnsureDeps,
  findGateRunsFor,
  gateEntriesFromJson,
  lockState,
  resolveTargetDir,
};
