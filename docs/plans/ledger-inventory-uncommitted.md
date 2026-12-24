# E2E 台帳の目録をコミットしない

## Context

`e2e/ledger/inventory.generated.json`（約17MB。以下「目録」）は、コードから抽出した入口と画面の操作の一覧で、`pnpm e2e:ledger:update` が書き出す生成物。コミットしているため、PR のコンフリクトの主な原因になっている。

- PR #272 の main の取り込み7回を再現すると、目録の衝突は毎回 `source.fingerprint` の1行だけだった。全ファイルの hash から作る値なので、PR と main の両方が `src` を変えれば、変更が重ならなくても衝突する。
- 開いている PR 9本の総当たり36組のうち、30組が目録で衝突し、19組は目録だけが原因だった（2026-12-24）。

検査は毎回ソースから目録を抽出し直しているので、コミットした版は「抽出結果と同じか」の照合にほぼしか使われていない。コミットをやめ、必要な場所ではその場の抽出結果を使う。

コミットした版を読む場所と、変えたあとの読み先:

| 読む場所 | 今の用途 | 変えたあと |
|---------|---------|-----------|
| `staticGate.ts`（`STALE_ARTIFACT`） | 抽出結果との一致 | 目録の照合をやめる。`legacy-tests.generated.json` の照合は残す |
| `surfaceGate.ts`・`surfaceReceipt.ts` の比較元の読み込み | schema に通すだけで、値は捨てる | 読まない |
| `surfaceReceipt.ts` の HEAD の読み込み | 契約待ちの操作の行が変わったかの判定（planner・各 shard・最終ゲートで通る） | 呼び出し側が抽出した目録を引数で受け取る |
| `surfaceMigrationObservation.ts`・`surfaceReceipt.ts` の観測元の読み込み | 初期移行の、固定した過去のコミットの目録 | 変えない（履歴に残る） |
| `scripts/req-viewer/build.ts` | 入口の場所の表示 | 手元の書き出し先を読む。無い・読めないときは場所なしで作り、警告する |

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| 目録の扱い | コミットをやめ、ファイルを消す | 衝突の元が無くなる。`source` 節だけを外す案では、過去の38件中2件で衝突が残った |
| 手元の書き出し先 | `test-results/ledger/inventory.json`。`pnpm e2e:ledger:update` と `pnpm e2e:inventory` が書く | 入口の ID を調べる手順とビュワーで使う。`test-results/` は版管理と実行入力の指紋の対象外。`e2e/ledger/` に ignore して置くと、版管理外の実行入力とみなされるおそれがある |
| CI の後段への渡し方 | planner の成果物では渡さず、各 job が自分の checkout から抽出する | 後段の照合は、planner の結果を信頼せずに確かめるためのもの。CI は未コミットの差分を拒否し、生成物を含む入力の指紋（`inputsDigest`）を planner の manifest と照合するので、抽出結果は planner が検査した内容と一致する |
| 抽出の回数 | planner は静的検査の結果を使い回す。shard は計画の準備で行っている抽出を先に1回行い、両方に使う。最終ゲートだけ1回増える | shard の時間を増やさない。最終ゲートの増加は30〜50秒が上限と見込む（推測。PR の CI で測る） |
| `inventory` の引数 | 省略できない引数にする | 渡し忘れを型で止める |
| `e2e:inventory --check` | 消す | 照合する相手が無くなる |
| 目録を戻してしまう誤り | `stagedLedger.ts` の除外一覧から目録を外し、コミット時の検査で止める | 一覧に無いファイルは `LEDGER_PATH_UNSUPPORTED` になる。フックを通らない経路で戻ると CI では気づけないが、誰も作り直さないファイルになるだけで合否に影響しないので、新しい検査は足さない |
| `source.fingerprint` | 触らない | コミットしなければ衝突しない。目録を小さくする話は Issue #108 で扱う |
| 変更選択（`impact-rules.json`） | 変えない | 12/12 以降に目録を変えたマージ45件のうち、全件実行の理由が目録だけだったのは1件（#62）。PR の CI が一部だけの実行に変わる例はまれで、キューは今までどおり検査する |
| 移行用の仕組み | 旧い置き場所の読み替えや、merge driver を足さない | `engineering-principles.md` の1 |
| 実装の担当 | メインの Claude が直接実装する | 最優先で main に入れるため、Codex ハーネスの往復を省く。変える箇所は計画の時点で特定できている |

### 検査の強さ

目録の照合をやめても、次は今と同じ検査で止まる。

- 新しい入口・契約不足の追加: `pending-baseline.json` と抽出結果の照合（`MISSING_BASELINE_ITEM`・`NEW_PENDING_ITEM`・`STALE_BASELINE_ITEM`）
- 画面の操作の不足・診断の増減: `surface-pending.json` との一致と、比較元との比較
- 契約待ちの操作の行を変えたこと: `isSiteChanged`

