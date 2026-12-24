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
| PR → main | 一意なmerge-base（PRの分岐点）。変更影響も同じ | 選択required＋固定smoke（Storybook）。変更選択がlegacyを要すときだけ全legacy-local |
| PR → develop | PR → main と同じ | 直接関係するrequired（appを除く）＋固定smoke。legacy-localは流さない。関係を決められない分は、6時間ごとの全件に回す（[差分選択](e2e-selection.md) の「develop向けのPR」） |
| merge_group（developのマージキュー） | 組の親。mainと同じ確かめ方 | 流さない（`static-only`）。台帳・lint・型だけ |
| merge_group（mainのマージキュー） | 組の親（`merge_group.base_sha`）。headの祖先であることを確かめる | 全required＋全legacy-local （PRのCIが同じ中身・同じ比較元で全件を通っていれば省く。下の `reuse`） |
| workflow_dispatch（developの6時間ごとの全件と、hotfixの全件） | 選んだrefのイベントSHA自身 | 全required＋全legacy-local |

main・developへのpushと定期実行（schedule）では流さない。マージキューが検査したコミットがそのまま入り、developの全件は次の仕組みで起動するため。

欠落・不正なイベント、shallow history、HEAD不一致、複数merge-baseは失敗する。pushでbeforeがzeroまたはGit objectとして存在しないときは、静的診断の `historicalComparison` が `unavailable` になる。beforeが存在しても比較元にbaselineが未導入なら `baseline-not-introduced` と記録する。いずれもpush専用の外部承認 `E2E_LEDGER_BOOTSTRAP_APPROVAL` が必要で、event、repository、ref、before、head、現行baseline digestを実行ごとに照合する。破損・非commit・Git実行失敗を不存在扱いしない。

merge_groupとpushで、headが「比較元を第1親とするマージコミット」なら、移行記録（`migrations.json`）は比較元と第2親のmerge-base（PRの分岐点）で引く（`scripts/e2e/migrationBase.ts`）。同じ分岐点の記録が比較元に既にあれば、先に入った別のPRのものなので使わない。merge_groupの比較元にbaselineが無ければ失敗する（組のheadは前もって分からず、PR用の初回承認を書けないため）。

初回PRでbaseにbaselineとlegacy目録の両方が未導入なら、既存M1の外部承認 `{base, head, digest}` を必要とする。承認されたHEADに含まれる固定祖先 `933c68933c82578e54019f5ca924fbaafcd8c08b` の目録を使い、祖先関係とsmokeキーの固定digestを各jobで検査する。manifestに由来を残し、初回は全requiredへ広げる。一方だけの欠落、承認不一致、origin不在、同数のキー入替えは失敗する。このPR承認をpushの別tupleへ流用しない。承認値の登録は本実装では行わない。

### developの全件とリリースの検査

- `full-test-kick.yml` が、developへのpushのたびと1時間おきに「流す時期か」だけを判定し、時期なら `test.yml` をdevelopで起動する（`.github/scripts/full-test/kick.cjs`）。流すのは、先端が前回の全件から変わり、前回の開始から6時間以上たち、ほかの全件が動いていないとき。落ちたSHAも自動では流し直さない。手で止めた全件は数えない。既定のブランチがdevelopになるまでは動かない。
- `full-test-report.yml` が、最新の全件が落ちたらラベル「全件テスト失敗」のIssueを1件作るか追記し、通ったら閉じる。前に通ったコミットからの差分と、その間に入ったPRを載せる。揺れと判断したときはrunの **Re-run all jobs** で流し直す。
- `release-gate.yml`（job `Release gate`）が、mainに向いた `release/`・`hotfix/` のPRを確かめる。テストは流し直さず、headと同じSHAで通った `workflow_dispatch` の全件があること、今のmainとマージした結果の中身がheadと同じこと、本番用にビルドできることを見る。hotfixは `gh workflow run test.yml --ref hotfix/<名前>` で全件を流してから検査を流し直す。mainが進んでも検査は自動では流れないので、マージの直前にも流し直す。

同じPRに新しいpushが来ると、古い実行を止める（`concurrency`）。止めた実行では最終ゲートも飛ばし、次の実行をすぐ始める。PR以外の実行は互いに止めず、手で止めたときも最終ゲートが合否を出す。

