import { isNil } from 'ramda';

import { publishArtifact, SHORT_SHA_LENGTH } from './publish';

import { execFile } from 'node:child_process';
import { parseArgs, promisify } from 'node:util';

import type { Gh } from './publish';

/** HTML の本文（上限は 14〜16MB）を返す応答も受け止められる大きさ。 */
const GH_OUTPUT_LIMIT_BYTES = 64 * 1024 * 1024;

const runGh: Gh = async (args) => {
  const { stdout } = await promisify(execFile)('gh', [...args], {
    maxBuffer: GH_OUTPUT_LIMIT_BYTES,
  });
  return stdout;
};

// 使い方: pnpm pr-artifact:publish --repo owner/name --pr 12 --name Architecture --file architecture.md [--commit <sha>]
const main = async () => {
  const { values } = parseArgs({
    options: {
      repo: { type: 'string' },
      pr: { type: 'string' },
      name: { type: 'string' },
      file: { type: 'string' },
      commit: { type: 'string' },
    },
  });
  const result = await publishArtifact({
    repo: values.repo ?? '',
    pull: /^\d+$/.test(values.pr ?? '') ? Number(values.pr) : Number.NaN,
    name: values.name ?? '',
    file: values.file ?? '',
    ...(isNil(values.commit) ? {} : { commit: values.commit }),
    gh: runGh,
  });
  if (result.status === 'invalid') {
    process.stderr.write(`${result.reason}\n`);
    process.exitCode = 1;
    return;
  }
  process.stdout.write(
    result.status === 'published'
      ? `${values.name} を ${result.commit.slice(0, SHORT_SHA_LENGTH)} に公開した\n`
      : `${result.reason}\n`,
  );
};

try {
  await main();
} catch (error) {
  // gh の失敗（401・404・422 など）は stderr の内容ごと1行にまとめて出し、終了コードで知らせる。
  process.stderr.write(
    `公開に失敗した: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
}
