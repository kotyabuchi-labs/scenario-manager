# Test の性能計測と運用（2026-12-29）

基準は develop の d556e4015695bd668081c362b278ed6c3ea6d4bc。PR は direct、定期全件は workflow_dispatch、merge_group は static-only。成功した PR の作成から終了までを 900 秒未満にするのが目標。待ちを含む所要時間と各 job の started_at から completed_at の合計を分ける。後者は Windows を含む実時間で、課金額ではない。

## 以前の実行を再集計

GitHub Actions Jobs API、plan ログ、Integration の receipt を使用。所要時間は依頼時の集計。単位は秒。待ちは planner の created_at から started_at まで。温は planner の pnpm 復元成功、− は復元成功ログなし。Docker やブラウザの状態は別。コミットが異なるので施策の A/B 比較には使わない。

|Run|対象数|所要|Runner 合計|待ち|キャッシュ|台帳 / 収集 / 選定|Integration 起動 / tests|
|---|---:|---:|---:|---:|---|---|---|
|52227714959|1|753|1466|7|温|57.9 / 6.5 / 106.9|対象外|
|52273281843|172|803|2454|6|−|48.2 / 5.1 / 93.3|66 / 110|
|52264895154|835|1257|3689|5|温|37.6 / 3.8 / 4.6|101 / 873|
|52342704128|835|1357|4612|7|温|49.6 / 5.3 / 91.9|83 / 851|
|52357369514|837|1605|4411|8|温|63.6 / 6.8 / 116.7|103 / 1015|
|52230224787|全件|1386|5320|18|温|39.6 / 4.4 / 52.4|104 / 922|
|52296798560|全件|1780|5805|18|−|39.5 / 4.4 / 52.8|120 / 1250|

PR 5件中2件達成。中央値1257、範囲753〜1605。Runner合計の中央値3689。小標本のためp95は省略。5件すべてで BASELINE_RELATED、BROAD_CHANGE、UNKNOWN_CHANGE、UNVERSIONED_RUNTIME_INPUT。APP_DEFERRED と UNREGISTERED_TEST は各4件、UNKNOWN_DEPENDENCY は3件。direct では gap が常に全件化を意味するわけではない。例えば1件でも insufficient。追加件数を gap だけで推定せず、選定規則は維持した。52264895154 は DEPENDENCY_INPUT_CHANGED で旧環境の解析を行えない。

## 全件 Planner

CI で isFullPlanExecution が真なら差分グラフを作らない。静的台帳、収集、前後の入力照合、全件キーと manifest の照合は残す。非PRの changeDecision は従来どおり null。意図的な省略は GRAPH_SKIPPED_BY_POLICY、解析失敗は GRAPH_UNAVAILABLE として区別する。PR とローカルのグラフは維持。既存の同一入力の Inventory 共有、Collection 共有も維持。永続キャッシュは追加しない。

Cloud の Node 24.24.0 で同じ基準SHAを base と head に指定し、captureGitSnapshot の後、各回新規プロセスで performance.now() により mergeImpactGraphs(null) と mergeImpactGraphs(buildSnapshotInventories(capture)) の区間を順に計測した。旧は59.694 / 47.691 / 47.589秒、新は0.408 / 0.394 / 0.450 **ミリ秒**。中央値で47.69秒の処理を省いた。旧は3回とも3967ノードでdigest一致。先頭は別の Inventory 計測と一部重複。CPUプロファイルでは TypeScript の型比較とシンボル解決が上位。Inventory単独は62.669 / 64.227 / 64.988秒で出力は全てバイト一致。これらはActions全体の短縮実績ではない。回帰試験は変更前に2件失敗し、変更後は関連82件成功。

## Integration の分割候補

52357369514 の receipt は63ファイル498件、runner依存0件、全件成功、flaky 0、journal 498件、残存コンテナ等なし。最長は sessionAccess.integration.test.ts の合計54.73秒。ユーザー作成、実JWT認証、fixtureの記録とcleanupをケースごとに実行する。同一DBのworkerは1のままとする。

ファイルを登録数降順、同数はパス昇順で並べ、合計登録数の少ない順に割り当てた。下表は Vitest diagnostic.duration を合計した最も重い区画の秒数。実行時間の予測には起動、収集、転送、環境差の考慮が必要。右端は同じ実行の時間を先に知っていた場合の参考値。

|Run|1台|2台|3台|4台|時間順3台|
|---|---:|---:|---:|---:|---:|
|52273281843|100.8|52.9|43.8|43.8|43.8|
|52264895154|819.6|415.3|281.2|223.8|274.3|
|52342704128|792.5|399.6|270.7|216.7|265.3|
|52357369514|947.4|477.2|324.4|258.3|317.1|
|52230224787|866.5|435.1|297.7|218.5|289.0|
|52296798560|1158.6|583.4|394.1|315.9|387.7|

