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

CI で isFullPlanExecution が真なら差分グラフを作らない。静的台帳、収集、前後の入力照合、全件キーと manifest の照合は残す。非PRの changeDecision は従来どおり null。意図的な省略は GRAPH_SKIPPED_BY_POLICY、解析失敗は GRAPH_UNAVAILABLE として区別する。通常の PR とローカルのグラフは維持。環境規則に直接一致する PR の例外は後述。既存の同一入力の Inventory 共有、Collection 共有も維持。永続キャッシュは追加しない。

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

Planner は Integration が180件を超えた場合に最大2台、360件を超えた場合に最大3台に分ける。Isolated は60件、Storybook は140件を超えた場合に最大2台に分ける。ファイルが少なければ空の job は起動しない。補助登録や runner 依存がある場合は1台に戻す。実行グループの完全性を分割前後の全体で確認し、runner 依存の閉包は各 job で照合する。shared-seed は従来の PC / スマホ分離を保つ。

失敗時は先に Test の plan と各 worker の結果を確認する。gate では manifest を再構築し、必要な全 job の成功、各 plan・receipt・envelope、run ID、attempt、verification ID、開始終了時の入力、全キーの過不足を照合する。異なる attempt を混ぜないため、再検証は Re-run all jobs を使う。分割を戻す際は workflow と schema、計画、集約を含む分割コミット単位で戻す。

[少数PR 52473432642](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52473432642) は 4287e8a で成功、11分18秒、Runner合計1754秒。plan 178秒（台帳45.0、収集5.2、選定84.5）、Storybook 150秒、Unit 572秒、gate 92秒。1件の直接選定でIntegrationとIsolatedは空。全件の最適化を使わない経路なので短縮率は算出しない。

Cloud の Unit 抽出計測は getTestProjects の unit / unit-dom / component 各配列から先頭と以降24件ごとのファイルを選び、通常の vitest.config.ts を使った。3、4、4、3、3、4 workers の順で各29ファイル261件成功。3 workers は 45.01 / 45.31 / 41.38秒、4 workers は36.69 / 33.22 / 41.02秒。中央値は18.5%短縮したが4 workers は範囲が7.80秒あり、Actions の全件での差は未確認。UTC と Asia/Tokyo、プロセス分離、DB接続禁止を維持し、worker 固定は保留した。

基準SHAの e2e/ledger/execution-groups.json は空配列。分割時に executionGroup で確認するのは全体の選択閉包であり、同一DB・順序の契約はない。将来スイートに共有状態が必要なら、分割前に同一ファイルへまとめるか分割を停止する。361件の合成fixtureを3台に割り振り、manifestとVitest結果・receiptを実際に再照合。欠落・余分・skip・owner違い・計画違い・verification ID重複・attempt違い・キー改変の8種類を拒否する。関連17ファイル264件、型検査、Biomeのローカル検査に成功した。

[広範囲PR 52475079118](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52475079118) は3e5dd65bで835件、22分31秒、Runner合計4877秒。gate は成功したが15分未達。plan 194秒（台帳47.7、収集5.2、選定93.2）、Unit 555秒、Integration 548 / 688 / 642秒、Storybook 683秒、Isolated 1055秒、gate 87秒。Isolated が最長で、起動118秒、Next.js 68秒、ブラウザ703秒。Integration は3台合計1878秒を要した。各166件成功、journal各166件、20 / 21 / 22ファイル。3つのreceiptの全498キーがmanifestの各担当と元のIntegration全件に一致し、ファイル重複なし。3つの異なるverificationIdと環境runId、全cleanup完了を確認した。

[独立したWorker比較 52476242489](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52476242489) は同じSHA、ubuntu-24.04。Storybook 255件は2 / 3 / 4 workersで640 / 702 / 533秒。Isolated 4 workersでは1件が正常終了せず証跡照合が失敗したため不採用。これらは専用コマンドの時間で、通常PRのgateを含まない。

## 再調整

[再計測 52478522139](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52478522139) は d59306a1 で21分48秒、Runner合計4709秒、plan 202秒、Integration 667 / 483 / 664秒、Isolated 729秒、Storybook 951秒、gate 73秒。planner の待ちは72秒、Quality は最大104秒。別実験と重なったため待ち時間も含めて解釈する。

