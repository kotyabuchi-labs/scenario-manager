# 旧テスト（legacy）区分の廃止と、共有 seed E2E への改名

## Context

app profile の Playwright（`e2e/**/*.spec.ts`、4構成、`playwright.legacy-local.config.ts`、`scripts/e2e/runLegacy.ts`）は、case に結ばれていない「旧テスト」として、未紐づけの test を守る仕組みの下で動いてきた。PR #314〜#348 で未紐づけの test を退役か case への紐づけで片付け、#224 の PR（import・import-redirect・新着バナーの spec の削除）が入ると次の状態になる。

- `legacy-tests.generated.json` の `tests[]`（tag の無い test）が0件
- `legacy-execution.json` は registered 85行と replacement 255行だけ（local・deferred-live・existing-* は0行）

ユーザーの目標は「旧テストという区分そのものをなくす」こと（2026-12-24）。この計画では、未紐づけの test のためだけにある仕組みを消し、残る実行系（共有 seed で app profile を流す runner）を「共有 seed E2E / shared-seed」（2026-12-16 の案）に改名する。profile の id `app` は旧の意味を持たないので残す。

develop 向けの PR は直接関係するテストだけを流す（`legacyPolicy=omit`）ので、PR の CI の時間はこの計画では変わらない。目的は区分と記録の整理。

### 比較元（base コミット）と照合されている保存物

1回の PR で形を変えると、比較元を strict に parse して止まるものがある。

| 保存物 | 比較元の読み手 |
|---|---|
| `legacy-tests.generated.json` | `ciBootstrap.readCiSmokeReference`（固定 smoke の key の照合）、staticGate の `checkLegacy` |
| `migrations.json` | `migrationsSchema`（strictObject）、`REMOVED_MIGRATION_HISTORY` の完全一致（staticGate.ts） |
| `impact-rules.json` | `loadImpactRules`（`legacyPaths` は省略できる欄） |
| `legacy-execution.json` | staticGate の `checkBaseline` |

CI の shard id（legacy-desktop/mobile）、receipt の `legacyLocalRequested`、stage kind `'legacy'`、`legacyPolicy` の値は1回の実行の中の成果物で、比較元とは照合されない。必須チェックは `E2E verification gate` だけなので、job 名を変えても branch protection に影響しない。

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| `legacy-execution.json` | ファイルごと消し、runner は目録の登録（tag 付き test の key・fingerprint）と結果を照合する | 全件に tag が付くと registered 行は目録の複製、replacement 行は由来の記録にすぎない。tag 付き test を消したときは baseline の `NEW_PENDING_ITEM` と契約の policy 差分で止まる |
| appRetire・deferredLive・legacy の移動記録・origin の照合 | 消す（legacyAppRetire・legacyDeferredLive・legacyMigrationAudit・legacyOrigin） | 守る対象が無くなる |
| tag 無しの test | 履歴との比較（`NEW_LEGACY` など）をやめ、今の状態だけを見る `UNTAGGED_APP_TEST` で止める。Batch 8 で profile を問わない `UNTAGGED_TEST` にする（登録目録に載らないため） | 比較元を読まずに済む |
| `migrations.json` の `legacy`・`appRetire`・`deferredLive` | 3欄をデータと schema から消す。消す PR（Batch 3）だけ、比較元を parse する前に3欄を落とす関数を置き、Batch 5 で必ず消す | 比較元を strict に parse しているので1回では消せない。欄を残し続けると死んだデータを抱える |
| 目録 | 2段階で移す。Batch 7 で `test-registrations.generated.json` を並べて書き出し、Batch 8 で読み手を切り替えて旧ファイルを消す。名前は中身に合わせる（app だけでなく storybook・isolated の tag 付き test も載る） | ciBootstrap が比較元の同じパスを読むため |
| `impact-rules.json` の `legacyPaths` | 先にデータを消し（欄は省略できるので比較元の parse は通る）、Batch 8 で schema の欄を消す | 互換の層を書かずに済む |
| 初回導入（bootstrap）で過去コミットの目録を読む分岐 | 消す（ciBootstrap の approved-bootstrap-origin、surfaceReceipt・surfaceMigrationOrigin の目録の parse） | 新しい schema では過去の目録を読めない。develop と main には baseline があるので通らない |
| `allowedExtraTests`（legacy extras） | schema から消す | 未紐づけの test を流すためだけの欄で、前提の状態では常に空 |
| 改名 | `playwright.shared-seed.config.ts`、`runSharedSeed.ts`、`sharedSeed*.ts`、`pnpm test:e2e:shared-seed`、CI の `E2E shared-seed-desktop/mobile`、`legacyPolicy` → `sharedSeedPolicy: 'omit' \| 'run'`、stage kind `'shared-seed'`、`legacyKey` → `registrationKey` | 2026-12-16 の案 |
| case id の `legacy-*`（50件）と fixture id の `legacy-seed`・`legacy-guest-seed` | 必須の範囲から外し、Batch 12 を任意にする | 契約の id で、変えると policy 差分と移行記録が大量に出る |

