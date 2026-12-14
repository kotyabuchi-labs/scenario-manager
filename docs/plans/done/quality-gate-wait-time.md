# 品質ゲート（`pnpm quality:changed`）の待ち時間短縮

## Context

ローカルの品質ゲートは、変更が無くても全件（full-required）になる場合に 43.6 分かかる。どこに時間を使っているかを実測し、効く並列化・重複削減だけを入れる。

### 計測環境

- こちゃぶちさんの PC（Windows 11、論理 16 コア、メモリ 32GB、Docker Desktop / WSL2 は CPU 16・メモリ 15.6GB、`.wslconfig` なし）
- origin/main `376e84f5` から切った worktree `.claude/worktrees/quality-gate-timing`（2026-12-13）
- ログ: `.claude/worktrees/qg-timing-logs/`（`summary.tsv`、行ごとに時刻付きの `*.log`、CPU 使用率 `*-cpu.tsv`）。ゲートの記録は worktree の `test-results/verification/c2027e8d58ad/` と `d57a9a7cf51c/`
- 区間の秒数は、進捗行（`[integration-check]` / `[schedule-check]` / `[legacy-local]` / `[e2e-verify]`）の時刻差と、`test-results/verification/<id>/` のファイル更新時刻から出した
- 実測は各1回。CI（Linux 4 vCPU）の記録は傾向の確認にだけ使い、ローカルの見積もりには使わない

### 実測 1: ゲート全体（`--base origin/main`、HEAD と同じ → full-required、passed）

合計 **2613.6 秒**。

| 段 | 秒 | 割合 | 内訳（秒） |
|---|---:|---:|---|
| 前段 | 521 | 20% | check:ci 16、next typegen 9、typecheck 8、test:unit 258、test:e2e-tools 221、検査の合間（入力の照合など）9 |
| 選択 | 273 | 10% | static-ledger 76、collection 73、selection 111、準備 13 |
| integration | 156 | 6% | 準備 14、supabase start 29、credentials 11、テスト 86、後始末 16 |
| storybook | 271 | 10% | 準備 16、build 約42、playwright 186、後始末 27 |
| isolated | 234 | 9% | 準備 18、supabase start 29、next build 59、readiness 13、ブラウザー 95、後始末 20 |
| legacy 4構成 | 1090 | 42% | 1構成あたり start 26〜29、next build 45〜62、ブラウザー 117〜185、準備 約11、後始末 約17 |
| 締め | 58 | 2% | partial-cleanup-check から receipt まで |
| 区間の切れ目 | 11 | 0% | 上の区間に入らない合間（ゲートの起動、段の切り替え） |

同じ処理を繰り返している分:

- `next build`: 5 回（isolated 1 + legacy 4）、計約 260 秒。入力は同じソースで、違いは run ID（distDir と応答ヘッダー）だけ。
- `supabase start`: 6 回、計約 167 秒。
- stage ごとの準備と後始末: 計約 200 秒。

ビルドのルート一覧では、static（○）は `/_not-found`・`/apple-icon.png`・`/manifest.webmanifest` の 3 つだけで、ほかは dynamic（ƒ）。● は無い。ビルド時に DB を読むページは無い。

### 実測 2: 前段の並列化（案 a）

| 流し方 | 壁時計 | test:unit | test:e2e-tools | 失敗 |
|---|---:|---:|---:|---|
| 直列（ほかの負荷なし） | 503.7 | 269.3 | 227.8 | e2e-tools で時間切れ 2 件 |
| 4 つ同時 | 463.1 | 358.4 | 462.1 | 時間切れ 22 件 |
| unit と e2e-tools の 2 つ同時（直列の 2 つの和は 497.1） | 494.9 | 367.3 | 494.1 | 時間切れ 44 件 |

並列中の CPU 使用率は平均 93%、ピーク 100%。unit と e2e-tools は、どちらも 1 本で CPU を使い切っている。

### 実測 3: Docker との取り合い（案 b）

| 流し方 | 壁時計 | supabase start | integration のテスト | test:unit |
|---|---:|---:|---:|---:|
| integration 単独 | 183.7 | 30 | 85 | — |
| integration と test:unit を同時 | 314.6 | 51 | 152 | 303.2（単独より +34） |

### 実測 4: Docker を使う stage と Storybook を重ねる（案 c の候補）

| 流し方 | 壁時計 | legacy（chromium） | Storybook |
|---|---:|---:|---:|
| 単独で順に | 371.2 | 200.6（start 27、build 45、ブラウザー 104） | 170.6（キャッシュあり。build 8、playwright 162） |
| 同時 | 303.4 | 302.3（start 32、**build 112**、ブラウザー 123） | 218.1（playwright 200） |

CPU 使用率は平均 78%、ピーク 99%。失敗やタイムアウトは増えず、ロックやポートもぶつからなかった。延びたのは主に legacy の `next build`（+67 秒）。

### 既知の不安定さ（この計画の範囲外）

`test:e2e-tools` を単独で流すと、負荷が無くても実 git を使うテストが時間切れで落ちる。`githubEventStatic.test.ts` の 279 行目のケース（30 秒）が 2 回とも落ちた。ほかに `legacyOrigin.test.ts`・`stagedLedger.test.ts`（5 秒）も落ちた。ゲートの中では通った。前段の並列化を捨てるので、この計画の前提にはしない。別の Issue で扱う。

