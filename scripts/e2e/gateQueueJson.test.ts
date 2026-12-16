import { describe, expect, it } from 'vitest';

import { toGateQueueJson } from './gateQueueJson';

import { resolve } from 'node:path';

const ARRIVED_AT = '2026-12-15T01:00:00.000Z';
const STARTED_AT = '2026-12-15T01:01:00.000Z';
const UPDATED_AT = '2026-12-15T01:02:00.000Z';
const NOW = new Date('2026-12-15T01:02:30.000Z');
const PAUSED_AT = '2026-12-15T01:01:30.000Z';
const HEARTBEAT_MS = 30_000;
const ACTIVE_SESSION_ID = 'active-session';
const WAITING_SESSION_ID = 'waiting-session';

type QueueEntry = Parameters<typeof toGateQueueJson>[0]['entries'][number];
type Ticket = NonNullable<QueueEntry['ticket']>;

const ticket = (seq: number, worktree: string): Ticket => ({
  schemaVersion: 1,
  ticketId: String(seq).padStart(16, '0'),
  seq,
  pid: seq,
  worktreeRoot: resolve('worktrees', worktree),
  command: 'quality:changed',
  arrivedAt: ARRIVED_AT,
});

describe('toGateQueueJson', () => {
  it('実行中の札と状態を指定した JSON の形にする', () => {
    const active = ticket(1, 'active-worktree');
    const blocked = {
      reason: 'environment-lock',
      detail: '別の worktree が使用中',
      since: STARTED_AT,
    } as const;
    const result = toGateQueueJson(
      {
        pausedAt: null,
        entries: [
          {
            seq: active.seq,
            ticket: active,
            sessionId: ACTIVE_SESSION_ID,
            isActive: true,
            liveness: 'alive',
            health: 'blocked',
            status: {
              schemaVersion: 1,
              stage: '環境を準備中',
              startedAt: STARTED_AT,
              updatedAt: UPDATED_AT,
              heartbeatMs: HEARTBEAT_MS,
              blocked,
              steps: [
                { id: 'check:ci', status: 'running', startedAt: STARTED_AT },
              ],
            },
          },
        ],
      },
      NOW,
    );

    expect(result).toEqual({
      schemaVersion: 1,
      now: NOW.toISOString(),
      pausedAt: null,
      active: {
        worktree: 'active-worktree',
        worktreeRoot: active.worktreeRoot,
        command: active.command,
        pid: active.pid,
        arrivedAt: ARRIVED_AT,
        sessionId: ACTIVE_SESSION_ID,
        stage: '環境を準備中',
        startedAt: STARTED_AT,
        updatedAt: UPDATED_AT,
        heartbeatMs: HEARTBEAT_MS,
        health: 'blocked',
        blocked,
        steps: [{ id: 'check:ci', status: 'running', startedAt: STARTED_AT }],
      },
      waiting: [],
      unreadable: 0,
    });
  });

  it('古い版の状態の記録では heartbeatMs を null にする', () => {
    const result = toGateQueueJson(
      {
        pausedAt: null,
        entries: [
          {
            seq: 1,
            ticket: ticket(1, 'active-worktree'),
            sessionId: null,
            isActive: true,
            liveness: 'alive',
            health: 'running',
            status: {
              schemaVersion: 1,
              stage: '検証中',
              startedAt: STARTED_AT,
              updatedAt: UPDATED_AT,
            },
          },
        ],
      },
      NOW,
    );

    expect(result.active).toMatchObject({
      stage: '検証中',
      updatedAt: UPDATED_AT,
      heartbeatMs: null,
      sessionId: null,
      health: 'running',
      steps: [],
    });
  });

  it('実行中の状態の記録が無ければ対応する項目を null にする', () => {
    const result = toGateQueueJson(
      {
        pausedAt: null,
        entries: [
          {
            seq: 1,
            ticket: ticket(1, 'active-worktree'),
            sessionId: null,
            isActive: true,
            liveness: 'alive',
            health: 'running',
            status: null,
          },
        ],
      },
      NOW,
    );

    expect(result.active).toMatchObject({
      worktree: 'active-worktree',
      stage: null,
      startedAt: null,
      updatedAt: null,
      heartbeatMs: null,
      health: 'running',
      blocked: null,
      steps: [],
    });
  });

  it('実行中が無ければ null を返し、一時停止、複数の待ち、読めない札の数を出す', () => {
    const first = ticket(2, 'first-worktree');
    const second = ticket(4, 'second-worktree');
    const unreadable: QueueEntry = {
      seq: 1,
      ticket: null,
      sessionId: null,
      isActive: false,
      liveness: 'unknown',
      health: 'waiting',
      status: null,
    };
    const result = toGateQueueJson(
      {
        pausedAt: PAUSED_AT,
        entries: [
          unreadable,
          {
            seq: first.seq,
            ticket: first,
            sessionId: WAITING_SESSION_ID,
            isActive: false,
            liveness: 'alive',
            health: 'waiting',
            status: null,
          },
          { ...unreadable, seq: 3 },
          {
            seq: second.seq,
            ticket: second,
            sessionId: null,
            isActive: false,
            liveness: 'dead',
            health: 'owner-dead',
            status: null,
          },
        ],
      },
      NOW,
    );

    expect(result).toEqual({
      schemaVersion: 1,
      now: NOW.toISOString(),
      pausedAt: PAUSED_AT,
      active: null,
      waiting: [
        {
          position: 1,
          worktree: 'first-worktree',
          worktreeRoot: first.worktreeRoot,
          command: first.command,
          pid: first.pid,
          arrivedAt: ARRIVED_AT,
          sessionId: WAITING_SESSION_ID,
          health: 'waiting',
        },
        {
          position: 2,
          worktree: 'second-worktree',
          worktreeRoot: second.worktreeRoot,
          command: second.command,
          pid: second.pid,
          arrivedAt: ARRIVED_AT,
          sessionId: null,
          health: 'owner-dead',
        },
      ],
      unreadable: 2,
    });
  });
});
