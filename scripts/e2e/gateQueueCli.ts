import { isNil } from 'ramda';

import { listGateQueue, pauseGateQueue, resumeGateQueue } from './gateQueue';
import { toGateQueueJson } from './gateQueueJson';

import { basename } from 'node:path';

/**
 * `pnpm gate:queue [status] [--json]` で品質ゲートの順番待ちを見る。
 * `pause` で一時停止し、`resume` で再開する。
 * 札は読むだけで消さない。一時停止しても実行中のものは最後まで続ける。
 */
const LIVENESS_LABEL = {
  alive: '動作中',
  dead: '終了済み（次に並ぶ実行が片付けます）',
  unknown: '確認できず',
} as const;

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString('ja-JP', {
    hour: '2-digit',
    minute: '2-digit',
  });
const elapsed = (iso: string) =>
  `${Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60_000))}分`;

const showStatus = async () => {
  const { pausedAt, entries } = await listGateQueue();
  if (!isNil(pausedAt))
    process.stdout.write(
      `一時停止中（${clock(pausedAt)} から）。新しい実行は始まりません。再開: pnpm gate:queue resume\n`,
    );
  if (entries.length === 0) {
    process.stdout.write('キューは空です。\n');
    return;
  }
  let position = 0;
  for (const entry of entries) {
    const { ticket, status } = entry;
    if (isNil(ticket)) {
      process.stdout.write(
        '- 札を読めません（書き込み中の可能性があります）\n',
      );
      continue;
    }
    const who = `${basename(ticket.worktreeRoot)} の ${ticket.command}（pid ${ticket.pid}）`;
    if (entry.isActive) {
      const detail = isNil(status)
        ? `${clock(ticket.arrivedAt)} に並んだ`
        : `${status.stage}、${clock(status.startedAt)} 開始・${elapsed(status.startedAt)}経過`;
      process.stdout.write(
        `実行中: ${who} — ${detail} — ${LIVENESS_LABEL[entry.liveness]}\n`,
      );
      continue;
    }
    position += 1;
    process.stdout.write(
      `待機 ${position}番目: ${who} — ${clock(ticket.arrivedAt)} に並んだ・${elapsed(ticket.arrivedAt)}待ち${isNil(pausedAt) ? '' : '（一時停止中）'} — ${LIVENESS_LABEL[entry.liveness]}\n`,
    );
  }
};

const args = process.argv.slice(2);
const [command = 'status', option] = args;
const hasJsonFlag = args.includes('--json');
if (
  (command === '--json' && args.length === 1) ||
  (command === 'status' && option === '--json' && args.length === 2)
) {
  const now = new Date();
  const snapshot = await listGateQueue(undefined, now);
  process.stdout.write(`${JSON.stringify(toGateQueueJson(snapshot, now))}\n`);
} else if (command === 'status' && !hasJsonFlag) await showStatus();
else if (command === 'pause' && !hasJsonFlag) {
  const result = await pauseGateQueue();
  process.stdout.write(
    result === 'paused'
      ? '一時停止しました。新しい実行は始まりません。実行中のものは最後まで続けます（止めるならそのターミナルで Ctrl+C）。再開: pnpm gate:queue resume\n'
      : 'すでに一時停止中です。\n',
  );
  await showStatus();
} else if (command === 'resume' && !hasJsonFlag) {
  const result = await resumeGateQueue();
  process.stdout.write(
    result === 'resumed'
      ? '再開しました。待っている先頭の実行が数秒以内に始まります。\n'
      : '一時停止していません。\n',
  );
} else {
  process.stderr.write(
    '使い方: pnpm gate:queue [status] [--json] | pnpm gate:queue pause | pnpm gate:queue resume\n',
  );
  process.exitCode = 1;
}