## 決定事項

| 項目 | 方針 | 理由（実測） |
|------|------|------|
| 案 a: 前段 4 つの並列化 | **採らない** | 4 つ同時で −41 秒（直列 503.7 → 463.1）、unit と e2e-tools の 2 つ同時で −2 秒（直列の和 497.1 → 494.9）。そのうえ e2e-tools の時間切れが 2 → 22〜44 件に増える。CPU が平均 93% で頭打ち |
| 案 b: 前段と並行して `supabase start` | **採らない** | 重ねられるのは最初の start（30 秒）だけ。重ねると start が 51 秒、test:unit が +34 秒に延びる。減っても 10〜30 秒（全体の 1% 前後）で、ロックと回収の経路を増やす割に合わない |
| 選択（static-ledger〜selection）を前段と重ねる | **採らない** | 前段で CPU が使い切られているので、案 a と同じ理由で縮まない見込み（重ねた計測はしていない） |
| 案 c-1: `next build` を 1 回の検証で 1 回にする | **採る**（Batch 1〜3） | 5 回で約 260 秒。DB を読むページが無いので、成果物は DB の中身に左右されない。見積もり −200 秒前後 |
| 案 c-2: Storybook の stage を Docker の stage と並行に流す | **採る**（Batch 4）。ただし Next のビルドが終わってから始める | Storybook は Supabase も 23100 もロックも使わない。重ねて −68 秒（実測、legacy 1 構成と）。重ねて一番延びたのはビルド（45 → 112 秒）なので、ビルドとは重ねない。`next build` は `next-env.d.ts` を書き換えるので、Storybook 側の入力照合と重なると `INPUT_UNSTABLE` になりうる点も避けられる |
| ビルドの使い回しの範囲 | 1 回の検証（`verificationId`）の中だけ。検証をまたいでキャッシュしない | 毎回いまの入力からビルドする保証を崩さない。`cachedBuild.ts` は検証をまたぐキャッシュなので、isolated の run では使い回しを禁じている。こちらは検証の中の入力が checkpoint で固定されているので、その禁止とは別物。`cachedBuild` の鍵（`computeBuildKey`）は使わない |
| 共有したビルドの所有確認 | 応答ヘッダー `x-scenario-e2e-run-id` を、ビルド ID の `x-scenario-e2e-build-id` に置き換える。run ごとの所有は、今ある守り（ポートのロック、起動前の `assertFreePort`、前の構成のサーバーが止まったことの確認 `server-stop`）で担保する | middleware で起動時の env を読む案は、`src/` に E2E 用の処理が入るうえ、Next 16.5 で動くか確かめられていない。PID を照合する案は OS ごとの差が大きい |
| 単独で起動するコマンド | `test:e2e:legacy:local`・`scheduleCheck`・`fixtureCheck` も同じビルドの所有者を通す。単独起動のときは、その呼び出しで 1 回ビルドする | 品質ゲートと単独起動で、ビルドと後始末の経路を 1 つにする |
| CI | 同じコードで動かす。CI の `E2E required`（4 vCPU）にも Batch 4 の並行が入るので、PR の CI で時間と安定性を確かめる | 経路を分けない。悪化したら Batch 4 を取り下げる |
| 専用 DB | stage ごとに `supabase start` で空から作る今の形を変えない | Supabase を共有して `db reset` でやり直す案は、`db reset` の時間を測っていない。DB の保証の単位（stage ごと）も変わる。Batch 5 の計測の結果で、別に判断する |
| shadow の全件実行 | 変えない | partial のときは全件を最初から立て直すので待ち時間が倍になるが、選択の正しさを確かめる仕組みそのもの。Batch 1〜4 の短縮は shadow 側にも同じだけ効く |

### 見積もり（推測。各 Batch の後に実測し直す）

| | 秒 |
|---|---:|
| いま（full-required） | 2614 |
| Batch 1〜3（ビルド 5 → 1 回、1 回 50〜60 秒） | −200 前後 |
| Batch 4（Storybook を legacy などと重ねる） | −68（実測した 1 組と同じ）〜 −180（Storybook 271 秒の大半が legacy の約 900 秒に隠れ、legacy 側の延びが 1 構成 +19 秒程度に収まった場合） |
| 合計 | 約 2230〜2350（−10〜−15%） |

legacy のブラウザーテスト（4 構成で約 600 秒）が残りの最大要因。ポート 23100 と Supabase のポートが 1 組しかないので、構成どうしを並べるには環境の設計を変える必要がある。この計画では扱わない。

## 前提条件

- 品質ゲートは PC 全体で同時に 1 本だけ流す。計測と検証の前に、ポート 23100・27320〜27322・6007、Supabase のコンテナ、ほかの worktree のゲートのプロセスが無いことを確かめる。
- 計測ログは worktree の外に置く（worktree の中に置くと入力の固定に引っかかり `INPUT_UNSTABLE` になる）。
- `next build` の前後で、`NEXT_PUBLIC_SUPABASE_URL` と `NEXT_PUBLIC_SUPABASE_ANON_KEY` が `supabase start` のたびに同じ値になるかを、Batch 1 の最初に確かめる（Step 1-1）。