無くなるのは「不足に影響しない目録の変化（行の移動、契約済みの入口の増減など）を、コミットの差分として見る」ことだけ。

## 前提条件

- 要件定義書: なし（開発用の道具）
- 台帳と fixture: 入口・契約・fixture は変えない。移行の記録（`migrations.json`）も要らない
- リモートの DB への適用: なし
- ゲートの区切り: 手元では `pnpm quality:changed` を流さず、PR の CI で確かめる（ユーザーの方針）。各 Batch は下の軽い検査で締める
- ブランチ: 始める時点の `origin/main` から切る
- マージの時期: ほかの PR を待たず、最優先で main に入れる（ユーザーの判断）。目録を変えている開いた PR（2026-12-24 時点で #102・#257・#272・#278・#282・#284・#285・#286・#287）は、入ったあとに1回ずつ「開いている PR の直し方」で直す

---

## Batch 1: CI の後段が、抽出した目録を受け取るようにする

目録のファイルはまだ消さない。この Batch だけでも検査はすべて通る。

### Step 1-1. UI 証跡の照合から、コミットした目録を読む処理を外す

- [ ] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/surfaceReceipt.ts`、`scripts/e2e/ciStaticReport.ts`、`scripts/e2e/surfaceReceipt.test.ts`、`scripts/e2e/ciBootstrap.test.ts`、`scripts/e2e/githubEventStatic.test.ts`
- 変更内容:
  - `assertSurfaceReceipt` に必須の引数 `inventory: Inventory` を足し、`createSurfaceTargetChangeCheck` と `surfaceObservationDigest` に渡す。HEAD と比較元の目録の読み込みを消す。観測元（`origin.observationBaseSha`）の読み込みは残す。
  - 関数の説明コメントを、目録は呼び出し側が固定した checkout から抽出して渡す、という内容に直す。
  - `CiStaticReportOptions` に必須の `inventory` を足し、`options = {}` の既定値を消す。`readCiLedgers` の `options` も必須にする（`ciContext.ts`。Step 1-2 と同じ変更で行う）。
- テスト（先に書いて落ちることを確かめる）:
  - HEAD と比較元に目録が無くても、移行済みの比較元の照合が通る。
  - 契約待ちの操作の行が変わっていれば、渡した目録を元に「行が変わった新しい契約不足」で拒否する（既存のテストを、目録を引数で渡す形に変える）。
  - 「保存inventoryのUI観測を置き換えると…」のテストは、渡す目録の観測が移行記録と違えば拒否する、に変える。

### Step 1-2. planner・shard・最終ゲートから目録を渡す

- [ ] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/ciContext.ts`、`scripts/e2e/prepareChangedVerification.ts`、`scripts/e2e/prepareVerification.ts`、`scripts/e2e/ciPlan.ts`、`scripts/e2e/ciShard.ts`、`scripts/e2e/ciAggregate.ts`、`scripts/e2e/ciPlan.test.ts`、`scripts/e2e/ciRuntime.test.ts`、`scripts/e2e/prepareVerification.test.ts`、`scripts/e2e/prepareChangedVerification.test.ts`、`scripts/e2e/runChangedVerification.test.ts`（Batch 1 は16ファイルで上限を1つ超える。必須の引数で型がつながっていて分けられないため）
- 変更内容:
  - `prepareChangedVerification` の戻り値に、静的検査で抽出した `inventory`（`state.inventory`）を足す。`ciPlan.ts` はそれを `readCiLedgers` に渡す。型の期待を持つ `runChangedVerification.test.ts` も直す。
  - `prepareVerificationDetails` の `shared.collection` を `Partial<StaticCollection>` にする。中身は項目ごとに `??` で補っているので、`shared?.collection.isolated` などの書き方は変えなくてよい。
  - `ciShard.ts` は planner の manifest と入力の照合のあとに `buildInventory(...loadProductAndStorySources(root))` を1回行い、`readCiLedgers` と `prepareVerificationDetails(root, { inputs: initial.inputs, collection: { inventory } })` に渡す。
  - `ciAggregate.ts` は、manifest との入力の照合を `readCiLedgers` の前に移し、そのあとで1回抽出し、`readCiLedgers` に渡す。
  - 共有した入力が変わっていたときは `createCiCheckError('inputs-changed')` を投げ、公開診断の固定名を保つ。
- テスト:
  - `prepareVerificationDetails` に目録だけを渡すと、目録は抽出し直さず、ほかの一覧は列挙する。
  - shard の実行で抽出が1回だけ行われ、その結果が `readCiLedgers` と計画の準備の両方に渡る。
  - 最終ゲートは、自分で抽出した目録を渡す。planner の成果物からは読まない。
- 注意: 抽出は、未コミットの差分を拒否する `captureCiInputs` より後に行う。順番が逆だと、HEAD と違う内容を照合に使える。