## 前提条件

- 要件定義書: なし（道具の整理）
- #224 の PR が develop に入っていること。入ったあとに `tests[]` が0件で、local・deferred-live・existing-* の行が0件であることを確かめる
- Batch 5 は Batch 3 が、Batch 8 は Batch 6 と 7 が develop に入ってから分岐させる（比較元に新しい状態が要る）
- リモートの DB への適用: なし
- develop のスレッドが持つ `select.ts`・`projectSelection.ts`・`ciPartition.ts`・`test.yml` を触る Batch（4・6・8・10・11）は、着手のときに知らせる

---

## Batch 1: 使われていない旧基準データの削除

### Step 1-1. e2e/legacy と固定 digest の検査を消す
- [x] 完了（PR #352）
- 満たす criteria: なし（準備）
- 消す: `e2e/legacy/`（JSON 3つ）、`scripts/e2e/legacyBaseline.ts`・`legacyUiCompatibility.ts`（とテスト）
- 直す: `biome.json` の除外、`e2eToolsSourceReaders.ts` の該当2件

### Review Checkpoint: Batch 1（区切りでまとめる（区切り: Batch 3））

## Batch 2: replacement の由来の照合と、移動の記録の監査を外す

### Step 2-1. legacyOrigin・legacyMigrationAudit を消す
- [x] 完了（PR #352）
- 消す: `legacyOrigin.ts`（とテスト）、`legacyMigrationAudit.ts`、`legacyGuestMigration.test.ts` の双方向監査の describe
- 呼び出しを外す: `staticGate.ts`（`verifyLegacyOrigins`・`checkAppLegacyMoves`）、`runLegacy.ts` の `origin-proof`、`prepareVerification.ts`、各テストの mock
- docs: howto の「旧 test を case へ移す」B 案

### Review Checkpoint: Batch 2（区切りでまとめる（区切り: Batch 3））

## Batch 3: 履歴の検査・延期・退役と、移行記録の3欄を消す

### Step 3-1. checkLegacy を消す
- [x] 完了（PR #358）
- `legacy.ts` から `checkLegacy`・`legacyMigrationSchema` を消し、staticGate で比較元の目録の中身を読む処理を消す（比較元の目録の有無は、初回導入の判定に使うので Batch 8 まで残す）。tag の無い app の test は、実行台帳に行が無ければ `EXECUTION_MISSING`、`registered`・`replacement` 以外の行で通そうとすると `UNTAGGED_APP_TEST` で止まる。実行台帳に頼らずに止める形は、実行台帳を消す Batch 5 で fixture の app の test に tag を付けるのと一緒に行う

### Step 3-2. deferredLive と appRetire を消す
- [x] 完了
- 消す: `legacyDeferredLive.ts`・`legacyAppRetire.ts`（とテスト）。`legacyExecution.ts` の `checkBaseline` を消し、比較元の `legacy-execution.json` を読まない

### Step 3-3. migrations.json の3欄を消す
- [x] 完了
- `ledgerMigrationSchema.ts` を `{base, policy}` にし、データからも3欄を除く。比較元を parse する前に3欄を落とす関数を置き、コメントに「Batch 5 で消す」と書く
- docs: howto の手順5・退役・延期・disposition の表、`e2e/ledger/README.md`

### Review Checkpoint: Batch 3（区切り。`pnpm quality:changed --base <Batch 1 開始時の HEAD> --no-shadow`）

## Batch 4: legacy extras（allowedExtraTests）を消す