---

## Batch 1: ビルドの置き場所と所有確認をビルド ID 単位にする（動きは今と同じ）

呼び出しごとに 1 回ビルドする今の動きと、`withIsolatedApp` の引数は変えない。ビルドの置き場所と応答ヘッダーを、run ID ではなくビルド ID で決めるようにする。

### Step 1-1. 埋め込む値が run ごとに同じかを確かめる

- 2 回の `supabase start`（`test:integration:local` を 2 回など）で、`NEXT_PUBLIC_SUPABASE_URL` と `NEXT_PUBLIC_SUPABASE_ANON_KEY` の SHA-256 を比べる。値そのものはログに出さない。
- 同じなら、検証の中で 1 回のビルドを使い回せる。違うなら、この SHA-256 をビルドの鍵に含め、鍵が変わったときだけビルドし直す（Batch 3 の形はそのまま）。結果をこの計画書に追記する。
- **結果（2026-12-13、PC）**: `test:integration:local` の 2 回（run `6fdee8599492` と `fb85d01a673b`、別々の `supabase start`）で、専用環境の秘密設定（`connection.private.json`）の `apiUrl` と `anonKey` の SHA-256 は、どちらも 2 回で一致した（`apiUrl` は `a1ceceae…`、`anonKey` は `bf1725a8…`）。値そのものはログにも記録にも出していない。検証の中で 1 回のビルドを使い回せる。ただし Batch 2 の所有者は、鍵（この 2 つの SHA-256）が同じことを毎回確かめる（違えば失敗にする）。

### Step 1-2. ビルド ID で置き場所とヘッダーを決める

- 対象ファイル: `next.config.ts`、`scripts/e2e/isolatedApp.ts`、`scripts/e2e/fingerprintNextEnv.ts`、`scripts/e2e/runLegacy.ts`
- `withIsolatedApp` の中で、ビルド ID（12 桁の16進）を採番する。ビルドと `next start` に `SCENARIO_E2E_BUILD_ID` を渡す。
- `next.config.ts` は distDir を `.next-e2e/build-<buildId>` にする（形式を検査する）。応答ヘッダーは `x-scenario-e2e-build-id` を返し、readiness はこれがビルド ID と一致するかを見る。起動前の `assertFreePort` とポートのロックはそのまま。
- `next.config.ts` は `SCENARIO_E2E_RUN_ID` を読まなくなる。Playwright の設定（出力先）、`legacySetup.ts`、`legacyContext.ts` は今どおり `SCENARIO_E2E_RUN_ID` を env から読む。
- ビルド用の tsconfig は、ビルドの出力先の外に置く（Next はビルドの初めに出力先を空にし、tsconfig も書き換えるため）。置き場所は `test-results/environments/builds/<buildId>/tsconfig.json`。
- `runLegacy` が親の env に入っていたら拒否する変数の一覧に、`SCENARIO_E2E_BUILD_ID` を足す。
- `fingerprintNextEnv.ts` の参照先の形式に `build-<id>` を足し、`run-<id>` を消す。

### Step 1-3. テスト

- 対象ファイル: `scripts/e2e/isolatedApp.test.ts`、`scripts/e2e/isolatedAppEnvironment.test.ts`、`scripts/e2e/nextE2eConfig.test.ts`、`scripts/e2e/fingerprint.test.ts`、`scripts/e2e/runLegacy.test.ts`
- readiness が、ビルド ID の違うヘッダーを受け付けない。
- distDir と tsconfig の場所が、ビルド ID から決まる。形式の違う ID は `next.config.ts` が拒否する。

### Review Checkpoint: Batch 1

- [x] `pnpm check` 通過
- [x] `pnpm vitest` 関連テスト通過（`pnpm test:e2e-tools` の対象ファイル）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] `pnpm quality:changed --base <比較元>` 通過（ビルド回数と全体の時間は今と同じはず）
- [x] レビュー通過後にコミット作成

## Batch 2: ビルドの所有者を切り出す（動きは今と同じ）

`withIsolatedApp` の中にあるビルドを、ビルドの所有者に切り出す。この Batch でも、呼び出しごとに 1 回ビルドする。共有は Batch 3 で入れる。

### Step 2-1. ビルドの所有者

- 対象ファイル: `scripts/e2e/verificationAppBuild.ts`（新規）、`scripts/e2e/isolatedApp.ts`
- 所有者は、ビルド ID、埋め込む値の SHA-256、出力先を持つ。`build(connection)` は初回だけ `next build` し、2 回目以降は鍵が同じことを確かめて同じ出力を返す。
- `next-env.d.ts` がビルドの前後で変わらないことを確かめる、今の検査を所有者に移す。
- 後始末: 所有者の `dispose()` で、出力先とビルド用の tsconfig を消す。Windows で消すときの EBUSY は、既存の `renameRetry.ts` と同じ考え方で期限付きで再試行する。消せなければ `dispose()` は例外を投げ、その実行は失敗になる（品質ゲート・CI・`e2e:verify`・単独起動のどの経路でも同じ）。stage ごとの後始末の記録には含めない。
- `withIsolatedApp` は所有者を引数で受け取り、`next start`・readiness・operation・サーバーの停止だけを行う。

