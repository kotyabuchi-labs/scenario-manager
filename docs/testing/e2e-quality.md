# 品質ゲートの実行とCI

開発規約の正本は `.claude/rules/testing-patterns.md`。この文書は実行、成果物、導入時の設定を補足する。

## ローカルでの実行

編集とPanda生成を終えてから実行する。比較元は開始時にcommit SHAへ固定される。

```sh
pnpm quality:changed --base HEAD
pnpm quality:changed --base <base-ref> --all
pnpm quality:changed --base <base-ref> --no-shadow
```

処理順は `check:ci` → `typecheck` → `test:unit` → `test:e2e-tools` → M1全体静的検査 → 変更選択とrunner実行 → unique成果物の独立照合。`check:ci` は書き換えず、整形は事前に `pnpm check` で行う。品質前段の各段階と実行終了時に入力・Git snapshotの不変性を確認する。

`test:e2e-tools` は、固定した Git snapshot から全件か `vitest related` に絞るかを決める（`scripts/e2e/e2eToolsScope.ts`）。差分のすべての path が `src/`・`docs/` の下なら、`src/` の変更（sources）、PandaCSS の生成物 `styled-system/` の版管理外の実入力（runtimeInputs）、`src/` や `docs/` を読むと宣言したテスト（`scripts/e2e/e2eToolsSourceReaders.ts` の `SOURCE_READING_TESTS`）を related に渡し、import でたどれるテストと宣言したテストを流す。宣言の一覧は、リポジトリのルートを参照するテストを静的に拾う検査（`e2eToolsSourceReaders.test.ts`）で漏れを止める。related のあとは JSON レポートで、1件以上を実行したこと、宣言したテストをすべて実行したこと、`scripts/e2e` のテストだけを実行したことを確かめ、外れたら `test:e2e-tools` の段を失敗にする。全件にする理由のコードは次のとおり。

| コード | 条件 |
|---|---|
| `FORCED` | `--all` |
| `CI` | CI の snapshot |
| `SNAPSHOT_REASON` | 依存の入力（`package.json`・lockfile など）の変更 |
| `UNVERSIONED_OUTSIDE_SCOPE` | `styled-system/` 以外の版管理外の実入力がある |
| `EMPTY_DIFF` | 差分が無い |
| `OUTSIDE_SCOPE` | `src/`・`docs/` 以外の path の変更 |
| `SOURCE_REMOVED` | `src/` のファイルの削除・リネーム |
| `TOO_MANY_INPUTS` | related に渡すパスの合計が24,000文字を超える（Windows のコマンドラインの長さの制限） |

全件になったときは、receipt の `e2eTools.paths` に原因の path が並ぶ（先頭20件まで）。宣言の一覧の検査は、テスト本体がリポジトリのルートを参照する書き方（`process.cwd()`・`new URL(..., import.meta.url)`・相対パスの `import()` や `vi.mock`）だけを拾う。テストが import するモジュールの中でルートを基準に `src/` を読む場合は拾えないので、そうしたテストを足すときは自分で一覧に載せる。載せ忘れは CI の全件実行で拾う。

既定では部分実行に加えて全件shadowを行う。`--no-shadow` は関連実行の限定的な結果である。`--all` や全件fallbackでも、未移行領域まで検証した意味にはならない。実行範囲、未検証領域、NoOpの条件は [変更選択の仕様](e2e-selection.md) を参照。

前提はNode 24.12.0、pnpm 10.33.0、Supabase CLI 2.75.0、local Docker、Playwright Chromium。共有cloud資格情報は不要。専用環境の詳細は [環境と復旧手順](e2e-environment.md) にまとめている。

## staged hook

`pnpm e2e:ledger:staged` はGit index stage 0の台帳JSONだけを読み、schema・ID・参照を検査する。working treeの未stage修正で不正なindexを救済しない。競合・symlink・検査中のindex変更を拒否する。

通常の `git add <paths>` → `git commit` を使う。別の `GIT_INDEX_FILE` を使うpath限定commitは `ALTERNATE_INDEX_UNSUPPORTED` で失敗する。このhookはtestの実登録・型・sourceとの対応を保証しない。PR前とCIの全体ゲートが必要である。

## CIの判定

`.github/workflows/test.yml` が全イベントを扱う。各jobが固定SHAをcheckoutしてから共通setupを呼ぶ。token権限はcontents readのみで、共有Supabaseのsecretsを渡さない。

