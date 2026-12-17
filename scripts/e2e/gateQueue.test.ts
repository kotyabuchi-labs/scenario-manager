import { isNil } from 'ramda';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  delay,
  describeNotice,
  enterGateQueue,
  listGateQueue,
  observeHeartbeat,
  pauseGateQueue,
  resumeGateQueue,
  SUSPEND_GAP_MS,
} from './gateQueue';

import { spawn } from 'node:child_process';
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import type { ChildProcess } from 'node:child_process';
import type { GateQueueOptions } from './gateQueue';

// 本物のキュー（OS tempの既定の置き場所）には入らず、テストごとの一時ディレクトリを使う。
let base = '';
let registryRoot = '';
const children: ChildProcess[] = [];
const releases: (() => void)[] = [];

const enter = (signal?: AbortSignal, extra: Partial<GateQueueOptions> = {}) =>
  enterGateQueue({
    registryRoot,
    worktreeRoot: base,
    command: 'test',
    pollMs: 100,
    noticeMs: 100,
    ...(signal ? { signal } : {}),
    ...extra,
  }).then((held) => {
    releases.push(held.release);
    return held;
  });

const settled = async (promise: Promise<unknown>, milliseconds: number) =>
  Promise.race([
    promise.then(() => true),
    new Promise<boolean>((fulfill) =>
      setTimeout(() => fulfill(false), milliseconds),
    ),
  ]);

/**
 * 進むはずの待ちを見張る上限。CPUを取り合っても収まる長さで、読み直し間隔（60秒）よりは
 * 十分短いので、切断で気づいて進んだことの確認にもなる。
 */
const PROCEED_WITHIN_MS = 15_000;
/** 進まないはずの待ちを見張る時間。負荷で遅れても誤って失敗にはならない。 */
const IN_PROCESS_TEST_TIMEOUT_MS = 30_000;
const DEFAULT_HEARTBEAT_MS = 30_000;
const TEST_HEARTBEAT_MS = 30;
const TEST_STALLED_AFTER_MS = 100;
const DEFAULT_STALLED_AFTER_MS = 3 * 60_000;
const ARRIVED_AT = '2026-12-15T01:00:00.000Z';
const STALE_HEARTBEAT_AT = '2020-01-01T00:00:00.000Z';
const SESSION_ID = 'test-session-id';

// 負荷で待ちが延びても、見張りの上限より先に時間切れにしない。
vi.setConfig({ testTimeout: IN_PROCESS_TEST_TIMEOUT_MS });

/** 別processを使うテストの上限。CPUを取り合う中でもtsxの起動を待てる長さにする。 */
const CHILD_TEST_TIMEOUT_MS = 60_000;

const waitUntil = async (condition: () => Promise<boolean>) => {
  while (!(await condition()))
    await new Promise((fulfill) => setTimeout(fulfill, 50));
};

const tickets = async () =>
  (await readdir(registryRoot)).filter((name) => name.startsWith('seq-'));

const spawnChild = () => {
  const child = spawn(
    process.execPath,
    [
      '--import',
      'tsx',
      resolve('scripts/e2e/fixtures/gateQueueChild.ts'),
      registryRoot,
      base,
    ],
    { stdio: ['ignore', 'pipe', 'inherit'] },
  );
  children.push(child);
  const acquired = new Promise<void>((fulfill, reject) => {
    child.stdout?.on('data', (chunk: Buffer) => {
      if (chunk.toString().includes('acquired')) fulfill();
    });
    child.once('exit', () => reject(new Error('子processが先に終了しました')));
  });
  acquired.catch(() => {});
  return { child, acquired };
};

beforeEach(async () => {
  vi.stubEnv('CLAUDE_CODE_HOST_SESSION_ID', undefined);
  base = await realpath(await mkdtemp(join(tmpdir(), 'sm-gate-queue-')));
  registryRoot = join(base, 'registry');
});

afterEach(async () => {
  vi.unstubAllEnvs();
  for (const release of releases.splice(0)) release();
  for (const child of children.splice(0)) child.kill('SIGKILL');
  await rm(base, { recursive: true, force: true });
});