### Review Checkpoint: Batch 1

- [ ] `pnpm check`・`pnpm typecheck` 通過
- [ ] 対象のテストが通過: `pnpm exec vitest run --config scripts/e2e/vitest.config.ts --maxWorkers=2 <上のテスト>`
- [ ] `pnpm e2e:ledger:update` のあと `pnpm e2e:ledger:check --base $(git merge-base origin/main HEAD)` 通過
- [ ] `/review-diff` 実行（ファイル数が5を超えるため必須）
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 2: 書き出し先を移し、目録のファイルを消す

### Step 2-1. 静的ゲートから目録の照合を外す

- [ ] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/staticGate.ts`、`scripts/e2e/surfaceGate.ts`、`scripts/e2e/staticGate.test.ts`、`scripts/e2e/surfaceGate.test.ts`
- 変更内容:
  - `checkStaticState` の `STALE_ARTIFACT` の対象を `ARTIFACTS.legacy` だけにする。
  - `checkSurfaceState` から、比較元の目録を schema に通す処理を消す。
  - `ARTIFACTS.inventory` は、過去のコミットの目録を読む `SurfaceV1Artifacts` のために残し、用途をコメントに書く。
- テスト:
  - 登録済みの旧テストの本文だけを変えると、`legacy-tests.generated.json` の `STALE_ARTIFACT` が出る。
  - 「保存物が古いだけの変更…」のテストを、行を移動しただけなら台帳を更新しなくても通る、に変える。比較元が無いときの失敗は残す。
  - 「PR内再baselineと保存inventory更新だけでは新Action不足を通せない」から目録の期待を外し、新しい Action の不足が `NEW_PENDING_ITEM` で止まる確認は残す。
  - 比較元に目録が無くても、`checkSurfaceState` が通る。

### Step 2-2. 手元の書き出し先を移す

- [ ] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/inventory.ts`、`scripts/e2e/ledgerRefresh.ts`、`scripts/req-viewer/build.ts`、`scripts/e2e/inventory.test.ts`、`scripts/e2e/ledgerSurfaceRefresh.test.ts`
- 変更内容:
  - `inventory.ts` の `DEFAULT_OUTPUT` を `INVENTORY_OUTPUT = 'test-results/ledger/inventory.json'` にして export し、`ledgerRefresh.ts` の書き出し先に使う。
  - `--check` と `saveInventory` の `shouldCheck` を消し、使用法の表示と出力の `mode` も合わせる。
  - ビュワーは `INVENTORY_OUTPUT` を読む。無い・schema に合わないときは、入口の場所なしで作り、`pnpm e2e:ledger:update` を流すよう警告する。抽出は2分以上かかることがあり、コミットのたびに走るフックを止めるので、ここでは行わない。
- テスト:
  - `e2e:ledger:update` が新しい場所へ書き、`e2e/ledger/` には目録を書かない。
  - 構文エラーの位置を出力するテストは `--check` を外して残し、比較だけを確かめるテストは消す。

### Step 2-3. 目録を消し、戻せないようにする

- [ ] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `e2e/ledger/inventory.generated.json`（`git rm`）、`scripts/e2e/stagedLedger.ts`、`scripts/e2e/stagedLedger.test.ts`、`scripts/e2e/gitObjects.ts`
- 変更内容:
  - `stagedLedger.ts` の `EXCLUDED_FILES` から `inventory.generated.json` を外す。
  - `gitObjects.ts` の上限の説明コメントを直す。この PR より前のコミットを比較元にすると17MBの目録を読むので、上限の値は変えない。
- テスト: 目録をステージすると `LEDGER_PATH_UNSUPPORTED` で失敗する。ほかの生成物は、今までどおり検査の対象外として通る。

### Review Checkpoint: Batch 2

- [ ] `pnpm check`・`pnpm typecheck` 通過
- [ ] `pnpm test:e2e-tools` 通過（共通の道具を変えるので、この Batch で1回だけ全件を流す）
- [ ] `pnpm e2e:ledger:update` のあと `pnpm e2e:ledger:check --base $(git merge-base origin/main HEAD)` 通過。`git status` に目録が出ない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 3: 手引きを直し、PR で確かめる

### Step 3-1. 手引きを直す

- [ ] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `docs/testing/e2e-ledger-howto.md`、`docs/testing/e2e-surface.md`、`e2e/ledger/README.md`、`docs/plans/ledger-extractor-inference.md`、`docs/plans/auth-onboarding-discord-dm.md`
- 変更内容:
  - howto のファイル一覧・ID の探し方・コマンド例を新しい場所に変え、main を取り込んだあとは `pnpm e2e:ledger:update` で作り直すまで内容が古いことを書く。`STALE_ARTIFACT` の行は `legacy-tests.generated.json` の説明にする。
  - `e2e-surface.md` の保存先と、README の「陳腐化を検出する」「更新するファイル」「`--check`」の3か所を直す。
  - 進行中の計画（`ledger-extractor-inference.md`）は、これから行う手順に目録のコミットが書かれていれば直す。済んだ記録は書き換えない。`auth-onboarding-discord-dm.md` は、未完了の Step の対象ファイルから目録を外す。

