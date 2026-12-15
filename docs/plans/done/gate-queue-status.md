# 品質ゲートの順番待ちの状態を外から読めるようにする

## Context

品質ゲート（`pnpm quality:changed`）と、固定ポート・Docker を使う実行は、同じ PC の worktree 間で順番待ちのキューに並ぶ（`scripts/e2e/gateQueue.ts`）。今の状態は `pnpm gate:queue` が人向けの文章で出すだけで、次の2つの問題がある。

1. 外から（デスクトップアプリにした Artifact などから）状態を読む口が無い。文章を切り分けて読むと、文言を直しただけで壊れる。
2. ゲートが止まっていても、ゲートを流したエージェントが気づけない。エージェントはバックグラウンドの実行が終わった通知を待つので、実行が終わらずに止まっていると、ユーザーに聞かれるまで待ち続ける（2時間待って「止まっていました」と答えた例がある）。止まり方は2つある。
   - 順番が来たのに環境 lock が残っていて取れない（2026-12-14 に、別のセッションに消された実行の lock が残り、次の実行が59分待ち続けた）。今は2分後にログへ案内を1行出し、あとは15秒ごとに取り直しを続ける（`environmentProbe.ts` の `acquireWhenFree`）。
   - 実行中の持ち主が固まって進まない。キューの待受（socket）は OS が受け付けるので、`liveness` は `alive` のまま見える。

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| 状態を読む口 | `pnpm gate:queue --json` で、キューの状態を JSON で1回だけ出す。中身は `listGateQueue()` の結果を整えたもの | 文章を読ませると文言の変更で壊れる。元の値（ISO の時刻）を渡し、経過時間は読む側で計算する |
| JSON に含める範囲 | キューの情報だけ（実行中・待ち・一時停止・読めない札の数）。終わったゲートの結果は含めない | `gate:queue` はキューを見るコマンド。ゲートの結果は各 worktree の `test-results/quality/changed.json` にあり、読む側が別に読む |
| 実行中の健全さ | `health` を出す: `running`・`blocked`（環境 lock などで先に進めない。理由と開始時刻つき）・`stalled`（心拍が止まった）・`owner-dead`（持ち主がいない） | 「長く待っている」と「壊れて止まっている」を、読む側とエージェントが区別できるようにする |
| 心拍 | 順番を持っている実行は、状態の記録の `updatedAt` を30秒ごとに書き直し、心拍の間隔 `heartbeatMs` も書く。`heartbeatMs` があって3分更新が無ければ `stalled` | 持ち主の process が固まると心拍も止まる。待受の `alive` だけでは固まったことが分からない。main を取り込んでいない古い版は心拍を書かないので、`heartbeatMs` の無い実行は `stalled` と判定しない |
| 環境 lock の待ち | 待っている間は状態に `blocked`（理由・持ち主・開始時刻）を書く。lock に持ち主の pid を書き、待つ側は持ち主の生死で分ける: 動いていれば待ち続ける（正常に長い実行）、もういなければ5分で、pid の無い古い版の lock なら90分（古い版の全件の検証は45分前後かかる）で、lock は消さずに理由を示して失敗で終わる（`ENVIRONMENT_LOCK_STALLED`） | 失敗で終われば、エージェントにバックグラウンドの終了の通知が届く。キューを持たない古いブランチ（`skillshare` など）の実行は、キューを素通りして lock を正当に長く持つことがあるので、生きている持ち主の lock では失敗にしない。lock を自動で消さない既存の方針は保つ |
| 固まった実行の後ろで待つ側 | 待っている実行は、前の実行が `stalled` のまま10分続いたら、順番を手放して理由を示して失敗で終わる（`GATE_QUEUE_STALLED`）。前の実行は止めない | 待っている側のエージェントにも通知が届く。ほかのセッションの process は止めない（`agent-strategy.md`） |
| セッションの名前 | ゲートは、Claude Code が渡す `CLAUDE_CODE_HOST_SESSION_ID` を、札とは別のファイル（`session-<札のID>.json`）に書く。`--json` に `sessionId` を出し、名前への変換はデスクトップアプリが行う | 人が一目で分かるのはセッションの名前。名前はデスクトップアプリの内部のファイルにしかなく、形が変わってもリポジトリのゲートを壊さないよう、読むのはアプリに閉じ込める。札（`z.strictObject`）に項目を足すと、main を取り込んでいない worktree が札を読めず待たされるので、別のファイルにする |
| エージェントへの案内 | `testing-patterns.md` に、ゲートが長いと感じたら `pnpm gate:queue --json` の `health` を見ること、上の2つの失敗の意味と直し方を書く | 失敗で終わったときに、何を確かめればよいかを迷わせない |
| 見える化 | デスクトップアプリとして入れる Artifact（`desktop` の機能）が、数秒ごとに `pnpm gate:queue --json` を呼んで表示する。リポジトリには入れない | ブラウザの Artifact からは PC の中が見えない。アプリにすれば常に開いておけ、止まったときに通知も出せる |