### ブラウザとUnitの比較

3e5dd65b を固定した ubuntu-24.04 上で [1回目](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52476242489)、[2回目](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52478110525)、[Storybook 3回目](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52479572823) を実施。表はコマンドの実時間と、セットアップを含むjob実時間。待ちは除外した。3回目のjobには意図的な失敗を検出する別工程を含む。全て秒単位。

|対象|workers|コマンド|job|採否|
|---|---:|---|---|---|
|Storybook|2|640 / 811 / 634|695 / 870 / 730|基準|
|Storybook|3|702|766|初回で改善せず保留|
|Storybook|4|533 / 503 / 696|578 / 566 / 802|CIの合成候補|
|Isolated|2|981 / 605|1047 / 686|維持|
|Isolated|3|912 / 1019失敗|978 / 1091|不採用|
|Isolated|4|806失敗 / 677|871 / 733|不採用|
|Unit|2|596|629|保留|
|Unit|3|544 / 843|583 / 883|固定しない|
|Unit|4|460失敗 / 434|492 / 465|固定しない|

Storybook は毎回255件成功。4 workers でコマンド中央値640.44→532.55秒（16.8%短縮）、最大811.12→695.72秒。3回目は逆転した。job中央値730→578秒。3回目にはテスト本体の後で両構成とも意図的な assertion 失敗を発生させ、終了コード1、専用のエラー文、失敗1件、非空のtrace.zipとPNGを確認した。この結果で GitHub Actions の検証を4 workersにする候補を試した。

Isolated の失敗は2回とも chromium の session-reschedule.spec.ts で、82件中81件成功、journal 82件。Unit の4 workers の失敗は sessionDetailReschedule.test.tsx で「再調整を始める」ボタンが見つからなかった。同じ機能だが共通原因は未確定。再実行で成功扱いにはしない。Unit の待ち時間はmatrix同時実行数制限を含み初回581〜770秒、2回目570〜692秒。ブラウザ各jobは1〜3秒待ち。

### Isolatedの分割とPlanner

Isolated は初期化・Next.jsビルドだけで約100〜190秒を要するので、60件を超える場合のみ2台を候補にする。ファイル単位で両project・全repeatを同居させる。依存または補助登録があれば単一台に戻す。Playwrightの再収集、テストリスト照合、各DBのfixtureとactor証跡、cleanup、個別のartifact照合は従来どおり。

direct PR では、変更前後いずれかのパスが base または current の alwaysFull / databaseWide の isEnvironment 規則に直接一致すると、traceImpact は変更元を必ず含むので全 non-app 登録が既に必須になる。このときのみ差分グラフを省き、全 non-app キーと要求集合を再照合して不一致なら失敗にする。グラフ由来の詳細理由は得られない。間接的な影響、環境以外の広範囲規則、類似パスは従来どおり解析する。ローカルの関連18ファイル283件、型検査、Biomeが成功した。


## Integration の同一コミット比較

3e5dd65b の同一498件を、各 Runner の専用 DB と既存の検証入口で実行した。下表は Actions Jobs API によるセットアップ込みの job 時間。最大は最も遅い Runner、合計は Integration の Runner 使用時間。単位は秒。

|Run|1台|2台 最大 / 合計|3台 最大 / 合計|
|---|---:|---:|---:|
|[52476468708](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52476468708)|1130|728 / 1381|675 / 1970|
|[52478064992](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52478064992)|1214|607 / 1211|678 / 1824|
|[52480007872](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52480007872)|1079|922 / 1615|666 / 1584|
|中央値|1130|728 / 1381|675 / 1824|

2台の中央値は35.6%短縮、Runner合計は22.2%増。3台は2台より中央値がさらに53秒短いが、Runner合計が443秒増える。2台の3回目は1台の job が922秒かかり、分割数が同じでも Runner 間の差が出た。組み合わせ候補には2台を選んだ。

[835件の組み合わせ 52482083196](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52482083196) は最初のjob開始からgate終了まで19分19秒、Runner合計82分38秒。Planner は112秒、選定は5.74秒。Storybook は4 workersで946秒となり、最長のjobだった。次の候補はStorybookを2台に分け、各台2 workersで実行する。通常のPlaywrightの設定と失敗時のtraceおよびスクリーンショットを使用する。環境の rename の旧パスと databaseWide 規則でも全 non-app キーを要求する回帰テストを追加した。

