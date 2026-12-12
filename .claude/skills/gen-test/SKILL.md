---
name: gen-test
description: 要件定義書（.claude/requirements/）の受け入れ条件から、確かめる層を選んで失敗するテストを書く（TDD の Red）。単体・コンポーネント・Storybook・isolated E2E・DB 付きの統合テストのどれで確かめるかを決め、E2E 台帳（e2e/ledger/）の契約・case・tag とテスト分類（db-test-files.json）もあわせて書く。「テストを書いて」「失敗するテストを生成」「gen-test」で起動。バグの再現テストは /fix-bug、テストの棚卸しは /audit-test-overlap を使う。
argument-hint: "<機能名 | 要件定義書のファイル> [criteria の ID ...]"
---

# 失敗するテストを書く（/gen-test）

TDD の Red。要件定義書の約束ごとに、どの層で確かめるかを決め、失敗するテストと台帳の記入までを行う。

```
/requirements → 画面モック → [Plan] → [/gen-test] → 実装（Green） → Refactor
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

1. **テストは約束を確かめる。** 1つのテストは、要件定義書の criteria（旧形式では項目表の行）の少なくとも1つに対応させる。どの約束にも対応しないテストは書かない。テストのコードから criteria の ID を指す書き方は `docs/plans/requirements-test-links.md` で決める。それまでは、コードには書かず、Step 6 の対応表を記録にする。
2. **実装が壊れたら落ちるテストにする。** 自分で作ったスタブやモックの戻り値を確かめるだけのテストは書かない（実装後も成功し続け、何も保証しない）。対象の関数・部品は本物を import する。まだ無ければ、import できないこと自体が Red になる。
3. **約束が観測できる一番下の層で確かめる。** 下の層で確かめられるものを E2E に上げない。逆に、DB の制約・RLS・権限は DB を通さないと確かめられないので、単体テストで代わりにしない。
4. **台帳を通す。** 台帳の対象になる層（storybook・isolated・integration）のテストは、契約・case・tag を同じ変更で書く。新しいブラウザのテストを旧 app の profile（`playwright.config.ts` の対象。`e2e/` と `e2e/auth/` のうち `isolated` 以外）に足さない。howto の手順1の5（app の test を case に結ぶ）は、既にある app の test を直すときだけに使う。

## 手順

### Step 1. 約束を読み込む

1. 引数から要件定義書を決める（`feedback` → `.claude/requirements/requirements-feedback*.md`）。指定が無ければ一覧から聞く。候補が複数あるとき（`requirements-feedback.md` と `requirements-feedback-vote.md` など）は、新形式を優先し、どれを対象にするか聞く。旧形式のファイルで「`requirements-{機能}-{話題}.md` を正とする」とリンクだけになっている節は、話題のファイルに移した約束なので拾わない（両方から拾うとテストが重複する）。
2. **新形式**（```criteria ブロックがある）なら、まず検査する。問題があれば `/requirements` で直してから進む。

   ```bash
   node .claude/skills/requirements/scripts/check.mjs ".claude/requirements/requirements-{機能}.md"
   ```

   `status: active` の criteria がテストの対象。`planned`・`retired` は書かない。引数で ID を指定されたらそれだけにする。
3. **旧形式**なら、ユーザーストーリー・データモデル・バリデーション・権限・画面の流れから項目を拾い、`{機能}-{連番}` の仮 ID を振る。「テスト観点（/gen-test への引き継ぎ）」の節があればそれも拾う。権限・エラー時の振る舞い・境界値が読み取れなければ、`/requirements refine {機能} --focus {観点}` で補ってから進む（推測でテストを書かない）。
4. 既にあるテストを探し、約束ごとに「あり / 一部だけ / なし」を付ける（`/requirements` の Step 6 と同じ基準。`skip`・`fixme`・台帳で pending のもの、結果を見ていない assertion は「なし」）。「なし」と「一部だけ」の足りない部分が、このスキルで書く範囲。

### Step 2. 層を決める

約束ごとに、下の表から確かめる層を1つ選ぶ（1つで足りない約束は分けて複数の層に置く。例: 権限は「画面で隠す」を Storybook、「操作を拒否する」を統合テスト）。

| 確かめたいこと | 層 | 置き場所 | 台帳 | 実行 |
|---|---|---|---|---|
| 純粋な関数・Zod スキーマ・整形 | 単体（`unit`。node 環境） | `src/**/__tests__/*.test.ts` | 対象外 | `pnpm vitest` |
| adapter・Action が組み立てる問い合わせ（DB は使わない） | 単体（`unit`）＋ モック境界の登録 | 同上 | 対象外 | 同上 |
| 部品の表示・操作・状態（jsdom で足りるもの） | コンポーネント（`component`。jsdom） | 部品と同じ階層の `*.test.tsx`（`__tests__/` の中に置くと node 環境の `unit` になり、DOM が無い） | 対象外 | 同上 |
| 部品・ページの状態の見た目と操作（実ブラウザ、Story ごと） | Storybook | `.storybook/tests/*.spec.ts` | 要る | `pnpm test:storybook <spec> --output <別フォルダー>` |
| Action・RPC の保存・権限・RLS・入力の拒否・原子性 | 統合（`db-test-files.json` の `verifiedFiles`。台帳の profile と project は `integration`） | `src/**/__tests__/*.integration.test.ts`（名前は慣習で、分類は登録で決まる） | 要る | `pnpm e2e:verify:changed --base <比較元> --no-shadow` |
| 画面を通した操作の往復、利用者ごとの見え方 | isolated E2E | `e2e/isolated/*.spec.ts` | 要る | 同上 |