### Step 4-1. 検証計画・結果・receipt から extras を外す
- [x] 完了
- `verificationSchema.ts`・`verificationPlan.ts`・`verifyResults.ts`・`verificationReceipt.ts`・`verificationRun.ts`・`runVerificationStages.ts`・`prepareVerification.ts`・`runChangedVerification.ts`・`selectionShadow.ts`・`ciDiagnostics.ts`

### Step 4-2. CI の分割から extras を外す
- [x] 完了
- 固定 smoke の local の分岐（extras で流していた）も、ここで `fixedAppSmokeCase` だけにした。`ciBootstrap.ts` の `legacySmokeMode` も消した（local の区分そのものは Batch 6）
- `ciPartition.ts`・`ciShardArtifacts.ts`・`projectSelection.ts`（`legacyExtraKeys`）、fixtures とテスト

### Review Checkpoint: Batch 4（区切りでまとめる（区切り: Batch 6））

## Batch 5: legacy-execution.json を消す

### Step 5-1. テストの過去 fixture を合成の fixture に置き換える
- [x] 完了
- `fixtures/legacyRevision.ts`（過去コミットを読む）を消し、legacySelection・legacyResults・runLegacy・legacySourceGuard のテストを合成の目録にする

### Step 5-2. runner が目録の登録と結果を照合する
- [x] 完了
- 結果の key を目録の登録 key にし、照合は「選んだ登録が全部 passed」だけにする
- 消す: `legacyExecution.ts`・`legacyExecutionSchema.ts`（とテスト）、`legacyReplacement.test.ts`、`legacyGuestMigration.test.ts`、`e2e/ledger/legacy-execution.json`、Batch 3 の一時の関数
- tag の無い app の test を、実行台帳に頼らず `UNTAGGED_APP_TEST` で止め、staticGate.test の fixture の app の test に tag を付ける
- 失う検査（`REGISTERED_BASELINE_CHANGED`）を、契約の policy 差分と baseline で拾えることを staticGate.test に例で固定する

### Review Checkpoint: Batch 5（区切りでまとめる（区切り: Batch 6））

## Batch 6: 差分選択から未紐づけ test の理由を消す

### Step 6-1. LEGACY_UNMIGRATED と legacy.tests の参照を消す
- [x] 完了
- `select.ts`・`selectionSchema.ts`・`selectionNoOp.ts`・`ledgerCheck.ts`

### Step 6-2. 固定 smoke の local 区分と bootstrap の分岐を消す
- [x] 完了
- `ciBootstrap.ts` の `'local'` と approved-bootstrap-origin、`ciPartition.ts` の `fixedPrSmoke` の local の分岐

### Step 6-3. impact-rules.json の legacyPaths のデータを消す
- [x] 完了

### Review Checkpoint: Batch 6（区切り。比較元は Batch 4 の開始時）

## Batch 7: tag で結んだ test の登録目録を新しいファイルにも書き出す

### Step 7-1. 新しい schema と書き出し
- [x] 完了
- `testRegistrations.ts` の `testRegistrationsSchema`（tag 付きの行と groups）と変換を足し、`ledgerRefresh.ts` で `e2e/ledger/test-registrations.generated.json` も書く。`STALE_ARTIFACT` と `stagedLedger.ts` で新旧の両方を見る

### Review Checkpoint: Batch 7（区切りでまとめる（区切り: Batch 8））

## Batch 8: 読み手を新しい目録に切り替え、旧目録を消す

### Step 8-1. パスと schema を切り替える
- [x] 完了
- 読み手を `ARTIFACTS.legacy` から `ARTIFACTS.registrations` に、`.registered` を `.tests` に切り替える。旧 schema と `legacy-tests.generated.json` を消す
- 新しい目録は tag の付いた行だけを持つので、storybook・isolated の tag の無い test も静的ゲートで止める（`UNTAGGED_APP_TEST` を `UNTAGGED_TEST` にし、profile を問わない）
- 列挙の結果（`buildLegacy` の戻り値）は tag の無い test と setup を見分けるために手元でだけ使い、型の名前は Batch 10 で変える
- `surfaceReceipt.ts`・`surfaceMigrationOrigin.ts` の旧目録の parse と、v1 成果物の一覧の旧目録も外した

