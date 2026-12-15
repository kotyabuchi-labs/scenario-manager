# test:e2e-tools を変更の内容で絞る

## Context

`pnpm quality:changed --base <ref>`（`scripts/e2e/qualityChanged.ts` の `runQualityChanged`）は、順番待ちのあと `captureGitSnapshot` で入力を固定し、`runQualityChecks`（`scripts/e2e/qualityChecks.ts`）で `check:ci`・`typecheck`・`test:unit`・`test:e2e-tools` を毎回すべて流す。`test:e2e-tools` は `vitest run --config scripts/e2e/vitest.config.ts`（182ファイル・2776件、手元で約248秒）で、変更が `src/` だけのときも全件を流している。

e2e-tools のテストを全件流して fs の読み取りを記録した。scripts/e2e の外で読むのは `e2e/**`・`.github/workflows`・ルート直下の設定・`package.json`・`supabase/migrations`・`vitest.setup.ts` と `src/**` で、`docs/` を読むテストは無い。`src/` を読むのは次の8ファイルだけだった: criteriaLinks・testClassification・extractors/surfaces・extractors/surfaceLinkButton・sessionFixtures・ciCli・legacySeed・unitDatabaseGuard。

記録の仕掛けが fs・child_process の差し替えとぶつかり、17ファイル（criteria・criteriaCoverage・environmentInputs・fingerprint・gitFixtureConfig・gitSnapshot・githubEvent・githubEventStatic・scheduleCheckSurface・snapshotInventory・source・staticGate・storybookVerificationCli・storybookVerificationServer・surfaceMigrationReplay・trustedRevision）はファイル単位で失敗し、読み取りが記録されていない。これらは静的に読んで、作業ツリーの `src/`・`docs/` を読まないことを確かめた。`criteria.test.ts:130` は `.claude/requirements` を読む（`.claude/**` は全件の側）。`pandaProvenance.test.ts:66-92` はリポジトリの git オブジェクトから `src/styles` を読むが、固定 commit を指すので作業ツリーの変更に左右されない。

そこで、変更が `src/**`（と `docs/**`）だけのときは、e2e-tools を「src を読むと宣言したテスト」と「変えたファイルを import でたどるテスト（`vitest related`）」に絞る。ほかの変更は今どおり全件にする。CI（`.github/workflows/test.yml` の Quality matrix → `scripts/e2e/qualityCheckCli.ts`）は今後も毎回全件を流し、手元で絞った分の取りこぼしを PR で拾う最後の守りにする。

Vitest 3.2.4 の `vitest related` の動き（`node_modules/vitest/dist/chunks/cli-api.BkDphVBG.js` の `filterTestsBySource`）を読んで確かめた。

