# 品質ゲートの順番待ちキュー

## Context

ローカル PC（Windows、Docker は WSL2）で複数の worktree が `pnpm quality:changed` や `pnpm test:integration:local` を流すと、固定ポート（Supabase 27320〜27322、Next 23100、Storybook 6007）と Docker を取り合う。

今の排他は `scripts/e2e/environmentLock.ts` の lock ファイル（OS temp の `scenario-manager-e2e-locks-v1/` に `wx` で作る）だけで、次の2つの問題がある。

1. **待たずに失敗する。** 後から来た実行は `lock-file` エラーで即座に止まる。前の実行が終わるのを人が見張り、流し直すしかない。
2. **段の合間に横取りされる。** 1回の `quality:changed` は integration → storybook → isolated → legacy 4構成と、段ごとに `probeEnvironment` で lock を取って放す（`runVerificationStages.ts`）。shadow 実行では部分実行と全件実行で `runVerification` を2回呼ぶ（`runChangedVerification.ts:192`・`:225`）。どの合間でも別の worktree が lock を取れ、先に始めた実行が途中で失敗する。

lock ファイルを「持つ」だけの仕組みでは順番が決まらないため、プロセス全体で1回だけ並ぶ FIFO のキューを足す。

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| 並ぶ場所 | プロセス内で1回だけ動く `ensureGateQueue()` を、**`probeEnvironment` の lock 取得の直前**と **`runStorybookVerification` の先頭**で呼ぶ。2回目以降は何もしない | 固定ポート・Docker を使う経路はこの2か所に集まる。入口ごとに足すと `e2e:environment:check`・`scheduleCheck`・`fixtureCheck` などを漏らす。storybook だけの差分も並ぶ |
| 手放す時 | **プロセスの終了時**（`process.once('exit')` で自分の札を同期削除）。段や `runVerification` の終わりでは手放さない | shadow 実行の2回の検証の合間でも横取りされない。lint・型・unit の前段（全件で約520秒）は並ばずに並行で進む |
| 並び順 | `queue/seq-<n>.json` を `wx` で作る。n は既存の最大＋1、EEXIST なら n+1 で取り直す | 時刻名は時刻の巻き戻りや同時刻で順番が崩れる。連番は作成の成否だけで順番が決まる |
| 排他 | 先頭の札の持ち主が、決まった名前の「実行中」待受（Windows は名前付きパイプ、Linux は abstract socket）を取れたときだけ進む。`active.json` は表示用の記録 | 連番だけだと、まれな競合で先頭が2つになりうる。ファイルの `wx` だと死んだ持ち主の印を消す処理が消し合いになり、2つが同時に進みうる（差分レビューで判明）。待受は OS が1つしか許さず、持ち主が死ぬと OS が解放するので、消し合いが起きない |
| 生存判定 | 札の持ち主はプロセスの間、名前付きパイプ（Windows は `\\.\pipe\sm-gate-<札ID>`、Linux は abstract socket でファイルを作らない）で待ち受ける。**待っている側は自分のすぐ前の札（先頭なら実行中の待受）のパイプにつないだままにし、接続が切れた瞬間に並びを読み直す。** 持ち主が終了・強制終了すると OS が接続を切るので、死を知るのにポーリングは要らない。初回の接続が ENOENT・ECONNREFUSED のときだけ死んだとみなし、中身を再照合してから札を消す。タイムアウトなど不明な結果は生きているとみなす | プロセスが死ぬと OS がパイプを閉じるので、PID の再利用・スリープ復帰・同期処理で event loop が詰まる場合のどれでも誤判定しない。ハートビートと壁時計を使わない |
| 環境 lock が取れないとき | 先頭は `lock-file` エラーで止まらず、**lock を消さずに15秒ごとに取り直す**。持ち主の runId を表示し、2分たっても取れなければ `docs/testing/e2e-environment.md` の復旧手順も案内する。待ちは Ctrl+C で止める | lock の中身には生死の情報が無く、生きた lock（キューを持たない古いブランチの worktree など）と残留を見分けられない。止まると後ろの全員が連続で失敗する。「自動回収しない」方針はそのまま |
| 待ち状況の表示 | 待っている間、15秒ごとに「順番待ち 2番目／前: `<worktree名>` の `quality:changed`（10:32 開始、12分経過）／待っている間はこの worktree を編集しないでください」を標準エラーへ出す。`pnpm gate:queue` で一覧を見られる | 何を待っているか分かれば、待つか止めるかを判断できる。待っている間の編集は、待ち終わってから INPUT_UNSTABLE で落ちる |
| 中断 | 待っている間の Ctrl+C（SIGINT/SIGTERM）と AbortSignal で札を消して抜ける。終了時は `exit` で消す。Windows でツリーごと殺されて札が残っても、生存判定で次の実行が消す | finally を保証できない経路も、待つ側の判定で回収できる |
| 置き場所 | OS temp の `scenario-manager-gate-queue-v1/`。`environmentLock.ts` の `plainDirectory`（symlink・junction の拒否）を書き出して使い回す | 環境 lock と分け、同じ安全検査を通す |
| 一時停止 | `pnpm gate:queue pause` で `paused.json` を置き、あるあいだは先頭でも新しい実行を始めない（並ぶことはできる）。**実行中のものは止めずに最後まで続ける**。`pnpm gate:queue resume` で消すと、待っている先頭が2秒以内に始まる | 実行中を強制終了すると環境 lock と Docker が残り、自動回収しない方針と噛み合わない。すぐ止めたいときはそのターミナルで Ctrl+C すれば協調中断で後片付けまで進む |
| 状態の表示 | `pnpm gate:queue`（= `status`）で、一時停止の有無、実行中の1件（worktree・コマンド・今の段と環境の進み具合・開始時刻と経過）、待機中の各件（順番・並んだ時刻・待ち時間）、生死を出す。実行中の段は持ち主が `status-<札ID>.json` に書く（temp に置くので INPUT_UNSTABLE にならない） | 何が動いていて、あとどれだけ並んでいるかを一目で見る |
| 子プロセス | 子プロセスから runner を呼ぶ経路は無いため、札を子へ引き継ぐ仕組みは作らない | 今の要件に無い仕組みを足さない |
| ライブラリ | 自作（Node 標準の `fs`・`net` だけ） | `package.json` に lock・キューのライブラリは無い。`proper-lockfile` などは相互排他だけで、待ち順は再試行の運次第になり FIFO を満たさない |