describe('enterGateQueue', () => {
  it('誰もいなければすぐに順番が来る', async () => {
    const held = await enter();
    expect(held.ticket.seq).toBe(1);
    expect(await tickets()).toEqual(['seq-0000000001.json']);
    const { entries } = await listGateQueue(registryRoot);
    expect(entries[0]?.sessionId).toBeNull();
  });

  it('前の実行が手放すまで待ち、手放すとすぐに進む', async () => {
    const first = await enter();
    // 読み直しの間隔を長くし、切断で気づいて進むことを確かめる。
    const second = enter(undefined, { pollMs: 60_000, noticeMs: 60_000 });
    expect(await settled(second, 300)).toBe(false);
    first.release();
    expect(await settled(second, PROCEED_WITHIN_MS)).toBe(true);
  });

  it('到着順に進む', async () => {
    const first = await enter();
    const order: string[] = [];
    const second = enter().then((held) => {
      order.push('second');
      return held;
    });
    await new Promise((fulfill) => setTimeout(fulfill, 50));
    const third = enter().then((held) => {
      order.push('third');
      return held;
    });
    await new Promise((fulfill) => setTimeout(fulfill, 200));
    first.release();
    (await second).release();
    await third;
    expect(order).toEqual(['second', 'third']);
  });

  it('持ち主のいない札と実行中の印を消して進む', async () => {
    await mkdir(registryRoot, { recursive: true });
    const ticket = {
      schemaVersion: 1,
      ticketId: 'a'.repeat(16),
      seq: 1,
      pid: 999_999,
      worktreeRoot: base,
      command: 'dead',
      arrivedAt: new Date().toISOString(),
    };
    await writeFile(
      join(registryRoot, 'seq-0000000001.json'),
      `${JSON.stringify(ticket)}\n`,
    );
    await writeFile(
      join(registryRoot, 'active.json'),
      `${JSON.stringify({ schemaVersion: 1, ticketId: 'a'.repeat(16) })}\n`,
    );
    const sessionPath = join(registryRoot, `session-${ticket.ticketId}.json`);
    await writeFile(
      sessionPath,
      JSON.stringify({ schemaVersion: 1, sessionId: SESSION_ID }),
    );
    const held = await enter();
    expect(held.ticket.seq).toBe(2);
    expect(await tickets()).toEqual(['seq-0000000002.json']);
    await expect(readFile(sessionPath, 'utf8')).rejects.toMatchObject({
      code: 'ENOENT',
    });
  });

  it('読めない札は猶予の間は消さず、同じまま猶予を過ぎたら消す', async () => {
    await mkdir(registryRoot, { recursive: true });
    await writeFile(join(registryRoot, 'seq-0000000001.json'), '');
    const waiting = enter(undefined, { unreadableGraceMs: 600 });
    expect(await settled(waiting, 300)).toBe(false);
    expect(await settled(waiting, PROCEED_WITHIN_MS)).toBe(true);
  });

  it('札が消えて並びを追い越されても、実行中の待受がある限り始めない', async () => {
    const first = await enter();
    const { unlink } = await import('node:fs/promises');
    await unlink(join(registryRoot, 'seq-0000000001.json'));
    const second = enter(undefined, { pollMs: 60_000, noticeMs: 60_000 });
    expect(await settled(second, 300)).toBe(false);
    first.release();
    expect(await settled(second, PROCEED_WITHIN_MS)).toBe(true);
  });

  it('待っている間に中断すると自分の札を消す', async () => {
    await enter();
    const controller = new AbortController();
    const waiting = enter(controller.signal);
    await new Promise((fulfill) => setTimeout(fulfill, 200));
    expect(await tickets()).toHaveLength(2);
    controller.abort(new Error('stop'));
    await expect(waiting).rejects.toThrow('stop');
    expect(await tickets()).toEqual(['seq-0000000001.json']);
  });

  it('手放したあとは札も印も残さない', async () => {
    const held = await enter();
    held.release();
    held.release();
    expect(await readdir(registryRoot)).toEqual([]);
  });

  it('セッションIDは札とは別に保存して一覧に出し、手放すと消す', async () => {
    vi.stubEnv('CLAUDE_CODE_HOST_SESSION_ID', SESSION_ID);
    const held = await enter();
    const { ticket } = held;
    const sessionPath = join(registryRoot, `session-${ticket.ticketId}.json`);

    expect(JSON.parse(await readFile(sessionPath, 'utf8'))).toEqual({
      schemaVersion: 1,
      sessionId: SESSION_ID,
    });
    const ticketPath = join(registryRoot, 'seq-0000000001.json');
    const contents = await readFile(ticketPath, 'utf8');
    expect(JSON.parse(contents)).toEqual(ticket);
    expect(JSON.parse(contents)).not.toHaveProperty('sessionId');
    const { entries } = await listGateQueue(registryRoot);
    expect(entries[0]?.sessionId).toBe(SESSION_ID);
    held.release();
    expect(await readdir(registryRoot)).toEqual([]);
  });

  it('待ちの理由を段の更新後も保ち、待ちが終わったら消す', async () => {
    const held = await enter();
    const blocked = {
      reason: 'environment-lock',
      detail: '別の worktree の環境 lock',
      since: ARRIVED_AT,
    } as const;
    await held.reportBlocked(blocked);
    await held.report('環境 lock の取得待ち');
    expect((await listGateQueue(registryRoot)).entries[0]).toMatchObject({
      health: 'blocked',
      status: { stage: '環境 lock の取得待ち', blocked },
    });

    await held.reportBlocked(null);
    const { entries } = await listGateQueue(registryRoot);
    expect(entries[0]?.health).toBe('running');
    expect(entries[0]?.status).not.toHaveProperty('blocked');
  });

  it('段の一覧を札の状態に書き、段の更新後も保つ', async () => {
    const held = await enter();
    const steps = [
      {
        id: 'check:ci',
        status: 'passed',
        startedAt: ARRIVED_AT,
        finishedAt: ARRIVED_AT,
      },
      { id: 'typecheck', status: 'pending' },
    ] as const;
    await held.reportSteps(steps);
    await held.report('typecheck');
    expect((await listGateQueue(registryRoot)).entries[0]).toMatchObject({
      status: { stage: 'typecheck', steps },
    });
  });

  it('心拍が止まった実行の後ろでは自分の札だけを外して失敗する', async () => {
    const { ticket } = await enter();
    const statusPath = join(registryRoot, `status-${ticket.ticketId}.json`);
    const status = JSON.stringify({
      schemaVersion: 1,
      stage: '検証中',
      startedAt: STALE_HEARTBEAT_AT,
      updatedAt: STALE_HEARTBEAT_AT,
      heartbeatMs: DEFAULT_HEARTBEAT_MS,
    });
    await writeFile(statusPath, status);
    const ticketPath = join(registryRoot, 'seq-0000000001.json');
    const ticketContents = await readFile(ticketPath, 'utf8');
    vi.stubEnv('CLAUDE_CODE_HOST_SESSION_ID', SESSION_ID);

    const error = await enter(undefined, {
      stalledAfterMs: TEST_STALLED_AFTER_MS,
    }).catch((cause: unknown) => cause);
    expect(error).toMatchObject({
      code: 'GATE_QUEUE_STALLED',
      message: expect.stringContaining('docs/testing/e2e-environment.md'),
    });
    const message = error instanceof Error ? error.message : '';
    expect(message).toContain(ticket.worktreeRoot);
    expect(message).toContain(`pid: ${ticket.pid}`);
    expect(message).toContain(`最後の心拍: ${STALE_HEARTBEAT_AT}`);
    expect(message).toContain('段: 検証中');
    expect(await readFile(statusPath, 'utf8')).toBe(status);
    expect(await readFile(ticketPath, 'utf8')).toBe(ticketContents);
    expect(await tickets()).toEqual(['seq-0000000001.json']);
    const files = await readdir(registryRoot);
    expect(files.some((name) => name.startsWith('session-'))).toBe(false);
    expect((await listGateQueue(registryRoot)).entries[0]).toMatchObject({
      isActive: true,
      liveness: 'alive',
    });
  });

  it('古い版の実行に心拍が無ければ、状態が古くても手放すまで待つ', async () => {
    const first = await enter();
    const { ticketId } = first.ticket;
    const statusPath = join(registryRoot, `status-${ticketId}.json`);
    await writeFile(
      statusPath,
      JSON.stringify({
        schemaVersion: 1,
        stage: '検証中',
        startedAt: STALE_HEARTBEAT_AT,
        updatedAt: STALE_HEARTBEAT_AT,
      }),
    );
    const notice = vi.fn();
    const waiting = enter(undefined, {
      stalledAfterMs: TEST_STALLED_AFTER_MS,
      onNotice: notice,
    });
    void waiting.catch(() => {});
    try {
      await vi.waitFor(
        () =>
          expect(notice).toHaveBeenCalledWith(
            expect.objectContaining({ kind: 'waiting' }),
          ),
        { timeout: PROCEED_WITHIN_MS },
      );
    } finally {
      first.release();
      await waiting;
    }
    expect(await tickets()).toEqual(['seq-0000000002.json']);
  });

  it('段を変えなくても心拍を更新し、手放したら心拍を止める', async () => {
    const held = await enter(undefined, { heartbeatMs: TEST_HEARTBEAT_MS });
    const stage = '検証中';
    await held.report(stage);
    const first = await vi.waitFor(
      async () => {
        const { entries } = await listGateQueue(registryRoot);
        const status = entries[0]?.status;
        if (isNil(status)) throw new Error('最初の状態を読めませんでした');
        return status;
      },
      { timeout: PROCEED_WITHIN_MS },
    );

    await vi.waitFor(
      async () => {
        const { entries } = await listGateQueue(registryRoot);
        const status = entries[0]?.status;
        expect(status?.stage).toBe(stage);
        expect(status?.startedAt).toBe(first.startedAt);
        expect(status?.heartbeatMs).toBe(TEST_HEARTBEAT_MS);
        expect(Date.parse(status?.updatedAt ?? '')).toBeGreaterThan(
          Date.parse(first.updatedAt),
        );
      },
      { timeout: PROCEED_WITHIN_MS },
    );

    held.release();
    await delay(TEST_HEARTBEAT_MS * 2);
    expect(await readdir(registryRoot)).toEqual([]);
  });
});