- 渡したパスがテストファイル自身（`specification.moduleId`）でも、そのテストを選ぶ。だから宣言したテストを related の引数に一緒に渡せば、1回の実行で「宣言したテスト＋import でたどるテスト」を流せる。
- 依存は `transformRequest` の `deps` と `dynamicDeps` からたどる。文字列で書いた dynamic import もたどる。`import type` は変換で消えるのでたどらない。
- `vitest related` は、CLI で何も指定しないと `passWithNoTests` を true にする（`cac` の `runRelated`）。設定ファイルの `passWithNoTests: false` は効かない。0件でも成功で終わり得るので、件数はゲートの側で確かめる。
- related が空で watch でなければ、0件を返す。

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| 絞る条件 | `changedPaths` のすべての path（oldPath・newPath）が `src/` か `docs/` の下にあり、snapshot の `reasons` に `DEPENDENCY_INPUT_CHANGED` が無く、forceFull でも CI でもないときだけ related にする。ほかは全件 | e2e-tools が読むほかの入力（e2e・設定・依存・supabase・.github・scripts/e2e）は、どのテストが使うかを静的に決められないため |
| 版管理外の実入力（`UNVERSIONED_RUNTIME_INPUT`） | paths がすべて `styled-system/` の下なら全件の理由にせず、related の `runtimeInputs`（sources とは別に持つ）として引数に加える。`styled-system/` 以外の版管理外の実入力（`e2e/`・`scripts/`・`src/` などの git 管理外のファイル）が1件でもあれば `UNVERSIONED_OUTSIDE_SCOPE` で全件 | snapshot は生成物を毎回この理由で reasons に入れるので、全件の理由にすると絞り込みが一度も効かない（Batch 2 の区切りのゲート `008afa8072de` で判明）。2026-12-15 の時点で、`styled-system/` の全ファイルを related に渡しても選ばれるテストは0件（9秒）、fs の記録でも読むテストは無い。引数に加えておけば、将来テストが import したときに import のつながりで選ばれる。版管理外の実入力は入力の範囲（`fingerprintPaths.ts` の `INPUT_DIRECTORIES`）の git 管理外のファイルすべてから作られるので、`styled-system/` に限らないと、`e2e/` や `scripts/e2e/` の git 管理外のファイルが変わっても絞ってしまう（Batch 2 の `/review-diff` で判明）。sources と分けるのは、`src/` だけを許すパスの検証と200件の上限を sources に限るため |
| `docs/**` | 絞る側に含める。`docs/` だけの変更は「宣言したテストだけ」を流す。宣言の一覧の意味を「実行時にリポジトリの `src/` か `docs/` を読むテスト」と定める | fs の記録で docs を読むテストは無く、scripts/e2e のコードも docs を import しない（メッセージ中の文字列だけ）。docs はモジュールではないので related には渡さない。将来 docs を読むテストができたら、一覧に足せば済む |
| `.claude/**` | 全件のまま | `requirements:check` などが `.claude/requirements` を読む道具で、将来テストが読むおそれが docs より高い |
| src の削除とリネーム | oldPath が `src/` の下にある `D` と `R` は全件。`C`（コピー）は newPath を追加として扱う | import 先が消えると related が拾えない。`changedPaths` は commit 差分と作業ツリーの差分を並べたものなので、commit で足して作業ツリーで消したファイルも `D` で現れ、全件になる |
| 空の差分 | 全件 | 絞る対象が無く、比較元が成功している保証も無いため |
| CI モードでの `quality:changed` | 全件 | CI は PR の最後の守りなので、絞らない |
| related に渡す量の上限 | sources・runtimeInputs・declaredTests のパスの合計（区切りを含む）が24,000文字を超えたら全件（`TOO_MANY_INPUTS`） | Windows のコマンドラインの長さの制限（約32K文字）を避ける。件数ではパスの長さによって上限を超えうるので、文字数で見る（全体の `/review-diff` で指摘）。生成物の約160件は約5K文字。設定ファイルや環境変数で渡すと vitest.config の形が変わるので、CLI 引数のままにする |
| 判定の形 | 純関数 `decideE2eToolsScope`（入力: changedPaths・reasons・forceFull・mode。出力: `full`（理由と原因の path）か `related`（sources・declaredTests）） | 境界を単体テストで固めるため |
| 宣言の一覧 | `scripts/e2e/e2eToolsSourceReaders.ts`（TS の定数）に、「src か docs を読むテスト」と「ルートを参照するが src・docs を読まないテスト」の2つの一覧を、理由を添えて持つ。「読む」は、作業ツリー・index・HEAD の `src/`・`docs/` を fs か git で読むことと定める。固定 commit の git オブジェクトだけを読むもの（`pandaProvenance`）は読まない側に分類する | TS なら型と import で済み、JSON の schema が要らない。一覧を変えると scripts/e2e の変更になって全件が流れるので、一覧自体の誤りもその回で見つかる |
| 取りこぼしの検査 | 静的な検査のテストで、ルートを参照する書き方（`process.cwd()`、scripts/e2e の外へ出る `new URL(…, import.meta.url)`、外へ出る `import()`・`vi.mock`・`vi.importActual`・`vi.doMock`）を含むテストが、2つの一覧のどちらか一方に必ず載っていることを確かめる。`new URL` の第1引数は文字列リテラルとテンプレートリテラルの両方を見る（`criteria.test.ts:130` は `` new URL(`../../${REQUIREMENTS_DIR}/…`, import.meta.url) ``）。テンプレートの式の部分で解決できないものは「ルートを参照する」側に倒す。ルートを参照しないのに「読まない」一覧に残っている行も落とす | ルートを参照する書き方は約21ファイルと少なく、分類の手間が小さい。src という文字列で探すと、仮のディレクトリに src/ を作るテストが約60ファイルあり、誤検出が多すぎる |
| 静的な検査の限界 | 相対パスの定数で読むもの（例: surfaceLinkButton の `readFileSync(LINK_BUTTON_PATH)`）や、scripts/e2e の非テストモジュールが内部で `process.cwd()` を使うものは見つけられない。見つけられない分は CI の全件で拾う | 実行時に fs を差し替えて監視する案は、Vitest の内部（テストのパスの取得）と node:fs の ESM の束縛に頼るので重く、採らない |
| 検査が効く時機 | テストを足したり変えたりすると scripts/e2e の変更になり、e2e-tools は全件になる。静的な検査も必ずその回で流れる | 一覧が古くなる変更と、それを見つける検査が同じ実行にそろう |
| 実行の引数 | related: `vitest.mjs related --run --config scripts/e2e/vitest.config.ts --reporter=default --reporter=json --outputFile.json=<検査ディレクトリ>/e2e-tools-results.json <sources…> <declaredTests…>`。全件: 今の固定の引数のまま | 全件の引数と package script の照合は変えない。related は同じ入口と同じ config の固定の前置きに、検証済みの path だけを足す |
| 実行の確かめ | related のあと JSON を zod で読み、実行したテストファイルが1件以上あること、宣言したテストがすべて含まれること、すべて `scripts/e2e/**/*.test.ts` であることを確かめる。外れたら e2e-tools の段を失敗にする | `passWithNoTests` が CLI で true になるので、0件の成功を防ぐ。実行した集合を receipt に残せる |
| 引数の安全 | sources は `src/` で始まるもの、declaredTests は `scripts/e2e/` で始まり `.test.ts` で終わるものだけを受け付け、`-` で始まる値は拒む | 引数がオプションと解釈されないようにする |
| 固定コマンドの照合 | 変えない。`test:e2e-tools` の package script は、今の全件のコマンドと一致することを照合し続ける | related は package script を通さず、同じ入口から組み立てる |
| receipt | quality-receipt と `changed.json` の `schemaVersion` を 2 に上げ、`e2eTools` を足す。判定前は `null`。全件は `{ scope: 'full', reason, paths }`（paths は原因の path を最大20件）。絞ったときは `{ scope: 'related', sources, runtimeInputs, declaredTests, executedTests }`（executedTests は成功するまで `null`）。`checks['test:e2e-tools']` の値はそのまま | 絞った成功を全件の成功と取り違えないようにする。quality-receipt を読むコードは無く、子の receipt の照合（`verificationReceipt.ts`・`reconcileSelection`）は変わらない |
| 全件を手元で流したいとき | 新しいオプションは足さない。`--all` か、`pnpm test:e2e-tools` を直接流す | 範囲を小さく保つ（後方互換の層や新しい依存も足さない） |
| CI | 変えない。`qualityCheckCli` は範囲を渡さず、常に全件 | 最後の守り |

