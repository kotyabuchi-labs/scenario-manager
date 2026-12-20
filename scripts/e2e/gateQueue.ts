import { isNil } from 'ramda';
import { z } from 'zod';

import { plainDirectory } from './environmentLock';
import { gateStepSchema, markGateStep, planGateSteps } from './gateSteps';
import { hostSessionId } from './hostSession';

import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, unlinkSync } from 'node:fs';
import {
  open,
  readdir,
  readFile,
  realpath,
  unlink,
  writeFile,
} from 'node:fs/promises';
import { createConnection, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
// unref できる Node の Timeout 型を使うため、node:timers から読み込む。
import * as timers from 'node:timers';

import type { Server, Socket } from 'node:net';
import type { GateStep, GateStepStatus } from './gateSteps';

/** 同じPCのworktree間で、固定portとDockerを使う実行を1件ずつ到着順に進める。 */
const REGISTRY_NAME = 'scenario-manager-gate-queue-v1';
const TICKET_PATTERN = /^seq-(\d{10})\.json$/;
const ACTIVE_FILE = 'active.json';
/** あるあいだは新しい実行を始めない印。実行中のものは最後まで続ける。 */
const PAUSE_FILE = 'paused.json';
/** 一時停止中に再開を確かめる間隔。 */
const PAUSE_POLL_MS = 2_000;
const statusName = (ticketId: string) => `status-${ticketId}.json`;
const sessionName = (ticketId: string) => `session-${ticketId}.json`;
/** 前の実行の切断を取りこぼしたときに備えて、並びを読み直す間隔。 */
const DEFAULT_POLL_MS = 30_000;
/** 待ち状況を表示する間隔。 */
const DEFAULT_NOTICE_MS = 15_000;
/** 実行中の状態の記録を更新する間隔。 */
const DEFAULT_HEARTBEAT_MS = 30_000;
/** 一覧で心拍が止まったと表示するまでの時間。 */
const DEFAULT_STALLED_AFTER_MS = 3 * 60_000;
/** 心拍が止まった実行の後ろで、待ちを打ち切るまでの心拍の古さ。 */
const DEFAULT_GIVE_UP_AFTER_MS = 10 * 60_000;
const GATE_QUEUE_STALLED = 'GATE_QUEUE_STALLED';
/** 生死の確認でつなぐときの上限。超えたら生きているとみなす。 */
const PROBE_TIMEOUT_MS = 5_000;
/** 中身の読めない札・印が同じまま続いたら、書き込み途中で持ち主が落ちたとみなす時間。 */
const UNREADABLE_GRACE_MS = 60_000;
/** 中身の読めない札を見たときに、書き込みの完了を待って読み直す間隔。 */
const UNREADABLE_RETRY_MS = 1_000;
/** つなげなかったときに、持ち主がいないと判断できるエラー。 */
const DEAD_CODES = new Set(['ENOENT', 'ECONNREFUSED']);

const ticketSchema = z.strictObject({
  schemaVersion: z.literal(1),
  ticketId: z.string().regex(/^[0-9a-f]{16}$/),
  seq: z.number().int().positive(),
  pid: z.number().int().positive(),
  worktreeRoot: z.string().min(1),
  command: z.string().min(1),
  arrivedAt: z.string().min(1),
});
/** 実行中の持ち主の記録。表示用で、排他は待受の名前で守る。 */
const activeSchema = z.strictObject({
  schemaVersion: z.literal(1),
  ticketId: z.string().regex(/^[0-9a-f]{16}$/),
});
const pauseSchema = z.strictObject({
  schemaVersion: z.literal(1),
  pausedAt: z.string().min(1),
});
const sessionSchema = z.strictObject({
  schemaVersion: z.literal(1),
  sessionId: z.string().min(1),
});
const statusSchema = z.strictObject({
  schemaVersion: z.literal(1),
  stage: z.string(),
  startedAt: z.string().min(1),
  updatedAt: z.string().min(1),
  heartbeatMs: z.number().int().positive().optional(),
  // Batch 1 の記録は読めるようにし、判定時間は呼び出し側で決める。
  stalledAfterMs: z.number().int().positive().optional(),
  blocked: z
    .strictObject({
      reason: z.literal('environment-lock'),
      detail: z.string(),
      since: z.string().min(1),
    })
    .optional(),
  steps: z.array(gateStepSchema).optional(),
});

type Ticket = z.infer<typeof ticketSchema>;
type Status = z.infer<typeof statusSchema>;
type Blocked = NonNullable<Status['blocked']>;
/** 並びの1件。中身を読めない札は生死を確かめられないため、生きているものとして扱う。 */
type Entry = { path: string; seq: number; contents: string; ticket?: Ticket };
type Liveness = 'alive' | 'dead' | 'unknown';

type GateQueueNotice =
  | {
      kind: 'waiting';
      position: number;
      ahead: Ticket | null;
      waitedMs: number;
    }
  | { kind: 'paused'; waitedMs: number }
  | { kind: 'acquired'; waitedMs: number };

type GateQueueOptions = {
  registryRoot: string;
  worktreeRoot: string;
  command: string;
  signal?: AbortSignal;
  pollMs?: number;
  noticeMs?: number;
  heartbeatMs?: number;
  stalledAfterMs?: number;
  unreadableGraceMs?: number;
  onNotice?: (notice: GateQueueNotice) => void;
};

const hasCode = (error: unknown, code: string) =>
  error instanceof Error && 'code' in error && error.code === code;
const errorCode = (error: unknown) =>
  error instanceof Error && 'code' in error ? String(error.code) : '';

const seqName = (seq: number) => `seq-${String(seq).padStart(10, '0')}.json`;

/**
 * 持ち主が待ち受ける場所。Windowsは名前付きpipe、Linuxはabstract socket（fileを作らず、
 * processの終了でOSが消す）。どちらも同じ名前で2つ目は待ち受けられない。
 */
const endpointFor = (registryRoot: string, name: string) => {
  const key = `sm-gate-${createHash('sha256').update(registryRoot).digest('hex').slice(0, 12)}-${name}`;
  if (process.platform === 'win32') return `\\\\.\\pipe\\${key}`;
  if (process.platform === 'linux') return `\0${key}`;
  return join(registryRoot, `${name}.sock`);
};
/** socket fileを使う環境（Windows・Linux以外）だけ、残ったfileを片付ける必要がある。 */
const usesSocketFile = () =>
  process.platform !== 'win32' && process.platform !== 'linux';

/** 既定の置き場所。同じユーザーのOS tempを共有するworktreeが同じ並びに入る。 */
const defaultRegistryRoot = async () =>
  join(await realpath(tmpdir()), REGISTRY_NAME);

const delay = (milliseconds: number, signal?: AbortSignal) =>
  new Promise<void>((fulfill, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      fulfill();
    }, milliseconds);
    signal?.addEventListener('abort', onAbort, { once: true });
  });

