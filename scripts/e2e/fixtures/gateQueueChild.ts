import { enterGateQueue } from '../gateQueue';

// 別processの持ち主として並び、順番が来たら知らせて親に止められるまで持ち続ける。
const [registryRoot, worktreeRoot] = process.argv.slice(2);
if (!registryRoot || !worktreeRoot)
  throw new Error('registryRootとworktreeRootが必要です。');
await enterGateQueue({
  registryRoot,
  worktreeRoot,
  command: 'child',
  pollMs: 200,
  noticeMs: 200,
});
process.stdout.write('acquired\n');
setInterval(() => {}, 60_000);
