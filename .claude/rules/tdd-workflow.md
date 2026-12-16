# TDD Development（テスト駆動開発）

要件定義書の受け入れ条件（criteria）を1件ずつ、外側の受け入れテストと内側の TDD の二重ループで実装する。この節が、新しい機能を PR にするまでの流れの正本。

## 全体の流れ

```
① /requirements → ② /mock-design → ③ 計画（Plan → /review-plan）
→ ④ Batch ごとに［criteria を1件ずつ: 受け入れテスト（Red）→ 内側の TDD → 受け入れテストが通る → 整える］→ Batch の締め
→ ⑤ 最終確認 → ⑥ main の取り込み・push・PR
```

| 段 | すること | 担当 |
|----|---------|------|
| ① 要件定義 | `/requirements` で要件定義書（`.claude/templates/requirements-template.md` の形）を書く。criteria の一覧が、そのまま**テストリスト**になる。テストと台帳はまだ作らない | Claude とユーザーの対話 |
| ② 画面モック | `/mock-design` で Artifact の画面モックを作り、承認をもらう。URL を要件定義書の「画面モック」に書く。モックで約束が増えたら①に戻る | 同上 |
| ③ 計画 | 3ファイル以上か100行以上なら `Plan` で `docs/plans/` に計画書を書き（`plan-mode.md`）、Step ごとに**満たす criteria の ID** を書く。あわせて「台帳と fixture の準備」（下の節）を計画に入れる。`/review-plan` でレビューし、ユーザーが承認する | Plan エージェント・レビューのエージェント |
| ④ 実装 | `/exec-plan` で、Batch ごとに下の「criteria の1件のループ」を回し、Batch の締め（`plan-mode.md`）でゲート・`/review-diff`・コミット | メインの Claude（内側の TDD は自分で回す） |
| ⑤ 最終確認 | 最終 Batch のコミットの前に、計画全体の差分（`git diff <計画を始めたときの HEAD>`）を、ファイルをまたぐ重複（同じ定数・型・計算が2か所以上）の観点で1回見て整える（Batch ごとの `/review-diff` はその Batch の差分しか見ない）。そのうえで `/review-diff`（必須）。active な criteria ごとに受け入れテストがあるかを、`/requirements` の Step 6 の対応表で確かめる。テストを書けずに不足として残す criteria は、ID と理由を Issue にし、PR の本文にも書く（planned に下げてごまかさない）。計画書を `docs/plans/done/` に移す | メインの Claude・レビューのエージェント |
| ⑥ PR | push の前に最新の main を取り込む。Batch ごとに書いた移行の記録（`migrations.json`）を、main との分岐点を比較元にした1件にまとめ直す（`docs/testing/e2e-ledger-howto.md` の手順3）。`pnpm quality:changed --base $(git merge-base origin/main HEAD)` を全件 shadow で流し直す（PR 全体を覆う）。`gh pr create`。構成が変わる PR には `/pr-artifact` で構成図を付ける（画面の見比べは CI が付ける） | メインの Claude |

小さな変更（計画が要らない規模）は③を飛ばし、④のループだけを回す。締めは Batch と同じ（`pnpm check` → `pnpm quality:changed --base <始めたときの HEAD> --no-shadow` → `/review-diff` → コミット）。

## 台帳と fixture の準備

新しいページ・Server Action・RPC を足すと、`pnpm e2e:ledger:update` が入口（`page:…`・`action:…#…`・`surface:…`）を抽出する。入口ごとに契約が要り、不足が比較元より増えると品質ゲートが `NEW_PENDING_ITEM` で止まる（`docs/testing/e2e-ledger-howto.md`）。criteria の受け入れテストだけでは、criteria に対応しない入口（ページの `render`、補助のボタンなど）が埋まらない。

計画では次を決めておく。