3回とも pnpm キャッシュは復元成功。18 jobで全件計画、収集、元の498キーのdigestが同じだった。各jobが担当分のファイル選択を既存の検証入口で照合し、全件成功とcleanup完了を記録した。

### Unit の分割候補

Cloud で同じ29ファイル実行分・261テストをVitestのネイティブshardで比較し、結果をproject名とファイルパスの組で照合した。UTCとAsia/Tokyoを含む5 projectの集合は1 / 2 / 3分割で一致し、重複は0だった。各構成の計測は1回。下表はコマンド全体の秒数。最大が同時実行時の目安、合計が利用時間の目安になる。

|分割数|各区画|最大|合計|
|---|---:|---:|---:|
|1|47.70|47.70|47.70|
|2|31.97 / 32.55|32.55|64.52|
|3|27.33 / 22.04 / 25.82|27.33|75.19|

抽出したテストとCloudでの結果なので、Actions全件の短縮率は未測定。分割にはjobとセットアップを追加するため、PRの構成には入れていない。Unitの4 workersで失敗したログでは、エラー表示後に次の操作へ進んだ時点で送信ボタンが「再調整を始めています...」の状態だった。送信可能な名前に戻ってから押すようにテストを直し、同じ設定で該当5テストが成功した。Isolated側の同じ機能の失敗については、失敗したブラウザステップを公開証跡から特定できなかった。

## ブラウザの同一コミット比較と組み合わせ

[専用比較 52525285448](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52525285448) は f804bc38 固定。既存の検証入口で再収集・実行・結果照合を行い、独立Runner間で同じ収集・全件計画・キーのdigestを得た。表はjobログの最初から最後まで。待ち時間を含まない。すべて初回計測。

|Storybook の構成|件数|job 秒|最長|合計|
|---|---|---|---:|---:|
|1台 × 4 workers|255|721|721|721|
|2台 × 2 workers|128 / 127|383 / 437|437|820|
|2台 × 4 workers|128 / 127|555 / 407|555|962|
|3台 × 2 workers|85 / 85 / 85|425 / 363 / 313|425|1101|

2台 × 2 workers は、1台 × 4 workers より最長jobが284秒短く、使用時間は99秒増えた。3台に増やした場合は、さらに12秒短縮するために281秒増えた。2台とも2 workers を候補にした。失敗時のtraceとスクリーンショット設定は従来どおり。

|実行|件数|最初のjobからgate|Runner合計|Integration最長|Isolated最長|Storybook最長|
|---|---:|---:|---:|---:|---:|---:|
|[広範囲PR 52525754413](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52525754413)|835|18:45|80:38|15:18|9:19|10:09|
|[全件経路 52525981002](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52525981002)|1137|17:51|107:01|14:08|13:44|9:33|

同じ663b1731を使用。上表はjobログ時刻による概算。Runner割当待ちを分離するため、最初のjob開始を起点とした。全件計測は専用ブランチで全件イベントを再現し、定期実行のPlanner・各owner・gateの入口を使用した。正式なdispatchやリリース証跡の計測対象からは除外した。どちらも最終gate成功。manifestと各receiptを照合し、全キーに重複・不足なし、同一attempt、DBの各run IDが異なり、cleanup完了を確認した。

広範囲PRのPlannerは89秒、内訳は台帳40.57秒、収集4.33秒、選定4.49秒。2台のIntegrationでは同じ249件でもテスト実行部分が646 / 487秒、DB起動が121 / 107秒。全件ではテスト実行434 / 597秒、DB起動69 / 111秒。分割数と件数が同じでも遅い台が入れ替わった。Isolatedの2台ではブラウザ実行がPRで204 / 296秒、全件で225 / 462秒。Next.jsのビルドは47〜70秒だった。ジョブ全体の最大値を使い、均等件数から所要時間を推定しない。