describe('別processとの順番待ち', () => {
  it(
    '別processの実行が終わると進む',
    async () => {
      const { child, acquired } = spawnChild();
      await acquired;
      const waiting = enter();
      expect(await settled(waiting, 500)).toBe(false);
      child.kill('SIGTERM');
      expect(await settled(waiting, PROCEED_WITHIN_MS)).toBe(true);
    },
    CHILD_TEST_TIMEOUT_MS,
  );

  it(
    '別processが強制終了されても、残った札を消して進む',
    async () => {
      const { child, acquired } = spawnChild();
      await acquired;
      const waiting = enter(undefined, { pollMs: 60_000, noticeMs: 60_000 });
      expect(await settled(waiting, 500)).toBe(false);
      child.kill('SIGKILL');
      expect(await settled(waiting, PROCEED_WITHIN_MS)).toBe(true);
      expect(
        (await listGateQueue(registryRoot)).entries.map(({ seq }) => seq),
      ).toEqual([2]);
    },
    CHILD_TEST_TIMEOUT_MS,
  );

  it(
    '先に並んだ別processを追い越さない',
    async () => {
      const held = await enter();
      const { acquired } = spawnChild();
      // 子processの起動は負荷で遅れるため、固定時間ではなく子の札が並ぶまで待つ。
      await waitUntil(async () => (await tickets()).length === 2);
      const later = enter();
      held.release();
      await acquired;
      expect(await settled(later, 300)).toBe(false);
    },
    CHILD_TEST_TIMEOUT_MS,
  );
});