| イベント | 静的比較 | runtime |
| --- | --- | --- |
| PR → main/develop | 一意なmerge-base（PRの分岐点）。変更影響も同じ | 選択required＋固定smoke（Storybook）。変更選択がlegacyを要すときだけ全legacy-local |
| merge_group（マージキュー） | 組の親（`merge_group.base_sha`）。headの祖先であることを確かめる | 全required＋全legacy-local （PRのCIが同じ中身・同じ比較元で全件を通っていれば省く。下の `reuse`） |
| push → develop（mainはキューが検査したコミットがそのまま入るので流さない） | event.before | 全required＋全legacy-local |
| schedule | default branchのイベントSHA自身 | 全required＋全legacy-local |
| workflow_dispatch | 選んだrefのイベントSHA自身 | 全required＋全legacy-local |

scheduleは日曜18:30 UTC（月曜03:30 JST）。欠落・不正なイベント、shallow history、HEAD不一致、複数merge-baseは失敗する。pushでbeforeがzeroまたはGit objectとして存在しないときは、静的診断の `historicalComparison` が `unavailable` になる。beforeが存在しても比較元にbaselineが未導入なら `baseline-not-introduced` と記録する。いずれもpush専用の外部承認 `E2E_LEDGER_BOOTSTRAP_APPROVAL` が必要で、event、repository、ref、before、head、現行baseline digestを実行ごとに照合する。破損・非commit・Git実行失敗を不存在扱いしない。

merge_groupとpushで、headが「比較元を第1親とするマージコミット」なら、移行記録（`migrations.json`）は比較元と第2親のmerge-base（PRの分岐点）で引く（`scripts/e2e/migrationBase.ts`）。merge_groupの比較元にbaselineが無ければ失敗する（組のheadは前もって分からず、PR用の初回承認を書けないため）。

初回PRでbaseにbaselineとlegacy目録の両方が未導入なら、既存M1の外部承認 `{base, head, digest}` を必要とする。承認されたHEADに含まれる固定祖先 `933c68933c82578e54019f5ca924fbaafcd8c08b` の目録を使い、祖先関係とsmokeキーの固定digestを各jobで検査する。manifestに由来を残し、初回は全requiredへ広げる。一方だけの欠落、承認不一致、origin不在、同数のキー入替えは失敗する。このPR承認をpushの別tupleへ流用しない。承認値の登録は本実装では行わない。

実行は次のjobに分ける。

0. `reuse`（merge_groupだけ）: 組が「組の親へのマージコミット」で、中身（tree）がPRのheadと同じで、PRのheadで成功したTest workflowの計画（`e2e-plan` artifact）が組の親を比較元にした全件（`effectivePlanDigest` が `fullPlanDigest` と同じ）なら、`reuse=true` を出す（`scripts/e2e/mergeQueueReuse.ts`）。このとき1〜5を飛ばし、6は照合せずに成功だけを返す。PRのCIは普段は差分で絞った実行なので、多くの組は全件を流す。前に別のPRがある、最新のmainを取り込んでいない、判断に失敗した、のいずれも全件に倒す。
1. `planner`: M1、全登録収集、変更選択、閉包、分割manifestの作成。
2. `quality`: readonly lint・型・`test:unit`・`test:e2e-tools` をplannerと並行して4つのrunnerで実行。検査の一覧は `QUALITY_CHECK_NAMES` と一致させ、テストで照合する。
3. `fixtures`: Windowsでイベント・抽出・変更選択・分割契約の検査を、Linuxで表面台帳の歴史再生を実行。
4. `e2e-required`: manifestの非app必須登録を実行。
5. `e2e-legacy-local`: app必須登録とlegacy extrasを専用local DBで実行。PRで変更選択がlegacyを要さないときは、plannerの出力でjobごと飛ばす。このskippedは正常で、最終ゲートが台帳から作り直した計画と照合する。
6. `e2e-aggregate`: 全job結果と各成果物を独立に再照合する必須check。

lint・型・unit・toolsはE2Eの計画に使わないため、plannerから外して並行させ、E2E jobの開始を早めている。これらは `scripts/e2e/qualityCheckCli.ts` から、`pnpm quality:changed` と同じ固定コマンド・環境（CIの変数を渡さない）で実行し、全検査のpackage scriptが固定コマンドであることも照合する。品質ゲート自身のtestにはCIの変数で動きが変わるものがあるため、package scriptを直接呼ばない。ローカルの `pnpm quality:changed` も4検査を流すが、`test:e2e-tools` は差分で絞ることがある（上の「ローカルでの実行」）。CI は常に全件で、手元で絞った分の取りこぼしを拾う。

各workerも全登録を再収集し、head・workflow run/attempt・入力・全plan・全collectionがplannerと一致したときだけ起動する。集約は台帳から作り直した計画で空のshardを判定し、空のshardはjobのskipとartifactの不在だけを、空でないshardは成功とartifactを求める。workerも空のshardを起動されたら実行せずに失敗する。集約は片方の欠落、計画と合わないskip、別attempt、別verification IDの混在、requiredの失敗、資源の未回収を拒否する。