同じ専用比較で Isolated 82件を1台と2台で実行した。1台2 workers は911秒。2台2 workers は564 / 687秒で、最長が24.6%短縮し、Runner合計が911→1251秒（37.3%増）。全82件が成功し、DBのcleanupが各台で完了した。1回比較のため、PRと全件の結果も併記する。Storybook 比較の GNU time による最大RSSは約1.9〜2.1 GiB、Isolatedは約2.4〜2.8 GiB。コマンドの計測なので、DBコンテナや各ブラウザを合計したメモリではない。fixture単位のCPU・累積DB時間は収集していない。

### 小規模PRとUnitの再計測

[小規模PR相当 52527065018](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52527065018) は候補コードに README のみを追加し、PRイベントを再現した。E2Eは固定Storybookの1件、ほかのE2E jobはskip、最終gate成功。最初のjob開始から16分59秒、Runner合計28分08秒。Planner 211秒、Unit 878秒、gate 74秒。起動要求から最初のRunnerログまでの待ちは約102秒。E2Eが小さくてもUnitの所要時間に左右されることが確認できた。

[Unit 全件の分割比較 52529508216](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52529508216) は同じ e46ddc7c と既存のVitest設定、CI変数を除いた通常の品質検査と同じコマンド環境で実施。全6 jobが成功し、比較jobで全594ファイル実行分をproject × ファイルの組で確認。1 / 2 / 3分割に重複・欠落がなく、UTCとAsia/Tokyoの5 projectをすべて含む。jobログ時刻による秒数。

|Unit構成|各jobのファイル実行分|最長|Runner合計|
|---|---|---:|---:|
|1台|594|539|539|
|2台|297 / 297|499|731|
|3台|198 / 198 / 198|305|713|

2台の一方は232秒で、同じ件数でも267秒の差があった。1回の比較では3台が速かった。候補では追加のRunnerを1台に抑える2台構成を、単一Unitが律速だった小規模PR相当でも確認する。ローカルの標準入口は全件のまま。環境とタイムゾーンは従来のproject設定を使用する。


## 再調整後の構成

[Integration 3台のPR 52529150344](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52529150344) も同じ835キーで最終gate成功。既存の広範囲PRと収集・全件計画・有効計画のdigestが一致した。各ownerの実行キーに欠落・重複がなく、専用DBのrun IDとcleanupを個別に確認した。

|広範囲PR|Integration 最長 / 合計|Isolated 最長|Storybook 最長|Unit|最初のjobからgate|Runner合計|
|---|---:|---:|---:|---:|---:|---:|
|2台 52525754413|918 / 1623|559|609|633|18:45|80:38|
|3台 52529150344|614 / 1588|824|632|889|16:58|95:25|

秒と分:秒。ログ時刻で概算。3台の方がこの組み合わせでは1分47秒短く、全job合計は14分47秒増えた。同一対象の専用比較でも、最長jobは3台で666〜678秒、2台で607〜922秒だった。15分への余裕を確保するため、360件を超える計画で3台を使う。全体の所要時間は Isolated や Unit にも左右されるので、Integration の短縮率をそのまま全体には適用しない。

Browser の同時実行制限により、3台×2 workers のStorybookは一部で433〜445秒、Isolatedの専用比較は561〜763秒待機した。表のjob時間から待機は除いている。最初のjob開始から完了を測る表には、後続jobの待機が含まれる。

Unit はCIの完全なテストスイートをVitestの固定2分割で実行する。両方が通ることがQualityの条件になる。固定マトリクスとCLI引数を回帰テストで照合し、不正な番号は拒否する。配布するテスト設定やテストのAssertionは変更しない。Cloud の初回ローカルCLI検証では同じ負荷条件を再現できず、日程再調整とチャンネルテンプレートのテストが失敗した。後者は保存中の表示から切り替わる前の失敗で、タイムアウトは変更していない。実際のRunner上で、全594ファイル実行分の検証と、小規模PR相当の両Unit検査を確認した。

## 計測の再現と制約