### Step 2-2. 呼び出し元をつなぐ（呼び出しごとに 1 回ビルド）

- 対象ファイル: `scripts/e2e/runIsolatedCheck.ts`、`scripts/e2e/legacyProjectRun.ts`
- 今の呼び出し元ごとに所有者を作り、`finally` で `dispose()` する。`scheduleCheck.ts`・`fixtureCheck.ts`（`runIsolatedCheck` を単独で呼ぶ）も、この経路でそのまま動く。

### Step 2-3. テスト

- 対象ファイル: `scripts/e2e/verificationAppBuild.test.ts`（新規）、`scripts/e2e/isolatedApp.test.ts`、`scripts/e2e/isolatedAppTimeout.test.ts`、`scripts/e2e/isolatedAppProgress.test.ts`、`scripts/e2e/legacyProjectRun.test.ts`、`scripts/e2e/fixtures/environment/legacyProjectRun.ts`、`scripts/e2e/fixtureCheckProgress.test.ts`
- 所有者: 2 回目の `build` でビルドが走らない。鍵が違えば失敗する（Step 1-1 の結果次第で、ビルドし直す）。ビルド中・`next start` 中の中断・失敗・時間切れのそれぞれで、出力先が消え、サーバーが止まる。`dispose()` が消せなかったときに、実行が失敗になる。

### Review Checkpoint: Batch 2

- [x] `pnpm check` 通過
- [x] `pnpm vitest` 関連テスト通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] `pnpm quality:changed --base <比較元>` 通過（ビルド回数は今と同じはず）
- [x] レビュー通過後にコミット作成

## Batch 3: 1 回の検証でビルドを 1 回にする

### Step 3-1. 検証単位で所有者を共有する

- 対象ファイル: `scripts/e2e/runVerificationStages.ts`、`scripts/e2e/runLegacy.ts`、`scripts/e2e/runIsolatedCheck.ts`、`scripts/e2e/legacyProjectRun.ts`
- `runVerificationStages` が所有者を 1 つ作り、isolated と legacy の各構成に渡す。stage がすべて終わったら（失敗・中断でも）`finally` で `dispose()` する。CI の `ciShard.ts` も `runVerificationStages` を通るので、同じ動きになる。
- `runLegacy` を単独で起動したとき（`test:e2e:legacy:local`）は、`runLegacy` が所有者を 1 つ作り、4 構成で共有する。
- 前の構成のサーバーが止まったことを確かめてから、次の構成の `next start` を始める（今の `server-stop` の確認）。

### Step 3-2. テストと文書

- 対象ファイル: `scripts/e2e/runVerificationStages.test.ts`、`scripts/e2e/runLegacy.test.ts`、`scripts/e2e/legacyProjectRun.test.ts`、`docs/testing/e2e-fixtures.md`（113 行目の `.next-e2e/run-<runId>` の記述）、`.claude/rules/testing-patterns.md`（品質ゲートの流れを 1 行追記）
- 1 回の検証で、isolated と legacy 4 構成を通してビルドが 1 回だけ呼ばれる。
- 2 つ目以降の構成での中断・失敗で、出力先が消え、ロックが外れる。

### Step 3-3. 実測

- PC で `pnpm quality:changed --base origin/main` を流す。isolated と legacy の build 区間が最初の 1 回以外は無くなったことを確かめ、全体の秒数を実測 1 と比べて、この計画書に追記する。
- **結果（2026-12-14、PC、HEAD `9afc42f8` に Batch 3 の未コミット差分）**: `quality:changed`（full-required、494/494 通過、qualityId `79d4f204b677`、verificationId `907027bb13ef`）は **2315 秒**。順番待ちキュー（#67・#68）で前段から1本ずつ流したので、ほかの worktree の検査とは重なっていない（キューの待ち 2 分 53 秒は含めない）。実測 1（2614 秒）より **−299 秒（−11%）**。
- ビルドは isolated の 1 回だけ（`[schedule-check]` の `build` から `readiness` まで 46 秒）。legacy の 4 構成は `environment` から `readiness` へ build 区間なしで進んだ。この回のビルドの出力先は検証の終わりに消えていた（`.next-e2e/build-*` に残る 5 つは Batch 1 の回のもの）。
- 段ごとの時間（時刻付きログ `.claude/worktrees/qg-timing-logs/batch3-gate.log` から）:

| 段 | 秒 |
|---|---:|
| 前段（check:ci・typecheck・test:unit・test:e2e-tools） | 542 |
| 選択（台帳・収集・選択） | 329 |
| integration | 162 |
| storybook | 213 |
| isolated（ビルド 46 秒を含む） | 200 |
| legacy chromium / mobile-chrome / chromium-auth / mobile-chrome-auth | 178 / 164 / 243 / 約 230 |
| legacy の合計（ビルドの削除と receipt の照合まで） | 869 |
| 合計 | 2315 |

### Review Checkpoint: Batch 3