developのキュー（`static-only`）では、`quality` は `check:ci` と `typecheck` だけを流し、`reuse`・`fixtures`・E2Eの各jobは飛ばす。最終ゲートは、この方針のときだけ `fixtures` のskippedを正常とし、分割計画のshardがすべて空であることを確かめる。実行方針は組のref（`gh-readonly-queue/develop/`）から決め、refと食い違う方針の計画は拒否する。

実行は次のjobに分ける。

0. `reuse`（mainのmerge_groupだけ）: 組が「組の親へのマージコミット」で、中身（tree）がPRのheadと同じで、PRのheadで成功したTest workflowの計画（`e2e-plan` artifact）が組の親を比較元にした全件（`effectivePlanDigest` が `fullPlanDigest` と同じ）なら、`reuse=true` を出す（`scripts/e2e/mergeQueueReuse.ts`）。このとき1〜5を飛ばし、6は照合せずに成功だけを返す。PRのCIは普段は差分で絞った実行なので、多くの組は全件を流す。前に別のPRがある、最新のmainを取り込んでいない、判断に失敗した、のいずれも全件に倒す。
1. `planner`: M1、全登録収集、変更選択、閉包、分割manifestの作成。
2. `quality`: readonly lint・型・`test:unit`・`test:e2e-tools` をplannerと並行して3つのrunnerで実行（短いlintと型は1つのjobにまとめ、lintが落ちても型まで流す）。検査の一覧は `QUALITY_CHECK_NAMES` と一致させ、テストで照合する。
3. `fixtures`: Windowsでイベント・抽出・変更選択・分割契約の検査を、Linuxで表面台帳の歴史再生を実行。
4. `e2e-integration`・`e2e-isolated`・`e2e-storybook`: manifestの非app必須登録をprofileごとに独立したrunnerで実行。
5. `e2e-legacy-desktop`・`e2e-legacy-mobile`: app必須登録とlegacy extrasをPC/SPごとに分け、専用local DBで実行。guest/authは各runner内で従来の順に流す。選択は全appまたは空のまま、実行先だけを分ける。PRで変更選択がshardを要さないときは、plannerの出力でjobごと飛ばす。このskippedは正常で、最終ゲートが台帳から作り直した計画と照合する。
6. `e2e-aggregate`: 全job結果と各成果物を独立に再照合する必須check。

lint・型・unit・toolsはE2Eの計画に使わないため、plannerから外して並行させ、E2E jobの開始を早めている。これらは `scripts/e2e/qualityCheckCli.ts` から、`pnpm quality:changed` と同じ固定コマンド・環境（CIの変数を渡さない）で実行し、全検査のpackage scriptが固定コマンドであることも照合する。品質ゲート自身のtestにはCIの変数で動きが変わるものがあるため、package scriptを直接呼ばない。ローカルの `pnpm quality:changed` も4検査を流すが、`test:e2e-tools` は差分で絞ることがある（上の「ローカルでの実行」）。CI は常に全件で、手元で絞った分の取りこぼしを拾う。

各workerも全登録を再収集し、head・workflow run/attempt・入力・全plan・全collectionがplannerと一致したときだけ起動する。集約は台帳から作り直した計画で空のshardを判定し、空のshardはjobのskipとartifactの不在だけを、空でないshardは成功とartifactを求める。workerも空のshardを起動されたら実行せずに失敗する。集約は一つでも欠落したshard、計画と合わないskip、別attempt、別verification IDの混在、requiredの失敗、資源の未回収を拒否する。

失敗したworkflowを再実行するときはActionsの **Re-run all jobs** を選ぶ。失敗jobだけを再実行すると、新しいattemptに成功済みjobの成果物がないため照合できない。

PRの固定smokeはStorybookの `scenario-search-reset` だけ。`e2e/smoke.spec.ts` のchromium/mobile各7登録（app smoke）はPRでは流さず、mainのマージキューと、developの6時間ごとの全件で流す。app smokeは引き続き静的比較元のexact key集合と照合し、同数の別testへの入替えを通さない。

PRでlegacy-localを絞るのは待ち時間を減らすためで、変更選択がlegacyを要さないPRでは、app全体に効く不具合をマージキュー以降の全件実行で初めて見つけることがある。main向けのPRでは、不明な変更を全件へ広げる。develop向けのPRでは広げず、後の全件実行に回す（[差分選択](e2e-selection.md) の「develop向けのPR」）。閉包後にowner境界で分け、app必須とlegacy extrasを混同しない。全件時は元の計画と全shardのexact keyの和が一致する。

