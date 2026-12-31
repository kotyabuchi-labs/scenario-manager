import { isNil } from 'ramda';

import { runLocalCommand } from './environmentCommands';
import { findDatabaseContainer } from './environmentOwnership';
import { writeProgressStderr } from './progressStderr';

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { EnvironmentManifest } from './environmentSchema';

const CONTAINER_DIRECTORY = '/tmp/database-tests';
const PSQL = 'psql -X -U postgres -d postgres';
// 失敗した検査だけを、期待値と実際の値を添えて出す。--timer はファイルごとの時間。
// AUTOCOMMIT=off は、BEGIN を書き忘れたファイルのデータを、あとに流す統合テストへ残さないため。
const PROVE = [
  'prove',
  '--timer',
  '--failures',
  '--comments',
  '--recurse',
  '--ext',
  '.sql',
  '--exec',
  `${PSQL} -q -A -t -P pager=off -v ON_ERROR_STOP=1 -v AUTOCOMMIT=off -f`,
  CONTAINER_DIRECTORY,
];

/**
 * supabase/tests の pgTAP を、起動済みの専用 DB で流し、全部通ったかを返す。
 * DB のイメージに入っている prove と pgTAP を使う（pg_prove と同じ判定）。
 */
export const runDatabaseTests = async (
  root: string,
  manifest: EnvironmentManifest,
  env: NodeJS.ProcessEnv,
  signal: AbortSignal,
): Promise<boolean> => {
  const { id } = findDatabaseContainer(manifest);
  const docker = (args: string[], log?: string) =>
    runLocalCommand('docker', args, {
      cwd: root,
      env,
      signal,
      ...(isNil(log) ? {} : { log }),
    });
  const execute = (statement: string) =>
    docker(['exec', id, ...PSQL.split(' '), '-c', statement]);

  await docker([
    'cp',
    join(root, 'supabase', 'tests'),
    `${id}:${CONTAINER_DIRECTORY}`,
  ]);
  await execute('CREATE EXTENSION pgtap WITH SCHEMA extensions');
  const log = join(manifest.workdir, 'database-tests.log');
  const startedAt = performance.now();
  const passed = await docker(['exec', id, ...PROVE], log).then(
    () => true,
    () => false,
  );
  const elapsedMs = Math.round(performance.now() - startedAt);
  signal.throwIfAborted();
  // 専用 DB と合成データだけの出力で認証情報を含まないので、CI のログにそのまま出す。
  writeProgressStderr(
    `[database-tests] ${JSON.stringify({ passed, elapsedMs })}\n${await readFile(log, 'utf8')}`,
  );
  await execute('DROP EXTENSION pgtap');
  return passed;
};