/** つながれば生きている。ENOENT・ECONNREFUSEDだけを死んだと判断し、それ以外は不明とする。 */
const probe = (endpoint: string) =>
  new Promise<Liveness>((fulfill) => {
    const socket = createConnection(endpoint);
    const finish = (value: Liveness) => {
      clearTimeout(timer);
      socket.destroy();
      fulfill(value);
    };
    const timer = setTimeout(() => finish('unknown'), PROBE_TIMEOUT_MS);
    socket.once('connect', () => finish('alive'));
    socket.once('error', (error) =>
      finish(DEAD_CODES.has(errorCode(error)) ? 'dead' : 'unknown'),
    );
  });

/**
 * 前の持ち主へつないだまま、切れる・時間切れ・中断のどれかまで待つ。
 * 持ち主のprocessが終わるとOSが接続を閉じるため、終了にすぐ気づける。
 * つなげなかったときは、持ち主がいないと分かる場合だけすぐ戻り、それ以外は時間切れまで待つ。
 */
const watch = (
  endpoint: string | null,
  timeoutMs: number,
  signal?: AbortSignal,
) =>
  new Promise<void>((fulfill, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const socket = isNil(endpoint) ? null : createConnection(endpoint);
    let isConnected = false;
    const finish = (error?: unknown) => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      socket?.destroy();
      if (isNil(error)) fulfill();
      else reject(error);
    };
    const onAbort = () => finish(signal?.reason ?? new Error('中断しました'));
    const timer = setTimeout(() => finish(), timeoutMs);
    signal?.addEventListener('abort', onAbort, { once: true });
    socket?.once('connect', () => {
      isConnected = true;
    });
    socket?.once('close', () => {
      if (isConnected) finish();
    });
    socket?.once('error', (error) => {
      if (isConnected || DEAD_CODES.has(errorCode(error))) finish();
    });
  });

