// 開発サーバーを起動する。窓口は Next.js（3000 番）で、移した画面は Vite（3001 番）が返す（next.config.ts の rewrites）。
// どちらかが終わったら、残りも止める。
import { spawn } from 'node:child_process';

const servers = [
  ['node_modules/vite/bin/vite.js', '--config', 'src/spa/vite.config.ts'],
  ['node_modules/next/dist/bin/next', 'dev', '--turbopack', '-p', '3000'],
].map((args) => spawn(process.execPath, args, { stdio: 'inherit' }));

const stop = () => {
  for (const { pid, exitCode } of servers) {
    if (exitCode !== null || pid === undefined) continue;
    // Windows の kill は、next dev が起動した子の process を残す
    if (process.platform === 'win32')
      spawn('taskkill', ['/PID', String(pid), '/T', '/F']);
    else process.kill(pid);
  }
};
for (const server of servers)
  server.on('exit', (code) => {
    stop();
    process.exitCode ??= code ?? 0;
  });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, stop);
