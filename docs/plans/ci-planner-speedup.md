# CI のプランナー短縮と PR の legacy-local 絞り込み

## Context

- CI（`.github/workflows/test.yml`）は planner → E2E required / E2E legacy-local（Blacksmith）→ E2E verification gate の順に流れる。E2E の2ジョブは planner の完了を待つため、planner の長さがそのまま CI 全体の待ち時間に乗る。
- PR #51 の実行で、CI 全体は約21.5分。planner 10分11秒（うち test:unit 5分13秒、test:e2e-tools 2分36秒、typecheck 38秒、check:ci 11秒、static-ledger 54秒、collection・selection 2分25秒）、legacy-local 10分29秒。
- PR でも legacy-local は毎回全件（app 必須18＋extras 312）流れる。PR の固定 smoke に app-smoke が入り、app の登録が1つでも選ばれると全 app 登録と全 extras を流す作りのため。
- ユーザーの方針（2026-12-12）: PR の CI はできるだけ絞り、main への push・schedule・workflow_dispatch では今の粒度（全件）で流す。PR で見落とした失敗が main の全件で初めて見つかることは受け入れる。unit と e2e-tools は PR でも全件のまま。必須チェックは `E2E verification gate` のままで、品質検査が通らないとマージできない保証は弱めない。

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| planner の範囲 | E2E の計画に要るもの（静的台帳・collection・selection・manifest）だけにする | Blacksmith の E2E ジョブを早く始めるため |
| lint・型・unit | `quality` ジョブ（3 runner の matrix）で planner と並行。最終ゲートが成功を要求 | 待ち時間の経路から外す。標準 runner は公開リポジトリで無料 |
| e2e-tools | quality の matrix で全件（planner からは外す） | 検査の一覧を1つの matrix にまとめ、テストで固定の一覧と照合するため。fixtures の timeout の余裕も保つ |
| 実行方法 | `scripts/e2e/qualityCheckCli.ts` から `runQualityChecks` を1検査だけ呼ぶ | 品質ゲート自身の test は CI の変数で動きが変わる。`quality:changed` と同じ固定コマンド・環境で流し、package script の固定も照合する |
| PR の固定 smoke | Storybook の smoke だけにし、app-smoke を外す | app-smoke があると PR でも legacy が毎回全件になる |
| PR の legacy-local | 変更選択が legacy を要するとき（legacyPolicy=legacy-local、または app の case が選ばれたとき）だけ全件。それ以外は空 | legacy は登録と変更の対応が無く、全件か無しかしか安全に選べない |
| 空の legacy-local | planner が出力で知らせ、ジョブを skip（Blacksmith を起動しない）。最終ゲートは manifest と台帳から plan を作り直し、空のときだけ skip を受け入れる | planner の出力やワークフローの書き換えで skip を偽装できないようにする |
| Vitest 設定（isolate 等） | 変えない | unit は待ち時間の経路から外れた。isolate を外すと mock がファイルをまたいで漏れる |

## 前提条件

なし

---

## Batch 1: planner の分割

### Step 1-1. 品質検査の CLI

- 対象ファイル: `scripts/e2e/qualityChecks.ts`、`scripts/e2e/qualityCheckCli.ts`（新規）
- `runQualityChecks` に `checks` を足す（指定した検査だけ流し、全検査の package script は照合する）。CLI は検査名を1つだけ受け付け、log を出力する。

### Step 1-2. planner から品質検査を外す

- 対象ファイル: `scripts/e2e/ciPlan.ts`、`scripts/e2e/ciAggregate.ts`
- 最終ゲートが `CI_QUALITY_RESULT` の成功を要求する。

### Step 1-3. ワークフロー

- 対象ファイル: `.github/workflows/test.yml`、`docs/testing/e2e-quality.md`
- `quality` matrix ジョブ（check:ci・typecheck・test:unit・test:e2e-tools）を足す。

### Review Checkpoint: Batch 1

- [x] `pnpm check` 通過
- [x] 関連テスト通過
- [ ] `pnpm quality:changed --base origin/main` 通過
- [ ] コミット作成

## Batch 2: PR の legacy-local を絞る

### Step 2-1. 分割 manifest

- 対象ファイル: `scripts/e2e/ciPartition.ts`、`scripts/e2e/ciPartitionSchema.ts`
- PR の固定 smoke から app-smoke を外し、`runLegacyLocal` を false にする。legacy-local shard は「全 app ＋全 extras」か「空」のどちらかだけを許す（それ以外は従来どおり失敗）。空の shard では移行目録との照合を飛ばす。

### Step 2-2. planner の出力と shard

- 対象ファイル: `scripts/e2e/ciPlan.ts`、`scripts/e2e/ci.ts`、`scripts/e2e/ciShard.ts`
- planner が legacy-local を流すかを `GITHUB_OUTPUT` に書く。空の shard は実行を拒否する。

### Step 2-3. 最終ゲート

- 対象ファイル: `scripts/e2e/ciAggregate.ts`、`scripts/e2e/ciPartitionAggregate.ts`
- 作り直した plan が空の shard だけ、job の skipped と成果物なしを受け入れる。空でない shard の skipped、空の shard の成果物は失敗にする。

### Step 2-4. ワークフローと文書

- 対象ファイル: `.github/workflows/test.yml`、`docs/testing/e2e-quality.md`
- legacy-local ジョブに planner の出力による `if` を付ける。

### Review Checkpoint: Batch 2

- [x] `pnpm check` 通過
- [x] 関連テスト通過
- [x] `/review-diff`（必須0件。推奨・検討は1件の見送りを除き反映）
- [ ] `pnpm quality:changed --base origin/main` 通過
- [ ] コミット作成

## ファイル一覧

| ファイル | 種別 |
|---|---|
| `.github/workflows/test.yml` | 変更 |
| `scripts/e2e/qualityChecks.ts` | 変更 |
| `scripts/e2e/qualityCheckCli.ts`（＋テスト） | 新規 |
| `scripts/e2e/ciWorkflow.test.ts`（quality の matrix と固定の検査一覧の一致） | 新規 |
| `scripts/e2e/ciPlan.ts`（＋テスト） | 変更 |
| `scripts/e2e/ci.ts`・`ciDiagnostics.ts`（＋テスト）。planner から外した品質段階の診断を削除 | 変更 |
| `scripts/e2e/ciPartition.ts`・`ciPartitionSchema.ts`（＋テスト） | 変更 |
| `scripts/e2e/ciShard.ts`（＋`ciRuntime.test.ts`） | 変更 |
| `scripts/e2e/fixtures/ciPartitionArtifacts.ts`・`fixtures/ciRuntime.ts` | 変更 |
| `scripts/e2e/ciAggregate.ts`・`ciPartitionAggregate.ts`（＋テスト） | 変更 |
| `docs/testing/e2e-quality.md` | 変更 |

## 検証方法

- 自動テスト: 上記の各テスト、`pnpm quality:changed --base origin/main`。
- CI の実測: PR の実行で planner・quality・E2E の各ジョブの所要時間と、legacy-local が skip されることを確かめる。main への push では全件が流れることを、マージ後の実行で確かめる。
