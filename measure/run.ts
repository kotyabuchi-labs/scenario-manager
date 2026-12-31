import {
  runLocalCommand,
  localCommandEnvironment,
} from '../scripts/e2e/environmentCommands';
import {
  readEnvironmentCredentials,
  writeEnvironmentCredentials,
} from '../scripts/e2e/environmentCredentials';
import { probeEnvironment } from '../scripts/e2e/environmentProbe';
import { APP_PORT, withIsolatedApp } from '../scripts/e2e/isolatedApp';
import { playwrightSourceMapOptions } from '../scripts/e2e/playwrightSourceMaps';
import { createVerificationAppBuildScope } from '../scripts/e2e/verificationAppBuild';
import { isolatedAssignments } from '../scripts/e2e/ciPartition';

import {
  appendFileSync,
  cpSync,
  mkdirSync,
  readFileSync,
  renameSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

// 使い方: tsx measure/run.ts <1|2> <A,B,C,...>
const [half = '1', order = 'A'] = process.argv.slice(2);
const root = process.cwd();
const VARIANTS: Record<string, { trace: string; workers: string }> = {
  A: { trace: 'on', workers: '2' },
  B: { trace: 'off', workers: '2' },
  C: { trace: 'off', workers: '3' },
  D: { trace: 'off', workers: '4' },
};
mkdirSync('test-results/measure', { recursive: true });
const mark = (name: string) => {
  const line = JSON.stringify({ at: Date.now(), name });
  console.log(`[measure] ${new Date().toISOString()} ${name}`);
  appendFileSync('test-results/measure/marks.jsonl', `${line}\n`);
};
const rows = JSON.parse(
  readFileSync('e2e/ledger/test-registrations.generated.json', 'utf8'),
).tests.filter((t: { profile: string }) => t.profile === 'isolated');
const owners = isolatedAssignments(
  rows.map((t: { file: string }) => ({
    test: { file: t.file },
    dependencies: [],
    kind: 'business',
  })),
);
const files = [...owners]
  .filter(([, owner]) => owner === (half === '2' ? 'isolated-2' : 'isolated'))
  .map(([file]) => file.split('/').at(-1));
console.log('files', files.join(','));

const main = async () => {
  const result = await probeEnvironment(
    root,
    undefined,
    ({ phase }) => mark(`probe:${phase}`),
    async (manifest, signal) => {
      const runtime = JSON.parse(
        readFileSync(join(manifest.workdir, 'runtime.json'), 'utf8'),
      );
      const raw = await runLocalCommand(
        'supabase',
        ['status', '-o', 'json', '--workdir', manifest.workdir],
        {
          cwd: root,
          env: localCommandEnvironment(process.env, runtime.dockerHost),
          signal,
        },
      );
      const file = writeEnvironmentCredentials(manifest, raw);
      const connection = readEnvironmentCredentials(root, file);
      const scope = createVerificationAppBuildScope(root, undefined);
      try {
        await withIsolatedApp(
          connection,
          scope.appBuild,
          signal,
          async (context) => {
            cpSync(
              join(manifest.workdir, 'app', 'build.private.log'),
              'test-results/measure/build.log',
            );
            const cli = createRequire(join(root, 'package.json')).resolve(
              '@playwright/test/cli',
            );
            const maps = await playwrightSourceMapOptions(cli);
            for (const [i, key] of order.split(',').entries()) {
              const v = VARIANTS[key];
              if (!v) throw new Error(key);
              const out = `${i}${key}`;
              mark(`variant:${out}:start`);
              try {
                await runLocalCommand(
                  'node',
                  [
                    ...maps.args,
                    cli,
                    'test',
                    '--config',
                    'playwright.measure.config.ts',
                  ],
                  {
                    cwd: root,
                    env: {
                      ...context.env,
                      ...maps.env,
                      SCENARIO_E2E_CREDENTIALS: file,
                      MEASURE_TRACE: v.trace,
                      MEASURE_WORKERS: v.workers,
                      MEASURE_FILES: files.join(','),
                      MEASURE_OUT: out,
                    },
                    signal: context.signal,
                    log: join(manifest.workdir, `browser-${out}.private.log`),
                  },
                );
              } catch {
                mark(`variant:${out}:failed`);
              }
              mark(`variant:${out}:end`);
              renameSync(
                join(manifest.workdir, 'fixtures'),
                join(manifest.workdir, `fixtures-${out}`),
              );
            }
          },
          ({ phase }) => mark(`app:${phase}`),
        );
      } finally {
        await scope.dispose();
      }
    },
    [APP_PORT],
  );
  mark(`done:${result.passed}`);
};
void main();