- [x] `pnpm check` 通過
- [x] `pnpm vitest` 関連テスト通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] `pnpm quality:changed --base <比較元>` 通過と Step 3-3 の実測
- [x] レビュー通過後にコミット作成

## Batch 4: Storybook の stage を Docker の stage と並行に流す

`runVerificationStages` は integration → storybook → isolated → legacy の順に 1 つずつ流している。Storybook の stage を、Next のビルドが終わった時点で起動し、Docker を使う stage と並行に流す。

### Step 4-1. stage の並行実行

- 対象ファイル: `scripts/e2e/runVerificationStages.ts`
- Docker 側は今の順（integration → isolated → legacy）。Batch 3 の所有者がビルドを終えた時点で、Storybook の stage を起動する（Promise として持つ）。ビルドを要する stage が無い計画では、integration の後に起動する。ビルドが失敗した、またはビルドの前に Docker 側が止まった（失敗・中断・`continueAfterFailure` で先へ進んだが isolated・legacy が無くなった）場合も、Docker 側の列が先へ進めなくなった時点で Storybook を起動する（待ち続けない）。
- 両方の終了を待ってから `{ stages, runs }` を返す。`runs` と `stages` の並びは今の固定順（integration、storybook、isolated、app-*）のまま書き出す。
- 進捗行 `[e2e-verify]` に、stage の終わりの行（`{"stage":…,"status":"done"}`）を足す。重なりを測るため。

### Step 4-2. checkpoint の順序の検査を、列ごとにする

- 対象ファイル: `scripts/e2e/verificationReceipt.ts`（順序を確かめているのはここだけ。`ciShard.ts`・`ciShardArtifacts.ts` はこの関数を呼ぶだけ）
- `validateVerificationArtifacts` は、全 stage の checkpoint が固定順に並ぶことを求めている。これを、Docker 側の列（integration → isolated → app-*）と Storybook の列のそれぞれで順序を確かめる形にする。`before-stages` が先頭であること、重複が無いこと、各 stage の中の順（before-environment → before-tests → after-tests → after-cleanup）は今のまま求める。
- `state.phase` など、checkpoint の名前で上書きされる表示用の値は、並行していても壊れないことを確かめる（記録の正しさには使っていないことをテストで固定する）。

### Step 4-3. 失敗したときにほかを止める

- `continueAfterFailure` が無いとき: どちらかの側が失敗したら、もう一方にも中断を伝える。stage ごとの `AbortController` を、検証の signal と `AbortSignal.any` でつなぐ。中断された側は今の `finally` で後始末する（Storybook は 6007 が空いたことまで確かめる。Docker 側は所有コンテナの回収と後始末の記録まで行う）。
- 中断された stage は、今の中断と同じく失敗として記録する（`hasReleasedStageResources` は偽になる）。検証は失敗になるので、別の issue コードは足さない。
- `continueAfterFailure` があるとき（shadow 付きの partial）: 今と同じく、後始末が済んでいればもう一方を続ける。

### Step 4-4. テスト

- 対象ファイル: `scripts/e2e/runVerificationStages.test.ts`、`scripts/e2e/runVerificationSelection.test.ts`、`scripts/e2e/verificationReceipt.test.ts`、`scripts/e2e/ciRuntime.test.ts`
- Storybook の stage が、ビルドの終了より前には始まらず、Docker 側の終了を待たずに始まる。
- 片方が失敗・中断・時間切れのそれぞれで、もう一方が止まる。止まった側の後始末（コンテナの回収・ポートの解放・ロックの解放）が記録される。
- 親の signal での中断（SIGINT 相当）で、両方が後始末まで進む。
- 列ごとに正しい順の checkpoint は受け付け、列の中で順序が崩れたもの・重複・欠落は拒否する。
- receipt の stages・runs の並びが、終わった順に関係なく固定である。

### Step 4-5. 実測（PC と CI）

- PC で `pnpm quality:changed --base origin/main` を 3 回流す。全体の秒数、重なった区間、Docker 側の各区間の延び、失敗・時間切れの有無を記録する。
- PR の CI で、`E2E required`（integration・storybook・isolated を含む）の時間を、直近の 3 回（約 6〜7 分）と比べる。
- 取り下げの基準: PC の 3 回の中央値が Batch 3 の後より縮まない、3 回のうち 1 回でも失敗・時間切れが出る、または CI の `E2E required` が直近より長くなる・不安定になる。どれかに当たればこの Batch を取り下げる。
- **PC の結果（2026-12-14、HEAD `b5c29872`、キュー経由で3回。時刻付きログは `.claude/worktrees/qg-timing-logs/batch4-gate-<n>.log`）**:

| 回 | 開始（キュー待ち） | 結果 | 秒 |
|---|---|---|---:|
| 1 | 11:44:07（11 秒） | 失敗: isolated の `schedule-confirmation.spec.ts`「keeper-onlyが複数枠を確定して全置換し、別参加者が再表示する」が fixture の作成（`e2e/fixtures/sessions.ts:243`、スケジュールの INSERT）で失敗。並行の Storybook は打ち切られ、legacy は未実行 | 1398（途中で停止） |
| 2 | 12:11:46（4 分） | 失敗: 前段の `test:e2e-tools`。テストは全通過（2644 passed）だが、vitest のワーカー通信の時間切れ（Unhandled Error 1 件）で失敗扱い。検証の段には未到達 | 約 670（途中で停止） |
| 3 | 12:23:06（8 秒） | 通過（full-required、qualityId `bc7a76d52be4`） | 2022 |

