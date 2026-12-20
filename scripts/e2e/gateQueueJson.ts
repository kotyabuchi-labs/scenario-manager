import { isNil } from 'ramda';

import { basename } from 'node:path';

import type { listGateQueue } from './gateQueue';

const SCHEMA_VERSION = 1;

type GateQueueSnapshot = Awaited<ReturnType<typeof listGateQueue>>;
type Ticket = NonNullable<GateQueueSnapshot['entries'][number]['ticket']>;

const describeTicket = (ticket: Ticket) => ({
  worktree: basename(ticket.worktreeRoot),
  worktreeRoot: ticket.worktreeRoot,
  command: ticket.command,
  pid: ticket.pid,
  arrivedAt: ticket.arrivedAt,
});

/** キューの一覧を `gate:queue --json` の出力形式に整える。 */
const toGateQueueJson = (snapshot: GateQueueSnapshot, now: Date) => {
  const activeEntry = snapshot.entries.find((entry) => entry.isActive);
  const active =
    isNil(activeEntry) || isNil(activeEntry.ticket)
      ? null
      : {
          ...describeTicket(activeEntry.ticket),
          sessionId: activeEntry.sessionId,
          stage: activeEntry.status?.stage ?? null,
          startedAt: activeEntry.status?.startedAt ?? null,
          updatedAt: activeEntry.status?.updatedAt ?? null,
          heartbeatMs: activeEntry.status?.heartbeatMs ?? null,
          health: activeEntry.health,
          blocked: activeEntry.status?.blocked ?? null,
          steps: activeEntry.status?.steps ?? [],
        };
  const waiting = [];
  let unreadable = 0;
  for (const { ticket, isActive, health, sessionId } of snapshot.entries) {
    if (isNil(ticket)) unreadable += 1;
    else if (!isActive) {
      waiting.push({
        position: waiting.length + 1,
        ...describeTicket(ticket),
        sessionId,
        health,
      });
    }
  }
  return {
    schemaVersion: SCHEMA_VERSION,
    now: now.toISOString(),
    pausedAt: snapshot.pausedAt,
    active,
    waiting,
    unreadable,
  };
};

export { toGateQueueJson };
