import { isNil } from 'ramda';

import {
  QUALITY_CHECK_NAMES,
  type QualityCheck,
  runQualityChecks,
  unitShardChecks,
} from './qualityChecks';

import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const isQualityCheck = (value: string): value is QualityCheck =>
  QUALITY_CHECK_NAMES.some((name) => name === value);

/**
 * CIの並行jobから、`pnpm quality:changed` と同じ固定コマンド・同じ環境（CIの変数を除く）で品質検査を1つ実行する。
 * 品質ゲート自身のtestはCIの変数で動きが変わるため、package scriptを直接呼ばない。
 * 戻り値はexit code（0: 合格、1: 検査の失敗、2: 引数の誤り）。
 */
export const runQualityCheckCli = async (
  args: readonly string[],
  root: string,
  env: NodeJS.ProcessEnv,
  write: (text: string) => void,
) => {
  const [name] = args;
  const shard = Object.entries(unitShardChecks).find(
    ([key]) => key === name,
  )?.[1];
  const check = !isNil(shard) ? 'test:unit' : name;
  if (
    args.length !== 1 ||
    isNil(name) ||
    isNil(check) ||
    !isQualityCheck(check)
  ) {
    const checks = [...QUALITY_CHECK_NAMES, ...Object.keys(unitShardChecks)];
    write(`検査名を1つ指定してください: ${checks.join(', ')}\n`);
    return 2;
  }
  const directory = mkdtempSync(join(tmpdir(), 'quality-check-'));
  const controller = new AbortController();
  const interrupt = () => controller.abort();
  process.once('SIGINT', interrupt);
  process.once('SIGTERM', interrupt);
  // 検査の出力はlogに溜め、終了後にまとめて出す。実行中は無出力になるため開始だけ知らせる。
  write(`${name}を実行しています。終了後にlogを出力します。\n`);
  let failure: string | undefined;
  try {
    await runQualityChecks({
      root,
      directory,
      signal: controller.signal,
      env,
      checks: [check],
      ...(shard ? { unitShard: shard } : {}),
    });
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error);
  } finally {
    process.removeListener('SIGINT', interrupt);
    process.removeListener('SIGTERM', interrupt);
    // typecheckは前段のtypegenを別のlogに書くため、出来たlogをすべて出す。
    const logs = readdirSync(directory)
      .filter((file) => file.endsWith('.log'))
      .sort();
    for (const file of logs) write(readFileSync(join(directory, file), 'utf8'));
    if (logs.length === 0) write(`${name}のlogがありません。\n`);
    rmSync(directory, { recursive: true, force: true });
  }
  if (isNil(failure)) return 0;
  write(`${name}が失敗しました: ${failure}\n`);
  return 1;
};

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  process.exitCode = await runQualityCheckCli(
    process.argv.slice(2),
    process.cwd(),
    process.env,
    (text) => process.stdout.write(text),
  );
}