失敗したworkflowを再実行するときはActionsの **Re-run all jobs** を選ぶ。失敗jobだけを再実行すると、新しいattemptに成功済みjobの成果物がないため照合できない。

PRの固定smokeはStorybookの `scenario-search-reset` だけ。`e2e/smoke.spec.ts` のchromium/mobile各7登録（app smoke）はPRでは流さず、マージキュー・developへのpush・定期実行の全件で流す。app smokeは引き続き静的比較元のexact key集合と照合し、同数の別testへの入替えを通さない。

PRでlegacy-localを絞るのは待ち時間を減らすためで、変更選択がlegacyを要さないPRでは、app全体に効く不具合をmainへのマージ後の全件実行で初めて見つけることがある。不明な変更は従来どおり全件へ広げる。閉包後にowner境界で分け、app必須18とlegacy extras312を混同しない。全件時は非app必須37＋app必須18＋extras312、計367の物理登録になる。

## 成果物と合否の限界

`test-results/quality/changed.json` は最新サマリー。根拠は `test-results/verification/<qualityId>/quality-receipt.json` と、そこから参照する独立verification IDの `plan.json` / `receipt.json` / `inputs-start.json` / `inputs-end.json` である。

quality-receipt（`schemaVersion: 2`）の `e2eTools` は、`test:e2e-tools` をどの範囲で流したかを示す。判定前に止まったときは `null`。全件は `{ scope: 'full', reason, paths }`（paths は原因の path を最大20件）。絞ったときは `{ scope: 'related', sources, runtimeInputs, declaredTests, executedTests }` で、`executedTests` は確かめが通るまで `null`、通ったら実行したテストのリポジトリ相対のパス。`checks['test:e2e-tools']` が `passed` でも、`scope: 'related'` なら全件の成功ではない。

`sessionId` は、実行を呼び出した Claude Code のセッションの ID（`local_…`。デスクトップアプリが渡す環境変数 `CLAUDE_CODE_HOST_SESSION_ID`）で、渡されていなければ `null`。最初の保存から入るので、ゲートの状況ボードは終わった結果からもセッション名を引ける。`arrivedAt` はコマンドを始めて順番待ちに並んだ時刻、`startedAt` は順番が来て検査を始めた時刻（順番が来る前に終わったら `null`）、`finishedAt` は結果が決まった時刻（実行中は `null`）。順番待ちの時間は `startedAt - arrivedAt`、検査にかかった時間は `finishedAt - startedAt`。どれも合否の照合には使わない。

CI公開artifactは `test-results/ci/plan`、`required`、`legacy-local`、`aggregate` の指定JSONだけを保存し、保持期間は7日。artifact名はGitHub run IDとattemptを含む。各shardは別IDを持ち、全件実行した一つのreceiptに偽装しない。

CIコマンドが失敗すると、Actionsログに段階と固定エラーコードを出す。分かる場合は品質チェック名、検証ID、指摘件数、後始末状態も含む。実行して落ちたテストは、計画で宣言済みのものに限り、最大20件までファイルの相対パスとタイトルを出す。名前は列挙時の宣言から取り、エラー本文やtraceは含めない。照合で止まった場合は、外れた比較（固定入力・検証計画・収集結果のdigest、実行中のイベント・Git snapshot・固定入力の変化、未コミット変更）を固定名で出す。比較した値や差分は出さない。後始末の `complete` は全stageの資源解放を照合できたことを示す。`unknown` には未起動のstageや証拠不足が含まれ、資源の残留は確定していない。その実行で新規保存できた `failure.json` だけを成功判定の成果物と分け、別名のartifactで7日保存する。

private log、認証state、DB接続情報、raw trace、`test-results` 全体はアップロードしない。調査用traceは所有runのローカル成果物として扱う。JSONのchecksumは別実行の取り違えを防ぐもので、改ざん不能な署名ではない。assertionの意味、未移行テストの網羅、業務要件の完全性は別途レビューする。

## GitHub設定

公開後にrequired status checkとして指定する名前は **E2E verification gate**。旧 `Static Ledger Gate` は統合された。2026-11-05の読み取り時点ではmainにbranch protection/rulesetとrequired checkは設定されていない。本実装作業では設定・push・PR作成を行わない。

## M3の受入結果（2026-11-05）

code HEAD `fe7a8cd0bb8f6864052e7077fe32e8e78d4d3018` で次を確認した。ローカルの証跡索引は `test-results/quality/batch13-acceptance.json`。