const readEntries = async (registryRoot: string) => {
  const entries: Entry[] = [];
  for (const name of await readdir(registryRoot)) {
    const match = TICKET_PATTERN.exec(name);
    if (isNil(match)) continue;
    const path = join(registryRoot, name);
    // 消えた札だけを飛ばす。一時的に読めない札は、生きている札として並びに残す。
    const contents = await readFile(path, 'utf8').catch((error: unknown) =>
      hasCode(error, 'ENOENT') ? null : '',
    );
    if (isNil(contents)) continue;
    const parsed = (() => {
      try {
        return ticketSchema.safeParse(JSON.parse(contents));
      } catch {
        return null;
      }
    })();
    entries.push({
      path,
      seq: Number(match[1]),
      contents,
      ...(parsed?.success && parsed.data.seq === Number(match[1])
        ? { ticket: parsed.data }
        : {}),
    });
  }
  return entries.sort((left, right) => left.seq - right.seq);
};

const parseFile = async <T>(path: string, schema: z.ZodType<T>) => {
  const text = await readFile(path, 'utf8').catch(() => null);
  if (isNil(text)) return null;
  try {
    const parsed = schema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
};

/** Windowsでウイルス対策や他processの読み取りが一瞬開いているだけのときの拒否。 */
const TRANSIENT_CODES = new Set(['EPERM', 'EACCES', 'EBUSY']);

/**
 * 読んだときと中身が同じときだけ消す。消せなかったら次の読み直しで再試行する。
 * 札は並び順の表示だけに使い、排他は待受の名前で守るため、ここで競合しても2つは進まない。
 */
const removeIfUnchanged = async (path: string, contents: string) => {
  const current = await readFile(path, 'utf8').catch((error: unknown) =>
    hasCode(error, 'ENOENT') ? null : '',
  );
  if (current !== contents) return;
  await unlink(path).catch((error: unknown) => {
    if (!hasCode(error, 'ENOENT') && !TRANSIENT_CODES.has(errorCode(error)))
      throw error;
  });
};

/** 待ち受ける。同じ名前が使われていれば EADDRINUSE で失敗する。 */
const listen = (endpoint: string) =>
  new Promise<{ server: Server; sockets: Set<Socket> }>((fulfill, reject) => {
    const sockets = new Set<Socket>();
    const server = createServer((socket) => {
      sockets.add(socket);
      // 後ろの実行がつないでいても、この process の終了を妨げない。
      socket.unref();
      socket.on('error', () => {});
      socket.once('close', () => sockets.delete(socket));
    });
    server.once('error', reject);
    server.listen(endpoint, () => {
      server.removeListener('error', reject);
      // 待受を始めたあとのerrorで process を落とさない。
      server.on('error', () => {});
      server.unref();
      fulfill({ server, sockets });
    });
  });

const closeListener = ({
  server,
  sockets,
}: {
  server: Server;
  sockets: Set<Socket>;
}) => {
  // 後ろの実行が切断で気づけるよう、つながっている接続を先に切る。
  for (const socket of sockets) socket.destroy();
  server.close();
};

/**
 * 連番は既存の最大＋1。札が消えると番号は再利用されるため、読んでから作るまでが遅れた
 * 実行は、先に並んだ実行より小さい番号を取りうる。順番が1つ前後するだけで、同時実行は
 * 実行中の待受の排他が防ぐ。
 */
const createTicket = async (
  registryRoot: string,
  base: Omit<Ticket, 'seq'>,
) => {
  const existing = await readEntries(registryRoot);
  let seq = (existing.at(-1)?.seq ?? 0) + 1;
  for (;;) {
    const path = join(registryRoot, seqName(seq));
    const ticket = ticketSchema.parse({ ...base, seq });
    const contents = `${JSON.stringify(ticket)}\n`;
    try {
      const handle = await open(path, 'wx', 0o600);
      try {
        await handle.writeFile(contents, 'utf8');
      } finally {
        await handle.close();
      }
      return { path, contents, ticket };
    } catch (error) {
      if (!hasCode(error, 'EEXIST')) throw error;
      seq += 1;
    }
  }
};

/**
 * 実行中の待受を取る。取れたら自分が実行中。OSが同じ名前の待受を1つしか許さず、
 * 持ち主が死ぬと解放するため、fileの消し合いで2つが進むことはない。
 */
const tryAcquireActive = async (endpoint: string) => {
  try {
    return await listen(endpoint);
  } catch (error) {
    if (!hasCode(error, 'EADDRINUSE')) throw error;
    // socket fileを使う環境だけ、死んだ持ち主のfileが残って取れないことがある。
    if (usesSocketFile() && (await probe(endpoint)) === 'dead') {
      await unlink(endpoint).catch(() => {});
      return listen(endpoint).catch(() => null);
    }
    return null;
  }
};

/** 段が変わったときだけ updatedAt を書く古い版は、心拍の判定から外す。 */
const heartbeatAgeMs = (status: Status | null, now: number) =>
  isNil(status) || isNil(status.heartbeatMs)
    ? Number.NEGATIVE_INFINITY
    : now - Date.parse(status.updatedAt);

/**
 * 待つ側が自分で見た、前の実行の心拍の変わり方。心拍の古さは前の実行が書いた時刻だけで
 * 測らず、待つ側が同じ心拍を見続けた時間でも確かめる。PC のスリープから戻った直後は、
 * 前の実行のタイマーがまだ動いておらず、心拍が古く見えるため。
 */
export type HeartbeatWatch = {
  updatedAt: string | null;
  since: number;
  lastCheckedAt: number | null;
};

/** 確かめる間隔がこれより空いたら、待つ側も止まっていた（スリープなど）とみなす。 */
export const SUSPEND_GAP_MS = 2 * 60_000;

/** 同じ心拍を見続けた時間（ミリ秒）を返し、見たものを記録する。 */
export const observeHeartbeat = (
  watch: HeartbeatWatch,
  updatedAt: string | null,
  now: number,
) => {
  const resumed =
    !isNil(watch.lastCheckedAt) && now - watch.lastCheckedAt > SUSPEND_GAP_MS;
  if (resumed || watch.updatedAt !== updatedAt) {
    watch.updatedAt = updatedAt;
    watch.since = now;
  }
  watch.lastCheckedAt = now;
  return now - watch.since;
};

/** すぐ前の札が待機中でも、順番を持つ実行の心拍を確かめる。 */
const checkActiveProgress = async (
  registryRoot: string,
  entries: Entry[],
  stalledAfterMs: number,
  heartbeatWatch: HeartbeatWatch,
) => {
  const activePath = join(registryRoot, ACTIVE_FILE);
  const active = await parseFile(activePath, activeSchema);
  const owner = entries.find(
    ({ ticket }) => !isNil(ticket) && ticket.ticketId === active?.ticketId,
  )?.ticket;
  if (isNil(owner)) return null;

  const statusPath = join(registryRoot, statusName(owner.ticketId));
  const status = await parseFile(statusPath, statusSchema);
  const now = Date.now();
  const observedMs = observeHeartbeat(
    heartbeatWatch,
    status?.updatedAt ?? null,
    now,
  );
  const age = heartbeatAgeMs(status, now);
  if (!Number.isFinite(age) || age < stalledAfterMs) return owner;
  if (observedMs < stalledAfterMs) return owner;
  if ((await probe(endpointFor(registryRoot, owner.ticketId))) === 'dead')
    return owner;

  // 生死を調べている間に心拍や持ち主が変わっていれば待ちを続ける。
  const latest = await parseFile(statusPath, statusSchema);
  const currentActive = await parseFile(activePath, activeSchema);
  if (
    !isNil(latest) &&
    currentActive?.ticketId === owner.ticketId &&
    heartbeatAgeMs(latest, Date.now()) >= stalledAfterMs
  ) {
    const message = `${GATE_QUEUE_STALLED}: 前の実行の心拍が止まったため、順番待ちを終了します。worktree: ${owner.worktreeRoot}、pid: ${owner.pid}、最後の心拍: ${latest.updatedAt}、段: ${latest.stage}。pnpm gate:queue --json と docs/testing/e2e-environment.md の「順番待ちキュー」を確認してください。`;
    // 呼び出し元が失敗の詳細をファイルに保存する場合も、端末に理由を出す。
    try {
      process.stderr.write(`[gate-queue] ${message}\n`);
    } catch {
      // 表示に失敗しても、待ちを打ち切る理由は例外に残す。
    }
    throw Object.assign(new Error(message), { code: GATE_QUEUE_STALLED });
  }
  return owner;
};

/**
 * 札を作って先頭になるまで待ち、実行中の待受を取る。返した release か process の終了で
 * 札と待受を手放す。強制終了で残った札は、後ろの実行が持ち主の待受につながらないことを
 * 確かめてから消す。SIGINTなどで exit handler が動かずに終わっても、OSが待受を閉じるので
 * 後ろは進め、残った札もそのときに片付く。
 */
const enterGateQueue = async (options: GateQueueOptions) => {
  const registryRoot = await plainDirectory(options.registryRoot, true);
  const worktreeRoot = await realpath(options.worktreeRoot);
  const pollMs = options.pollMs ?? DEFAULT_POLL_MS;
  const noticeMs = options.noticeMs ?? DEFAULT_NOTICE_MS;
  const heartbeatMs = options.heartbeatMs ?? DEFAULT_HEARTBEAT_MS;
  const stalledAfterMs = options.stalledAfterMs ?? DEFAULT_GIVE_UP_AFTER_MS;
  const heartbeatWatch: HeartbeatWatch = {
    updatedAt: null,
    since: Date.now(),
    lastCheckedAt: null,
  };
  const ticketId = randomBytes(8).toString('hex');
  const endpoint = endpointFor(registryRoot, ticketId);
  const activeEndpoint = endpointFor(registryRoot, 'active');
  const activePath = join(registryRoot, ACTIVE_FILE);
  const statusPath = join(registryRoot, statusName(ticketId));
  const sessionPath = join(registryRoot, sessionName(ticketId));
  const activeContents = `${JSON.stringify({ schemaVersion: 1, ticketId })}\n`;
  // 札より先に待ち受ける。札があれば待受も作られていたことになる。
  const ticketListener = await listen(endpoint);
  let activeListener: Awaited<ReturnType<typeof listen>> | null = null;
  let own: { path: string; contents: string; ticket: Ticket } | null = null;
  let released = false;
  let heartbeatTimer: ReturnType<typeof timers.setTimeout> | undefined;

  /** 自分の札・印・待受だけを同期で手放す。exit handlerからも呼ぶ。 */
  const releaseSync = () => {
    if (released) return;
    released = true;
    timers.clearTimeout(heartbeatTimer);
    process.removeListener('exit', releaseSync);
    const removeOwn = (path: string, contents?: string) => {
      try {
        if (isNil(contents) || readFileSync(path, 'utf8') === contents)
          unlinkSync(path);
      } catch {
        // 既に消えている・読めない札は、後ろの実行の生存確認で回収される。
      }
    };
    if (!isNil(activeListener)) {
      removeOwn(activePath, activeContents);
      removeOwn(statusPath);
    }
    if (!isNil(own)) {
      removeOwn(sessionPath);
      removeOwn(own.path, own.contents);
    }
    if (!isNil(activeListener)) closeListener(activeListener);
    closeListener(ticketListener);
    if (usesSocketFile()) {
      if (!isNil(activeListener)) removeOwn(activeEndpoint);
      removeOwn(endpoint);
    }
  };
  process.once('exit', releaseSync);

  const startedAt = performance.now();
  /** 中身の読めない札を、同じ中身のまま最初に見た時刻。 */
  const unreadableSince = new Map<string, { contents: string; at: number }>();
  /** 読めないまま猶予を過ぎたら、書き込み途中で落ちた持ち主のものとして扱う。 */
  const isAbandoned = (path: string, contents: string) => {
    const now = performance.now();
    const seen = unreadableSince.get(path);
    if (isNil(seen) || seen.contents !== contents) {
      unreadableSince.set(path, { contents, at: now });
      return false;
    }
    return now - seen.at >= (options.unreadableGraceMs ?? UNREADABLE_GRACE_MS);
  };
  try {
    own = await createTicket(registryRoot, {
      schemaVersion: 1,
      ticketId,
      pid: process.pid,
      worktreeRoot,
      command: options.command,
      arrivedAt: new Date().toISOString(),
    });
    const sessionId = hostSessionId(process.env);
    if (!isNil(sessionId)) {
      const session: z.infer<typeof sessionSchema> = {
        schemaVersion: 1,
        sessionId,
      };
      await writeFile(sessionPath, `${JSON.stringify(session)}\n`, {
        mode: 0o600,
      }).catch(() => {});
    }
    const mySeq = own.ticket.seq;
    let lastNotice = Number.NEGATIVE_INFINITY;
    const notify = (notice: GateQueueNotice) => {
      const now = performance.now();
      if (now - lastNotice < noticeMs) return;
      lastNotice = now;
      options.onNotice?.(notice);
    };
    for (;;) {
      options.signal?.throwIfAborted();
      const entries = await readEntries(registryRoot);
      const ahead: Entry[] = [];
      for (const entry of entries.filter(({ seq }) => seq < mySeq)) {
        const liveness = isNil(entry.ticket)
          ? isAbandoned(entry.path, entry.contents)
            ? 'dead'
            : 'unknown'
          : await probe(endpointFor(registryRoot, entry.ticket.ticketId));
        if (liveness === 'dead') {
          await removeIfUnchanged(entry.path, entry.contents);
          if (!isNil(entry.ticket)) {
            await unlink(
              join(registryRoot, statusName(entry.ticket.ticketId)),
            ).catch(() => {});
            await unlink(
              join(registryRoot, sessionName(entry.ticket.ticketId)),
            ).catch(() => {});
            if (usesSocketFile())
              await unlink(
                endpointFor(registryRoot, entry.ticket.ticketId),
              ).catch(() => {});
          }
        } else ahead.push(entry);
      }

      const nearest = ahead.at(-1);
      if (!isNil(nearest)) {
        await checkActiveProgress(
          registryRoot,
          entries,
          stalledAfterMs,
          heartbeatWatch,
        );
        notify({
          kind: 'waiting',
          position: ahead.length + 1,
          ahead: nearest.ticket ?? null,
          waitedMs: performance.now() - startedAt,
        });
        // 読めない札は待受が分からないため、書き込みの完了を待って読み直す。
        await watch(
          isNil(nearest.ticket)
            ? null
            : endpointFor(registryRoot, nearest.ticket.ticketId),
          isNil(nearest.ticket)
            ? Math.min(UNREADABLE_RETRY_MS, pollMs)
            : Math.min(pollMs, noticeMs),
          options.signal,
        );
        continue;
      }

      if (existsSync(join(registryRoot, PAUSE_FILE))) {
        notify({ kind: 'paused', waitedMs: performance.now() - startedAt });
        await watch(null, Math.min(PAUSE_POLL_MS, pollMs), options.signal);
        continue;
      }

      activeListener = await tryAcquireActive(activeEndpoint);
      if (!isNil(activeListener)) {
        const acquiredAt = new Date().toISOString();
        // 表示用の記録。排他は待受が守るので、上書きしてよい。
        await writeFile(activePath, activeContents, { mode: 0o600 }).catch(
          () => {},
        );
        options.onNotice?.({
          kind: 'acquired',
          waitedMs: performance.now() - startedAt,
        });
        let stage = options.command;
        let blocked: Blocked | null = null;
        let steps: readonly GateStep[] = [];
        let statusWrite = Promise.resolve();
        /** 段・待ちの理由・心拍の書き込みを直列にし、表示用の記録に失敗しても実行を続ける。 */
        const writeStatus = () => {
          statusWrite = statusWrite.then(async () => {
            if (released) return;
            const status: Status = {
              schemaVersion: 1,
              stage,
              startedAt: acquiredAt,
              updatedAt: new Date().toISOString(),
              heartbeatMs,
              ...(isNil(blocked) ? {} : { blocked }),
              ...(steps.length === 0 ? {} : { steps: [...steps] }),
            };
            await writeFile(statusPath, `${JSON.stringify(status)}\n`, {
              mode: 0o600,
            }).catch(() => {});
            // 書いている間に手放していたら、残さない。
            if (released) await unlink(statusPath).catch(() => {});
          });
          return statusWrite;
        };
        const scheduleHeartbeat = () => {
          if (released) return;
          heartbeatTimer = timers.setTimeout(() => {
            void writeStatus().then(scheduleHeartbeat);
          }, heartbeatMs);
          heartbeatTimer.unref();
        };
        const report = (nextStage: string) => {
          stage = nextStage;
          return writeStatus();
        };
        const reportBlocked = (nextBlocked: Blocked | null) => {
          blocked = nextBlocked;
          return writeStatus();
        };
        const reportSteps = (nextSteps: readonly GateStep[]) => {
          steps = nextSteps;
          return writeStatus();
        };
        scheduleHeartbeat();
        return {
          ticket: own.ticket,
          release: releaseSync,
          report,
          reportBlocked,
          reportSteps,
        };
      }

      // 先に並んでいない実行（番号の再利用で追い越された・キュー外）が実行中。
      const owner = await checkActiveProgress(
        registryRoot,
        entries,
        stalledAfterMs,
        heartbeatWatch,
      );
      notify({
        kind: 'waiting',
        position: 1,
        ahead: owner,
        waitedMs: performance.now() - startedAt,
      });
      await watch(activeEndpoint, Math.min(pollMs, noticeMs), options.signal);
    }
  } catch (error) {
    releaseSync();
    throw error;
  }
};

/** 実行中の持ち主の生死、一時的な待ち、心拍の順に確かめる。 */
const activeHealth = (
  liveness: Liveness,
  status: Status | null,
  now: Date,
  stalledAfterMs: number,
) => {
  if (liveness === 'dead') return 'owner-dead';
  if (!isNil(status?.blocked)) return 'blocked';
  if (heartbeatAgeMs(status, now.getTime()) > stalledAfterMs) return 'stalled';
  return 'running';
};

/** 並びと状態を読むだけの一覧。`pnpm gate:queue` が使う。札や印は消さない。 */
const listGateQueue = async (
  registryRoot?: string,
  now = new Date(),
  stalledAfterMs = DEFAULT_STALLED_AFTER_MS,
) => {
  const root = registryRoot ?? (await defaultRegistryRoot());
  const entries = await readEntries(root).catch((error: unknown) => {
    if (hasCode(error, 'ENOENT')) return [];
    throw error;
  });
  const active = await parseFile(join(root, ACTIVE_FILE), activeSchema);
  const paused = await parseFile(join(root, PAUSE_FILE), pauseSchema);
  return {
    pausedAt: paused?.pausedAt ?? null,
    entries: await Promise.all(
      entries.map(async ({ seq, ticket = null }) => {
        const liveness = isNil(ticket)
          ? 'unknown'
          : await probe(endpointFor(root, ticket.ticketId));
        const status = isNil(ticket)
          ? null
          : await parseFile(
              join(root, statusName(ticket.ticketId)),
              statusSchema,
            );
        const session = isNil(ticket)
          ? null
          : await parseFile(
              join(root, sessionName(ticket.ticketId)),
              sessionSchema,
            );
        const sessionId = session?.sessionId ?? null;
        if (!isNil(ticket) && ticket.ticketId === active?.ticketId) {
          return {
            seq,
            ticket,
            liveness,
            status,
            sessionId,
            isActive: true,
            health: activeHealth(liveness, status, now, stalledAfterMs),
          } as const;
        }
        return {
          seq,
          ticket,
          liveness,
          status,
          sessionId,
          isActive: false,
          health: liveness === 'dead' ? 'owner-dead' : 'waiting',
        } as const;
      }),
    ),
  };
};

/** 新しい実行を始めないようにする。実行中のものは止めずに最後まで続ける。 */
const pauseGateQueue = async (registryRoot?: string) => {
  const root = await plainDirectory(
    registryRoot ?? (await defaultRegistryRoot()),
    true,
  );
  const contents = `${JSON.stringify({ schemaVersion: 1, pausedAt: new Date().toISOString() })}\n`;
  try {
    await writeFile(join(root, PAUSE_FILE), contents, {
      flag: 'wx',
      mode: 0o600,
    });
    return 'paused' as const;
  } catch (error) {
    if (hasCode(error, 'EEXIST')) return 'already-paused' as const;
    throw error;
  }
};

/** 一時停止を解く。待っている先頭の実行は数秒以内に始まる。 */
const resumeGateQueue = async (registryRoot?: string) => {
  const root = registryRoot ?? (await defaultRegistryRoot());
  try {
    await unlink(join(root, PAUSE_FILE));
    return 'resumed' as const;
  } catch (error) {
    if (hasCode(error, 'ENOENT')) return 'not-paused' as const;
    throw error;
  }
};

const minutes = (milliseconds: number) => Math.floor(milliseconds / 60_000);

/** 待ち状況を人が読める1行にする。 */
const describeNotice = (notice: GateQueueNotice) => {
  if (notice.kind === 'acquired')
    return notice.waitedMs < 1_000
      ? '[gate-queue] 順番が来たので開始します。'
      : `[gate-queue] 順番が来たので開始します（${minutes(notice.waitedMs)}分待ちました）。`;
  if (notice.kind === 'paused')
    return `[gate-queue] キューが一時停止中のため、開始を待っています（${minutes(notice.waitedMs)}分経過）。再開は pnpm gate:queue resume。Ctrl+C で並ぶのをやめます。`;
  const ahead = isNil(notice.ahead)
    ? '前の実行'
    : `前: ${basename(notice.ahead.worktreeRoot)} の ${notice.ahead.command}（${new Date(
        notice.ahead.arrivedAt,
      ).toLocaleTimeString('ja-JP', {
        hour: '2-digit',
        minute: '2-digit',
      })} に並んだ）`;
  return `[gate-queue] 順番待ち ${notice.position}番目／${ahead}／${minutes(notice.waitedMs)}分経過。待っている間はこの worktree を編集しないでください（INPUT_UNSTABLE になります）。Ctrl+C で並ぶのをやめます。`;
};

type Held = Awaited<ReturnType<typeof enterGateQueue>>;
let current: Promise<Held> | null = null;
/** 順番が来る前に告げられた段も、順番が来たときに書けるよう覚えておく。 */
let latestStage: string = process.env.npm_lifecycle_event ?? '実行中';
let latestPhase: string | null = null;
/** 全体の段と進み具合。順番が来る前に決まった段も、順番が来たときに書く。 */
let latestSteps: readonly GateStep[] = [];
const stageText = () =>
  isNil(latestPhase) ? latestStage : `${latestStage}（${latestPhase}）`;

/**
 * process内で1回だけ並ぶ。2回目以降は最初の結果を待つだけで、順番は process の終了まで持つ。
 * 段や検証の終わりで手放さないため、1回の実行の段の合間に別の実行が割り込まない。
 * 待つのを止めるのは最初の呼び出しの signal。同じ待ちを共有する2つ目の呼び出しも、
 * 最初の呼び出しが中断されれば一緒に失敗する（どちらも同じ実行の中断のため）。
 */
const ensureGateQueue = async (input: {
  worktreeRoot: string;
  signal?: AbortSignal;
}) => {
  current ??= (async () => {
    const held = await enterGateQueue({
      registryRoot: await defaultRegistryRoot(),
      worktreeRoot: input.worktreeRoot,
      command:
        process.env.npm_lifecycle_event ?? basename(process.argv[1] ?? 'node'),
      ...(isNil(input.signal) ? {} : { signal: input.signal }),
      onNotice: (notice) => {
        try {
          process.stderr.write(`${describeNotice(notice)}\n`);
        } catch {
          // 表示の失敗で順番待ちを止めない。
        }
      },
    });
    await held.report(stageText());
    if (latestSteps.length > 0) await held.reportSteps(latestSteps);
    return held;
  })().catch((error: unknown) => {
    // 中断などで並べなかったときは、次の呼び出しで並び直せるようにする。
    current = null;
    throw error;
  });
  await current;
};

/** 今の段を `pnpm gate:queue` に表示する。順番を持つ前なら、持ったときに書く。 */
const reportGateStage = (stage: string) => {
  latestStage = stage;
  latestPhase = null;
  const text = stageText();
  void current?.then((held) => held.report(text)).catch(() => {});
};

/** 段の中の進み具合（環境の起動・テスト・後片付けなど）を添える。 */
const reportGatePhase = (phase: string) => {
  latestPhase = phase;
  const text = stageText();
  void current?.then((held) => held.report(text)).catch(() => {});
};

const publishSteps = (steps: readonly GateStep[]) => {
  latestSteps = steps;
  void current?.then((held) => held.reportSteps(steps)).catch(() => {});
};

/** これから流す段を、全体の段の一覧に足す。 */
const planGateRun = (ids: readonly string[]) =>
  publishSteps(planGateSteps(latestSteps, ids));

/** 段が始まった・終わったことを、全体の段の一覧に書く。 */
const reportGateStep = (id: string, status: GateStepStatus) =>
  publishSteps(markGateStep(latestSteps, id, status, new Date().toISOString()));

/** 順番を持つ実行が進めない理由を表示し、待ちが終わったら消す。 */
const reportGateBlocked = (blocked: Blocked | null) =>
  current?.then((held) => held.reportBlocked(blocked)).catch(() => {});

export {
  defaultRegistryRoot,
  delay,
  describeNotice,
  ensureGateQueue,
  enterGateQueue,
  listGateQueue,
  pauseGateQueue,
  planGateRun,
  reportGateBlocked,
  reportGatePhase,
  reportGateStage,
  reportGateStep,
  resumeGateQueue,
};
export type { GateQueueNotice, GateQueueOptions };