## 成果物と合否の限界

`test-results/quality/changed.json` は最新サマリー。根拠は `test-results/verification/<qualityId>/quality-receipt.json` と、そこから参照する独立verification IDの `plan.json` / `receipt.json` / `inputs-start.json` / `inputs-end.json` である。

quality-receipt（`schemaVersion: 2`）の `e2eTools` は、`test:e2e-tools` をどの範囲で流したかを示す。判定前に止まったときは `null`。全件は `{ scope: 'full', reason, paths }`（paths は原因の path を最大20件）。絞ったときは `{ scope: 'related', sources, runtimeInputs, declaredTests, executedTests }` で、`executedTests` は確かめが通るまで `null`、通ったら実行したテストのリポジトリ相対のパス。`checks['test:e2e-tools']` が `passed` でも、`scope: 'related'` なら全件の成功ではない。

`sessionId` は、実行を呼び出した Claude Code のセッションの ID（`local_…`。デスクトップアプリが渡す環境変数 `CLAUDE_CODE_HOST_SESSION_ID`）で、渡されていなければ `null`。最初の保存から入るので、ゲートの状況ボードは終わった結果からもセッション名を引ける。`arrivedAt` はコマンドを始めて順番待ちに並んだ時刻、`startedAt` は順番が来て検査を始めた時刻（順番が来る前に終わったら `null`）、`finishedAt` は結果が決まった時刻（実行中は `null`）。順番待ちの時間は `startedAt - arrivedAt`、検査にかかった時間は `finishedAt - startedAt`。どれも合否の照合には使わない。

CI公開artifactは `test-results/ci/plan`、`integration`、`isolated`、`storybook`、`legacy-desktop`、`legacy-mobile`、`aggregate` の指定JSONだけを保存し、保持期間は7日。artifact名はGitHub run IDとattemptを含む。各shardは別IDを持ち、全件実行した一つのreceiptに偽装しない。

CIコマンドが失敗すると、Actionsログに段階と固定エラーコードを出す。静的台帳の検査が指摘で止まったときは、`[e2e-static]` の行に `STATIC_LEDGER_ISSUES` と、指摘のコードごとの件数（`issueCounts`）を出す。対象と本文は出さないので、`pnpm e2e:ledger:check` で確かめる。分かる場合は品質チェック名、検証ID、指摘件数、後始末状態も含む。実行して落ちたテストは、計画で宣言済みのものに限り、最大20件までファイルの相対パスとタイトルを出す。名前は列挙時の宣言から取り、実行結果からは終わり方（`status`。`timedOut` なら時間切れ）と落ちた行（`failedAt`。プロジェクト内のファイルと行番号）だけを添える。エラー本文やtraceは含めない。照合で止まった場合は、外れた比較（固定入力・検証計画・収集結果のdigest、実行中のイベント・Git snapshot・固定入力の変化、未コミット変更）を固定名で出す。比較した値や差分は出さない。専用環境を起動できなかったときは `CI_ENVIRONMENT_START_FAILED` とし、失敗した段階と原因の分類を `environmentFailures` に固定名で出す（読み方は [専用環境](./e2e-environment.md#起動に失敗したときの原因)）。後始末の `complete` は全stageの資源解放を照合できたことを示す。`unknown` には未起動のstageや証拠不足が含まれ、資源の残留は確定していない。その実行で新規保存できた `failure.json` だけを成功判定の成果物と分け、別名のartifactで7日保存する。

private log、認証state、DB接続情報、raw trace、`test-results` 全体はアップロードしない。調査用traceは所有runのローカル成果物として扱う。JSONのchecksumは別実行の取り違えを防ぐもので、改ざん不能な署名ではない。assertionの意味、未移行テストの網羅、業務要件の完全性は別途レビューする。

## GitHub設定

公開後にrequired status checkとして指定する名前は **E2E verification gate**。旧 `Static Ledger Gate` は統合された。2026-11-05の読み取り時点ではmainにbranch protection/rulesetとrequired checkは設定されていない。本実装作業では設定・push・PR作成を行わない。