- `quality:changed --base HEAD --no-shadow`: 品質前段、M1、変更選択、Storybook 1件、独立receipt再照合まで成功。検証用の一時コメントは元のbytesへ復元した。部分実行の結果であり、shadowの成功は主張しない。
- WindowsのCI相当実行: 合成PRイベントでplanner、required、legacy-local、aggregateが成功。必須55/55、追加legacy312登録は301成功・既存例外11件。合計367登録中356成功。品質前段はunit 1090成功・既存8skip、tools1813成功。
- 成功した実artifactのコピーに対する7つの否定検査: 必須test/jobのskip、成果物欠落、異なる選択の混入、必須checkpoint欠落、legacy目録の削除を拒否。原本は変更していない。
- 6 DB環境のcontainer、network、volume、lock、process、listener、認証ファイルの残留0。32 journals完了、所有NodeとStorybook listenerも0。

初回のローカル実行は、品質コマンド追加後の保存inventoryが古く、M1の `STALE_ARTIFACT` で停止した。`test-results/verification/<selectionId>/static.json` で指摘を確認できる。inventoryのpackage.json hashとsource fingerprintのみ同期して再受入し、nodes、edges、diagnostics、不足baselineは変更していない。

Linuxでは18 suites / 275 fixturesが成功した。実DB・ブラウザを使ったCI相当受入はWindowsで行った。GitHub hosted workflowの実行、push、PR作成、branch protection変更は行っていない。

## Batch 14途中の全件受入（2026-11-06、停止時点）

code HEAD `3a40bfebe797f91e64d6ca9c728aedbf962133a8` のquality `22c6926a1f65` が成功。lint・型・unit1090成功（既存8skip）・tools1919成功、M1指摘0、verification `2c006b74031e` は必須55/55成功。legacy extras312登録は301成功・既存例外11件で、合計367登録中356成功だった。日程確定4登録では各実行で通常位置と固定バーの両操作から保存・全置換・再表示を確認した。

28 checkpointの入力が一致し、6 DB環境の資源・認証ファイル残留0、32 journals完了、所有Node/Storybook listener残留0。一時コメントも完全復元した。証跡索引は `test-results/quality/batch14-stop-acceptance.json`。

この選択はfull-requiredへのfallbackで、部分・全件shadowの比較ではない。Git statusでcleanでも、4ファイルのCRLFとHEADのLFとの差をraw入力の変更として検出したためである。終了後に改行以外の一致を確認してHEAD bytesへ戻した。部分選択はchangedPathsが検証用spec1件だけであることを事前に確認してから再受入する。ユーザーの一時停止指示により、ここを区切りにM4未完了で停止した。

## M4の最終受入（2026-11-06）

再開後、runtime HEAD `efb5a374568dc6b926dc845a310e4a63d4c21386` と受入済みcode HEAD `3a40bfe` の差分が文書4件だけであることを確認した。実装変更がないため共通品質前段は上記の成功記録を使い、`pnpm e2e:verify:changed --base HEAD` で独立した部分/全件shadowを受入した。

- selection `5c9f6ed9984d`: 検証用spec1件だけのraw変更からpartialを選択。既知coverage gaps0、shadow matched、選択漏れ・結果不一致0。
- partial `7f598182e3f2`: 日程確定4/4成功、7 checkpoints一致。
- full `b3400e416abd`: 必須55/55成功、legacy extras301成功・既存例外11件。計367登録中356成功、28 checkpoints一致。
- partial/fullは異なるIDで同一input/snapshot。各planの日程確定4行に通常位置と固定バーの2surface検査を含み、実ブラウザ結果とも一致した。
- 今回の7 DB環境・36 journalsは回収済み。既存quality分を含む13環境・68 journalsを独立照合し、資源・認証ファイル・所有Node・Storybook listener残留0。一時コメント完全復元、audit時のGit cleanも確認した。

最初の試行 `f83629524284` は部分4件成功後、全件側の最後の本番buildでGoogle Fonts由来のエラーになり、shadowはinconclusiveだった。拡張子なしURLのqueryをNext.js 16.1.6が処理できない[既知不具合](https://github.com/vercel/next.js/issues/99114)と一致する。失敗証跡を保存し7環境・36 journalsの回収後、同一コード・snapshot・plan・入力digestで再実行して上記の成功を確認した。この外部依存の再発可能性は残るため、恒久対策としてNext更新またはフォントのローカル固定を別途検証する。

最終証跡は `test-results/quality/batch14-runtime-acceptance.json` と `batch14-verified-artifacts.json`、初回失敗の回収記録は `batch14-shadow-first-residue.json`。正式実装レビューの必須指摘を解消し、全14 Batches・30 Steps / M4完了とした。既存不足や実受入外の範囲は [完了・検証記録](e2e-ledger-resume.md)に記載している。