describe('describeNotice', () => {
  it('前の実行と経過時間を表示する', () => {
    const text = describeNotice({
      kind: 'waiting',
      position: 2,
      waitedMs: 12 * 60_000,
      ahead: {
        schemaVersion: 1,
        ticketId: 'b'.repeat(16),
        seq: 1,
        pid: 1,
        worktreeRoot: '/work/notifications',
        command: 'quality:changed',
        arrivedAt: new Date().toISOString(),
      },
    });
    expect(text).toContain('順番待ち 2番目');
    expect(text).toContain('notifications の quality:changed');
    expect(text).toContain('12分経過');
  });
});

describe('一時停止と状態', () => {
  it('一時停止中は先頭でも始めず、再開すると始まる', async () => {
    await mkdir(registryRoot, { recursive: true });
    expect(await pauseGateQueue(registryRoot)).toBe('paused');
    expect(await pauseGateQueue(registryRoot)).toBe('already-paused');
    const notices: string[] = [];
    const waiting = enter(undefined, {
      onNotice: (notice: { kind: string }) => notices.push(notice.kind),
    });
    expect(await settled(waiting, 300)).toBe(false);
    expect(notices).toContain('paused');
    expect((await listGateQueue(registryRoot)).pausedAt).not.toBeNull();
    expect(await resumeGateQueue(registryRoot)).toBe('resumed');
    expect(await settled(waiting, PROCEED_WITHIN_MS)).toBe(true);
    expect(await resumeGateQueue(registryRoot)).toBe('not-paused');
  });

  it('一時停止しても実行中のものは止めない', async () => {
    const held = await enter();
    await pauseGateQueue(registryRoot);
    const listed = await listGateQueue(registryRoot);
    expect(listed.entries).toHaveLength(1);
    expect(listed.entries[0]?.isActive).toBe(true);
    expect(listed.entries[0]?.liveness).toBe('alive');
    held.release();
  });

  it('実行中の段を一覧に出し、手放すと消す', async () => {
    const held = await enter();
    await held.report('integration（Supabase起動中）');
    const listed = await listGateQueue(registryRoot);
    expect(listed.entries[0]?.status?.stage).toBe(
      'integration（Supabase起動中）',
    );
    held.release();
    expect(await readdir(registryRoot)).toEqual([]);
  });
});

