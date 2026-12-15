# 要件の受け入れ条件とテストを結ぶ

## Context

要件定義書は共通テンプレート（`.claude/templates/requirements-template.md`）で、受け入れ条件を ```criteria ブロックに ID 付きで書くようにした（コミット `cea8da49`）。最初の文書は `.claude/requirements/requirements-feedback-vote.md`（criteria 26件。active 25、planned 1）。

ただし、どのテストがどの criteria を確かめているかは、まだ機械で読めない。`/requirements` の Step 6 と `/gen-test` の Step 1 は、対応を人が調べて表にしている。そのため次のことがゲートで止まらない。

- active な criteria に、確かめるテストが1件も無い
- テストが、存在しない ID・やめた（retired）criteria を指している
- criteria の ID を変えて、結んでいたテストが宙に浮く
- active な criteria を planned・retired に下げて、不足を見えなくする

E2E 台帳（`e2e/ledger/`）は「どの入口を、どの観点で、どの実行条件で確かめたか」を記録している。ここに「どの約束を満たすか」を足すと、約束 → case → 入口 → テストが1本につながる。台帳の対象外の層（unit・unit-dom・component）は、テスト自体に ID を書いて結ぶ。

計画の初版を別のエージェントがレビューし、必須5件（ゲートの組み込み先の誤り、基準ファイルの運用、収集の方式、skip のすり抜け、ファイル一覧の抜け）を受けて書き直した。続けてテンプレートもレビューし、kind に `authorization` を足し（DB・サーバーで拒否する権限を、上限や対応環境と分けるため）、statement を「1つの層で1回の観測」に絞った。

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| 結ぶ向き | テスト（または case）から criteria を指す。criteria からテストは指さない | テストは増減が多い。要件の文書をテストの増減で書き換えずに済む。台帳の `checks` が入口を指すのと同じ向き |
| 台帳の layer（browser・storybook・integration） | `caseSchema` に `satisfies: string[]`（任意）を足す。要素は criteria の ID の正規表現で検査する | case が既に test と入口を結んでいる。test ごとに書くより重複が少ない |
| 台帳の対象外の層（unit・unit-dom・component） | 受け入れテスト（`/gen-test` が書いたもの）だけ、`it` / `test` の options に `meta: { criteria: ['…'] }` を書く。内側の TDD で書いたテストには付けない | 統合テストの `meta: { ledger }` と同じ書き方。語は要件定義書のブロック名に合わせる（台帳の `contract.requirements` と混同しないため）。内側のテストは実装の都合で分けたりまとめたりするので、criteria と結ぶと整えるときの足かせになる（`tdd-workflow.md`） |
| unit・component の読み取り（ユーザー決定） | TypeScript の構文木で読む（`testClassification.ts` と同じ compiler API）。`meta.criteria` は文字列リテラルの配列だけを許し、それ以外の書き方はエラーにする | Vitest の収集は jsdom・setup・副作用の封鎖・約290件の逐次収集が要り、静的ゲートが重くなる。構文木なら読み漏れをエラーで止められる |
| 数えないテスト | `skip` / `only` / `todo` / `fails` / `each`、`describe` に付けた `meta.criteria` はエラーにする | skip したテストに ID を付けるだけで約束を満たした扱いになるのを防ぐ（統合テストの登録と同じ考え方） |
| 判定 | active な criteria ごとに、`implemented` の case の `satisfies` か、数えるテストの `meta.criteria` が1件以上あること。指している ID は存在し、retired・planned でないこと | `planned` の case は数えない |
| 層の下限 | kind が `invariant` と `authorization` の criteria は、`integration` の layer の case でしか満たせない | どちらも DB・サーバーで守る約束で、DB を通さない単体テストでは確かめられない。画面からの E2E（`browser`）でも「どの経路から呼ばれても」を示せない。下の層の `meta.criteria`・`satisfies` は記録として残るが、満たした数に入れない |
| 既にある不足（ユーザー決定） | 基準ファイル `e2e/ledger/criteria-pending.json` に記録する。止めるのは「比較元に active としてあった criteria の不足が増えること」だけ。比較元に無かった ID（新規、planned → active）は、同じ変更で基準ファイルに足してよい | 要件定義書を先に書く・旧形式から書き直すたびにゲートが止まらないようにする。active の意味（今の約束）を変えない |
| 導入時 | 比較元のコミットに基準ファイルが無いときは、比較元の active な criteria もすべて「新しい ID」として扱う | 導入する変更で、今ある不足をまとめて記録できるようにする |
| 下げる・消す | 比較元で active だった criteria を planned・retired に下げる、消す、ブロックごと消して旧形式に戻すときは、`e2e/ledger/migrations.json` に記録を書くことを求める | 台帳の case の `CASE_DOWNGRADED` と同じ扱い。下げるだけで不足を消せる穴を塞ぐ。約束をやめた理由そのものは要件定義書の decisions に書き（テンプレートの規則）、`migrations.json` は「テストの対象から外れた」ことの確認として残す |
| 結んでよい範囲 | statement 全体を確かめるテストだけを結ぶ。一部だけを確かめるテストは結ばない | ゲートの判定は有無の2値なので、「一部」を結ぶと満たした扱いになる |
| 結べないテスト | 旧い実 DB の統合テスト（`db-test-files.json` の `files`）と旧 E2E（app の profile）は結べない。結ぶには case へ移す | 旧テストは品質ゲートの成功の証拠にしない方針（`testing-patterns.md`）と合わせる |
| 実行の場所 | `scripts/e2e/staticGate.ts` の `collectStaticState`（要件定義書と結び付きの収集）と `checkStaticState`（判定）に入れる | `pnpm e2e:ledger:check`・`pnpm quality:changed`・CI（`pnpm e2e:ci plan`）の3つの入口が、どれもこの2つを呼ぶ |
| 形の検査 | 静的ゲートは、要件定義書の形の違反（ID の形式・重複、曖昧な語、コメント、見出し）でも失敗にする。ID の重複は、引数でファイルを指定しても全ファイルで確かめる | 形の違反を `pnpm requirements:check` を流したときだけでなく、ゲートでも止める |
| コミット時 | `lefthook.yml` に、`.claude/requirements/**` を glob にした job（`pnpm requirements:check`）を足す | 形の違反をコミットの時点で止める。軽い |
| 実行入力 | `scripts/e2e/fingerprintPaths.ts` に `.claude/requirements` と `.claude/templates/requirements-template.md` をパス単位で足す（`.claude` 全体は入れない） | 静的検査中の変化の検出、CI の `inputsDigest` に要件定義書を含める |
| モジュールの置き場所 | `scripts/e2e/criteria*.ts`。要件定義書の読み取りは、スキルの `check.mjs` から移して一本化する | `scripts/e2e/vitest.config.ts` の include に入り、`pnpm test:e2e-tools` で流れる。ゲートとスキルで同じ読み取りを2つ持たない |

## 前提条件

- 専用 DB は不要（静的な検査だけ）。
- 確かめていないこと（該当する Step の最初に確かめ、成り立たなければ止めて計画を直す）:
  - `skillshare sync -p`（copy モード）が、正本で消したファイルを同期先からも消すか（Step 1-4）
  - `e2e/ledger/migrations.json` の形に、criteria を下げた記録を足せるか（Step 3-3。`policy.ts` の `CASE_DOWNGRADED` の扱いを読んで合わせる）
  - 要件定義書を実行入力に足したとき、receipt の再利用の判定が変わるか（Step 1-3）

---

## Batch 1: 要件定義書の読み取りをゲート用に移す

### Step 1-1. 読み取りと形の検査を TS にする

- 対象ファイル: `scripts/e2e/criteria.ts`（新規）、`scripts/e2e/criteriaCheck.ts`（新規、CLI）、`package.json`
- 変更内容: `check.mjs` の規則（ID の形式・重複・ファイル名との一致、kind・status、節と kind の対応、知らない項目、コメントの拒否、綴りを誤った囲みと HTML コメントの中のブロック、曖昧な語、見出しの題名と順、冒頭の3行、supersededBy の参照先が accepted な decisions であること）を zod の schema と関数にする。YAML は `yaml` を `schema: 'failsafe'` で読む。criteria の ID の正規表現を export し、Batch 2 の `satisfies` の検査でも使う。`pnpm requirements:check [ファイル...]` を足す（引数で絞っても ID の重複は全ファイルで確かめる）。

### Step 1-2. テスト

- 対象ファイル: `scripts/e2e/criteria.test.ts`（新規）
- 変更内容: 違反ごとに1件以上（`check.mjs` を試したときの違反例を元にする。綴りを誤った囲み・名前のあとに空白がある囲み・HTML コメントの中のブロックを必ず含める）、`requirements-feedback-vote.md` が通ること、旧形式を読み飛ばすこと、ファイルをまたぐ重複を止めること。

### Step 1-3. コミット時の検査と実行入力

- 対象ファイル: `lefthook.yml`、`scripts/e2e/fingerprintPaths.ts`、`scripts/e2e/fingerprintPaths` のテスト（あれば）
- 変更内容: 決定事項の「コミット時」「実行入力」。最初に、実行入力に足したときの receipt の再利用の判定を `prepareChangedVerification.ts` と `ciStaticReport.ts` で確かめる。

### Step 1-4. スキルを新しいコマンドに切り替える

- 対象ファイル: `.skillshare/skills/requirements/SKILL.md`、`.skillshare/skills/gen-test/SKILL.md`、`.skillshare/skills/requirements/scripts/check.mjs`（削除）、同期先の `.claude/skills/requirements/`・`.claude/skills/gen-test/`・`.agents/skills/requirements/`、両方の `.skillshare-manifest.json`
- 変更内容: `node .claude/skills/requirements/scripts/check.mjs` を `pnpm requirements:check` に置き換え、`check.mjs` を消して `pnpm skills:sync`。同期先から `check.mjs` が消えたことを確かめる（消えなければ手で消す）。

### Review Checkpoint: Batch 1

- [x] `pnpm check`・`pnpm typecheck` 通過
- [x] `pnpm test:e2e-tools` 通過
- [x] `pnpm requirements:check` が全要件定義書で通る。`.claude/requirements/` にわざと違反を入れたファイルをステージすると、コミットが止まる（確かめたら戻す）

---

## Batch 2: テストから criteria を指せるようにする

### Step 2-1. 台帳の case に `satisfies` を足す

- 対象ファイル: `e2e/ledger/schema.ts`、`scripts/e2e/ledger.ts`
- 変更内容: `caseSchema` に `satisfies`（criteria の ID の正規表現に合う文字列の配列、任意）。`parseLedger` で重複を拒否する。ID の存在の確認は Batch 3（hook の `e2e:ledger:staged` は形だけを見る）。

### Step 2-2. unit・component の `meta.criteria` を構文木で読む

- 対象ファイル: `scripts/e2e/criteriaLinks.ts`（新規）
- 変更内容: `testClassification.ts` の `getTestProjects` で unit・unit-dom・component に分類されたファイルを読み、`it(name, { meta: { criteria: [...] } }, fn)` / `test(...)` を集める。次をエラーにする: 文字列リテラルの配列でない、`skip`・`only`・`todo`・`fails`・`each` の呼び出しに付いている、`describe` に付いている、ID の形式違反。戻り値はテストの場所（ファイル・行・名前）と ID の組。

### Step 2-3. テスト

- 対象ファイル: `scripts/e2e/ledger.test.ts`（既存に追加）、`scripts/e2e/criteriaLinks.test.ts`（新規）
- 変更内容: 上のエラーの反例を1件ずつ。`src` 配下の全テストを読んで例外が出ないこと。

### Review Checkpoint: Batch 2

- [x] `pnpm check`・`pnpm typecheck` 通過
- [x] `pnpm test:e2e-tools` 通過
- [x] `criteriaLinks` が `src` 配下の全テストで通り、所要時間を記録した（静的ゲートの重さの課題 `docs/plans/e2e-tools-performance-todo.md` と比べる）
- [x] `pnpm e2e:ledger:update` で自動生成物（`inventory.generated.json` など）が変わらない

---

## Batch 3a: 結び付きをゲートで判定する

### Step 3-1. 判定

- 対象ファイル: `scripts/e2e/criteriaCoverage.ts`（新規）
- 変更内容: 決定事項の「判定」「層の下限」。エラーは、存在しない ID・retired・planned を指す、比較元にあった criteria の不足が増えた、基準ファイルと現在の不足が一致しない。比較元の要件定義書と基準ファイルは `trustedRevision.ts` の `readRevisionFile` / `readTree` で読む。

### Step 3-2. 静的ゲートへの組み込み

- 対象ファイル: `scripts/e2e/staticGate.ts`、`scripts/e2e/ledgerRefresh.ts`、`e2e/ledger/criteria-pending.json`（新規・自動生成）
- 変更内容: `collectStaticState` で要件定義書・`satisfies`・`meta.criteria` を集め、`checkStaticState` で判定して issues に載せる。結果（criteria ごとの結び付きと layer の内訳、不足、下げたもの）を静的ゲートの成果物に載せる。`e2e:ledger:update` で基準ファイルを書く（比較元に無かった ID の追加と、減った分の削除だけを許す）。

### Step 3-3. 下げる・消すときの記録

- 対象ファイル: `scripts/e2e/policy.ts`、`e2e/ledger/migrations.json` の schema（`e2e/ledger/schema.ts`）
- 変更内容: 最初に `CASE_DOWNGRADED` の扱いを読む。比較元で active だった criteria を下げた・消したときに、`migrations.json` の記録を求める。

### Step 3-4. 既存のテストを直す

- 対象ファイル: `scripts/e2e/staticGate.test.ts`、`scripts/e2e/githubEventStatic.test.ts`、`scripts/e2e/ledgerCheck.test.ts`、`scripts/e2e/prepareChangedVerification.test.ts`、`scripts/e2e/ledgerSurfaceRefresh.test.ts`、`scripts/e2e/ledgerSurfaceRecovery.test.ts`
- 変更内容: 一時 Git リポジトリの fixture に要件定義書が無いときは「要件定義書なし・不足なし」として通ること。`StaticState` を mock しているテストに新しい項目を足す。`criteriaCoverage` の単体テストは Step 3-1 と同じファイルに置く。

### Review Checkpoint: Batch 3a

- [x] `pnpm check`・`pnpm typecheck` 通過
- [x] `pnpm test:e2e-tools` 通過（`githubEventStatic.test.ts` は CI で Windows と Linux の両方で流れる）
- [x] `pnpm e2e:ledger:check --base HEAD` と `pnpm quality:changed --base <Batch 開始時の HEAD>` の両方で、判定が出る
- [x] 反例。それぞれでゲートが止まり、エラーに criteria の ID と場所が出る（確かめたら戻す）
  - `satisfies` に存在しない ID・retired の ID を書く
  - skip のテストに `meta.criteria` を付ける
  - invariant・authorization を、単体テストの `meta.criteria` か browser の case の `satisfies` だけで満たそうとする
  - 比較元にあった criteria から、結び付きを外す
  - active の criteria を planned に下げ、`migrations.json` に書かない
- [x] 通る例: 新しい active の criteria を足し、同じ変更で基準ファイルに入れる。比較元に基準ファイルが無い状態で導入する
- 反例と通る例は `criteriaCoverage.test.ts`・`criteriaLinks.test.ts` で再現した。ゲートの入口では、存在しない ID を `satisfies` に書いて `e2e:ledger:check` が `INVALID_CRITERIA_REFERENCE`（ID とファイル・case・欄つき）で止まることを確かめた

---

## Batch 3b: 既存テストを結び、文書をそろえる

### Step 3-5. 投票の既存テストを結ぶ

- 対象ファイル: `e2e/ledger/scenarios/feedback-vote.json`、`e2e/ledger/criteria-pending.json`
- 変更内容: `feedback-vote-round-trip` に、E2E が statement 全体を確かめている criteria だけを `satisfies` で書く（実装の前に spec を読み直して決める。候補は `feedback.vote.toggle.add`・`feedback.vote.toggle.add-persists`・`feedback.vote.toggle.remove`・`feedback.vote.toggle.remove-persists`）。`toggleVote.test.ts` は `feedback.vote.one-per-user`（invariant）の受け入れテストにならない（層の下限）ので結ばず、`feedback.vote.one-per-user` は不足として基準ファイルに残す（DB の主キーを確かめる統合テストは、統合の fixture が日程と参加申請に限られるため今は書けない）。残りの不足を基準ファイルに記録する。

### Step 3-6. 手順書・ルール・テンプレート

- 対象ファイル: `docs/testing/e2e-ledger-howto.md`、`e2e/ledger/README.md`、`.claude/rules/testing-patterns.md`（`e2e:ledger:check` の説明）、`AGENTS.md`（hook で再生成）、`.claude/templates/requirements-template.md`
- 変更内容: `satisfies` と `meta.criteria` の書き方、層の下限、結んでよい範囲、基準ファイルの運用、下げるときの記録、エラーコード。テンプレートの「テストは ID を指して結ぶ」を具体的にする。

### Step 3-7. スキル

- 対象ファイル: `.skillshare/skills/gen-test/SKILL.md`、`.skillshare/skills/requirements/SKILL.md`、同期先
- 変更内容: `/gen-test` の大原則1にあるこの計画書への参照を、howto への参照に置き換える（計画を `done/` に移すと参照先が無くなるため）。Step 3・4 に「書いたテストを criteria に結ぶ」を足す。`/requirements` の Step 6 の対応表を、静的ゲートの成果物から作るように直す（「一部だけ」は結ばずに不足として扱う）。

### Review Checkpoint: Batch 3b

- [x] `pnpm check`・`pnpm typecheck` 通過
- [x] `pnpm e2e:ledger:check --base HEAD` 通過
- [x] `pnpm quality:changed --base <計画の開始時の HEAD>` 通過

---

## ファイル一覧

| ファイル | 種別 | Batch |
|----------|------|-------|
| `scripts/e2e/criteria.ts` | 新規 | 1 |
| `scripts/e2e/criteriaCheck.ts` | 新規 | 1 |
| `scripts/e2e/criteria.test.ts` | 新規 | 1 |
| `package.json` | 変更 | 1 |
| `lefthook.yml` | 変更 | 1 |
| `scripts/e2e/fingerprintPaths.ts` | 変更 | 1 |
| `.skillshare/skills/requirements/SKILL.md` | 変更 | 1, 3b |
| `.skillshare/skills/requirements/scripts/check.mjs` | 削除 | 1 |
| `.skillshare/skills/gen-test/SKILL.md` | 変更 | 1, 3b |
| `.claude/skills/{requirements,gen-test}/`、`.agents/skills/requirements/`、`.skillshare-manifest.json`（2つ） | 同期 | 1, 3b |
| `e2e/ledger/schema.ts` | 変更 | 2, 3a |
| `scripts/e2e/ledger.ts` | 変更 | 2 |
| `scripts/e2e/criteriaLinks.ts` | 新規 | 2 |
| `scripts/e2e/ledger.test.ts` | 変更 | 2 |
| `scripts/e2e/criteriaLinks.test.ts` | 新規 | 2 |
| `scripts/e2e/criteriaCoverage.ts` | 新規 | 3a |
| `scripts/e2e/criteriaCoverage.test.ts` | 新規 | 3a |
| `scripts/e2e/staticGate.ts` | 変更 | 3a |
| `scripts/e2e/ledgerRefresh.ts` | 変更 | 3a |
| `scripts/e2e/policy.ts` | 変更 | 3a |
| `e2e/ledger/criteria-pending.json` | 新規（自動生成） | 3a, 3b |
| `scripts/e2e/staticGate.test.ts` ほか、`StaticState` を使うテスト5件 | 変更 | 3a |
| `e2e/ledger/scenarios/feedback-vote.json` | 変更 | 3b |
| `docs/testing/e2e-ledger-howto.md` | 変更 | 3b |
| `e2e/ledger/README.md` | 変更 | 3b |
| `.claude/rules/testing-patterns.md`、`AGENTS.md` | 変更 | 3b |
| `.claude/templates/requirements-template.md` | 変更 | 3b |

## 検証方法

- 自動: `pnpm test:e2e-tools`（読み取り・結び付き・判定の単体テストと、静的ゲートの一時リポジトリのテスト）、`pnpm requirements:check`、`pnpm e2e:ledger:check --base HEAD`、`pnpm quality:changed --base <開始時の HEAD>`
- 反例: Batch 3a の Review Checkpoint の5つで止まり、通る例の2つで通ること
- 経路: `e2e:ledger:check`・`quality:changed` の両方で同じ判定が出ること（CI は `pnpm e2e:ci plan` が同じ関数を呼ぶ）