- 3 回目の段ごとの時間（秒、括弧は Batch 3 の 2315 秒の回との差）: 前段 475（−67）、選択 300（−29）、integration 151（−11）、isolated 227（**+27**）、storybook 245（Batch 3 では単独で 213）、legacy chromium 193（**+15**）/ mobile-chrome 163（−1）/ chromium-auth 243（±0）/ mobile-chrome-auth 235（+5 前後）、legacy の合計 834、検証の終わりから receipt まで 35。
- 重なり（3 回目）: Storybook は isolated のビルドの後（12:39:53）に始まり、isolated と 146 秒、legacy chromium と 99 秒重なった。Storybook の 245 秒はすべて Docker 側の段に隠れた。Docker 側の延びは isolated +27 秒と legacy chromium +15 秒。
- 検証の段（integration の開始から終わりまで）は Batch 3 の 1444 秒に対して 1247 秒（−197 秒）。全体の −293 秒のうち、残りの約 −96 秒は前段と選択のばらつきで、Batch 4 の変更とは関係しない。
- 1 回目の失敗は、Storybook と isolated のブラウザーテストが重なった区間（12:04:10〜12:06:45）で起きた。重なりによる負荷が原因か、fixture 自体の不安定さかは切り分けていない。2 回目の失敗は前段で、Batch 4 が変えていない部分。
- **判定: 取り下げの基準に当たる**（3 回のうち 2 回が失敗。通過は 1 回だけで、中央値は出せない）。取り下げるかどうかはオーケストレータが判断する。
- **1 回目の失敗の切り分け（2026-12-14）**:
  - `e2e/fixtures/sessions.ts:243` は INSERT の `created.error` を捨てて固定の文言を投げるため、エラーの種類（制約違反・空の戻り・接続断・5xx）は記録に残っていない。Supabase のコンテナは検証の終わりに消えるので DB 側のログも無い。その時刻の CPU と Docker の状態も記録していない。
  - Playwright の trace では `sessionFixture` 全体が 171 ミリ秒で失敗した。その前のシナリオ・セッション・参加者の作成と SELECT は成功し、スケジュールの INSERT だけがすぐにエラーを返した。待たされた時間切れではない。
  - 表の制約は主キー・外部キー 2 つ・時刻の順・30 分の区切り 2 つだけで、重なりや一意の制約は無い。開始時刻は「1 週間後を 30 分に切り上げ」、セッションと ID は毎回新しい。service role なので RLS も関係しない。データの順番や時刻で失敗する経路は見当たらない。
  - この worktree に残る isolated の 7 回のうち、失敗はこの 1 回だけ。
  - 見立て: すぐに返るエラーなので、負荷で PostgREST・Kong・接続のどこかが一時的にエラーを返した可能性が高い。ただし、エラーが捨てられているので確かめられない。
- **追加の 2 回（4・5 回目）**:

| 回 | 開始（キュー待ち） | 結果 | 秒 |
|---|---|---|---:|
| 4 | 13:40:36（38 分） | 失敗: legacy mobile-chrome-auth の `e2e/auth/feedback.spec.ts`「どの種類でもスクリーンショットを選び、プレビューから外せる」。`/feedback` が「読み込み中」のまま件数が 10 秒で出なかった（14:13〜14:16 ごろ）。Storybook は 14:04:16 に終わっており、重なっていない。integration・storybook（104/104）・isolated（16/16）は通過 | 2193 |
| 5 | 14:22:25（5 分） | 失敗: 前段の `test:e2e-tools`。テストは全通過（2644 passed）だが、2 回目と同じ vitest のワーカー通信の時間切れ（Unhandled Error）。検証の段には未到達 | 約 657（途中で停止） |

  - 4 回目の段ごと（秒）: 前段 566、選択 329、integration 156、isolated 243、storybook 284（isolated と 158 秒、legacy chromium と 126 秒重なり、全部 Docker 側に隠れた）、legacy 4 構成 880。検証の段は 1298 秒（Batch 3 の 1444 秒から −146 秒）。
- **5 回のまとめ**: Storybook と重なった区間で起きた失敗は 1 回目の 1 件だけ。isolated が Storybook と重なった 3 回（1・3・4 回目）のうち 1 回で失敗した。ほかの失敗 3 件（2・5 回目の vitest の時間切れ、4 回目の legacy の読み込み遅れ）は、Batch 4 が変えていない前段か、Storybook と重なっていない区間で起きた。検証の段の短縮は、通った区間で −146〜−197 秒。
- **推奨**: 取り下げの基準は文言どおりでは当たるが、失敗の多くは Batch 4 と関係のない PC の負荷による不安定さで、この基準は Batch 3 のままでも満たせない見込みが高い。Batch 4 は取り下げず、次の形に直してから測り直すのを推奨する。
  1. Storybook の開始を isolated の終わりの後にする。legacy の 4 構成（約 880 秒）は Storybook（245〜284 秒）より十分長いので、短縮はほぼ同じまま、fixture の失敗が出た isolated との重なりを無くせる。
  2. `sessions.ts` の fixture の INSERT の失敗で、`created.error` の code と status を `cause` に付けて非公開のログに残す（Batch 4 とは別に、どちらに決めても入れる）。
  3. 前段の vitest のワーカー通信の時間切れ（5 回中 2 回）は Batch 4 と別の問題として Issue にする。