### Step 3-2. PR を作り、CI の時間を測る

- [ ] 完了

- 満たす criteria: なし（準備）
- 変更内容:
  - この計画書を消すコミットを入れ、本文に計画の名前と決定事項を書く。
  - PR の本文に、下の「開いている PR の直し方」と、最終ゲート・各 shard の時間の前後の比較を書く。CI の道具の流れが変わるので、`/pr-artifact` で構成図を付ける。

### Review Checkpoint: Batch 3

- [ ] `pnpm check` 通過
- [ ] `git grep -n "inventory.generated"` の残りが、過去のコミットを読むコード・そのテスト・ステージの検査のテスト・済んだ記録だけである
- [ ] `/review-diff` 実行（最終 Batch は必須）
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

---

## ファイル一覧

### 新規ファイル

なし

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `scripts/e2e/surfaceReceipt.ts`・`ciStaticReport.ts`・`ciContext.ts` | 目録を必須の引数で受け取る |
| `scripts/e2e/prepareChangedVerification.ts`・`prepareVerification.ts` | 抽出済みの目録を返す・受け取る |
| `scripts/e2e/ciPlan.ts`・`ciShard.ts`・`ciAggregate.ts` | 目録を渡す |
| `scripts/e2e/staticGate.ts`・`surfaceGate.ts` | 目録の照合と、比較元の読み込みを消す |
| `scripts/e2e/inventory.ts`・`ledgerRefresh.ts` | 書き出し先の変更、`--check` の削除 |
| `scripts/e2e/stagedLedger.ts`・`gitObjects.ts` | 除外一覧・コメント |
| `scripts/req-viewer/build.ts` | 読み先の変更 |
| 上に対応するテスト13ファイル | 各 Step のとおり |
| `docs/testing/e2e-ledger-howto.md`・`e2e-surface.md`、`e2e/ledger/README.md`、`docs/plans/` の進行中の2計画 | 手引き |

### 削除ファイル

| ファイル | 理由 |
|---------|------|
| `e2e/ledger/inventory.generated.json` | コミットをやめる |

## 開いている PR の直し方

目録を変えた PR は、この変更が main に入ったあとに1回だけ「削除と変更」の衝突になる（`git merge-tree` で #272・#278・#284・#285・#286・#287 を再現して確かめた）。

```bash
git merge origin/main
git rm e2e/ledger/inventory.generated.json
# ほかの衝突があれば解いてからコミットする
pnpm e2e:ledger:update
```

main を取り込むと分岐点が変わるので、移行の記録（`migrations.json` の `base` など）がある PR は、今までどおり書き直す（`e2e-ledger-howto.md`）。目録を変えていない PR は何もしなくてよい。

## 検証方法

### 自動テスト

```bash
pnpm check
pnpm typecheck
pnpm test:e2e-tools
pnpm e2e:ledger:check --base $(git merge-base origin/main HEAD)
```

全件の検査は PR の CI とマージキューで確かめる。この PR は `scripts` と `e2e/ledger` を変えるので、PR の CI も全件になる。

### 手動テスト

- [ ] 検査が弱くなっていないこと: 一時的に `src` へ新しい Server Action を足し、台帳を更新せずに `pnpm e2e:ledger:check` を流すと落ちる。確かめたら戻す
- [ ] 余計に止まらないこと: `src` のファイルに空行を足すだけなら、台帳を更新しなくても `pnpm e2e:ledger:check` が通る。確かめたら戻す
- [ ] `test-results/ledger/inventory.json` がある場合と無い場合の両方で `pnpm req-viewer` が通り、入口の場所が表示される
- [ ] PR の CI で、最終ゲートと各 shard の時間を直前の成功した実行と比べる。最終ゲートの増加が1分を超えたら、原因を調べてから入れる
- [ ] マージ後、`src` を変えた PR どうしを `git merge-tree` で組み合わせ、目録の衝突が出ない

## 残る危険

- ビュワーと手元の目録は、`pnpm e2e:ledger:update` を流すまで古いことがある（行番号のずれ、新しい入口の場所が空になるなど）。検査には使わないので、合否には影響しない。
- `legacy-tests.generated.json`・`surface-pending.json`・`pending-baseline.json` はコミットを続ける。衝突は、関係する変更どうしにほぼ限られる。
- 問題が起きたら、この PR を revert し、`pnpm e2e:ledger:update` で目録を作り直してコミットすれば元に戻る。
