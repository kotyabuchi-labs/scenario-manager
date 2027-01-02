// lefthook の pre-push から呼ぶ。CI で落ちるまで気づけない台帳の静的検査
// （CI の E2E plan と同じ。台帳の更新忘れなど）を、push の前に確かめる。
// develop の取り込みはマージキューが代わりに検査するので求めない（計画 merge-queue（655031a3））。
// 標準入力には git が「<local ref> <local sha> <remote ref> <remote sha>」を1行ずつ渡す。
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';

const ZERO_SHA = /^0+$/;
const BRANCH_PREFIX = 'refs/heads/';
// main・develop・vite-hono 自体と、main に向けるブランチ（全件テストと Release Gate が確かめる）は対象にしない
const SKIPPED_REF =
  /^refs\/heads\/(?:main$|develop$|vite-hono$|release\/|hotfix\/)/;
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

// ブランチの削除とタグは確かめない
const targets = readFileSync(0, 'utf8')
  .split('\n')
  .map((line) => line.trim().split(/\s+/))
  .filter((fields) => fields.length === 4)
  .map(([, localSha, remoteRef]) => ({ localSha, remoteRef }))
  .filter(
    ({ localSha, remoteRef }) =>
      !ZERO_SHA.test(localSha) &&
      remoteRef.startsWith(BRANCH_PREFIX) &&
      !SKIPPED_REF.test(remoteRef),
  );
if (targets.length === 0) process.exit(0);

// 比較元（PR の分岐点）を決めるため、取り込み先になるブランチの最新を取得する
try {
  execFileSync('git', ['fetch', '--quiet', 'origin', 'develop', 'vite-hono'], {
    stdio: ['ignore', 'ignore', 'inherit'],
  });
} catch {
  stop(
    'origin の develop と vite-hono を取得できなかったため push を止めました。ネットワークを確かめてから push し直してください。\n',
  );
}

/**
 * PR の分岐点。vite-hono（移行の大元のブランチ）から切ったブランチなら vite-hono との、それ以外は develop との分岐点。
 * vite-hono は develop を取り込むので、vite-hono との分岐点が develop との分岐点より古ければ、develop から切ったものとみなす。
 */
const findForkPoint = (sha) => {
  const develop = git(['merge-base', 'origin/develop', sha]);
  const viteHono = git(['merge-base', 'origin/vite-hono', sha]);
  return git(['merge-base', develop, viteHono]) === viteHono
    ? develop
    : viteHono;
};

const touchesLedger = targets.some(({ localSha }) =>
  git(['diff', '--name-only', findForkPoint(localSha), localSha])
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
// CI の PR と同じく、分岐点（merge-base）と比べる
const forkPoint = findForkPoint(head);
const result = spawnSync(
  'pnpm',
  ['-s', 'e2e:ledger:check', '--base', forkPoint],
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