- 通常のPRでは GitHub Actions の Test workflow を使い、成功したrunの Jobs APIから `created_at`、`started_at`、`completed_at` を取得する。workflow全体の経過、jobの待ち、jobの実行時間合計を別々に記録する。ログしか取得できない場合は、最初と最後のログの時刻で近似したと明記する。
- 同じSHA、Runnerラベル、依存・ブラウザのバージョン、登録集合を固定する。manifestのfullPlan、fullCollection、effectivePlanのdigestを比較し、active ownerごとにreceiptのキー、verification ID、run/attempt、DB run IDとcleanupを照合する。分割候補では、必要な全キーを各receiptが重複なく覆うことを確かめる。
- キャッシュはpnpmの復元結果を個々のjobで記録する。今回の主要比較はpnpm復元成功で、毎job新規のDBとブラウザ。Dockerやホストの内部キャッシュ、CPU世代、fixture単位のCPUやメモリ、失敗率の分布は固定・計測できていない。サンプルが少ないためp95は掲載しない。
- 全件・小規模PR相当のベンチでは、本物のActions Runner上でイベントfixtureと実際のPlanner、runner、aggregateを使用した。スケジュール起動や公開PRのイベント自体を計測した値とは分ける。CloudでDockerとSupabase CLIが使えず、DBを使う検証はActionsで実施した。
- Unitの2分割を検証する実験用の狭いPR起動ファイルで新しいIntegration ownerを登録し忘れた。run 52530989926で両Unit jobとStorybookが成功したが、gateがjob結果の不一致を拒否した。公開PRの通常workflowとは別の設定ミスで、通常workflowのjob定義を元に実験用ファイルを作り直した。
- CloudのUnit確認では再調整テストの待機修正を入れる前に2件、入れた後にチャンネルテンプレートの別の1件が失敗した。後者についてテスト条件は変更せず、Actions上の結果を併記する。キャッシュや環境による変動も含め、失敗は時間比較の成功サンプルと区別する。

## 最終候補の検証

|経路|E2E件数|起動から完了|最初のjobからgate|最初の待機|Runner実行合計|
|---|---:|---:|---:|---:|---:|
|[小規模PR相当](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52532617651)|1|10:49|10:45|0:03|23:18|
|[Storybook部分選択PR相当](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52533712422)|155|13:02|12:58|0:03|45:03|
|[広範囲PR Test](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52532338821)|835|15:06|15:02|0:03|89:16|
|[全件経路](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52532437824)|1137|17:08|17:04|0:03|102:51|

Actions APIの時刻で集計。起動から完了はrunの作成から完了更新まで、Runner実行合計は成功した各jobの開始から完了までの合計。job途中の待機やartifact転送はrunner内の処理時間に含まれる。広範囲PRのログ時刻では最初のjob開始からgate完了が14分58秒（合計88分37秒）だった。計測起点とjobの前後処理が異なるため、目標の判定には待機込みの15分06秒を使う。小規模と部分選択の実験は15分未満。広範囲PRの安定した15分未満は未確認。

広範囲PRの最大job時間はPlanner 118秒、Integration 675秒、Isolated 597秒、Storybook 597秒、Unit 311秒、gate 83秒。Unitは両方で297ファイルずつ、合計594ファイル実行分・5400テスト（5393成功、既存7スキップ）。小規模PR相当の旧構成は最初のjobからgateまで16分59秒。Unitの2台は273秒と312秒だった。小規模PRの新構成ではgate待ち178秒を含む。全件経路ではIntegrationの後続jobに最大150秒、Isolatedに最大161秒のRunner待機があった。同時に流した実験もあるため、環境固有の性能差としては扱わない。

### Runner割り当ての採否

- **Integration 最大3台**。180件以下は1台、181〜360件は最大2台、361件以上は最大3台。同一498件の専用比較では、2→3台で最長job中央値728→675秒、Runner合計1381→1824秒。広範囲PRの比較では最長jobが918→614秒、全体が18分45秒→16分58秒、Runner合計が80分38秒→95分25秒（ログ計測）。追加コストを大きい計画に限定する。
- **Isolated 最大2台、各2 workers**。専用82件の比較では911→687秒、合計911→1251秒。3・4 workersで失敗した構成は見送った。ファイルをまとめて各台に割り当て、DBとアプリはRunnerごとに起動する。
- **Storybook 最大2台、各2 workers**。255件の1台×4 workersとの比較で最長721→437秒、合計721→820秒。3台×2 workersでは追加281秒のRunner時間に対し最長の差は12秒。
- **Unit 2台**。同一594ファイル実行分の比較で最長539→499秒、合計539→731秒。3台は305秒・合計713秒だったが、1試行でRunner性能差が大きく、通常構成は追加1台とした。小規模と広範囲で2台の実行を確認した。