1. 足す入口の一覧と、それぞれの契約の観点を、どの Step で書くか（criteria の Step で書く入口と、準備の Step で書く入口に分ける）
2. isolated と統合で使う fixture と actor（`e2e/ledger/fixtures.json`）。既存で足りなければ、fixture を足す Batch を criteria の Batch より前に置く。統合テストの fixture は今は日程と参加申請しか無いので、それ以外の機能の invariant・authorization は、fixture を広げる計画が先に要る（無いまま進めるなら、⑤のとおり不足として Issue にする）
3. page object（`e2e/pages/`）は、その画面を最初に使う Step で作る。画面ができる前の準備の Step で作ると、セレクタを推測で書くことになる
4. DB のマイグレーションは、ファイルを書くところまでを準備の Step にする。リモートの DB への適用（`/supabase-migrate` は `db push` する）はフローの中で行わず、最後の1回にまとめてユーザーに確認してから行う（`plan-mode.md` の「リモートの DB への適用は最後にまとめる」）。同じ Step で直すファイルは、下の「DB のスキーマを変えるとき」の一覧から選んで計画に書く

### DB のスキーマを変えるとき

テーブル・列・制約・enum・ポリシー・関数を足す・変える・消すと、マイグレーションのほかに次も直す。どれが当たるかは計画の時点で決め、準備の Step のファイル一覧に載せる（2026-12 の通知の作り直しでは、計画に無かったファイルがテストの失敗で後から見つかった）。

| 直すもの | 当たるとき |
|---------|-----------|
| `src/db/types.ts`（生成物の形のまま） | 必ず |
| `src/db/enum.ts`・`src/db/helpers.ts` | enum・行の型を使っているとき |
| `scripts/e2e/environmentCatalogExpected.ts`（catalog の期待値） | 必ず。値の取り方は下 |
| `scripts/e2e/environmentCatalog.test.ts` | テーブル・列・制約・ポリシー・関数・トリガーの件数が変わるとき（件数を直書きしている） |
| `e2e/fixtures/fixtureCleanupRelations.ts` と、その件数を見る `scripts/e2e/fixtureCleanupRelations.test.ts` | `users`・`scenarios`・`game_sessions`・`feedbacks`・`tags` を参照する外部キーが変わるとき |
| `e2e/fixtures/legacySessionResources.ts` と `scripts/e2e/legacySessionCleanup.test.ts` | `session_id` と `created_at` を持つテーブルが増える・減るとき（型が登録を求める。テストは件数とモックの主キーの形を前提にしている） |
| `scripts/e2e/postgrestForeignKeyNames.test.ts` | 名前をそろえた外部キー（`20261104162014`）のテーブルを消す・作り直すとき |

マイグレーションを書いたら、次の順で確かめる。

1. `pnpm e2e:environment:check` を流す。専用のローカル Supabase に migration と seed を流し、catalog を期待値と比べる（数分。品質ゲートの実行中は流さない）。終了時に表示される `workdir`（`test-results/environments/run-<ID>/`）の `catalog-check.json` にずれ、`catalog.json` に実際の値がある。ずれを読み、意図した変更だけであることを確かめてから、実際の値を期待値に写す。Postgres が整形した表記（CHECK の式など）は推測で書かず、`catalog.json` から写す
   - 関数の `body` は、マイグレーションの `AS $$` と `$$;` の間の文字列そのもの。関数の本文を変えたら、実行を待たずにファイルから期待値に写す
2. 型の生成物は手元で作る道具が無い（上の検査は終わると DB を消す）。`supabase gen types` が出す形（列の名前順・`Insert` の省略可・`Relationships`）に合わせて手で書き、リモートに適用するときに `/supabase-migrate` が生成し直した結果と比べる
3. `pnpm typecheck` と `pnpm test:e2e-tools` を流す

### テストを足すときに直すもの

件数や case を直書きしている照合の道具があり、テストを足すと思わぬ場所が落ちる。テストを足す Step の対象ファイルに、当たるものを計画の時点で書く。

