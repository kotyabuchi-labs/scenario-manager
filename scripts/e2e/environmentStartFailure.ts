import { isNil } from 'ramda';
import { z } from 'zod';

import { environmentRunPhaseSchema } from './environmentSchema';

import { readFile } from 'node:fs/promises';

import type { EnvironmentRunPhase } from './environmentSchema';

// 文言の出所は Supabase CLI v2.75.0 の internal/start・internal/db/start・internal/utils/docker.go。
// CLIの版を上げるときは、ここの文言も照合する。

/** CLIが標準エラーに出す進み具合。後ろほど先の段階。 */
const STEP_MARKERS = [
  ['database', /^Starting database\.\.\./mu],
  ['schema', /^Initialising schema\.\.\./mu],
  ['migrations', /^Applying migration /mu],
  ['seed', /^Seeding data from /mu],
  ['services', /^Starting containers\.\.\./mu],
  ['health-checks', /^Waiting for health checks\.\.\./mu],
] as const;

/** 最終エラーの種類。上から順に照合し、最初に一致したものを採る。 */
const REASONS = [
  [
    'image-pull',
    /failed to (?:pull docker image|display json stream|inspect docker image)/u,
  ],
  ['container-health', /container is not (?:ready|running)/u],
  [
    'container-start',
    /failed to (?:create|start) docker container|failed to create (?:docker network|volume)/u,
  ],
  ['container-exit', /error running container/u],
  ['database-connection', /failed to connect to (?:postgres|`)/u],
  ['sql', /\(SQLSTATE [0-9A-Z]{5}\)/u],
  ['docker-api', /Docker CLI|Docker daemon|failed to .*(?:docker|container)/u],
] as const;

/** 種類をまたいで現れる直接の原因。上から順に照合する。 */
const DETAILS = [
  [
    'rate-limited',
    /toomanyrequests|too many requests|rate exceeded|data limit exceeded/iu,
  ],
  ['no-space', /no space left on device/u],
  ['port-in-use', /port is already allocated|address already in use/u],
  ['docker-unreachable', /Cannot connect to the Docker daemon/u],
  ['dns', /no such host|server misbehaving|name resolution/u],
  ['timeout', /timeout|timed out|deadline exceeded|Client\.Timeout/u],
  ['denied', /access denied|unauthorized|403 Forbidden/iu],
  [
    'server-error',
    /\b50[0234]\b|Internal Server Error|Bad Gateway|Service Unavailable/u,
  ],
  [
    'network',
    /connection (?:reset|refused)|network is unreachable|broken pipe|\bEOF\b/u,
  ],
  ['killed', /\bexit 137\b/u],
  ['unhealthy', /container is not ready: unhealthy/u],
  ['starting', /container is not ready: starting/u],
  ['exited', /container is not running/u],
] as const;

/** 専用環境で動かすサービスの、コンテナ名とイメージ名。 */
const SERVICES = [
  ['db', /supabase_db_|\/postgres:/u],
  ['auth', /supabase_auth_|\/gotrue:/u],
  ['rest', /supabase_rest_|\/postgrest:/u],
  ['storage', /supabase_storage_|\/storage-api:/u],
  ['kong', /supabase_kong_|\/kong:/u],
] as const;

const PULL_RETRY = /^Retrying after .+$/gmu;
/** 取り直しを尽くして終わったときの最終エラー。 */
const PULL_EXHAUSTED = /failed to (?:pull docker image|display json stream)/u;
/** SQLの最終エラーは、この行のあとに失敗した文の本文が続く。 */
const SQL_STATEMENT_MARKER = '\nAt statement:';
/** 起動に失敗したCLIは、この表示のあとに最終エラーを出して終わる。 */
const CLEANUP_MARKER = '\nStopping containers...';

const names = <const T extends readonly (readonly [string, RegExp])[]>(
  entries: T,
) => entries.map(([name]): T[number][0] => name);

const startFailureSchema = z.strictObject({
  step: z.enum(['prepare', ...names(STEP_MARKERS)]),
  reason: z.enum([...names(REASONS), 'not-finished', 'unknown']),
  detail: z.enum([...names(DETAILS), 'unknown']),
  services: z.array(z.enum(names(SERVICES))).max(SERVICES.length),
  pullRetries: z.number().int().nonnegative(),
});

/** 専用環境がテストの前に失敗した段階と原因。固定名と件数だけを持ち、CLIの出力は含めない。 */
export const publicEnvironmentFailureSchema = z.strictObject({
  phase: environmentRunPhaseSchema.exclude(['verify']),
  start: startFailureSchema.optional(),
});

type StartFailure = z.infer<typeof startFailureSchema>;
type PublicEnvironmentFailure = z.infer<typeof publicEnvironmentFailureSchema>;

/**
 * 非公開の起動ログを、固定名だけの原因に分類する。
 * コンテナのログは認証情報を含みうるうえ原因と限らないため、最終エラーだけで判断する。
 */
export const classifyStartFailure = (log: string): StartFailure => {
  const step =
    STEP_MARKERS.findLast(([, marker]) => marker.test(log))?.[0] ?? 'prepare';
  const retries = log.match(PULL_RETRY) ?? [];
  const cleanupAt = log.lastIndexOf(CLEANUP_MARKER);
  if (cleanupAt < 0)
    return {
      step,
      reason: 'not-finished',
      detail: 'unknown',
      services: [],
      pullRetries: retries.length,
    };
  // SQLの本文にある語（timeoutなど）を、直接の原因と取り違えない。
  const [error = ''] = log
    .slice(cleanupAt + CLEANUP_MARKER.length)
    .split(SQL_STATEMENT_MARKER);
  const reason =
    REASONS.find(([, pattern]) => pattern.test(error))?.[0] ?? 'unknown';
  // 取得の最終エラーはイメージ名を含まないため、直前の取り直しの表示から対象を読む。
  const subject = PULL_EXHAUSTED.test(error)
    ? `${error}\n${retries.at(-1) ?? ''}`
    : error;
  return {
    step,
    reason,
    detail:
      DETAILS.find(([, pattern]) => pattern.test(error))?.[0] ?? 'unknown',
    services: SERVICES.filter(([, pattern]) => pattern.test(subject)).map(
      ([name]) => name,
    ),
    pullRetries: retries.length,
  };
};

/** CLIを起動する前に失敗した場合など、ログが無ければ分類しない。 */
export const readStartFailure = async (
  file: string,
): Promise<StartFailure | undefined> => {
  try {
    return classifyStartFailure(await readFile(file, 'utf8'));
  } catch {
    // 診断は補助。読めなくても元の失敗の扱いを変えない。
    return undefined;
  }
};

/** 起動後の検査・テストの失敗を除き、テストを始める前の失敗だけを返す。 */
export const toPublicEnvironmentFailure = (
  environment: {
    failurePhase?: EnvironmentRunPhase;
    startFailure?: StartFailure;
  } | null,
): PublicEnvironmentFailure | undefined => {
  const phase = environment?.failurePhase;
  if (isNil(phase) || phase === 'verify') return undefined;
  const start = environment?.startFailure;
  return { phase, ...(isNil(start) ? {} : { start }) };
};

export type { StartFailure };