### 部分選択と分割の照合

Storybook登録ファイルとFeedbackDetailHeaderへのコメント差分を持つbase/headでPRイベントを再現し、通常の変更影響分析から実行した。全255件中、選定と必須smokeを合わせた153キーが77件と76件に分かれた。元の未分割選定と完全一致。選定されたファイルに同居する未選定35件は、両Playwright reporterの実績に0件だった。Isolated2件を合わせた155キーに欠落・重複・余分がなく、最終ゲートが通過した。同一ファイル内に意図的に失敗する未選定ケースを置く回帰テストでも、実際のPlaywright CLIと再収集を通して選定144件だけが実行されることを確認した。

### 残る課題

広範囲PRでは、等しい登録件数でもIntegrationのジョブ時間差が大きい。次は同一ソースの連続計測で待機と分離し、時間順のファイル配分やfixtureの内訳を比較する。Isolatedの同時実行時の失敗原因と、ビルドを共有したときの転送込みの効果は未確定。永続Inventoryキャッシュ、実行時の動的matrix、Playwright代替は採用していない。既存の変更影響分析のcoverage gapを維持し、全件経路の成功で補う。

## 広範囲PRの3回比較

| Test run | 起動から完了 | 最初のjobからgate | 最初の待機 | Runner実行合計 | 最長job |
|---|---:|---:|---:|---:|---|
| [52532338821](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52532338821) | 15:06 | 15:02 | 0:03 | 89:16 | Integration 11:15 |
| [52585737598](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52585737598) | 16:40 | 16:37 | 0:03 | 96:22 | Isolated 13:25 |
| [52589455143](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52589455143) | 14:58 | 14:53 | 0:04 | 83:08 | Integration 11:16 |

Actions APIの時刻。同じRunner構成と835件の計画を使った。2回目と3回目はGitツリーも同じ。3回目は失敗したjobのやり直しではなく、全jobを起動した新しいPR runで、同一attemptの7つの証跡・835キー・専用DBのcleanupを確認した。初回と2回目の間に加えた変更は文書とゲートの回帰テストのみ。一部のrunと独立ベンチが並走し、ホスト性能やDocker内部の状態までは固定していない。

起動から完了までの中央値は15分06秒、範囲は14分58秒〜16分40秒。Runner実行合計の中央値は89分16秒、範囲は83分08秒〜96分22秒。実際の広範囲PRでは3回中1回が15分未満だった。安定して15分未満という目標は未達。16分40秒の回ではIsolatedの2台に8分11秒と13分25秒の差があり、遅い方はDB起動122秒、Next.jsビルド66秒、ブラウザ実行438秒だった。

### Isolatedのファイル別計測と配分シミュレーション

過去5 runのIsolated証跡を調べた。公開receiptはキー・成否・cleanupを保持しており、ファイル単位の時間を復元するためのduration項目は保存していない。41件ずつを同じファイル構成で実行した過去6 runのジョブログでは、ブラウザ実行が1台目189〜281秒、2台目296〜460秒。全回で2台目が遅く、差は52〜226秒だった。

[ファイル計測 52589726032](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52589726032) では、固定SHA上で現行の件数配分を2回ずつ実行。専用DBとPlaywright 2 workersを使用し、既存の検証入口で全82キーとcleanupを照合した。Playwrightの非公開JSONから登録パス・テスト数・durationの合計のみをログ出力した。ブラウザ実時間は1回目187 / 433秒、2回目193 / 364秒。8件の session-journey.spec.ts はテスト時間合計が400 / 334秒、20件の session-detail.spec.ts は158 / 169秒。同じテスト件数で同じ重さとは仮定できない。

片方の計測からファイルの時間を大きい順に割り当て、もう片方で評価した。各ファイルのテスト時間合計に、担当Runnerのブラウザ実時間と担当テスト時間合計の比を掛けてから加算した。これで元の配分の推定値は各Runnerの実時間と一致する。ファイル移動後の並列効率、DB競合、ビルドなどは再現しない。