| 直すもの | 当たるとき |
|---------|-----------|
| `scripts/e2e/integrationExpectations.test.ts`（必要条件の数）・`scripts/e2e/testClassification.test.ts`（検証済みの DB テストの数）・`scripts/e2e/db-test-files.json` の `verifiedFiles` | 統合テストのファイルや case を足すとき |
| `scripts/e2e/notificationIntegrationPolicy.ts` の `NOTIFICATION_CASES` | 通知の fixture で統合テストの case を足すとき |
| `scripts/e2e/notificationIsolatedPolicy.ts` の `NOTIFICATION_INBOX_CASES` | 通知の受け手の isolated の case を足すとき |
| `git grep <古いID>` で見つかる台帳の外の直書き（`scripts/e2e/scheduleCheckExpectations.ts` など） | 部品の置き場所を変えて surface の ID が変わるとき |
| `pnpm typecheck` を流す | unit・component のテストに `meta.criteria` を書いたとき |

## criteria の1件のループ

```
criteria を1件選ぶ
  1. /gen-test <criteria の ID>: 層を決め、受け入れテストを1本書く（Red）。台帳の対象の層なら契約・case・tag も書く
  2. 内側の TDD: 受け入れテストが通るまで、単体・コンポーネントのテストを1本ずつ Red → Green → 整える
  3. 受け入れテストが通る（Green）→ 全体を整える → 次の criteria へ
```

- **外側（受け入れテスト）** は criteria を満たしたかの判定で、criteria と結ぶ。層は criteria の kind で決まる（`/gen-test` の Step 2）。
- **内側のテスト** は実装の設計を駆動するためのもので、criteria とは結ばない。実装の都合で分けたりまとめたりしてよい。
- 外側の層が単体・コンポーネントのとき（操作の直後の表示、入力の上限など）は、受け入れテストがそのまま内側のテストになり、ループは1つで済む。
- 3の「全体を整える」では、その criteria で足した定数・型・計算・文言が、既にほかのファイルに無いかを `git grep` で探し、あれば1か所にまとめる。内側の TDD の「整える」は、いま書いたテストと実装の範囲しか見ないので、別の criteria や Batch で足したファイルどうしの重複はここで拾う（2026-12 の通知で、種類の一覧と日数の計算が2か所ずつにでき、計画を終えるまで残った）。
- 受け入れテストを書いた時点で、Storybook の層なら Story が、コンポーネントの層なら部品の import 先が要る。無ければ、その不在が Red になる（Story は内側の TDD で部品と一緒に作る。`react-rules.md` のとおり部品とページの Story は必須）。

## 内側の TDD の決まり

内側はメインの Claude が自分で回す。サブエージェントや Codex に任せない（テストを書きながら設計を学び、次のテストを変えるのがこのループの目的なので、書き手を分けると成り立たない）。

1. **テストを1本だけ書き、期待した理由で失敗することを確かめる。** 失敗の内容（import できない、値が違う、要素が無い）を読んでから実装に進む。
2. **そのテストを通す最小の実装をする。** 確信が無ければ仮実装（決め打ちの値）で通し、2本目のテストで一般化する（三角測量）。自明なら最初から本実装してよい。
3. **すべてのテストが通ったまま整える。** 重複・名前・責務の分け方を直す。整えている間は振る舞いを変えない。
4. 1〜3を、受け入れテストが通るまで繰り返す。実行は対象のファイルだけ（コマンドは下の表）にして、1回を秒単位に保つ。外側が isolated・統合・Storybook のときは、それらは数分かかるので、内側の Red → Green のたびには流さない。内側のテストがそろったところで外側を流して確かめる。
5. 次のテストの候補を思いついたら、メモにして今のテストを先に終わらせる。
6. 実装を壊して受け入れテストが落ちることを確かめたら、戻してから `pnpm e2e:ledger:update` と `pnpm e2e:ledger:check` を流し直す（壊した間の生成物が残ると、戻したあとのゲートが食い違いで止まる）。DB の関数を壊すときは、catalog の期待値の `body` も同じ書き換えで合わせ、終わったら両方を戻す。
7. 検査・照合のコード（入力を拒否する決まりを並べたもの）は、テストが通ったあとで、決まりを1つずつ外してテストが落ちるかを確かめる。落ちなければ、その決まりの反例が別の決まりでも落ちていて、決まり自体を確かめていない。反例を、その決まりだけに当たる形に直す。