### Step 8-2. PR の初回導入の承認を消す（別の PR）
- [x] 完了
- `staticGate.ts` の `bootstrapApproval`、`ledgerCheck.ts`・`ciPlan.ts`・`ciShard.ts`・`ciAggregate.ts`・`prepareChangedVerification.ts` と `test.yml` の `E2E_LEDGER_BOOTSTRAP_APPROVAL`。Batch 6 で CI の固定 smoke が比較元の目録を必須にしたので、CI では使い道が無い
- 承認が無くなると、UI 初期移行の固定祖先へ戻る経路（`surfaceMigrationOrigin.ts`・`surfaceGate.ts` の `checkHistoricalMigration`・`surfaceReceipt.ts` の初期移行の照合）も通れなくなるので、同じ PR で消す。8-1 と合わせると30ファイルを超えるため PR を分けた
- `impactRulesSchema.ts` の `legacyPaths` の欄もここで消す
- 実際に消したもの: 履歴の再生（`surfaceMigrationReplay`・`surfaceMigrationReplayProcess`・`surfaceReplayFailure`・`surfaceMigrationHistory`・`surfaceHistoryCheck`）、CI の Linux の「固定履歴の再生」の段と成果物、静的証拠の `isBootstrap`、manifest の `surfaceMigrationHistoryDigest`、CI の失敗の公開診断の `surfaceReplay`。比較元に台帳の保存物（baseline・登録目録・契約台帳）か UI 不足と移行記録が無ければ、どのイベントでも止める

### Review Checkpoint: Batch 8（区切り。比較元は Batch 7 の開始時）

## Batch 9: 共有 seed の fixture と Playwright 設定の改名

### Step 9-1. fixture と設定ファイル
- [x] 完了
- `e2e/fixtures/legacy*.ts` → `sharedSeed*.ts`、`playwright.shared-seed.config.ts`、`sharedSeedSetup.ts`、環境変数・owner の caseId・`test-results/shared-seed`、対応するテストと `tdd-workflow.md`

### Review Checkpoint: Batch 9（区切りでまとめる（区切り: Batch 11））

## Batch 10: runner と目録のモジュールの改名

### Step 10-1. runner
- [x] 完了
- `runLegacy` → `runSharedSeed`、`legacyProjectRun`・`legacySelection`・`legacyResults`・`legacySourceGuard` → `sharedSeed*`、`package.json` のコマンド、ログの接頭辞

### Step 10-2. 目録（ファイル数が多ければ別の PR）
- [x] 完了
- `legacy.ts` の残り（列挙と key）→ `testRegistrationDiscovery.ts`（保存した目録の形を持つ `testRegistrations.ts` とは、Playwright の列挙から作る処理で責務が違うので分けた）、`legacySource.ts` → `testSourceFingerprint.ts`、`legacyKey` → `registrationKey`
- `ciBootstrap.ts` → `ciSmokeReference.ts`（Batch 6 で bootstrap の処理が無くなり、固定 smoke の照合だけが残った）

### Review Checkpoint: Batch 10（区切りでまとめる（区切り: Batch 11））

## Batch 11: 選択・CI・receipt の名前と docs

### Step 11-1. 選択と receipt
- [ ] 完了
- `sharedSeedPolicy`、理由の名前（`SERIAL_SUITE` など）、receipt の `sharedSeedRequested`、stage kind `'shared-seed'`

### Step 11-2. CI
- [ ] 完了
- shard id、`ciAggregate.ts`、`ciShardArtifacts.ts`、`test.yml`（job 名 `E2E shared-seed-desktop` / `E2E shared-seed-mobile`）

### Step 11-3. docs の残り
- [ ] 完了
- `testing-patterns.md`、`docs/testing/*`、`.skillshare/skills/{gen-test,audit-test-overlap}`（`pnpm skills:sync`）

### Review Checkpoint: Batch 11（区切り、最終）

## Batch 12（任意）: 契約の fixture id の改名

### Step 12-1. legacy-seed と legacy-guest-seed
- [ ] 完了
- `fixtures.json` と契約を `shared-seed`・`shared-guest-seed` にし、差分を `migrations.json` の `policy` に記録する。case id の `legacy-*` は扱わない

---

## ファイル一覧

ファイル数 / 足す行 / 消す行の見積もり（JSON の再生成とファイルごとの削除は件数だけ）。