少数の68件では最大57秒の削減余地に対して起動だけで66秒。広範囲では3台で時間順との差が約5〜9秒だったため、過去の証跡に依存せず新規ファイルにも使える登録数を候補とした。4台目は DB 起動と転送を追加しても Storybook・Isolated が先に限界となりやすい。

## ブラウザと単体テスト

|Run|Storybook stage|Isolated 起動 / Next.js build / browser|
|---|---:|---|
|52227714959|53|対象外|
|52273281843|302|165 / 52 / 121|
|52264895154|669|66 / 46 / 435|
|52342704128|838|100 / 70 / 668|
|52357369514|833|104 / 45 / 522|
|52230224787|559|100 / 39 / 477|
|52296798560|583|103 / 42 / 538|

単位は秒。Storybook は e2e-verify の開始から終了まででビルドを含む。どちらも fullyParallel、2 workers、失敗時のtrace保持・screenshot撮影。52357369514 では仮に Integration をゼロにしても plan 246 + Storybook 975 + gate 77 で1298秒を要する。分割を増やす前に Storybook のプロセス数、Isolated の認証・fixture、Next.js 成果物の転送時間を切り分ける。診断情報の削除やテストのカバレッジ縮小は行わない。

## 実験の運用

Planner が integration、integration-2、integration-3 の計画を固定順に生成する。180件以下なら1台、181〜360件は最大2台、それ以上は最大3台。ファイルが少なければ空の job は起動しない。補助登録や runner 依存がある場合は1台に戻す。実行グループの完全性を分割前後の全体で確認し、runner 依存の閉包は各 job で照合する。shared-seed は従来の PC / スマホ分離を保つ。

失敗時は先に Test の plan と各 worker の結果を確認する。gate では manifest を再構築し、必要な全 job の成功、各 plan・receipt・envelope、run ID、attempt、verification ID、開始終了時の入力、全キーの過不足を照合する。異なる attempt を混ぜないため、再検証は Re-run all jobs を使う。分割を戻す際は workflow と schema、計画、集約を含む分割コミット単位で戻す。

[少数PR 52473432642](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52473432642) は 4287e8a で成功、11分18秒、Runner合計1754秒。plan 178秒（台帳45.0、収集5.2、選定84.5）、Storybook 150秒、Unit 572秒、gate 92秒。1件の直接選定でIntegrationとIsolatedは空。全件の最適化を使わない経路なので短縮率は算出しない。

Cloud の Unit 抽出計測は getTestProjects の unit / unit-dom / component 各配列から先頭と以降24件ごとのファイルを選び、通常の vitest.config.ts を使った。3、4、4、3、3、4 workers の順で各29ファイル261件成功。3 workers は 45.01 / 45.31 / 41.38秒、4 workers は36.69 / 33.22 / 41.02秒。中央値は18.5%短縮したが4 workers は範囲が7.80秒あり、Actions の全件での差は未確認。UTC と Asia/Tokyo、プロセス分離、DB接続禁止を維持し、worker 固定は保留した。

基準SHAの e2e/ledger/execution-groups.json は空配列。分割時に executionGroup で確認するのは全体の選択閉包であり、同一DB・順序の契約はない。将来スイートに共有状態が必要なら、分割前に同一ファイルへまとめるか分割を停止する。361件の合成fixtureを3台に割り振り、manifestとVitest結果・receiptを実際に再照合。欠落・余分・skip・owner違い・計画違い・verification ID重複・attempt違い・キー改変の8種類を拒否する。関連17ファイル264件、型検査、Biomeのローカル検査に成功した。

[広範囲PR 52475079118](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52475079118) は3e5dd65bで835件、22分31秒、Runner合計4877秒。gate は成功したが15分未達。plan 194秒（台帳47.7、収集5.2、選定93.2）、Unit 555秒、Integration 548 / 688 / 642秒、Storybook 683秒、Isolated 1055秒、gate 87秒。Isolated が最長で、起動118秒、Next.js 68秒、ブラウザ703秒。Integration は3台合計1878秒を要した。各166件成功、journal各166件、20 / 21 / 22ファイル。3つのreceiptの全498キーがmanifestの各担当と元のIntegration全件に一致し、ファイル重複なし。3つの異なるverificationIdと環境runId、全cleanup完了を確認した。

[独立したWorker比較 52476242489](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52476242489) は同じSHA、ubuntu-24.04。Storybook 255件は2 / 3 / 4 workersで640 / 702 / 533秒。Isolated 4 workersでは1件が正常終了せず証跡照合が失敗したため不採用。これらは専用コマンドの時間で、通常PRのgateを含まない。