対象のファイルだけを流すコマンドは、置き場所で違う。`pnpm vitest` は `vitest.config.ts` の対象（`src/` の unit・component）しか拾わず、ほかの場所のファイルを渡すと「No test files found」で止まる。

| 置き場所 | コマンド |
|---------|---------|
| `src/` の unit・component | `pnpm vitest <ファイル>` |
| `scripts/e2e/`（抽出・台帳・環境の道具） | `pnpm exec vitest run --config scripts/e2e/vitest.config.ts <ファイル>` |
| 統合テスト | 専用の DB が要るので1本ずつは流さない。`pnpm test:integration:local`（`testing-patterns.md`） |

並行作業中は `--maxWorkers=2` を付ける。

t_wada 流の `tdd` スキルが使える環境では、それに従ってよい（上の決まりと同じ考え方）。

## Codex ハーネスとの関係

要件定義書の criteria から作る実装には、Codex ハーネス（`codex-harness.md`）を使わない。ハーネスは、要件定義書の無い実装（開発用のスクリプト、機械的な移行・置き換え）に使う。

## デザインの管理

- 正本は **Claude の Artifact で作った画面モック**（現行はフロストトーン: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92）。作る・直す・点検するときは `/mock-design` スキルを使う。
- モックの URL は、要件定義書の「画面モック」と、それを使う計画書の Context に書く。
- 実装の見た目の確認は Storybook（ページ全体の Story を含む。`react-rules.md`）で行い、モックと照合する。
- 静的なモックの HTML をリポジトリに置く場合は `docs/designs/mocks/` 配下に置く。

## スキル一覧

| 名前 | 種別 | 段 | 説明 |
|------|------|----|------|
| `/requirements` | スキル | ① | 要件定義書を書く・書き直す・補う |
| `/mock-design` | スキル | ② | Artifact の画面モックを作る・直す・点検する |
| `Plan` | エージェント | ③ | 実装計画を設計する（3ファイル以上、100行以上の変更） |
| `/review-plan` | スキル | ③ | 計画をレビューする |
| `/exec-plan` | スキル | ④ | 計画の Batch ごとに criteria のループを回し、締めでゲート・レビュー・コミット |
| `/gen-test` | スキル | ④ | criteria を1件受け取り、受け入れテストを1本書く（Red） |
| `/review-diff` | スキル | ④⑤ | 未コミット差分をレビューする |
| `/fix-bug` | スキル | バグ修正 | 再現テスト → 修正 |

## 進捗追跡

未実装の機能・技術的な課題は GitHub Issue（`gh issue list`）で管理する。進行中の実装は `docs/plans/` の計画書のチェックボックスで追跡し、完了した計画は `docs/plans/done/` に移す。

## バグ修正フロー

`/fix-bug` スキルを使用:

1. **テストケース見直し**: バグはテスト不足の証拠
2. **再現テスト作成（Red）**: バグを再現するテストを書く
3. **修正（Green）**: 最小限の修正でテストをパス
4. **リファクタ（任意）**: 必要に応じてコード改善

## リファクタリング時のルール

- 既存テストは必ず実行し、パスを維持
- 仕様変更がある場合はテストケースも更新
- 動作を変えずに品質のみを改善

## 要件定義書の配置

```
.claude/requirements/
├── requirements-{機能}.md          # 機能ごと
├── requirements-{機能}-{話題}.md   # 機能の中の大きな話題（投票など）
└── components/                     # 共通コンポーネントの仕様（旧形式）
```

新しく書く・書き直す要件定義書は `.claude/templates/requirements-template.md` の形にする。旧形式の文書（ブロックが無いもの）は、その機能に取りかかるときに `/requirements` で書き直す。

## スキル使い分けガイド

| 状況 | 使用するスキル |
|------|---------------|
| 新機能の開発 | 上の「全体の流れ」 |
| バグ修正 | `/fix-bug` |
| 要件定義書の無い実装（開発用スクリプト・機械的な移行） | `/codex-implement` か直接実装 |
| コーディング規約チェック | `/review-fix` |
| アドホックな問題解決 | `/serena` |