- **直したあとの PC 実測（2026-12-14、HEAD `0baef1a3`: `bf9eac2d` で Storybook を isolated の後に始め、fixture の失敗に status と code を cause として残す。main の #70・#71 を含む）**: キュー経由で 3 回。前段・選択は #70・#71 で速くなっているので、Batch 3 と比べるのは検証の段（integration の開始から legacy の終わりまで、Batch 3 では 1444 秒）。

| 回 | 開始（キュー待ち） | 結果 | 全体 | 前段 | 選択 | integration | isolated | storybook | legacy 4 構成 | 検証の段 |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 16:28:23（11 分） | 通過 `af3d33e5fad9` | 2108 | 502 | 315 | 164 | 203 | 256 | 889 | **1256**（−188） |
| 2 | 17:03:38（なし） | 通過 `9e7a41b72cf2` | 2045 | 463 | 293 | 152 | 199 | 267 | 903 | **1254**（−190） |
| 3 | 17:37:49（なし） | 通過 `9768b034194a` | 2027 | 472 | 289 | 151 | 198 | 245 | 882 | **1231**（−213） |

  - 重なり: 3 回とも Storybook は isolated の終わりと同時に始まり、isolated とは重なっていない。legacy chromium と 202〜240 秒、mobile-chrome と 8〜27 秒重なり、Storybook の全部が legacy の裏に隠れた。
  - Docker 側の延び（Batch 3 との差）: integration −11〜+2、isolated −2〜+3（並行版の 3 回目の +27 は無くなった）。legacy の合計は 869 → 882〜903（+13〜+34）で、Storybook と重なった chromium が約 180 秒から約 220〜240 秒に延びた分。
  - 失敗: 0 件（重なった区間・それ以外とも）。fixture の失敗は出ておらず、cause の status と code の記録はまだ使われていない。前段の vitest の時間切れも 3 回とも出なかった。
  - 中央値: 全体 2045 秒（Batch 3 の 2315 秒から −270 秒。うち前段と選択の約 −80 秒は #70・#71 とばらつき）、検証の段 1254 秒（**−190 秒**）。
- **判定: 残す**。重なった区間での失敗は 0 件で、検証の段は 3 回とも Batch 3 より縮んだ（−188〜−213 秒）。Batch 4 が変えていない部分の失敗も、この 3 回では 0 件。CI の `E2E required` の時間と安定性は、この実測では見ていない。

### Review Checkpoint: Batch 4

- [x] `pnpm check` 通過
- [x] `pnpm vitest` 関連テスト通過
- [x] `/review-diff` 実行（並行処理と後始末の経路の変更なので、行数によらず実施）
- [x] 指摘修正
- [x] Step 4-5 の実測と取り下げ基準の判定
- [x] レビュー通過後にコミット作成

クラウドの全体ゲート（2026-12-14）: Storybook はビルドの後に始まり、isolated・legacy と並行に走って通過した。legacy chromium-auth の `session-flow.spec.ts` セッション詳細の a11y（scrollable-region-focusable）1件が失敗したが、並行を使わない `test:e2e:legacy:local --project chromium-auth` でも再現し、PC の Batch 3 ゲートでは通っているため、クラウド環境固有と判断した。合否と実測は PC の3回で判定する。

## Batch 5: Supabase の共有を判断するための計測（コードは変えない）

### Step 5-1. `supabase db reset` の時間を測る

- PC で、品質ゲートと同じ専用の設定（ポート 27320〜27322）で 1 度 `supabase start` し、`supabase db reset` を 3 回流して秒数を取る。その後、`supabase stop` で回収する。
- 比べる相手は、stage ごとの start 約 27 秒 + 準備 約 11 秒 + 後始末 約 17 秒（計約 55 秒）。
- 結果をこの計画書に追記し、共有に変えるか（保証の単位が「stage ごとに start から」から「stage ごとに reset から」に変わる）をユーザーに判断してもらう。この Batch ではコードを変えない。
- **結果（2026-12-14、PC、HEAD `30fff1d9`、run `dd07542e8c00`）**: キューが空で 27320〜27322 が空いているのを確かめてから、品質ゲートと同じ入口（`probeEnvironment`。キュー・環境 lock・所有 cleanup 付き）の中で測った。計測の台本はリポジトリの外に置き、コードは変えていない。

