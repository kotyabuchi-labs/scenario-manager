// 開発サーバーを起動する。窓口は Next.js（3000 番）で、移した画面は Vite（3001 番）が返す（next.config.ts の rewrites）。
// どちらかが終わったら、残りも止める。
import { spawn } from 'node:child_process';

const servers = [
  ['node_modules/vite/bin/vite.js'],
  ['node_modules/next/dist/bin/next', 'dev', '--turbopack', '-p', '3000'],
].map((args) => spawn(process.execPath, args, { stdio: 'inherit' }));

const stop = () => {
  for (const server of servers) server.kill();
};
for (const server of servers)
  server.on('exit', (code) => {
    stop();
    process.exitCode ??= code ?? 0;
  });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, stop);