| 重みの元 → 評価 | 件数配分のブラウザ秒 | 時間配分の推定秒 | 遅い側の推定差 |
|---|---:|---:|---:|
| 1回目 → 2回目 | 193 / 364 | 267 / 289 | 75秒短縮 |
| 2回目 → 1回目 | 187 / 433 | 317 / 302 | 116秒短縮 |

生のテスト時間合計を重みにしても、同じ評価で71〜114秒の短縮見込みだった。既存の分離性とゲートを維持して実Runnerの比較に進む根拠にはなる。新規ファイルや登録数の変化がある計画で採用する場合は、推定値に依存せず現行の件数配分へ戻す。

### Isolatedの実Runner A/Bと最終判断

[件数配分と時間配分のA/B](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52592276827) は、同じSHA・Runnerラベル・2 workersで各方式を同じrunの独立Runner上に配置した。時間配分は2回のファイル計測から得た正規化後の時間を平均して使用。全4 jobでpnpm復元に成功した。どちらも同じ82キーと同じ収集・全件計画digestを使い、各台でrunnerによる再収集、実行結果、専用DBのcleanupを照合した。

|方式|各Runnerの件数|ブラウザ実行秒|job実行秒|最長job|Runner実行合計|
|---|---:|---:|---:|---:|---:|
|件数配分|41 / 41|205 / 336|464 / 597|9:57|17:41|
|時間配分|30 / 52|222 / 404|471 / 764|12:44|20:35|

表はjobログ最初から最後の概算、Runner待機を除く。時間配分は最長jobが167秒延び、Runner実行合計も174秒増えた。遅い方のブラウザ実行は68秒延び、DB起動は107→131秒、Next.jsビルドは45→74秒だった。ブラウザ区間でもシミュレーションの短縮は再現しなかった。時間配分の候補は1回の対照実験なので一般的な性能差は断定せず、現在の件数配分を維持する。

広範囲PRは同じ設定で14分58秒〜16分40秒だった。最遅jobはIntegrationとIsolatedの間で入れ替わる。次の候補は、Isolatedを2 workersのままファイル・fixtureごとの待ちを繰り返し計測し、負荷が高いケースの重複した起動や状態確認を調べること。時間表の追加だけではRunner間の実行差を解消できない。

## pgTAP と統合テスト（2026-12-30）

DB だけで決まる統合テスト29件と同じ条件を `supabase/tests` の pgTAP でも書き、同じコンテナの専用 Supabase で両方を流した。統合テストは各3回、pgTAP は各5回。

|対象|統合テスト|pgTAP|
|---|---:|---:|
|29件ぶん（pgTAP は5ファイル228検査）|60.0 / 60.3 / 61.1秒|約0.25秒|
|1件ぶんの平均|2.1秒|約0.01秒|

pgTAP の全7ファイル253検査は、コンテナへのコピーと拡張の用意を含めて0.8〜1.1秒。CI の `E2E integration` 3台で増えた時間は [1回目](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52769429544) が各約1.0秒で、同じ3台の統合テストは 400 / 410 / 406秒だった。

差の大半は、画面や HTTP を通すことではなく、統合テストの準備と後始末。同じ29件の1件あたりの内訳は、準備（利用者の作成とログイン・行の作成・記録）1.25秒、本文0.15秒、後始末0.75秒で、1件に約280回の HTTP の要求がある。DB だけで完結する14件の本文は0.02秒だった。

pgTAP では確かめられないもの: 本物のトークンでのログイン、API の応答への変換とエラーのコード、Server Action の文言と再検証、画面に渡す形への組み立て。pgTAP はロールとトークンの中身を SQL で切り替えるので、これらは統合テストに残す。

## 統合テストの準備と後始末の軽量化（2026-12-31）

利用者の作成とログインを同時に進め、後始末の読み取りを表と列ごとの1回にまとめた。同じコンテナ・同じ専用 Supabase で、`e2e/fixtures` だけを直す前と直した後に差し替えて続けて流した。

|対象|直す前|直した後|
|---|---:|---:|
|4ファイル61件の合計|137.4秒|58.3秒|
|1件の平均|2.25秒|0.96秒|
|1件の HTTP の要求|283回|144回|
|日程の fixture の、利用者の作成とログイン（中央値）|1.05秒|0.37秒|
|日程の fixture の、行の作成（中央値）|0.07秒|0.05秒|
|日程の fixture の、後始末（中央値）|0.64秒|0.26秒|

