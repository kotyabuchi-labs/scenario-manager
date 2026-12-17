import { strFromU8, unzipSync } from 'fflate';
import { isNil } from 'ramda';
import { z } from 'zod';

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
/** 接続そのものの失敗。ERR_ABORTED（遷移による中断）などは含めない。 */
const CONNECTION_ERROR = /net::(ERR_CONNECTION_[A-Z_]+|ERR_EMPTY_RESPONSE)/;
/** 各pageの操作・console・snapshotを記録するファイル（例: 0-trace.trace）。 */
const PAGE_TRACE_FILE = /^\d+-trace\.trace$/;

const consoleEventSchema = z.object({
  type: z.literal('console'),
  messageType: z.literal('error'),
  text: z.string(),
  location: z.object({ url: z.string() }),
});

type LoopbackConnectionFailure = { error: string; url: string };

const isLoopback = (url: string) => {
  if (!URL.canParse(url)) return false;
  return LOOPBACK_HOSTS.has(new URL(url).hostname);
};

const parseLine = (line: string) => {
  try {
    return consoleEventSchema.safeParse(JSON.parse(line));
  } catch {
    return undefined;
  }
};

/**
 * Playwright の trace（zip）から、ブラウザーがループバックのアプリへ接続できなかった要求を拾う。
 * アプリまで届かない接続の失敗は、画面の時間切れなどに見えて原因を追いにくいため、失敗の理由として表示する。
 */
export const findLoopbackConnectionFailures = (
  traceZip: Uint8Array,
): LoopbackConnectionFailure[] => {
  const files = unzipSync(traceZip, {
    filter: (file) => PAGE_TRACE_FILE.test(file.name),
  });
  return Object.keys(files)
    .sort()
    .flatMap((name) => strFromU8(files[name] ?? new Uint8Array()).split('\n'))
    .flatMap((line) => {
      const parsed = parseLine(line);
      if (isNil(parsed) || !parsed.success) return [];
      const error = CONNECTION_ERROR.exec(parsed.data.text)?.[0];
      const { url } = parsed.data.location;
      return !isNil(error) && isLoopback(url) ? [{ error, url }] : [];
    });
};

export type { LoopbackConnectionFailure };