criteria の kind からの層（invariant と authorization は下限。それより下の層のテストでは満たした数に入らない）:

| kind | 層 |
|------|-------|
| behavior（画面の結果） | 操作の直後の表示は component / Storybook。再読み込み後の永続化と、別の画面への反映は isolated |
| invariant（どの経路でも成り立つデータの状態） | 統合だけ（DB の制約・トリガー・連鎖で守るので、DB を通さないと確かめられない。画面からの E2E では「どの経路からでも」を示せない） |
| authorization（直接呼ばれても拒否する） | 統合だけ（`authorization`・`rls` の観点） |
| constraint の上限（文字数・件数） | 入力の検証は単体（Zod）。DB の CHECK・RPC で守る上限は統合 |
| constraint のアクセシビリティ | component / Storybook |
| constraint の対応環境（スマホなど） | Storybook か isolated の project（`mobile-chrome`） |

アプリ側の分岐（Action の入力チェックなど）を単体テストで確かめるのはよい。ただし invariant・authorization の criteria を、その単体テストだけで満たしたことにしない（Step 6 の対応表では「一部だけ」）。

**統合テストは、今は日程（`schedule`）と参加申請（`session-application`）の fixture でしか書けない。** 実行時の照合が actor 5種類のそろった所有 fixture を要求し、その呼び出し口が `withIntegrationFixture` と `withApplicationIntegrationFixture` の2つだけだから（`fixtures.json` に載っている他の fixture、例えば `feedback-vote` は isolated 用で、統合には使えない）。それ以外の機能の invariant・authorization は、統合テストを書かず、fixture と照合の基盤を広げる別の計画としてユーザーに伝える（対応表では「なし」のまま残る）。

決めた結果を表にしてユーザーに示し、確認を取ってから書く。

| 約束（criteria の ID） | 層 | テストファイル | 台帳の入口（target） |
|---|---|---|---|

### Step 3. テストを書く

各層の書き方は、下の実例に合わせる（新しい流儀を作らない）。

| 層 | 実例 | 要点 |
|----|------|------|
| 単体（DB を使わない） | `src/app/(main)/scenarios/new/__tests__/schema.test.ts` | 境界値は「ちょうど」と「1つ超え」の両方。同じ形の入力を並べて確かめるときは `it.each` |
| 単体（モック境界） | `src/app/(main)/feedback/__tests__/toggleVote.test.ts` | `@/lib/supabase/server` の `createDbClient` を `vi.mock` し、`vi.importActual` で取った本物の SDK に `fetch` の `vi.fn` を渡したクライアントを返させる。送られたリクエストを確かめる。DB のモジュールを import するので、`scripts/e2e/db-test-files.json` の `mockedFiles` に理由を付けて登録する（登録しないと分類が失敗する） |
| コンポーネント | 部品の隣の `*.test.tsx` | `composeStories` で Story を再利用し、Testing Library の role とアクセシブル名で探す。部品や Story がまだ無ければ、stories の import が失敗すること自体が Red になる |
| Storybook | `.storybook/tests/*.spec.ts` | Story ID を開いて操作する。Server Action は `sb.mock` の既定（待ってから成功）か、Story の `beforeEach` で変えた戻り値を使う。Story ID は Story のタイトルから作られるので、Story がまだ無い約束はここでは書かず、Step 6 で「Story の作成後に書く」と報告する |
| 統合 | `src/app/(main)/sessions/[id]/__tests__/sessionApplicationApply.integration.test.ts` | `withIntegrationFixture` / `withApplicationIntegrationFixture` の中で、`withIntegrationRequest` で利用者の JWT を付けて Action を直接呼び、DB を読み直して確かめる。作る行は操作の前に `journal.reserve`、作った後に `journal.record`。test の options に `meta: { ledger: { caseId, variant, binding } }` を付ける。**assertion の後に、case の `checks` の観点（target と aspect の組）ごとに `completeIntegrationCheck(evidence, target, aspect)` を1回ずつ呼ぶ**（足りなくても重複しても実行時の照合で止まる）。`db-test-files.json` の `verifiedFiles` に登録する（旧い `files` には入れない） |
| isolated E2E | `e2e/isolated/feedback-vote.spec.ts` | `e2e/fixtures/test.ts` から、その fixture の test（例: `feedbackVoteTest`）を `test` として import する。`asActor` で利用者を選び、`e2e/pages/` の page object を使う。作る行は操作の前に `fixtureJournal.reserve`、確かめた後に `record`。`tag: ['@case:…', '@variant:…', '@binding:…']` を付け、再読み込みして永続化まで確かめる |