describe('listGateQueue の health', () => {
  it('心拍からちょうど3分の実行は running になる', async () => {
    const held = await enter();
    await held.report('検証中');
    const { entries } = await listGateQueue(registryRoot);
    const updatedAt = entries[0]?.status?.updatedAt;
    if (isNil(updatedAt)) throw new Error('心拍を読めませんでした');
    const now = new Date(Date.parse(updatedAt) + DEFAULT_STALLED_AFTER_MS);

    const listed = await listGateQueue(registryRoot, now);
    expect(listed.entries[0]).toMatchObject({
      health: 'running',
      status: { heartbeatMs: DEFAULT_HEARTBEAT_MS },
    });
  });

  it('古い版の記録は updatedAt から3分を過ぎても running になる', async () => {
    const { ticket } = await enter();
    const status = {
      schemaVersion: 1,
      stage: '検証中',
      startedAt: ARRIVED_AT,
      updatedAt: ARRIVED_AT,
    };
    await writeFile(
      join(registryRoot, `status-${ticket.ticketId}.json`),
      JSON.stringify(status),
    );
    const now = new Date(Date.parse(ARRIVED_AT) + DEFAULT_STALLED_AFTER_MS + 1);

    const listed = await listGateQueue(registryRoot, now);
    expect(listed.entries[0]).toMatchObject({ health: 'running', status });
  });

  it('心拍が古くても待ちの理由があれば blocked になる', async () => {
    const { ticket } = await enter();
    const blocked = {
      reason: 'environment-lock',
      detail: '別の worktree が使用中',
      since: ARRIVED_AT,
    };
    await writeFile(
      join(registryRoot, `status-${ticket.ticketId}.json`),
      JSON.stringify({
        schemaVersion: 1,
        stage: '環境を準備中',
        startedAt: ARRIVED_AT,
        updatedAt: ARRIVED_AT,
        heartbeatMs: DEFAULT_HEARTBEAT_MS,
        blocked,
      }),
    );
    const now = new Date(Date.parse(ARRIVED_AT) + DEFAULT_STALLED_AFTER_MS + 1);

    const listed = await listGateQueue(registryRoot, now);
    expect(listed.entries[0]).toMatchObject({
      health: 'blocked',
      status: { blocked },
    });
  });

  it('持ち主が生きていても心拍が指定時間より古ければ stalled になる', async () => {
    const held = await enter();
    await held.report('検証中');
    const { entries } = await listGateQueue(registryRoot);
    const updatedAt = entries[0]?.status?.updatedAt;
    if (isNil(updatedAt)) throw new Error('心拍を読めませんでした');
    const now = new Date(Date.parse(updatedAt) + TEST_STALLED_AFTER_MS + 1);

    const listed = await listGateQueue(
      registryRoot,
      now,
      TEST_STALLED_AFTER_MS,
    );
    expect(listed.entries[0]).toMatchObject({
      health: 'stalled',
      liveness: 'alive',
      status: { heartbeatMs: DEFAULT_HEARTBEAT_MS },
    });
    expect(listed.entries[0]?.status).not.toHaveProperty('stalledAfterMs');
  });

  it.each([
    true,
    false,
  ])('持ち主がいない札は owner-dead になる（実行中の印あり: %s）', async (isActive) => {
    await mkdir(registryRoot, { recursive: true });
    const ticketId = 'a'.repeat(16);
    await writeFile(
      join(registryRoot, 'seq-0000000001.json'),
      JSON.stringify({
        schemaVersion: 1,
        ticketId,
        seq: 1,
        pid: process.pid,
        worktreeRoot: base,
        command: 'test',
        arrivedAt: ARRIVED_AT,
      }),
    );
    if (isActive) {
      await writeFile(
        join(registryRoot, 'active.json'),
        JSON.stringify({ schemaVersion: 1, ticketId }),
      );
    }

    const listed = await listGateQueue(registryRoot, new Date(ARRIVED_AT));
    expect(listed.entries[0]).toMatchObject({
      health: 'owner-dead',
      isActive,
    });
    expect(await tickets()).toEqual(['seq-0000000001.json']);
    expect(await readdir(registryRoot)).toHaveLength(isActive ? 2 : 1);
  });

  it('持ち主が生きていて順番を持っていない札は waiting になる', async () => {
    vi.stubEnv('CLAUDE_CODE_HOST_SESSION_ID', SESSION_ID);
    await pauseGateQueue(registryRoot);
    const now = new Date(ARRIVED_AT);
    const controller = new AbortController();
    const stopped = new Error('順番待ちを中断');
    const interrupted = expect(enter(controller.signal)).rejects.toBe(stopped);
    try {
      await vi.waitFor(
        async () => {
          const listed = await listGateQueue(registryRoot, now);
          expect(listed.entries[0]).toMatchObject({
            health: 'waiting',
            liveness: 'alive',
            sessionId: SESSION_ID,
          });
        },
        { timeout: PROCEED_WITHIN_MS },
      );
    } finally {
      controller.abort(stopped);
      await interrupted;
    }
  });
});