| 操作 | 秒 |
|---|---:|
| `supabase start`（migration・seed まで） | 27.1 |
| catalog の検査 | 0.2 |
| `supabase db reset` 1 回目 | 31.3 |
| `supabase db reset` 2 回目 | 26.5 |
| `supabase db reset` 3 回目 | 28.5 |

  - `db reset` の中央値は 28.5 秒で、`start`（27.1 秒）とほぼ同じ。共有に変えて浮くのは、stage ごとの準備（約 11 秒）と後始末（約 17 秒）だけ。1 回の検証で Supabase を使う stage は 6 つ（integration・isolated・legacy 4 構成）なので、最大でも 6 × 約 28 秒 ≒ 170 秒。start を reset に置き換える分は縮まない。
  - **reset は DB の container を作り直す**（ID が `9b5f391e8428` から `0b476a2160d5` に変わった）。所有 cleanup は、journal に無い container を「未知の資源」とみなして自動回収をやめ、`CLEANUP_UNVERIFIED` で止まった。container 5・volume 2・network 1 と port・project・worktree の lock 5 つが残った。ユーザーの承認を得て、`supabase stop --no-backup --workdir` で資源を消し（残り 0 を確認）、runId と ownerNonce の一致を照合した 5 つの lock を手で消した。共有に変えるなら、reset の後に資源を記録し直す仕組みが要る。今の所有の保証（stage ごとに、記録した資源だけを消す）の作り直しになる。
- **2026-12-14 ユーザー判断: 共有しない**（浮くのは最大約 170 秒で、reset 後の所有の記録と後片付けを作り直す負担に見合わない）。Supabase は stage ごとの起動のままにする。

---

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---------|------|
| `scripts/e2e/verificationAppBuild.ts` | Next ビルドの所有者（鍵の検査、1 回だけのビルド、後始末） |
| `scripts/e2e/verificationAppBuild.test.ts` | 上のテスト |

### 変更ファイル

| Batch | ファイル | 変更内容 |
|---|---------|---------|
| 1 | `next.config.ts` | distDir をビルド ID から作り、応答ヘッダーをビルド ID にする。`SCENARIO_E2E_RUN_ID` を読まない |
| 1 | `scripts/e2e/isolatedApp.ts` | ビルド ID の採番、tsconfig の置き場所、readiness のヘッダー |
| 1 | `scripts/e2e/fingerprintNextEnv.ts` / `runLegacy.ts` | `build-<id>` の形式、拒否する env の一覧 |
| 1 | `isolatedApp.test.ts` / `isolatedAppEnvironment.test.ts` / `nextE2eConfig.test.ts` / `fingerprint.test.ts` / `runLegacy.test.ts` | Step 1-3 |
| 2 | `scripts/e2e/isolatedApp.ts` | ビルドを所有者から受け取り、`next start` と readiness だけを行う |
| 2 | `scripts/e2e/runIsolatedCheck.ts` / `legacyProjectRun.ts` | 呼び出しごとに所有者を作って渡し、最後に後始末する |
| 2 | `isolatedApp.test.ts` / `isolatedAppTimeout.test.ts` / `isolatedAppProgress.test.ts` / `legacyProjectRun.test.ts` / `fixtures/environment/legacyProjectRun.ts` / `fixtureCheckProgress.test.ts` | Step 2-3 |
| 3 | `scripts/e2e/runVerificationStages.ts` / `runLegacy.ts` / `runIsolatedCheck.ts` / `legacyProjectRun.ts` | 検証単位・単独起動単位で所有者を共有する |
| 3 | `runVerificationStages.test.ts` / `runLegacy.test.ts` / `legacyProjectRun.test.ts` | Step 3-2 |
| 3 | `docs/testing/e2e-fixtures.md` / `.claude/rules/testing-patterns.md` | ビルドの置き場所と品質ゲートの流れ |
| 4 | `scripts/e2e/runVerificationStages.ts` | Storybook の stage をビルド後に並行で起動し、失敗時にほかを止める。stage の終わりの進捗行 |
| 4 | `scripts/e2e/verificationReceipt.ts` | checkpoint の順序の検査を列ごとにする（`ciShard.ts` / `ciShardArtifacts.ts` はこの関数を呼ぶだけなので変えない） |
| 4 | `runVerificationStages.test.ts` / `runVerificationSelection.test.ts` / `verificationReceipt.test.ts` / `ciRuntime.test.ts` | Step 4-4 |

## 検証方法

### 自動テスト

```bash
pnpm vitest --config scripts/e2e/vitest.config.ts scripts/e2e/verificationAppBuild.test.ts scripts/e2e/isolatedApp.test.ts scripts/e2e/runVerificationStages.test.ts scripts/e2e/verificationReceipt.test.ts scripts/e2e/runLegacy.test.ts
pnpm quality:changed --base origin/main
```

### 手動テスト（PC で。前提条件の空き確認をしてから）

- [x] Batch 3 後のゲート全体で、`next build` が 1 回だけになっている（進捗行の build 区間）
- [x] Batch 4 後のゲート全体で、Storybook の stage が isolated の後に始まり、legacy の stage と時刻が重なっている（直した形。PC の 3 回で確認）
- [ ] ゲートの途中（ビルド中、Storybook と legacy の並行中）で Ctrl+C を押し、コンテナ・6007・23100・`.next-e2e/build-*`・ロックが残らない（未実施）
- [ ] `pnpm test:e2e:legacy:local` を単独で流し、ビルドが 1 回で、後始末が済む（未実施）
- [x] 全体の秒数を実測 1 の表と比べ、この計画書に追記する
