// lefthook の pre-push から呼ぶ。CI で落ちるまで気づけない2つを、push の前に確かめる。
// 1. push するブランチに最新の origin/main が入っているか（ブランチ保護で必須）
// 2. CI の E2E plan と同じ台帳の静的検査が通るか（台帳の更新忘れなど）
// 標準入力には git が「<local ref> <local sha> <remote ref> <remote sha>」を1行ずつ渡す。
// lefthook は標準入力を1つのジョブにしか渡さないので、2つを1本にまとめている。
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';

const ZERO_SHA = /^0+$/;
const BRANCH_PREFIX = 'refs/heads/';
const MAIN_REF = 'refs/heads/main';
// 台帳の抽出対象。ここに変更が無いブランチは台帳の検査を飛ばす
const LEDGER_INPUTS = ['src/', 'e2e/', 'scripts/e2e/', 'supabase/'];
const REPORT_PATH = 'test-results/quality/static-gate.json';
const APPROVAL_MISMATCH = 'LEDGER_REBASELINE_APPROVAL_MISMATCH';
const HOWTO = 'docs/testing/e2e-ledger-howto.md';
const HINTS = {
  STALE_ARTIFACT:
    'pnpm e2e:ledger:update で作り直し、差分を確かめてコミットする',
  NEW_PENDING_ITEM: `新しい入口の契約を書く（${HOWTO}）`,
};

const git = (args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const stop = (message) => {
  process.stderr.write(message);
  process.exit(1);
};

// ブランチの削除・タグ・main 自体への push は確かめない
const targets = readFileSync(0, 'utf8')
  .split('\n')
  .map((line) => line.trim().split(/\s+/))
  .filter((fields) => fields.length === 4)
  .map(([, localSha, remoteRef]) => ({ localSha, remoteRef }))
  .filter(
    ({ localSha, remoteRef }) =>
      !ZERO_SHA.test(localSha) &&
      remoteRef.startsWith(BRANCH_PREFIX) &&
      remoteRef !== MAIN_REF,
  );
if (targets.length === 0) process.exit(0);

// --- 1. 最新の origin/main が入っているか ---
try {
  execFileSync('git', ['fetch', '--quiet', 'origin', 'main'], {
    stdio: ['ignore', 'ignore', 'inherit'],
  });
} catch {
  stop(
    'origin/main を取得できなかったため push を止めました。ネットワークを確かめてから push し直してください。\n',
  );
}
const behind = targets.filter(({ localSha }) => {
  const { status } = spawnSync(
    'git',
    ['merge-base', '--is-ancestor', 'origin/main', localSha],
    { stdio: 'ignore' },
  );
  if (status !== 0 && status !== 1)
    stop(`${localSha} と origin/main の関係を確かめられませんでした。\n`);
  return status === 1;
});
if (behind.length > 0) {
  const refs = behind
    .map(({ remoteRef }) => `  - ${remoteRef.slice(BRANCH_PREFIX.length)}`)
    .join('\n');
  stop(
    `最新の origin/main が取り込まれていないため push を止めました。\n${refs}\n` +
      'git merge origin/main で取り込み、テストを流し直してから push してください（rebase・force-push はしない）。\n',
  );
}

// --- 2. 台帳の静的検査 ---
const touchesLedger = targets.some(({ localSha }) =>
  git(['diff', '--name-only', `origin/main...${localSha}`])
    .split('\n')
    .some((path) => LEDGER_INPUTS.some((prefix) => path.startsWith(prefix))),
);
if (!touchesLedger) process.exit(0);

// 検査は作業ツリーを読むので、push するコミットが今の HEAD と違うときは確かめられない
const head = git(['rev-parse', 'HEAD']);
if (targets.some(({ localSha }) => localSha !== head)) {
  process.stderr.write(
    '今の HEAD 以外のコミットを push するため、台帳の検査を飛ばしました（CI で確かめます）。\n',
  );
  process.exit(0);
}

process.stderr.write('台帳の静的検査を流しています（1〜2分）…\n');
rmSync(REPORT_PATH, { force: true });
const result = spawnSync(
  'pnpm',
  ['-s', 'e2e:ledger:check', '--base', 'origin/main'],
  {
    encoding: 'utf8',
    shell: process.platform === 'win32',
    maxBuffer: 64 * 1024 * 1024,
  },
);
if (result.status === 0) process.exit(0);

if (!existsSync(REPORT_PATH))
  stop(
    `台帳の検査を実行できませんでした。\n${(result.stderr ?? '').slice(-2000)}\n`,
  );
const report = JSON.parse(readFileSync(REPORT_PATH, 'utf8'));
const issues = [...(report.issues ?? []), ...(report.coreIssues ?? [])];

// 承認値は GitHub の Variables に人が設定する関門なので、それだけなら警告にとどめる
// 承認の依頼が証跡に無いときは、理由の分かる停止の表示に回す
if (
  report.failure === APPROVAL_MISMATCH &&
  issues.length === 0 &&
  report.approvalRequest
) {
  const { entry, core, surface } = report.approvalRequest;
  process.stderr.write(
    `警告: 台帳の作り直しに承認が要ります（${report.reason}。追加は core ${core.length}件、surface ${surface.length}件）。\n` +
      '管理者が次の entry を repo variable E2E_LEDGER_REBASELINE_APPROVAL の配列に足してください。\n' +
      `${JSON.stringify(entry)}\n` +
      'push は通します。承認後、残りの検査は CI で確かめます。\n',
  );
  process.exit(0);
}

const lines = issues.map(
  ({ code, subject }) =>
    `  - ${code}: ${subject}${HINTS[code] ? `\n    → ${HINTS[code]}` : ''}`,
);
if (report.failure) lines.unshift(`  - ${report.failure}`);
const dirty = git(['status', '--porcelain']) !== '';
stop(
  `台帳の静的検査に失敗したため push を止めました（CI の E2E plan と同じ検査）。\n${lines.join('\n')}\n` +
    `直し方は ${HOWTO} のエラーコードの表を参照。詳細は ${REPORT_PATH}。\n` +
    (dirty
      ? '作業ツリーにコミットしていない変更があります。検査はそれも読むので、原因がそちらにないかも確かめてください。\n'
      : ''),
);