## 前提条件

- 要件定義書: なし（開発用の道具。Batch ごとに Codex ハーネスで実装する。`codex-harness.md`）
- 台帳と fixture: なし（`scripts/e2e/` の道具だけを変える）
- リモートの DB への適用: なし
- ゲートの区切り: Batch ごと

---

## Batch 1: 状態を JSON で出し、心拍で固まりを見分ける

### Step 1-1. 心拍と健全さ

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/gateQueue.ts`、`scripts/e2e/gateQueue.test.ts`
- 変更内容:
  - 順番を持った実行は、手放すまで30秒ごとに状態の記録（`statusSchema`）の `updatedAt` を書き直す（段が変わらなくても）。手放したら止める。
  - 状態の記録に任意の `blocked: { reason, detail, since }` を足す（Batch 2 で使う。`reason` は `environment-lock` だけ）。
  - `listGateQueue()` の各要素に `health` を足す。順番を持っている要素について、持ち主がいない → `owner-dead`、`blocked` がある → `blocked`、`updatedAt` が3分より古い → `stalled`、それ以外 → `running`。待っている要素は `waiting`（持ち主がいなければ `owner-dead`）。時刻の基準は引数で渡せるようにしてテストする。
  - 心拍の間隔と固まりの判定の時間は、`enterGateQueue` の引数で短くできるようにし、テストでは短くする。

### Step 1-2. `pnpm gate:queue --json`

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/gateQueueCli.ts`、`scripts/e2e/gateQueueJson.ts`（新規。`listGateQueue()` の結果を JSON の形に整える純粋な関数）、`scripts/e2e/gateQueueJson.test.ts`（新規）
- 変更内容:
  - `pnpm gate:queue --json`（`status --json` も同じ）で、次の形を標準出力に1行で書く。札も印も消さない。

    ```json
    {
      "schemaVersion": 1,
      "now": "<ISO>",
      "pausedAt": null,
      "active": {
        "worktree": "<worktreeRoot の basename>",
        "worktreeRoot": "<絶対パス>",
        "command": "quality:changed",
        "pid": 1,
        "arrivedAt": "<ISO>",
        "stage": "<段の文言>",
        "startedAt": "<順番を持った時刻>",
        "updatedAt": "<最後の心拍>",
        "health": "running | blocked | stalled | owner-dead",
        "blocked": null
      },
      "waiting": [
        { "position": 1, "worktree": "...", "worktreeRoot": "...", "command": "...", "pid": 1, "arrivedAt": "<ISO>", "health": "waiting | owner-dead" }
      ],
      "unreadable": 0
    }
    ```

  - 実行中が無ければ `active` は `null`。状態の記録が無い（順番を持った直後）ときは `stage`・`startedAt`・`updatedAt` を `null` にする。
  - `pause`・`resume` に `--json` を付けたときは使い方の誤りとして終了コード1にする。
  - `package.json` のスクリプトは変えない（`pnpm gate:queue --json` は既存のスクリプトに引数が渡る）。

### Review Checkpoint: Batch 1

- [x] `pnpm check` 通過
- [x] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [x] `/review-diff` 実行（ファイル数 > 5 or 変更行数 > 100 の場合）
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 2: 止まったら失敗で終わり、エージェントに知らせる

### Step 2-1. 環境 lock の待ちを状態に書き、持ち主がいなければ失敗する

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/environmentProbe.ts`、`scripts/e2e/environmentProbe.test.ts`、`scripts/e2e/gateQueue.ts`（`blocked` を書く関数を足す）
- 変更内容:
  - lock の記録に持ち主の `pid` を足す（`scripts/e2e/environmentLock.ts`。lock を読む側が項目の追加で壊れないかを、ほかの worktree の版も含めて確かめる）。
  - `acquireWhenFree` が lock を取れなかったら、状態の記録に `blocked: { reason: 'environment-lock', detail: <持ち主>, since }` を書く。取れたら消す。
  - 持ち主の pid が動いていれば待ち続ける。pid の process がもう無ければ5分、pid の無い lock なら90分（どちらも引数で短くできる）で、lock は消さずに `ENVIRONMENT_LOCK_STALLED` の失敗で終わる。メッセージに、持ち主・待った時間・`docs/testing/e2e-environment.md` の確かめ方を書く。

### Step 2-2. 固まった実行の後ろで待つ側が失敗する

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/gateQueue.ts`、`scripts/e2e/gateQueue.test.ts`
- 変更内容:
  - 待っている実行は、順番を持っている実行の心拍が10分（引数で短くできる）古いままなら、自分の札を外して `GATE_QUEUE_STALLED` の失敗で終わる。前の実行の札・process・lock には触らない。メッセージに、前の実行の worktree・pid・最後の心拍・段を書く。
  - 持ち主がいない（`owner-dead`）札の片付けは今の動きのまま。