describe('observeHeartbeat', () => {
  const HEARTBEAT_AT = '2026-12-15T00:00:00.000Z';
  const NEXT_HEARTBEAT_AT = '2026-12-15T00:00:30.000Z';
  const POLL_MS = 15_000;

  it('同じ心拍を見続けた時間を返す', () => {
    const watch = { updatedAt: null, since: 0, lastCheckedAt: null };
    expect(observeHeartbeat(watch, HEARTBEAT_AT, 1_000)).toBe(0);
    expect(observeHeartbeat(watch, HEARTBEAT_AT, 1_000 + POLL_MS)).toBe(
      POLL_MS,
    );
  });

  it('心拍が変わったら見続けた時間を数え直す', () => {
    const watch = { updatedAt: null, since: 0, lastCheckedAt: null };
    observeHeartbeat(watch, HEARTBEAT_AT, 1_000);
    expect(observeHeartbeat(watch, NEXT_HEARTBEAT_AT, 1_000 + POLL_MS)).toBe(0);
  });

  it('確かめる間隔が空いたら（スリープからの復帰）、同じ心拍でも数え直す', () => {
    const watch = { updatedAt: null, since: 0, lastCheckedAt: null };
    observeHeartbeat(watch, HEARTBEAT_AT, 1_000);
    expect(
      observeHeartbeat(watch, HEARTBEAT_AT, 1_000 + SUSPEND_GAP_MS + 1),
    ).toBe(0);
    expect(
      observeHeartbeat(
        watch,
        HEARTBEAT_AT,
        1_000 + SUSPEND_GAP_MS + 1 + POLL_MS,
      ),
    ).toBe(POLL_MS);
  });
});
