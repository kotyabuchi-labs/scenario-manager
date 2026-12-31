---
name: gen-test
description: 要件定義書の criteria を1件受け取り、kind から層を決めて受け入れテストを1本書く（二重ループの外側の Red）。E2E 台帳の契約・case・tag とテスト分類もあわせて書く。内側の TDD はメインのセッションが続けて回す。「受け入れテストを書いて」「gen-test」で起動。バグの再現テストは /fix-bug。
argument-hint: "<criteria の ID>"
---

# 受け入れテストを1本書く（/gen-test）

二重ループの外側の Red。criteria を1件受け取り、それを確かめる受け入れテストを1本書いて、期待した理由で失敗するところまでを行う。流れの全体は `.claude/rules/tdd-workflow.md`。

```
criteria を1件選ぶ → [/gen-test: 受け入れテスト（Red）] → 内側の TDD（メインのセッション） → 受け入れテストが通る → 整える → 次の criteria
```

正本（このスキルには書き写さない。迷ったら必ず読む）:

| 内容 | 場所 |
|------|------|
| 台帳の書き方とエラーコード | `docs/testing/e2e-ledger-howto.md` |
| 品質ゲート・profile・専用 DB | `.claude/rules/testing-patterns.md`、`docs/testing/e2e-quality.md` |
| fixture と actor | `e2e/ledger/fixtures.json`。isolated は `e2e/fixtures/`（`test.ts` が fixture ごとの test を export）、統合は `src/__tests__/helpers/integration*.ts`。所有と後始末の決まりは `docs/testing/e2e-fixtures.md` |
| 統合テストの実行時の照合 | `scripts/e2e/evidence/vitest.ts`（`CHECKS_INCOMPLETE`・`ACTOR_ROSTER_INVALID`・`FIXTURE_KIND_MISMATCH` など） |
| Vitest の分類の判定 | `scripts/e2e/testClassification.ts`、`scripts/e2e/db-test-files.json` |
| Vitest の project | `vitest.config.ts`（unit・unit-dom・component）、`vitest.integration.verified.config.ts`（台帳に結ぶ統合。project 名は `integration`）、`vitest.integration.config.ts`（旧い実 DB のテスト。新しく足さない） |

## 大原則