CI の `E2E integration` 3台のテスト実行部分の合計は、直す前の3回が1216 / 919 / 1035秒、[直した後の1回目](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52788729315) が625秒。Runner の差が大きいので、短縮の見込みは同じコンテナの比と合わせて読む。

残る時間の大半は、GoTrue のパスワードのハッシュ計算（bcrypt）と後始末の読み取り。`password_hash` に軽い argon2id を渡すと1件あたり約0.13秒縮むが、Node の実験的な API に頼り、ログインの検証も本番と違うものになるので採らなかった。利用者のケース間での使い回しと人数の削減は、台帳の証跡がケースごとの全員と資源の独立を求めるので行わない。

## E2E isolated の内訳と短縮（2026-12-31）

直近12回の CI（範囲の広い PR 9回・全件3回）の `E2E isolated` と `E2E isolated-2` のログから、段ごとの時間を読んだ。単位は秒。

|段|1台目 中央値（幅）|2台目 中央値（幅）|
|---|---:|---:|
|checkout・依存・ブラウザの準備|67（52〜76）|70（58〜76）|
|計画の再列挙と照合|78（57〜91）|66（57〜92）|
|DB の起動|114（68〜128）|110（68〜128）|
|Next.js のビルド|65（42〜70）|53（47〜77）|
|テスト|243（167〜286）|334（286〜513）|
|証跡・後片付け|15（11〜17）|13（10〜20）|
|全体|582（432〜661）|641（558〜908）|

[同じ Runner の中での比較](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52895869412) では、設定を替えて続けて流し、流す順を逆にした Runner と組にした。テスト実行部分の秒数。

|Runner|今の設定|trace なし|trace なし・3 workers|
|---|---:|---:|---:|
|1台目の担当（43件）|222|193|192|
|1台目の担当・逆順|161|138|137|
|2台目の担当（41件）|370|314|309|
|2台目の担当・逆順|332|304|304|

- テスト中の CPU は88〜98%埋まっていた。3 workers にしても速くならない。多いのはブラウザの描画、ログインの検証（GoTrue）、画面の合成の順。
- 1件の準備と後始末は約1〜2秒で、テスト時間の6〜17%。残りは画面を開く・操作・表示の確認。固定の待ち時間は無い。`session-journey.spec.ts` の8件が2台目のテスト時間の約半分を占める。
- `supabase start` はイメージの取得を待つ時間が大半だった。先に取り終えていれば25〜27秒で終わる。
- Next.js のビルドの約65%（28〜39秒）は型検査だった。

確かめる中身を変えずに、次の3つを直した。

1. **イメージの先取り:** 専用 Supabase を使う job は、checkout の直後に裏でイメージを取り始める（`scripts/ci/prefetch-supabase-images.sh`）。失敗しても、`supabase start` が今までどおり自分で取る。
2. **E2E 用のビルドの型検査を省く:** 同じ型を Quality の `typecheck` が検査し、最終ゲートがその成功を必須にしている。本番用のビルドでは省かない。
3. **CI の isolated で trace を記録しない:** CI は raw trace を保存しないので、記録は捨てていた。手元の実行では失敗時に残す。

[直した後の1回目の CI](https://github.com/kotyabuchi-labs/scenario-manager/actions/runs/52899089849) と、直す前の範囲の広い PR 9回の中央値の比較。全体は最初の job の開始から最終ゲートの終了まで。単位は秒。2回目以降の結果は [#470](https://github.com/kotyabuchi-labs/scenario-manager/pull/470) に書く。

|対象|直す前|直した後|
|---|---:|---:|
|DB の起動（1台目 / 2台目。12回の中央値）|114 / 110|25 / 25|
|Next.js のビルド（同上）|65 / 53|18 / 18|
|テスト（同上）|243 / 334|146 / 247|
|isolated の job（同上）|582 / 641|357 / 455|
|いちばん長い job|707|464|
|全体|1010|683|
|Runner の使用時間の合計|5152|4063|

テストの時間は Runner の速さでも変わるので、短縮のすべてがこの変更によるものではない。

ビルドを Runner 間で共有する案は、型検査を省いたビルドが約15秒で終わり、転送と待ちで打ち消されるので採らない。