## 前提条件

- 要件定義書: なし（開発用の道具の変更で、Codex ハーネスで実装する。`.claude/rules/codex-harness.md`。各 Step の受け入れ基準は、そこに書いたテストとする）
- Step 1-1 は vitest を流す確認なので Codex には任せない。オーケストレータがハーネスの起動前に行い、結果をこの計画に追記してから Codex に渡す
- 台帳と fixture: なし（E2E の入口と契約は変えない）
- リモートの DB への適用: なし
- ゲートの区切り: Batch 1 と 2 は scripts/e2e の道具を変えるので、`quality:changed` は全件の検査（full-required、45分前後）になる。Batch 1 は区切りでまとめ、区切りは Batch 2 にする。Batch 3 は Batch ごとに流す
- 環境: Node 24.12.0、pnpm 10.33.0、Vitest 3.2.4（`node_modules/vitest/package.json`）

---

## Batch 1: 判定の純関数と宣言の一覧

絞るかどうかの判定、引数の組み立て、結果の確かめ方と、src を読むテストの宣言と、その取りこぼしの検査を作る。この Batch ではゲートにはまだつながない。

### Step 1-1. vitest related の挙動を確かめる（コードは変えない）

- [x] 完了

- 満たす criteria: なし（準備）
- 次の3つを手元で確かめ、結果をこの計画の Step 1-3 の下に追記する。
  1. `node node_modules/vitest/vitest.mjs related --run --config scripts/e2e/vitest.config.ts --reporter=default --reporter=json --outputFile.json=<一時パス> scripts/e2e/criteriaLinks.test.ts` が criteriaLinks だけを流し、JSON の `testResults[].name` が絶対パスになること（Windows で区切りが `/` か `\` か）。
  2. `src/` のファイルを1つ渡して import でたどるテストが選ばれること（例: `src/db/types.ts` → sessionFixtures など）。そのときの所要時間（依存をたどる時間を含む）。
  3. 存在しない path だけを渡すと0件で exit 0 になること（`passWithNoTests` が true になるのを確かめる）。
  4. `src/` の下のモジュールでないファイル（`.json`・`.css`・`.md` など）を渡しても失敗しないこと。
- 結果（2026-12-15、オーケストレータが確認。Windows・Vitest 3.2.4）:
  1. `scripts/e2e/criteriaLinks.test.ts` だけを渡すと、その1ファイル（40件）だけが流れ、exit 0・12秒。JSON の `testResults[].name` は `C:/Development/…/scripts/e2e/criteriaLinks.test.ts` のように、区切りが `/` の絶対パス。
  2. `src/db/types.ts` を渡すと、import でたどる11ファイル（214件。ciCli・ciRuntime・legacyProjectRun・legacySeed・qualityChanged・run・runChangedVerification・runLegacy など）が選ばれ、exit 0・29秒（依存をたどる時間を含む）。
  3. 存在しない `src/does/not/exist.ts` だけを渡すと、0件で exit 0・8秒。`passWithNoTests` が true になることを確かめた。
  4. `src/components/elements/Chip/Chip.tsx` と `src/app/globals.css` は、それぞれ宣言の2ファイル（criteriaLinks・testClassification）と一緒に渡すと、その2ファイル（66件）だけが流れ、exit 0・9秒。モジュールでないファイルを渡しても失敗しない。

### Step 1-2. 宣言の一覧と静的な検査

- [x] 完了

- 満たす criteria: なし（受け入れ基準は下のテスト）
- 対象ファイル: `scripts/e2e/e2eToolsSourceReaders.ts`（新規）、`scripts/e2e/e2eToolsSourceReaders.test.ts`（新規）
- 変更内容:
  - `SOURCE_READING_TESTS: readonly { file: string; reason: string }[]`: 実行時にリポジトリの `src/` か `docs/` を読むテスト。初期値は fs の記録で見つかった8ファイル（`scripts/e2e/criteriaLinks.test.ts`・`scripts/e2e/testClassification.test.ts`・`scripts/e2e/extractors/surfaces.test.ts`・`scripts/e2e/extractors/surfaceLinkButton.test.ts`・`scripts/e2e/sessionFixtures.test.ts`・`scripts/e2e/ciCli.test.ts`・`scripts/e2e/legacySeed.test.ts`・`scripts/e2e/unitDatabaseGuard.test.ts`）。sessionFixtures と legacySeed は import でもたどれるが、記録に出たので宣言に残す。
  - `REPOSITORY_ROOT_TESTS_WITHOUT_SOURCE: readonly { file: string; reason: string }[]`: ルートを参照するが `src/`・`docs/` を読まないテスト。理由は「fs の記録で src・docs を読まないことを確かめた（2026-12）」と、何を読むか（例: `.github/workflows`、`e2e/legacy`）を1行で書く。下調べで当たったのは、ciWorkflow・discoveryGuard・environmentCommands・extractors/surfaceDecorativeIcons・fixtureManifest・legacyBaseline・legacyContext・legacyProjectRun・legacyUiCompatibility・nextE2eConfig・pandaProvenance・qualityChanged・runChangedVerification・runnerSelection・storybookVerificationCli・surfaceHistoryCheck と、この検査のテスト自身。正確な一覧は、検査を作ってから出力で決める。
  - 検査（テスト）:
    1. `scripts/e2e/**/*.test.ts`（`scripts/e2e/fixtures/**` を除く。`vitest.config.ts` の include・exclude と同じ）をリポジトリのルートから読み、ルートを参照する書き方を探す。対象は `process.cwd()` と、文字列リテラルで書いた `new URL('<相対>', import.meta.url)`・`import('<相対>')`・`vi.mock('<相対>')`・`vi.importActual('<相対>')`・`vi.doMock('<相対>')` のうち、テストファイルの位置から解決すると `scripts/e2e/` の外に出るもの。
    2. 参照するファイルは、2つの一覧のちょうど一方に載っていること。載っていなければ「`<file>` はリポジトリのルートを参照しています。src/ か docs/ を読むなら SOURCE_READING_TESTS に、読まないなら REPOSITORY_ROOT_TESTS_WITHOUT_SOURCE に理由を添えて足してください」で落とす。
    3. `REPOSITORY_ROOT_TESTS_WITHOUT_SOURCE` に、参照しないファイルが残っていれば落とす（古い除外を残さない）。
    4. 両方の一覧について、ファイルが存在し、include に入る `.test.ts` で、重複が無く、path の順に並んでいること。両方の一覧に載ったファイルは落とす。
    5. 判定のための正規表現と path の解決は、純関数（例: `findRepositoryRootAccess(file, source)`）として `e2eToolsSourceReaders.ts` に置き、合成した入力で単体テストする（当たる例として文字列リテラルとテンプレートリテラルの `new URL('../../…', import.meta.url)`、外れる例として `new URL('./ci.ts', import.meta.url)` のように scripts/e2e の中で済むもの）。
  - 一覧のファイル先頭に、意味（「実行時にリポジトリの src/・docs/ を読む」）、見つけられない書き方（相対パスの定数、非テストモジュールの中の `process.cwd()`）、取りこぼしは CI の全件で拾う前提を書く。

### Step 1-3. 判定・引数・結果の確かめ

- [x] 完了

- 満たす criteria: なし（受け入れ基準は下のテスト）
- 対象ファイル: `scripts/e2e/e2eToolsScope.ts`（新規）、`scripts/e2e/e2eToolsScope.test.ts`（新規）
- 変更内容:
  - 型:

    ```ts
    type E2eToolsFullReason =
      | 'FORCED' | 'CI' | 'SNAPSHOT_REASON' | 'UNVERSIONED_OUTSIDE_SCOPE' | 'EMPTY_DIFF'
      | 'OUTSIDE_SCOPE' | 'SOURCE_REMOVED' | 'TOO_MANY_INPUTS';
    type E2eToolsScope =
      | { scope: 'full'; reason: E2eToolsFullReason; paths: string[] }
      | { scope: 'related'; sources: string[]; runtimeInputs: string[]; declaredTests: string[] };
    ```

  - `decideE2eToolsScope({ changedPaths, reasons, forceFull, mode, declaredTests })` を純関数にする。判定は次の順で行う。
    1. forceFull → `FORCED`
    2. `mode === 'ci'` → `CI`
    3. `reasons` に `DEPENDENCY_INPUT_CHANGED` がある → `SNAPSHOT_REASON`（paths にその reasons の path）。`UNVERSIONED_RUNTIME_INPUT` の paths に `styled-system/` 以外があれば `UNVERSIONED_OUTSIDE_SCOPE`（paths にそれらの path）。`styled-system/` の paths は全件の理由にせず、8 の `runtimeInputs` にする
    4. changedPaths が空 → `EMPTY_DIFF`
    5. oldPath・newPath のどれかが `src/`・`docs/` の外 → `OUTSIDE_SCOPE`（外の path）
    6. oldPath が `src/` の下の `D`・`R` → `SOURCE_REMOVED`
    7. sources（`src/` の下の A・M・T・C・R の newPath を重複なしで並べたもの）と runtimeInputs・declaredTests のパスの合計が24,000文字を超える → `TOO_MANY_INPUTS`
    8. 上のどれでもなければ related（sources は空でもよい。`docs/` だけの変更）

    paths は重複なしで並べ、最大20件にする。
  - `e2eToolsArguments(scope, resultFile, fullArgs)`: 全件は `fullArgs`（`qualityChecks.ts` の `CHECKS` の値を呼び出し側が渡す。`e2eToolsScope.ts` から `qualityChecks.ts` を import すると循環するため）。related は決定事項の固定の前置きに sources・runtimeInputs・declaredTests を続ける。sources は `src/`、runtimeInputs は `styled-system/`、declaredTests は `scripts/e2e/…/*.test.ts` だけを受け付け、`-` で始まる値などは例外にする。
  - `verifyRelatedResults(root, resultFile, scope)`: JSON を zod（`testResults: { name: string }[]`、`numTotalTests: number`）で読む。name をルートからの posix の相対パスにして、(a) 1件以上、(b) declaredTests をすべて含む、(c) すべて include の範囲、(d) `numTotalTests > 0` を確かめ、実行したファイルの一覧を並べて返す。外れたら例外にする。
- テスト（境界）:
  - src だけ（M）→ related、sources はその path、declaredTests は宣言のとおり
  - src と docs → related、docs は sources に入らない
  - docs だけ → related、sources は空
  - src と e2e → `OUTSIDE_SCOPE`、paths に e2e の path
  - src の `D` → `SOURCE_REMOVED`
  - src の `R`（src → src）→ `SOURCE_REMOVED`
  - docs から src への `R` → related、sources に newPath
  - `C` → related
  - commit で A、作業ツリーで D → `SOURCE_REMOVED`
  - 同じ path が committed と unstaged で2回出る → sources は1件
  - 空の差分 → `EMPTY_DIFF`
  - forceFull → `FORCED`（ほかの条件より優先）
  - CI → `CI`
  - `reasons` あり（`src/x/package.json` の DEPENDENCY_INPUT_CHANGED を含む）→ `SNAPSHOT_REASON`
  - パスの合計が24,000文字ちょうど → related、1件足して超える → `TOO_MANY_INPUTS`
  - 引数: 全件の引数が固定の値と一致する。related の並び。`-x` や `../` で始まる値は拒む
  - 結果の確かめ: 0件、宣言の欠け、範囲外のファイル、壊れた JSON は失敗になる。Windows の `\` 区切りと絶対パスを正規化できる

### Review Checkpoint: Batch 1

- [x] `pnpm test:e2e-tools scripts/e2e/e2eToolsScope.test.ts scripts/e2e/e2eToolsSourceReaders.test.ts` 通過
- [x] `pnpm check` 通過
- [x] `pnpm typecheck`・`pnpm test:e2e-tools`（全件）通過（区切りでまとめる（区切り: Batch 2））
- [x] `/review-diff` 実行（ファイル数 > 5 or 変更行数 > 100 の場合）
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 2: 品質ゲートにつなぐ

`runQualityChecks` に e2e-tools の範囲を渡す口を作り、`runQualityChanged` で判定して receipt に残す。

### Step 2-1. runQualityChecks に範囲を渡す口

- [x] 完了

- 満たす criteria: なし（受け入れ基準は下のテスト）
- 対象ファイル: `scripts/e2e/qualityChecks.ts`
- 変更内容:
  - 入力に `e2eTools?: E2eToolsScope` を足す。省略したら全件（`qualityCheckCli` は省略のまま）。
  - package script の固定コマンドの照合は今のまま（全件のコマンドと比べる）。
  - `test:e2e-tools` の実行で `e2eToolsArguments(scope, join(directory, 'e2e-tools-results.json'))` を使う。related なら、実行のあと、checkpoint の前に `verifyRelatedResults` を呼ぶ。失敗したら onStage を `failed` にして例外を投げる。
  - 戻り値を `Promise<{ e2eToolsExecutedTests: string[] | null }>` にする（全件か未実行なら `null`）。
- 注意: 全件のときの引数は今と同じ配列にする。`qualityChanged.test.ts` の既存の期待値（`['run', '--config', 'scripts/e2e/vitest.config.ts']`）を崩さない。

### Step 2-2. runQualityChanged で判定し receipt に残す

- [x] 完了

- 満たす criteria: なし（受け入れ基準は下のテスト）
- 対象ファイル: `scripts/e2e/qualityChanged.ts`
- 変更内容:
  - `capture()` は今 digest だけを返している。`{ digests: { inputDigest, snapshotDigest }, snapshot }` を返すように変え、checkpoint は digests だけを比べる（今と同じ意味）。初回の snapshot の `changedPaths`・`reasons`・`mode` を判定に使う。
  - `state` に `e2eTools: ReceiptE2eTools | null` を足し、`schemaVersion` を 2 にする。初回の capture のあと `decideE2eToolsScope({ ..., forceFull, mode: revisions.mode, declaredTests: SOURCE_READING_TESTS.map(({ file }) => file) })` を呼び、`state.e2eTools` を入れて save する（related なら `executedTests: null`）。
  - `runQualityChecks` に `e2eTools` を渡し、戻り値の `e2eToolsExecutedTests` を `state.e2eTools.executedTests` に入れる。
  - CI の `eventPolicy.execution === 'full-required'` は `mode === 'ci'` に含まれるので、別には扱わない。

### Step 2-3. 既存テストの更新と追加

- [x] 完了

- 満たす criteria: なし（受け入れ基準は下のテスト）
- 対象ファイル: `scripts/e2e/qualityChanged.test.ts`、`scripts/e2e/qualityCheckCli.test.ts`
- 変更内容（既存のテストを読んで確かめた影響）:
  - `qualityChanged.test.ts`
    - 「readonly lint、型、unit、toolsの順で実行し…」（`SNAPSHOT = snapshotFixture([])` で空の差分）: 全件の引数のまま通る。`result.e2eTools` が `{ scope: 'full', reason: 'EMPTY_DIFF', paths: [] }` で、`schemaVersion: 2` であることを足す。
    - 「指定した検査だけを固定順で実行し、未指定の検査も固定コマンドを照合する」「package scriptが固定のreadonlyコマンドから逸脱した場合は実行しない」: 変えずに通る（照合は変えない）。
    - 「入力またはGitが初期snapshotと違えば…」: `captureGitSnapshot` の2回目の戻り値が digest だけ違う snapshot なので、digests の比較で今どおり INPUT_UNSTABLE になる。変えずに通ることを確かめる。
    - 「実CLIはbase未指定の一時cwdで…」: 準備の段で失敗するので、`e2eTools: null` を期待値に足す。
    - 追加1: `captureGitSnapshot` が `src/` だけの `changedPaths` を返す。`prepareVerificationDirectory` は `temporaryRoot()` を返し、`runLocalCommand` の mock は e2e-tools の呼び出しで JSON を書く。このとき引数の先頭が `related` で、sources と宣言したテストが並び、`result.e2eTools` が `scope: 'related'` で `executedTests` が入ること。
    - 追加2: JSON に宣言したテストが欠けていたら、`checks['test:e2e-tools']: 'failed'`・`failure: 'QUALITY_CHECK_FAILED'` になり、差分選択（`runChangedVerification`）を起動しないこと。
    - 追加3: `e2e/` を含む差分か `forceFull: true` なら、全件の引数と `scope: 'full'` になること。
  - `qualityCheckCli.test.ts`: 「指定した1検査だけを固定コマンドで実行し…」に、`runQualityChecks` の呼び出しに `e2eTools` が無いことの確かめを足す（`expect(vi.mocked(runQualityChecks).mock.calls[0]?.[0]).not.toHaveProperty('e2eTools')`）。CI は常に全件。

### Review Checkpoint: Batch 2

- [x] `pnpm test:e2e-tools scripts/e2e/qualityChanged.test.ts scripts/e2e/qualityCheckCli.test.ts scripts/e2e/e2eToolsScope.test.ts scripts/e2e/e2eToolsSourceReaders.test.ts` 通過
- [x] `pnpm check` 通過
- [x] `pnpm quality:changed --base <Batch 1 開始時の HEAD> --no-shadow` 通過（区切り。scripts/e2e を変えたので e2e-tools は全件になり、receipt の `e2eTools` が `{ scope: 'full', reason: 'OUTSIDE_SCOPE', ... }` であることも見る）。`f7f742e1def8` で通過（`OUTSIDE_SCOPE`）。その後のレビューの反映（版管理外の入力の範囲と件数、循環 import）は型とテストで確かめ、PR の前の全件の品質ゲートで流す
- [x] `/review-diff` 実行（ファイル数 > 5 or 変更行数 > 100 の場合）
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 3: 規約と文書の更新

### Step 3-1. testing-patterns.md の品質ゲートの説明

- [x] 完了

- 満たす criteria: なし（文書）
- 対象ファイル: `.claude/rules/testing-patterns.md`
- 変更内容: 「1. 共通品質ゲートと実行範囲」に箇条を1つ足す。内容は次のとおり。
  - `quality:changed` の `test:e2e-tools` は、差分が `src/`・`docs/` だけ（src の削除・リネームを除く）なら、宣言したテスト（`scripts/e2e/e2eToolsSourceReaders.ts`）と、変えたファイルを import でたどるテストに絞る。ほかの差分・`--all`・空の差分は全件。
  - receipt の `e2eTools.scope` で区別し、絞った成功を全件の成功と扱わない。CI は常に全件。
  - リポジトリのルートを参照するテストを足したら、2つの一覧のどちらかに理由を添えて載せる。

  節の見出しは変えない（`AGENTS.md` の目次は見出しから作られる）。

### Step 3-2. docs/testing/e2e-quality.md

- [x] 完了

- 満たす criteria: なし（文書）
- 対象ファイル: `docs/testing/e2e-quality.md`
- 変更内容:
  - 「ローカルでの実行」の処理順の段落に、e2e-tools の絞り方を足す（条件、宣言の一覧、全件になる理由のコード一覧）。
  - 「CIの判定」の「ローカルの `pnpm quality:changed` は従来どおり4検査をすべて流す」を、「4検査を流し、e2e-tools は差分で絞ることがある。CI は常に全件で、手元で絞った分の取りこぼしを拾う」に直す。
  - 「成果物と合否の限界」に、quality-receipt の `schemaVersion: 2` と `e2eTools`（`full` の reason・paths、`related` の sources・runtimeInputs・declaredTests・executedTests）の意味を足す。

### Step 3-3. 生成物の確かめ

- [x] 完了

- 満たす criteria: なし（確認）
- 変更内容: `pnpm gen:agents:check` を流す。差分が出たら `pnpm gen:agents` で作り直す（見出しを変えないので、差分は出ない見込み）。

### Review Checkpoint: Batch 3

- [x] `pnpm check` 通過
- [x] `pnpm gen:agents:check` 通過
- [x] `pnpm quality:changed --base <Batch 3 開始時の HEAD> --no-shadow` 通過（`.claude/rules/` を変えるので、receipt の `e2eTools` が `scope: 'full'`・`reason: 'OUTSIDE_SCOPE'` になることを見る）。PR の前の全件の品質ゲート（shadow あり）にまとめた
- [x] `/review-diff` 実行（最終 Batch は必須）
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

---

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---------|------|
| `scripts/e2e/e2eToolsSourceReaders.ts` | src・docs を読むテストの宣言と、ルートを参照するが読まないテストの一覧。ルート参照を探す純関数 |
| `scripts/e2e/e2eToolsSourceReaders.test.ts` | 宣言の取りこぼしを見つける静的な検査と、探す関数の単体テスト |
| `scripts/e2e/e2eToolsScope.ts` | 範囲の判定（`decideE2eToolsScope`）、引数の組み立て、related の結果の確かめ |
| `scripts/e2e/e2eToolsScope.test.ts` | 判定の境界、引数、結果の確かめの単体テスト |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `scripts/e2e/qualityChecks.ts` | `e2eTools` の範囲の入力、related の引数と結果の確かめ、戻り値に実行したテスト |
| `scripts/e2e/qualityChanged.ts` | capture が snapshot も返す、範囲の判定、receipt の `schemaVersion: 2` と `e2eTools` |
| `scripts/e2e/qualityChanged.test.ts` | 既存の期待値に `e2eTools`・`schemaVersion` を足す。related・結果の欠け・全件の場合を足す |
| `scripts/e2e/qualityCheckCli.test.ts` | CI の入口が範囲を渡さない（常に全件）ことの確かめ |
| `.claude/rules/testing-patterns.md` | 品質ゲートの説明に e2e-tools の絞り方を足す |
| `docs/testing/e2e-quality.md` | 処理順・CI との違い・receipt の説明を更新 |

変えないもの: `.github/workflows/test.yml`、`scripts/e2e/qualityCheckCli.ts`、`scripts/e2e/vitest.config.ts`、`package.json`、`scripts/e2e/gitSnapshot.ts`・`gitSnapshotSchema.ts`（今の `changedPaths` と `reasons` で足りる）、`scripts/e2e/verificationReceipt.ts`・`verificationReceiptSchema.ts`（子の receipt で、quality-receipt を読まない）。

## 検証方法

### 自動テスト

```bash
pnpm test:e2e-tools scripts/e2e/e2eToolsScope.test.ts scripts/e2e/e2eToolsSourceReaders.test.ts scripts/e2e/qualityChanged.test.ts scripts/e2e/qualityCheckCli.test.ts
pnpm typecheck
pnpm test:e2e-tools
pnpm gen:agents:check
pnpm quality:changed --base $(git merge-base origin/main HEAD)
```

- 要件定義書は無い。上の各 Step に書いた境界のテストがすべて通ること

### 手動テスト

- [x] 全件が流れたあと、作業ツリーで `src/` のファイル1つにコメントを1行足し、`pnpm quality:changed --base HEAD --no-shadow` を流す（ゲートの実行中は編集しない）。receipt の `e2eTools` が `related` で、sources にそのファイル、executedTests に宣言の8ファイルと import でたどるテストが入ること、e2e-tools の段が約248秒より短いことを見る。所要時間を記録する。終わったらコメントを戻す。2026-12-15: `src/lib/tagColor.ts` に1行足して `021eac84ace7`。related（sources はそのファイル、runtimeInputs は styled-system の159件）で、宣言の8ファイル・176件が19秒で通った（全件は約248秒）。ゲートは後段の台帳の検査で `STALE_ARTIFACT`（足した1行で抽出結果が変わったため。src を変えたら台帳を更新する従来の決まり）で止まった
- [x] 同じように `docs/` のファイルだけを変えると、`scope: 'related'`・`sources: []` で、`executedTests` が宣言の8ファイルになること。2026-12-15: `docs/testing/e2e-quality.md` に空行を足して `dea879c3363a`。related・sources 0件で、宣言の8ファイル・176件が21秒で通り、ゲートも通過
- [x] 同じように `e2e/` のファイルを一時的に変えると `scope: 'full'`・`reason: 'OUTSIDE_SCOPE'` になり、2776件が流れること。手で流してはいない。`scripts/e2e` を変えたブランチの全件のゲート（`f7f742e1def8`・`7ab7ca1dc6ef`）で `OUTSIDE_SCOPE` の全件になったことと、`e2e/` の path を含む判定の単体テストで確かめた
- [x] `src/` のファイルを一時的にリネームすると `SOURCE_REMOVED` で全件になること。手で流してはいない。判定の単体テスト（削除・リネーム）で確かめた
- [x] `--all` で `FORCED` の全件になること。手で流してはいない。`qualityChanged.test.ts` の forceFull の場合（`FORCED`）と、`--all` が forceFull になる `verificationArguments.ts` の読み取りで確かめた
- [ ] PR の CI の Quality（test:e2e-tools）が今どおり全件（182ファイル）を流していること（PR の CI で確かめる）
- [x] 宣言に載っていないテストに `process.cwd()` を足すと、静的な検査が落ちてメッセージで直し方が分かること（確かめたら戻す）。2026-12-15: Batch 1 で、一覧から `criteria.test.ts` を外すと「SOURCE_READING_TESTS に、読まないなら REPOSITORY_ROOT_TESTS_WITHOUT_SOURCE に理由を添えて足してください」で落ちることを確かめた