1. **通常要件は検証条件ごとに受け入れテストを結ぶ。** `conditions` があれば1条件ずつ expectation と statement の該当箇所を確かめ、`親ID#条件ID` を使う。条件を分けていない通常要件は statement 全体を1本で確かめる。実装を進めるための単体テストは、内側の TDD で1本ずつ書く。受け入れテストは case の `satisfies` または test の options の `meta.criteria` に ID を書いて結ぶ。[criteria とテストを結ぶ](../../../docs/testing/e2e-ledger-howto.md#criteria-とテストを結ぶ)
2. **実装が壊れたら落ちるテストにする。** 自分で作ったスタブやモックの戻り値を確かめるだけのテストは書かない（実装後も成功し続け、何も保証しない）。対象の関数・部品は本物を import する。まだ無ければ、import できないこと自体が Red になる。
3. **約束が観測できる一番下の層で確かめる。** 下の層で確かめられるものを E2E に上げない。逆に、DB の制約・RLS・権限は DB を通さないと確かめられないので、単体テストで代わりにしない。
4. **台帳を通す。** 台帳の対象になる層（storybook・isolated・integration）のテストは、契約・case・tag を同じ変更で書く。新しいブラウザのテストを app の profile（`playwright.shared-seed.config.ts` の対象。`e2e/` と `e2e/auth/` のうち `isolated` 以外）に足さない。howto の手順1の5（app の test を case に結ぶ）は、既にある app の test を直すときだけに使う。
5. **消した・変えた振る舞いが無いことは確かめない。** 機能を削除する・変えるときに、「読み込みの案内は出ない」「消したページは 404」「ダイアログは開かない」のような、元の実装が無ければ意味をなさないテストを書かない。古い振る舞いを確かめていたテストは、消すか、新しい約束を確かめる形に書き換える。今もある規則による「出さない」（権限の無い人にボタンを出さない、など）は約束なので、これまでどおり書く。

## 手順

### Step 1. criteria を読み込む

1. 引数の ID（例: `feedback.vote.toggle.add-persists`）から要件定義書を決め（ID の先頭がファイル名の機能・話題）、まず検査する。問題があれば `/requirements` で直してから進む。

   ```bash
   pnpm requirements:check ".claude/requirements/requirements-{機能}.md"
   ```

2. `親ID#条件ID` が渡されたら親の criteria を読み、指定された条件を探す。親 ID だけで `conditions` があれば、不足している条件を1件ずつ扱う。その criteria が `status: active` であることを確かめる。`planned`・`retired` は書かない。
3. ID を渡されず機能名だけのときは、active な criteria のうち受け入れテストが無いものを一覧にし、どれから始めるかを聞く（計画書の Batch に ID が書いてあれば、その順に従う）。
4. 要件定義書が旧形式（criteria ブロックが無い）なら、テストを書かず、先に `/requirements` で書き直す（ID の無い約束には受け入れテストを結べない）。
5. 既に受け入れテストにできるものがあるかを探す。対象の条件全体（分けていなければ statement 全体）を確かめ、層の下限を満たす実行対象のテストがあれば再利用する。既に criteria に結ばれていれば報告し、結ばれていなければ Step 3・4 で結ぶ。

### Step 2. 層を決める

criteria の kind から層を1つ決める。観測する層・時点や適用する status が違う場合は、先に `/requirements` の Step 4 で別の criteria に分ける。同じ表示で確認できる通知の1行目と2行目は1件にまとめて両方を検証する。同じルールを別々の操作で確かめ、不足を個別に追う場合だけ `conditions` を使う。分け方を変えるときは先に `/requirements` で要件と台帳をそろえる。

| 確かめたいこと | 層 | 置き場所 | 台帳 | 実行 |
|---|---|---|---|---|
| 純粋な関数・Zod スキーマ・整形 | 単体（`unit`。node 環境） | `src/**/__tests__/*.test.ts` | 対象外 | `pnpm vitest` |
| 部品の表示・操作・状態（jsdom で足りるもの） | コンポーネント（`component`。jsdom） | 部品と同じ階層の `*.test.tsx`（`__tests__/` の中に置くと node 環境の `unit` になり、DOM が無い） | 対象外 | 同上 |
| 部品・ページの状態の見た目と操作（実ブラウザ、Story ごと） | Storybook | `.storybook/tests/*.spec.ts` | 要る | `pnpm test:storybook <spec> --output <別フォルダー>` |
| Action・RPC の保存・権限・RLS・入力の拒否・原子性 | 統合（`db-test-files.json` の `verifiedFiles`。台帳の profile と project は `integration`） | `src/**/__tests__/*.integration.test.ts`（名前は慣習で、分類は登録で決まる） | 要る | `pnpm test:integration:local` |
| 画面を通した操作の往復、利用者ごとの見え方 | isolated E2E | `e2e/isolated/*.spec.ts` | 要る | PR の CI（Step 5） |
| アプリの操作から呼べない DB の中の処理（外部キーの連鎖、定期処理の関数） | DB（pgTAP） | `supabase/tests/*.test.sql` | まだ結べない（下の注意） | 統合テストの前に、同じ DB で流れる（`pnpm test:integration:local`・CI の `E2E integration`） |

criteria の kind からの層（invariant と authorization は下限。それより下の層のテストでは満たした数に入らない）:

| kind | 層 |
|------|-------|
| behavior（画面の結果） | 操作の直後の表示は component / Storybook。再読み込み後の永続化と、別の画面への反映は isolated |
| invariant（どの経路でも成り立つデータの状態） | 統合だけ（DB の制約・トリガー・連鎖で守るので、DB を通さないと確かめられない。画面からの E2E では「どの経路からでも」を示せない）。アプリに入口の無い削除の連鎖と定期処理だけは DB（pgTAP） |
| authorization（直接呼ばれても拒否する） | 統合だけ（`authorization`・`rls` の観点） |
| constraint の上限（文字数・件数） | 入力の検証は単体（Zod）。DB の CHECK・RPC で守る上限は統合 |
| constraint の回数の制限（1日N回など） | 統合（サーバーで数えて拒否するため） |
| constraint のアクセシビリティ | component / Storybook |
| constraint の対応環境（スマホなど） | Storybook か isolated の project（`mobile-chrome`） |

**DB（pgTAP）の層は、品質ゲートで流れるが、まだ台帳と結べない。** `supabase/tests/` の pgTAP は統合テストを流すたびに同じ DB で流れ、落ちればゲートも落ちる。ただし台帳は結果を case として数えないので、この層だけで確かめた criteria は不足として残す。利用者の用意と「その人として読み書きする」関数は `supabase/tests/helpers/actors.psql` を使う。拒否を確かめる検査は、守っている規則を外すと落ちることを確かめる（別の規則で同じコードの拒否になり、素通りすることがある）。

アプリ側の分岐（Action の入力チェックなど）の単体テストは、内側の TDD で書く。invariant・authorization の受け入れテストにはならない。

**統合テストは、今は日程（`schedule`）・参加申請（`session-application`）・通知（`notification`）・シナリオ検索（`scenario-search`）の fixture でしか書けない。** 実行時の照合が actor のそろった所有 fixture を要求し、その呼び出し口が `withIntegrationFixture`・`withApplicationIntegrationFixture`・`withNotificationIntegrationFixture`・`withScenarioSearchIntegrationFixture` の4つだけだから（`fixtures.json` に載っている他の fixture、例えば `feedback-vote` は isolated 用で、統合には使えない）。通知の fixture は actor 7種類（運営の `moderator` を含む）で、セッション・参加者・フィードバックを options で指定して作る（`e2e/fixtures/notification.ts`）。通知の case を足すときは、case の ID ごとの期待値（操作する actor・セッションの作り方・参加者・フィードバック・状態の履歴の有無）を `scripts/e2e/notificationIntegrationPolicy.ts` の `NOTIFICATION_CASES` に1行足す（無いと実行時の照合で `FIXTURE_KIND_MISMATCH` になる）。シナリオ検索の fixture は、シナリオ・タグ・お気に入りとプレイ済み・関連セッションと参加者（`sessions`）を、確かめたい組み合わせで書いて渡す。検索のほか、シナリオ詳細の case にも使う（`e2e/fixtures/scenarioSearch.ts`）。case を足すときは、variant ごとの操作する actor を `scripts/e2e/scenarioSearchIntegrationPolicy.ts` の `SCENARIO_SEARCH_CASES` に足す。それ以外の機能の invariant・authorization は、受け入れテストを書かずに終え、fixture と照合の基盤を広げる別の計画が要ることをユーザーに伝える（その criteria は不足のまま残る）。

決めた層・テストファイル・台帳の入口（target）を1行で示して、そのまま書く。次のときだけ書く前にユーザーに聞く: 層の選び方が kind の表で1つに決まらない、新しい fixture が要る、統合の fixture が無い。
### Step 3. テストを書く

各層の書き方は、下の実例に合わせる（新しい流儀を作らない）。

| 層 | 実例 | 要点 |
|----|------|------|
| 単体（DB を使わない） | `src/app/(main)/scenarios/new/__tests__/schema.test.ts` | 境界値は「ちょうど」と「1つ超え」の両方。criteria を結ぶテストは修飾なしの `it` / `test` で書く |
| コンポーネント | 部品の隣の `*.test.tsx` | `composeStories` で Story を再利用し、Testing Library の role とアクセシブル名で探す。部品や Story がまだ無ければ、stories の import が失敗すること自体が Red になる |
| Storybook | `.storybook/tests/*.spec.ts` | Story ID を開いて操作する。Server Action は `sb.mock` の既定（待ってから成功）か、Story の `beforeEach` で変えた戻り値を使う。Story ID はタイトルと書き出し名から作られるので、Story がまだ無ければ、`react-rules.md` の Story Title の形式で決めたタイトルと名前から ID を作って書く（Story が無いことが Red の理由になり、内側の TDD で Story を作る）。部品が新しい `actions.ts` を使うなら、`__mocks__/actions.ts` と `.storybook/preview.ts` の `sb.mock` の登録も内側の TDD で足す（無いと実際の Server Action を呼んで、期待と違う理由で落ちる） |
| 統合 | `src/app/(main)/sessions/[id]/__tests__/sessionApplicationApply.integration.test.ts` | `withIntegrationFixture` / `withApplicationIntegrationFixture` / `withNotificationIntegrationFixture` / `withScenarioSearchIntegrationFixture` の中で、`withIntegrationRequest` で利用者の JWT を付けて Action を直接呼び、DB を読み直して確かめる。作る行は操作の前に `journal.reserve`、作った後に `journal.record`。test の options に `meta: { ledger: { caseId, variant, binding } }` を付ける。**assertion の後に、case の `checks` の観点（target と aspect の組）ごとに `completeIntegrationCheck(evidence, target, aspect)` を1回ずつ呼ぶ**（足りなくても重複しても実行時の照合で止まる）。`db-test-files.json` の `verifiedFiles` に登録する（旧い `files` には入れない） |
| isolated E2E | `e2e/isolated/feedback-vote.spec.ts` | `e2e/fixtures/test.ts` から、その fixture の test（例: `feedbackVoteTest`）を `test` として import する。`asActor` で利用者を選び、`e2e/pages/` の page object を使う。作る行は操作の前に `fixtureJournal.reserve`、確かめた後に `record`。`tag: ['@case:…', '@variant:…', '@binding:…']` を付け、再読み込みして永続化まで確かめる |

共通の決まり:

- テスト名は日本語で、観測できる結果を書く（「〜すると〜になる」）。
- セレクタは role とアクセシブル名を第一にする。PandaCSS のクラスは使わない（`testing-patterns.md` の 2 節）。
- 固定の待ち時間（`waitForTimeout`）を使わず、期待する状態を待つ。
- 失敗の分岐（Result の `err`、拒否、エラー表示）も、約束にある分は必ず書く。
- isolated では、まず `e2e/ledger/fixtures.json` の既存の fixture と actor で足りるかを確かめる（統合は上の4つに限られる）。足りなければ新しい fixture が要る。fixture は専用 DB の行の所有と後始末まで作るものなので、テストを書く作業に混ぜず、ユーザーに伝えて別の作業（計画）にする。

### Step 4. 台帳を書く・結び付きを確かめる

要件の文を同じ ID のまま直した場合（statement、または条件の expectation）は `pnpm req-viewer --base <比較元>` の「一覧 → 一括点検 → 期待結果の変更」を開く。対象の条件 ID と入口ごとに、変更前の期待結果なら落ちる assertion と実行した記録を照合する。対応テストがあっても実行記録がなければ「記録なし」と報告する。約束の中身を変えた場合は、古い ID を `retired` にして新しい ID を足す（`tdd-workflow.md` の「criteria を変える」）ので、この一覧には出ない。古い ID を確かめていたテストを新しい約束に書き換えて結び直す。[実行記録を指定する方法](../../../docs/testing/e2e-ledger-howto.md#一括点検と期待結果の変更レビュー)

unit・unit-dom・component の受け入れテストは、`it` / `test` の options の `meta.criteria` に ID を書いて結ぶ（台帳は書かない）。書いたら、その場で `pnpm typecheck` を流す。

`scope` 付きの共通要件は、`meta.criteria` や `satisfies` では結ばない。確かめる入口を1つ決め、`e2e/ledger/common-criteria/{機能}.json` のその入口に条件と証拠（case の variant か、テストの `meta.commonEvidence` の ID）を書く（[共通要件を入口ごとに確かめる](../../../docs/testing/e2e-ledger-howto.md#共通要件を入口ごとに確かめるcommon-criteria)）。

新しい入口を足したときも、同じファイルにその入口の判定を書く。

結ぶ前に、対象の条件と statement の該当部分を句（誰が・どんな状態で・何をすると・何がどうなるか、条件の境目、除外する対象）に分け、句ごとに確かめている assertion を表にする。欠けた句があるテストは結ばず、足りない句のテストを足す（例: 「日本時間の同じ日付で1回」は、UTC の実装なら必ず落ちる時刻の組が要る）。

storybook・isolated・統合では、`docs/testing/e2e-ledger-howto.md` の「手順1」に従う。

1. `pnpm e2e:ledger:update` で入口の ID（`action:…#…`、`page:…`、`surface:…`）を最新にし、確かめる入口を決める。
2. `e2e/ledger/contracts/{機能}.json` に、入口ごとの観点（`render`・`persist`・`authorization`・`validation`・`rls` など）と実行条件を書く。入口の種類ごとに最低限の観点が決まっている。確かめない観点は `notApplicable` に理由と代わりに確かめている場所を書く。
3. `e2e/ledger/scenarios/{機能}.json` に case を書き、`checks` で契約の要件を指す。`satisfies` に criteria の ID を書く。Red の段階では test を結んでから `status: "implemented"` にする（test の無い case は `planned`）。
4. spec の tag、または統合テストの `meta.ledger` で test を case に結ぶ。

契約の `basis` には要件定義書・テスト・実装のファイルを書き、計画書は書かない（計画書は完了すると消すので参照が切れ、書き換えるにも移行の理由が要る）。既存の契約の `expectation` を書き換えたときの理由の記録（`migrations.json`）は、その Batch で文章を書き終えてから締めの前に1回だけ書く（文章を変えるたびに `deltaId` が変わる）。

結び付きは、台帳の対象外の受け入れテストも含めて検査する。

```bash
pnpm e2e:ledger:update
pnpm e2e:ledger:check --base <比較元の SHA>
```

結んだ ID（分割時は `親ID#条件ID`）だけが `e2e/ledger/criteria-pending/` の不足から消えたことを確かめる。エラーコードの意味と直し方は howto の「エラーコード早見表」。

### Step 5. 失敗することを確かめる

書いたテストを流し、**期待した理由で**失敗することを確かめる（import できない、期待した値と違う、要素が無い）。セットアップの誤り（fixture が作れない、分類の登録漏れ、台帳のエラー）で落ちているなら、それは Red ではないので直す。

- 単体・コンポーネント: `pnpm vitest <ファイル>`（`vitest run` の別名なので `run` を重ねない。並行作業中は `--maxWorkers=2`）
- Storybook: `pnpm test:storybook <spec> --output <別フォルダー>`。設定（`.storybook/playwright.config.ts`）が `node_modules/.cache/storybook-browser-tests` に自分でビルドし、6007 番で配信する。手で `storybook build` を流さない（起動中の Storybook のキャッシュを壊す）。
- 統合: `pnpm test:integration:local`（全件で数分。Docker とローカルの Supabase CLI が要る）。`pnpm test:integration` は旧い実 DB のテスト用の設定で、台帳に結んだ統合テストは流れない。
- isolated: 手元に1本だけ流すコマンドが無い。`pnpm e2e:verify:changed` は、台帳を変えると登録済みの全件に広がる（受け入れテストを足すと必ず変わる）ので流さず、PR の CI で確かめる（`plan-mode.md` の「全体の品質ゲートは CI に任せる」）。Red は、同じ約束を確かめる内側のテストが期待した理由で落ちることで確かめる。内側のテストで表せない約束なら、テストだけのコミットを先にドラフトの PR へ push し、CI で落ちるのを見る。
- `test-results/` を消さないよう、Playwright の `--output` は別のフォルダーにする。
- 送られたリクエストを確かめる単体テスト（`createDbClient` を `vi.mock` する形。実例は `src/app/(main)/feedback/__tests__/toggleVote.test.ts`。`db-test-files.json` の `mockedFiles` への登録が要る）は、実装の詳細を確かめるもので受け入れテストにはならない。内側の TDD の手段として使う。
- 既に実装がある約束で、書いたテストが最初から通るときは、実装の一部を壊すと落ちることを確かめてから戻す（テストが結果を見ているかの確認）。戻したら `pnpm e2e:ledger:update` と `pnpm e2e:ledger:check` を流し直す（壊した間に作った生成物が残る）。DB の関数を壊すときは、`scripts/e2e/environmentCatalogExpected.ts` の関数の `body` も同じ書き換えで合わせ、終わったら両方を戻す（合わせないと、テストの前の環境の段で catalog の照合に止められる）。

### Step 6. 報告と引き継ぎ

短く報告する。

1. criteria の ID、層、テストファイル、台帳・`db-test-files.json` の変更
2. 失敗の内容（何が足りなくて落ちているか）
3. 書かなかった場合はその理由（要件の不足で `/requirements` に回した、統合の fixture が無い、など）
4. テストを書いて約束を足した・変えたなら、関連する定義書も直したこと（`tdd-workflow.md` の「決め事・仕様が変わったら」）

続けて、同じセッションで内側の TDD を回す（`.claude/rules/tdd-workflow.md` の「内側の TDD の決まり」）。受け入れテストが通ったら全体を整え、次の criteria に進む。手元の検査と `/review-diff` は Batch の締めで行う（`plan-mode.md`）。

## Codex から使わない

このスキルはユーザーとの確認と、専用 DB を起動するテストの実行を含むので、Codex には配らない（`.skillshare/config.yaml` の codex の `exclude`）。criteria から作る実装は Codex ハーネスに任せない（`tdd-workflow.md`）。

## しないこと

- 自分のスタブ・モックの戻り値を確かめるテスト（大原則 2）
- app の profile への新しい spec の追加、`e2e/.auth/user.json` を使うログイン（`test:e2e:shared-seed:local` が共有 seed E2E のために作るもの）
- `vitest.config.ts` や Playwright の設定を、テストを通すために書き換えること
- テストを通すための `skip`・`fixme`・`retry`