### Step 2-3. セッションの ID を記録する

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/gateQueue.ts`、`scripts/e2e/gateQueueJson.ts`、それぞれのテスト
- 変更内容:
  - 札を出すときに、環境変数 `CLAUDE_CODE_HOST_SESSION_ID` があれば、札とは別のファイル `session-<札のID>.json`（`{ schemaVersion: 1, sessionId }`）に書く。札を外すときに一緒に消す。持ち主のいない札を片付けるときも消す。
  - `listGateQueue()` と `--json` の各要素に `sessionId`（無ければ `null`）を出す。
  - Batch 1 のレビューの推奨を反映する: 固まりの判定の時間（`stalledAfterMs`）は状態の記録に書かず `listGateQueue` の引数で渡す形に寄せられるかを決める。`DEFAULT_HEARTBEAT_MS`・`DEFAULT_STALLED_AFTER_MS` に JSDoc、`node:timers` を使う理由（`unref` できる Node の Timeout の型）のコメントを足す。

### Step 2-4. エージェントへの案内

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `.claude/rules/testing-patterns.md`、`docs/testing/e2e-environment.md`
- 変更内容:
  - `testing-patterns.md` の表に `pnpm gate:queue --json` を足し、`health` の値の意味と、`ENVIRONMENT_LOCK_STALLED`・`GATE_QUEUE_STALLED` で終わったときに確かめること（ほかのセッションの process を止めない、lock は手順書で確かめてから消す）を書く。
  - `e2e-environment.md` の「順番待ちキュー」に、心拍と2つの失敗を足す。

### Review Checkpoint: Batch 2

- [x] `pnpm check` 通過
- [x] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [x] `/review-diff` 実行（ファイル数 > 5 or 変更行数 > 100 の場合）
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 3: デスクトップアプリの Artifact

### Step 3-1. キューの見える化

- [x] 完了

- 満たす criteria: なし（リポジトリの外）
- 対象: Artifact「ゲート状況ボード」 https://claude.ai/artifact/Lp9TmhTUV4YjVd6B2AJLQU （`desktop` の機能。`full-access` でコマンドを実行し、`notifications` と `menu-bar` を使う）
- 変更内容:
  - 5秒ごとに、本体の作業フォルダーで `pnpm gate:queue --json` を実行して表示する（実行中・段・経過時間・待ちの列・一時停止）。
  - `health` が `blocked`・`stalled`・`owner-dead` になったら目立たせ、通知を出す。
  - メニューバー（タスクトレイ）に「実行中・待ち N件」を出す。
  - 各 worktree の `test-results/quality/changed.json` を読み、最近終わったゲートの結果（成功・失敗の段・時刻）を並べる。

## ファイル一覧

| ファイル | 種別 | Batch |
|---------|------|-------|
| `scripts/e2e/gateQueue.ts` | 変更 | 1, 2 |
| `scripts/e2e/gateQueue.test.ts` | 変更 | 1, 2 |
| `scripts/e2e/gateQueueCli.ts` | 変更 | 1 |
| `scripts/e2e/gateQueueJson.ts` | 新規 | 1 |
| `scripts/e2e/gateQueueJson.test.ts` | 新規 | 1 |
| `scripts/e2e/environmentLock.ts` | 変更 | 2 |
| `scripts/e2e/environmentProbe.ts` | 変更 | 2 |
| `scripts/e2e/environmentProbe.test.ts` | 変更 | 2 |
| `.claude/rules/testing-patterns.md` | 変更 | 2 |
| `docs/testing/e2e-environment.md` | 変更 | 2 |

## 検証方法

- 自動: `pnpm exec vitest run --config scripts/e2e/vitest.config.ts scripts/e2e/gateQueue.test.ts scripts/e2e/gateQueueJson.test.ts scripts/e2e/environmentProbe.test.ts`、`pnpm test:e2e-tools`、品質ゲート
- 手動: 別の worktree のゲートが動いている間に `pnpm gate:queue --json` を流し、`active` の段と心拍が進むことを確かめる