## 前提条件

- 別スレッド「品質ゲートの待ち時間を減らす」が `scripts/e2e` の11ファイルを変更中。本計画の変更は新規ファイルと、`environmentProbe.ts`・`runStorybookVerification.ts`・`environmentLock.ts`（関数の書き出しのみ）の数行に限り、origin/main から分けたブランチで進める。
- キューを持たない古いブランチの worktree は今までどおり即座に失敗する。キュー側はその lock を待つ。

---

## Batch 1: キュー本体

### Step 1-1. `scripts/e2e/gateQueue.ts`

- `ensureGateQueue({ worktreeRoot, command, signal })`: 初回だけ札を作って先頭になるまで待ち、実行中の待受を取る。プロセス内の2回目以降は即座に返る。
- `createGateQueue({ registryRoot, pollMs, noticeMs, ... })`: テスト用に置き場所と間隔を注入できる本体。
- 札: `{ schemaVersion, ticketId, seq, pid, worktreeRoot, command, arrivedAt }`。1回 `wx` で書くだけで、更新しない。
- 待ち: `queue/` を読み、自分より前の札の生存を確かめて死んだ札を消し、自分が先頭なら実行中の待受を取る。先頭でなければすぐ前の持ち主のパイプにつないだまま待ち、接続が切れたら読み直す。読めない・壊れた札は生きているとみなす。
- 取りこぼしの保険として `pollMs`（既定30秒）ごとにも読み直す（パイプを作る前に死んだ持ち主、手で消された札など）。
- 解放時は自分のパイプへの接続をすべて切ってから閉じる（`server.close()` だけでは既存の接続が残り、後ろが気づかない）。
- 解放: 自分の札と表示用の記録だけを ticketId 照合のうえ消し、つながっている接続を切ってから待受を閉じる。

### Step 1-2. `scripts/e2e/gateQueue.test.ts`

- registryRoot はテストごとの一時ディレクトリ、間隔は短く注入する（本物のキューに入らない）。
- 到着順に進む、先頭が抜けると次が進む、前の持ち主の接続が切れると読み直す、死んだ持ち主の札を消す、札が消えて追い越されても実行中の待受がある限り始めない、生きている札は消さない、壊れた札を消さない、待っている間の中断で札が消える、同じプロセスの2回目は並ばない。
- 実プロセスを2つ起動して順番に進むこと、片方を強制終了するともう片方が進むことを確かめる結合テストを1件ずつ。

### Review Checkpoint: Batch 1

- [ ] `pnpm check` 通過
- [ ] `pnpm vitest scripts/e2e/gateQueue.test.ts` 通過
- [ ] レビュー通過後にコミット作成

## Batch 2: 組み込み

### Step 2-1. 並ぶ・lock を待つ

- `environmentProbe.ts`: lock 取得の直前で `ensureGateQueue`。`lock-file` エラーは取り直しを待ち、案内を出す。
- `runStorybookVerification.ts`: 先頭で `ensureGateQueue`。

### Step 2-2. `pnpm gate:queue`

- `status`（既定）: 一時停止の有無と、札を並び順に表示する（worktree 名、コマンド、実行中の段、開始時刻、経過、生死）。
- `pause` / `resume`: 一時停止と再開。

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
| `scripts/e2e/environmentProbe.ts` | 変更（数行） |
| `scripts/e2e/runStorybookVerification.ts` | 変更（数行） |
| `scripts/e2e/environmentLock.ts` | 変更（`plainDirectory` の書き出し） |
| `package.json` | 変更（`gate:queue`） |
| `.claude/rules/testing-patterns.md`、`docs/testing/e2e-environment.md` | 変更 |

## 検証方法

- 自動: `gateQueue.test.ts`（単体＋2プロセスの結合）。
- 手動（PC）:
  - 2つの worktree で `pnpm test:integration:local` をほぼ同時に流し、後の方が「順番待ち 2番目」を表示し、前が終わると自動で始まる。
  - shadow ありの `quality:changed` の合間に、もう一方が割り込まない。
  - storybook の段だけになる差分でも並ぶ。
  - 片方をウィンドウごと閉じると、もう片方が進む（環境 lock が残った場合は案内を出して待つ）。
  - 待っている間に PC をスリープさせ、復帰後に先頭の札が消されない。
  - キューを持たないブランチの worktree が動いている間、キュー側は lock を待つ。
