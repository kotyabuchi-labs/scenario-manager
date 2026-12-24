import { describe, expect, it } from 'vitest';

import {
  classifyStartFailure,
  publicEnvironmentFailureSchema,
  readStartFailure,
  toPublicEnvironmentFailure,
} from './environmentStartFailure';

import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PROJECT = 'sm-e2e-0123456789ab';
const REGISTRY = 'public.ecr.aws/supabase';
const SUGGESTION =
  'Try rerunning the command with --debug to troubleshoot the error.';
const STEPS = [
  'Starting database...',
  'Initialising schema...',
  'Applying migration 0000_first.sql...',
  'Seeding data from supabase/seed.sql...',
  'Starting containers...',
  'Waiting for health checks...',
];
/** CLI 2.75.0は、後片付けの表示の後に最終エラーを1つだけ出して終わる。 */
const failedLog = (steps: number, error: string, before: string[] = []) =>
  [
    '',
    ...STEPS.slice(0, steps),
    ...before,
    'Stopping containers...',
    error,
    SUGGESTION,
    '',
  ].join('\n');

describe('supabase startの失敗の分類', () => {
  it('レジストリの上限超過を、対象のイメージと取り直した回数つきで分類する', () => {
    const error =
      'failed to pull docker image: Error response from daemon: toomanyrequests: Rate exceeded';
    expect(
      classifyStartFailure(
        failedLog(1, error, [
          error,
          `Retrying after 4s: ${REGISTRY}/postgres:17.6.1.063`,
          error,
          `Retrying after 8s: ${REGISTRY}/postgres:17.6.1.063`,
        ]),
      ),
    ).toEqual({
      step: 'database',
      reason: 'image-pull',
      detail: 'rate-limited',
      services: ['db'],
      pullRetries: 2,
    });
  });

  it.each([
    ['net/http: TLS handshake timeout', 'timeout'],
    ['dial tcp: lookup public.ecr.aws: no such host', 'dns'],
    ['read tcp 10.0.0.1:1->10.0.0.2:443: connection reset by peer', 'network'],
    [
      'received unexpected HTTP status: 503 Service Unavailable',
      'server-error',
    ],
    ['pull access denied for supabase/postgres', 'denied'],
    ['write /var/lib/docker/tmp/x: no space left on device', 'no-space'],
    ['想定外の応答', 'unknown'],
  ] as const)('イメージ取得の失敗「%s」を%sに分ける', (cause, detail) => {
    expect(
      classifyStartFailure(
        failedLog(1, `failed to pull docker image: ${cause}`),
      ),
    ).toMatchObject({ reason: 'image-pull', detail });
  });

  it.each([
    [
      1,
      `supabase_db_${PROJECT} container is not ready: starting`,
      { step: 'database', reason: 'container-health', detail: 'starting' },
      ['db'],
    ],
    [
      6,
      `supabase_auth_${PROJECT} container is not ready: unhealthy\nsupabase_storage_${PROJECT} container is not ready: unhealthy`,
      {
        step: 'health-checks',
        reason: 'container-health',
        detail: 'unhealthy',
      },
      ['auth', 'storage'],
    ],
    [
      6,
      `supabase_rest_${PROJECT} container is not running: exited`,
      { step: 'health-checks', reason: 'container-health', detail: 'exited' },
      ['rest'],
    ],
    [
      5,
      'failed to start docker container: driver failed: Bind for 0.0.0.0:27321 failed: port is already allocated',
      { step: 'services', reason: 'container-start', detail: 'port-in-use' },
      [],
    ],
    [
      2,
      'error running container: exit 137',
      { step: 'schema', reason: 'container-exit', detail: 'killed' },
      [],
    ],
    [
      3,
      'ERROR: relation "users" does not exist (SQLSTATE 42P01)\nAt statement: 0',
      { step: 'migrations', reason: 'sql', detail: 'unknown' },
      [],
    ],
    [
      4,
      'failed to connect to postgres: dial error: i/o timeout',
      { step: 'seed', reason: 'database-connection', detail: 'timeout' },
      [],
    ],
    [
      0,
      'failed to initialize Docker CLI: Cannot connect to the Docker daemon at unix:///var/run/docker.sock.',
      { step: 'prepare', reason: 'docker-api', detail: 'docker-unreachable' },
      [],
    ],
  ] as const)('%i段まで進んだ「%s」を分類する', (steps, error, expected, services) => {
    expect(classifyStartFailure(failedLog(steps, error))).toEqual({
      ...expected,
      services,
      pullRetries: 0,
    });
  });

  it('途中の出力やコンテナのログではなく、最終エラーで判断する', () => {
    // まとめ取得の失敗は無視されて先へ進むため、後の健康確認の失敗を取得の失敗と取り違えない。
    expect(
      classifyStartFailure(
        failedLog(
          1,
          `supabase_db_${PROJECT} container is not ready: unhealthy`,
          [
            ' db Error toomanyrequests: Rate exceeded',
            `supabase_db_${PROJECT} container logs:`,
            'FATAL: failed to pull docker image: no space left on device (SQLSTATE 53100)',
          ],
        ),
      ),
    ).toMatchObject({ reason: 'container-health', detail: 'unhealthy' });
  });

  it('失敗したSQLの本文を、直接の原因と取り違えない', () => {
    expect(
      classifyStartFailure(
        failedLog(
          3,
          "ERROR: syntax error (SQLSTATE 42601)\nAt statement: 2\nSET statement_timeout = '500'; -- unauthorized",
        ),
      ),
    ).toMatchObject({ reason: 'sql', detail: 'unknown' });
  });

  it('取り直しに成功した別のイメージを、失敗の対象にしない', () => {
    expect(
      classifyStartFailure(
        failedLog(5, 'failed to inspect docker image: unexpected EOF', [
          `Retrying after 4s: ${REGISTRY}/gotrue:v2.188.1`,
        ]),
      ),
    ).toMatchObject({ reason: 'image-pull', services: [], pullRetries: 1 });
  });

  it('後片付けまで進まずに終わったログからは原因を推測しない', () => {
    expect(
      classifyStartFailure(
        '\nStarting database...\n db Error toomanyrequests: Rate exceeded\n',
      ),
    ).toEqual({
      step: 'database',
      reason: 'not-finished',
      detail: 'unknown',
      services: [],
      pullRetries: 0,
    });
  });

  it('認証情報と任意の文字列を、分類の結果に残さない', () => {
    const secrets = [
      'eyJhbGciOiJIUzI1NiJ9.fixture.signature',
      'sb_secret_fixture-value',
      'postgresql://postgres:fixture-password@127.0.0.1:27322/postgres',
      'fixture-private-host.internal',
    ];
    for (const steps of [0, 1, 6])
      for (const error of [
        `failed to pull docker image: Get "https://${secrets.join(' ')}": EOF`,
        `supabase_db_${secrets[1]} container is not ready: ${secrets[0]}`,
        `想定外の失敗 ${secrets.join(' ')}`,
      ]) {
        const failure = classifyStartFailure(
          failedLog(steps, error, [
            ...secrets,
            `Retrying after 4s: ${secrets.join('/')}`,
          ]),
        );
        const output = JSON.stringify(failure);
        for (const secret of secrets) expect(output).not.toContain(secret);
        expect(output).not.toMatch(/fixture|想定外|eyJ|sb_|:\/\//u);
        expect(
          publicEnvironmentFailureSchema.safeParse({
            phase: 'start',
            start: failure,
          }).success,
        ).toBe(true);
      }
  });

  it('起動ログを読めないときは分類せず、読めたときだけ返す', async () => {
    const root = await mkdtemp(join(tmpdir(), 'sm-start-failure-'));
    try {
      const log = join(root, 'start.private.log');
      expect(await readStartFailure(log)).toBeUndefined();
      await writeFile(log, failedLog(2, 'error running container: exit 1'));
      expect(await readStartFailure(log)).toMatchObject({
        reason: 'container-exit',
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

describe('環境の失敗の公開範囲', () => {
  const startFailure = classifyStartFailure(
    failedLog(2, 'error running container: exit 1'),
  );
  it('起動までの失敗だけを、段階と分類にして返す', () => {
    expect(
      toPublicEnvironmentFailure({ failurePhase: 'start', startFailure }),
    ).toEqual({ phase: 'start', start: startFailure });
    expect(toPublicEnvironmentFailure({ failurePhase: 'preflight' })).toEqual({
      phase: 'preflight',
    });
    // 起動後の検査・テストの失敗と、成功は、起動の失敗として扱わない。
    expect(
      toPublicEnvironmentFailure({ failurePhase: 'verify' }),
    ).toBeUndefined();
    expect(toPublicEnvironmentFailure({})).toBeUndefined();
    expect(toPublicEnvironmentFailure(null)).toBeUndefined();
  });

  it('許可した値以外を受け入れない', () => {
    for (const value of [
      { phase: 'verify' },
      { phase: 'private-token' },
      { phase: 'start', message: 'private-token' },
      { phase: 'start', start: { ...startFailure, reason: 'private-token' } },
      { phase: 'start', start: { ...startFailure, services: ['private'] } },
      { phase: 'start', start: { ...startFailure, log: 'private-token' } },
    ])
      expect(publicEnvironmentFailureSchema.safeParse(value).success).toBe(
        false,
      );
  });
});