共通の決まり:

- テスト名は日本語で、観測できる結果を書く（「〜すると〜になる」）。
- セレクタは role とアクセシブル名を第一にする。PandaCSS のクラスは使わない（`testing-patterns.md` の 2 節）。
- 固定の待ち時間（`waitForTimeout`）を使わず、期待する状態を待つ。
- 失敗の分岐（Result の `err`、拒否、エラー表示）も、約束にある分は必ず書く。
- isolated では、まず `e2e/ledger/fixtures.json` の既存の fixture と actor で足りるかを確かめる（統合は上の2つに限られる）。足りなければ新しい fixture が要る。fixture は専用 DB の行の所有と後始末まで作るものなので、テストを書く作業に混ぜず、ユーザーに伝えて別の作業（計画）にする。

### Step 4. 台帳を書く（storybook・isolated・統合のとき）

`docs/testing/e2e-ledger-howto.md` の「手順1」に従う。要点:

1. `pnpm e2e:ledger:update` で入口の ID（`action:…#…`、`page:…`、`surface:…`）を最新にし、確かめる入口を決める。
2. `e2e/ledger/contracts/{機能}.json` に、入口ごとの観点（`render`・`persist`・`authorization`・`validation`・`rls` など）と実行条件を書く。入口の種類ごとに最低限の観点が決まっている。確かめない観点は `notApplicable` に理由と代わりに確かめている場所を書く。
3. `e2e/ledger/scenarios/{機能}.json` に case を書き、`checks` で契約の要件を指す。Red の段階では test を結んでから `status: "implemented"` にする（test の無い case は `planned`）。
4. spec の tag、または統合テストの `meta.ledger` で test を case に結ぶ。
5. 検査する。

   ```bash
   pnpm e2e:ledger:update
   pnpm e2e:ledger:check --base <比較元の SHA>
   ```

   エラーコードの意味と直し方は howto の「エラーコード早見表」。

### Step 5. 失敗することを確かめる

書いたテストを流し、**期待した理由で**失敗することを確かめる（import できない、期待した値と違う、要素が無い）。セットアップの誤り（fixture が作れない、分類の登録漏れ、台帳のエラー）で落ちているなら、それは Red ではないので直す。

- 単体・コンポーネント: `pnpm vitest <ファイル>`（`vitest run` の別名なので `run` を重ねない。並行作業中は `--maxWorkers=2`）
- Storybook: `pnpm test:storybook <spec> --output <別フォルダー>`。流す前に Storybook をビルドする（`storybook build`）。起動中の Storybook に影響しうるので、流す前にユーザーに伝える。
- isolated・統合: `pnpm e2e:verify:changed --base <比較元> --no-shadow`。Docker とローカルの Supabase CLI が要る。統合テストだけなら `pnpm test:integration:local` でも流せる（手元の確認用）。`pnpm test:integration` は旧い実 DB のテスト用の設定で、台帳に結んだ統合テストは流れない。品質ゲートの実行中は、ポートが重なるのでどれも流さない。
- `test-results/` を消さないよう、Playwright の `--output` は別のフォルダーにする。
- 既に実装がある約束で、書いたテストが最初から通るときは、実装の一部を壊すと落ちることを確かめてから戻す（テストが結果を見ているかの確認）。

### Step 6. 報告と引き継ぎ

ユーザーに次を報告する。

1. 約束と層の対応表（Step 2 の表に、実行した結果を足したもの）
2. 書いたファイルと、台帳・`db-test-files.json` の変更
3. 失敗の内容（約束ごとに、何が足りなくて落ちているか）
4. テストを書かなかった約束と理由（要件の不足で `/requirements` に回したもの、層の都合で後回しにしたもの）

次のフェーズ: 実装（Green）は `/codex-implement`（Codex ハーネス）か `tdd-implementer`（Claude が実装）。通ったら `pnpm quality:changed --base <比較元>` で品質ゲートを流す。

## Codex から使わない

このスキルはユーザーとの確認と、専用 DB を起動するテストの実行を含むので、Codex には配らない（`.skillshare/config.yaml` の codex の `exclude`）。Codex に実装させるときは、オーケストレータがこのスキルで書いたテストを受け入れ基準としてプロンプトに渡す（`codex-harness.md`）。

## しないこと

- 自分のスタブ・モックの戻り値を確かめるテスト（大原則 2）
- 旧 app の profile への新しい spec の追加、`e2e/.auth/user.json` を使うログイン（旧設定の調査用で、品質ゲートの証拠にならない）
- `vitest.config.ts` や Playwright の設定を、テストを通すために書き換えること
- テストを通すための `skip`・`fixme`・`retry`