| Batch | 主なファイル | 見積もり |
|---|---|---|
| 1 | e2e/legacy/*、legacyBaseline・legacyUiCompatibility、biome.json、e2eToolsSourceReaders.ts | 9 / +0 / −10（ファイル削除 −423） |
| 2 | legacyOrigin、legacyMigrationAudit、legacyGuestMigration.test、staticGate、runLegacy、prepareVerification、howto | 11 / +10 / −120（−444） |
| 3 | staticGate、legacy、legacyDeferredLive・legacyAppRetire、legacyExecution、ledgerMigrationSchema、migrations.json、howto、ledger/README | 14 / +70 / −420（−626） |
| 4 | verification*、verifyResults、prepareVerification、runVerificationStages、runChangedVerification、selectionShadow、ciDiagnostics、ciPartition、ciShardArtifacts、projectSelection、fixtures、テスト | 約24 / +20 / −250（欄の機械的な削除なので上限の例外） |
| 5 | legacyExecution*、legacyReplacement・legacyGuestMigration、fixtures/legacyRevision、legacySelection・legacyResults・legacyProjectRun・runLegacy・prepareVerification、staticGate、stagedLedger、docs | 約18 / +120 / −350（約 −1500） |
| 6 | select.ts、selectionSchema、selectionNoOp、ledgerCheck、ciBootstrap、ciPartition、fixtures/selection、impact-rules.json、e2e-selection.md | 12 / +10 / −260 |
| 7 | legacy、ledgerRefresh、staticGate、stagedLedger、新しい目録 | 7 / +110 / −0 |
| 8 | staticGate、legacy、ciContext、ciBootstrap、ciPartition、legacySelection・legacyResults・legacySourceGuard、ledgerRefresh、surfaceReceipt、surfaceMigrationOrigin、impactRulesSchema、ledgerCheck、test.yml、旧目録 | 約15 / +40 / −120 |
| 9 | e2e/fixtures/legacy*、playwright 設定、legacySetup、fixtureSchema、テスト、tdd-workflow.md | 約15 / ±150 |
| 10 | runner の改名とテスト、package.json、legacyKey と目録の改名 | 約12 / ±150 ＋ 約24 / ±120 |
| 11 | selection・receipt・CI の schema と実装、test.yml、docs 7本、skills | 約15 / ±250 |
| 12 | fixtures.json、契約48ファイル、migrations.json | JSON だけ |

## 検証方法

### 自動テスト
- 各 Batch: `pnpm check`、`pnpm typecheck`、`pnpm test:e2e-tools`、`pnpm e2e:ledger:update`、`pnpm e2e:ledger:check --base origin/develop`
- 区切りの Batch: `pnpm quality:changed --base <まとめた最初の Batch の開始時の HEAD> --no-shadow`
- Batch 5・9・10: 共有 seed の runner で `e2e/smoke.spec.ts` を `chromium` と `mobile-chrome-auth` で流す
- Batch 3 のあと: tag の無い spec を足すと `UNTAGGED_APP_TEST`、tag 付き test を消すと `NEW_PENDING_ITEM` で止まることを staticGate.test に固定する

### 手動テスト
- [ ] Batch 8 の PR の CI で、固定 smoke が比較元の新しい目録を読めている
- [ ] Batch 11 のあと、CI に `E2E shared-seed-desktop` と `E2E shared-seed-mobile` が出て、`E2E verification gate` が通る
- [ ] `grep -rni legacy scripts/e2e e2e/fixtures e2e/ledger/*.json .github docs/testing .claude/rules` に残るのが、case id・fixture id（Batch 12）と無関係の語（`legacyRisks` など）だけ

## リスク・未決事項

1. case id `legacy-*`（50件）と fixture id（契約48ファイル）の改名: 名前の残りまで消すなら Batch 12 を実行し、case id は別の計画にする。ユーザーの判断が要る。
2. migrations.json の一時の関数（Batch 3 → 5）: 「後方互換を残さない」の例外として1回の PR だけ置く。避けるには3欄を残し続けるしかない。
3. bootstrap の分岐: Batch 3・6・8 のあと、過去コミットのファイルを parse できなくなる。staticGate.test の bootstrap のテストが今の形の fixture で組まれていることを確かめる。
4. Batch の順番: Batch 5・8 を前提の Batch が入る前の develop から分岐させると CI が落ちる。
5. #224 の PR は今の仕組み（deferredLive・appRetire の記録）を使う。この計画はその記録を Batch 3 で消す前提。
