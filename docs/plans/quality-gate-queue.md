# 品質ゲートの順番待ちキュー

## Context

ローカル PC（Windows、Docker は WSL2）で複数の worktree が `pnpm quality:changed` や `pnpm test:integration:local` を流すと、固定ポート（Supabase 27320〜27322、Next 23100、Storybook 6007）と Docker を取り合う。

今の排他は `scripts/e2e/environmentLock.ts` の lock ファイル（OS temp の `scenario-manager-e2e-locks-v1/` に `wx` で作る）だけで、次の2つの問題がある。

1. **待たずに失敗する。** 後から来た実行は `lock-file` エラーで即座に止まる。前の実行が終わるのを人が見張り、流し直すしかない。
2. **段の合間に横取りされる。** 1回の `quality:changed` は integration → storybook → isolated → legacy 4構成と、段ごとに `probeEnvironment` で lock を取って放す（`runVerificationStages.ts`）。段の合間に別の worktree が lock を取ると、先に始めた実行が途中の段で失敗する。

lock ファイルを「持つ」だけの仕組みでは順番が決まらないため、コマンド全体を包む FIFO のキューを足す。

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| キューの単位 | Docker・固定ポートを使うコマンド1回を1件とし、**最初の環境段の直前に並び、コマンド終了まで持ち続ける** | 段の合間の横取りを無くす。lint・型・unit など前段（全件で約520秒）は並ばずに並行で進められる |
| 対象コマンド | `quality:changed`、`test:integration:local`、`test:e2e:legacy:local`、`e2e:verify*`（`run.ts`）。静的検査（`e2e:ledger:check`・pre-push）は対象外 | Docker・ポートを使うものだけを並べる |
| 並び方 | `queue/` に `<到着時刻ms>-<runId>.json` の札を `wx` で作り、名前順で先頭かつ生きている札の持ち主だけが進む | ファイルの原子的作成だけで FIFO になり、常駐プロセスが要らない |
| 生存判定 | 札に PID・ハートビート時刻を書き、持ち主が15秒ごとに更新する。**PID が存在しない、またはハートビートが2分以上止まった札**は死んだとみなし、待っている側が札を消す | PID だけだと Windows の PID 再利用で誤判定する。ハートビートだけだと即死を2分待つ。両方で判定する |
| 札と環境 lock の分担 | 死んだ札は消して次に進めるが、**環境 lock と Docker 資源は今の方針どおり自動回収しない**。先頭になった実行が残留 lock を見つけたら、残した run の ID と復旧手順を表示して止まる | `e2e-environment.md` の「PID や mtime で lock を回収しない」方針を変えない。札は資源ではないので消してよい |
| 待ち状況の表示 | 待っている間、15秒ごとに「順番待ち 2番目／前: `<worktree名>` の `quality:changed`（10:32 開始、12分経過）」を標準エラーへ出す。`pnpm gate:queue` で一覧を見られる | 何を待っているか分かれば、待つか止めるかを判断できる |
| 中断 | Ctrl+C（SIGINT/SIGTERM）と正常終了・例外で札を消す。Windows でプロセスツリーごと殺された場合は札が残るが、上の生存判定で次の実行が消す | finally を保証できない経路も、待つ側の判定で回収できる |
| 入れ子 | 札を持つプロセスは環境変数 `SM_GATE_QUEUE_TICKET` を子へ渡し、子のコマンドは並ばずに進む | `quality:changed` から子プロセスで runner を呼んでも自分自身を待たない |
| 範囲 | 同じ PC・同じユーザーの temp を共有する worktree の間。別ユーザー・クラウド CI は対象外 | 今の環境 lock と同じ範囲 |
| ライブラリ | 自作（Node 標準の `fs` だけ） | `proper-lockfile` などは相互排他だけで、待ち順は再試行の運次第になる。FIFO の要件を満たさない |

## 前提条件

- 別スレッド「品質ゲートの待ち時間を減らす」が `scripts/e2e` の11ファイルを変更中。本計画の変更は新規ファイルと、各コマンドの入口・`runVerificationStages.ts` の段の直前の数行に限り、origin/main から分けたブランチで進める。

---

## Batch 1: キュー本体

### Step 1-1. `scripts/e2e/gateQueue.ts`

- `enterGateQueue({ registryRoot, worktreeRoot, command, signal, onWait })` → 先頭になったら `{ release }` を返す。
- 札: `{ schemaVersion, runId, pid, worktreeRoot, command, arrivedAt, heartbeatAt }`。作成は `wx`、更新は同じディレクトリの一時ファイルから `rename`。
- 待ち: 2秒ごとに `queue/` を読み、死んだ札を消し、自分が先頭か確かめる。
- 解放: 自分の札だけを runId 照合のうえ消す。`release` は何度呼んでも1回だけ動く。

### Step 1-2. `scripts/e2e/gateQueue.test.ts`

- 到着順に進む、先頭が抜けると次が進む、PID が無い札・ハートビートの止まった札を消す、他人の札は消さない、中断で札が消える、入れ子では並ばない。
- 実プロセスを2つ起動して順番に進むことを確かめる結合テストを1件。

### Review Checkpoint: Batch 1

- [ ] `pnpm check` 通過
- [ ] `pnpm vitest scripts/e2e/gateQueue.test.ts` 通過
- [ ] レビュー通過後にコミット作成

## Batch 2: コマンドへの組み込み

### Step 2-1. 入口で並ぶ

- `runVerificationStages.ts`: 最初の環境段（integration）の直前で `enterGateQueue`、関数の finally で `release`。
- `integrationCheck.ts`・`runLegacy.ts` の CLI 入口: 入れ子でなければ同様に並ぶ。
- 残留した環境 lock を見つけたときの案内文（run ID・`docs/testing/e2e-environment.md` の復旧手順）。

### Step 2-2. `pnpm gate:queue`

- 札を並び順に表示する（worktree 名、コマンド、開始時刻、経過、生死）。

### Step 2-3. ドキュメント

- `testing-patterns.md` の「品質ゲートの実行中は流さない」注意書きを、キューで順番待ちになる説明に直す。`docs/testing/e2e-environment.md` にキューの節を足す。

### Review Checkpoint: Batch 2

- [ ] `pnpm check` 通過
- [ ] 関連テスト通過
- [ ] `/review-diff`
- [ ] レビュー通過後にコミット作成

## ファイル一覧

| ファイル | 種別 |
|---------|------|
| `scripts/e2e/gateQueue.ts` | 新規 |
| `scripts/e2e/gateQueue.test.ts` | 新規 |
| `scripts/e2e/gateQueueCli.ts` | 新規（`gate:queue`） |
| `scripts/e2e/runVerificationStages.ts` | 変更（数行） |
| `scripts/e2e/integrationCheck.ts` | 変更（入口） |
| `scripts/e2e/runLegacy.ts` | 変更（入口） |
| `package.json` | 変更（`gate:queue`） |
| `.claude/rules/testing-patterns.md`、`docs/testing/e2e-environment.md` | 変更 |

## 検証方法

- 自動: `gateQueue.test.ts`（単体＋2プロセスの結合）。
- 手動（PC）: 2つの worktree で `pnpm test:integration:local` をほぼ同時に流し、後の方が「順番待ち 2番目」を表示し、前が終わると自動で始まることを確かめる。片方をウィンドウごと閉じ、2分以内にもう片方が進む（環境 lock が残った場合は案内を出して止まる）ことも確かめる。
