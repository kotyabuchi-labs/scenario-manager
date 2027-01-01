# TDD Development（テスト駆動開発）

要件定義書の受け入れ条件（criteria）を1件ずつ、外側の受け入れテストと内側の TDD の二重ループで実装する。この文書が、機能を作る・変えて PR にするまでの流れの正本。

## 依頼を受けたら

依頼の言い方（「〇〇を作って」「〇〇の△△を□□にして」「〇〇を直して」）によらず、ソース（`src/`・`supabase/` など）を変える依頼を受けたら、コードを直す前に、どれに当たるかを決める。

| 依頼 | 進め方 |
|------|-------|
| 新しい機能 | 下の「全体の流れ」（`/build-feature`） |
| 既存の機能の振る舞いを変える・足す | 下の「既存の機能を変える」の線引きで決める。約束が変わるなら `/build-feature` で①から |
| 不具合（決まっている約束や、明らかに意図した動きのとおりになっていない） | `/fix-bug` |
| 約束が変わらない（見た目の調整、意味の変わらない言い換え、リファクタリング） | 直接直す。リファクタリングは下の「リファクタリング」 |
| 要件定義書の無い開発用の道具・機械的な移行 | `codex-harness.md` |

決めたら、作業を始める前に、どれに当たると判断したかと理由を一行でユーザーに伝える（例:「既読の扱いの約束が変わるので、要件定義書の既読の話題から直します」「約束の変わらない見た目の調整なので、直接直します」）。判断の誤りに、その場で気づけるようにするため。どれに当たるか迷ったら、ユーザーに聞く。

## 全体の流れ

```
① /requirements → ② /mock-design → ③ 計画（Plan → /review-plan）
→ ④ Batch ごとに［criteria を1件ずつ: 受け入れテスト（Red）→ 内側の TDD → 受け入れテストが通る → 整える］→ Batch の締め
→ ⑤ 最終確認 → ⑥ push・PR・マージキュー
```

| 段 | すること | 担当 |
|----|---------|------|
| ① 要件定義 | `/requirements` で要件定義書（`.claude/templates/requirements-template.md` の形）を書く。criteria の一覧が、そのまま**テストリスト**になる。テストと台帳はまだ作らない | Claude とユーザーの対話 |
| ② 画面モック | `/mock-design` で Artifact の画面モックを作り、`mock-reviewer` に見せて直してから、承認をもらう。URL を要件定義書の「画面モック」に書く。モックで約束が増えたら①に戻る | 同上 |
| ③ 計画 | 3ファイル以上か100行以上なら `Plan` で `docs/plans/` に計画書を書き（`plan-mode.md`）、Step ごとに**満たす criteria の ID** を書く。あわせて「台帳と fixture の準備」（下の節）を計画に入れる。`/review-plan` でレビューし、ユーザーが承認する | Plan エージェント・レビューのエージェント |
| ④ 実装 | `/exec-plan` で、Batch ごとに下の「criteria の1件のループ」を回し、Batch の締め（`plan-mode.md`）で手元の検査・`/review-diff`・コミット | メインの Claude（内側の TDD は自分で回す） |
| ⑤ 最終確認 | 計画の間に決めたこと・変えた仕様が、要件定義書と関連する定義書に反映されているかを確かめる（下の「決め事・仕様が変わったら」）。最終 Batch のコミットの前に、計画全体の差分（`git diff <計画を始めたときの HEAD>`）を、ファイルをまたぐ重複（同じ定数・型・計算が2か所以上）の観点で1回見て整える（Batch ごとの `/review-diff` はその Batch の差分しか見ない）。そのうえで `/review-diff`（必須）。active な criteria ごとに受け入れテストがあるかを、`/requirements` の Step 6 の対応表で確かめる。テストを書けずに不足として残す criteria は、ID と理由を Issue にし、PR の本文にも書く（planned に下げてごまかさない）。計画書を消す（`plan-mode.md` の「完了した計画」） | メインの Claude・レビューのエージェント |
| ⑥ PR | push の前に、移行の記録（`migrations.json`）が、develop との分岐点を比較元にした1件になっているかを確かめる（`docs/testing/e2e-ledger-howto.md` の手順3）。直したら `pnpm e2e:ledger:check --base $(git merge-base origin/develop HEAD)` を流す。全体の品質ゲートは手元で流さず、PR の CI と develop の6時間ごとの全件に任せる（`plan-mode.md` の「全体の品質ゲートは CI に任せる」）。develop の取り込みは要らない（マージキューが組み合わせを検査する。`coding-standards.md`）。`gh pr create`。構成が変わる PR には `/pr-artifact` で構成図を付ける（画面の見比べは CI が付ける） | メインの Claude |

小さな変更（計画が要らない規模）は③を飛ばし、④のループだけを回す。締めは区切りの Batch と同じ（`plan-mode.md` の手元の検査 → `/review-diff` → コミット → push して PR の CI に任せる）。

## 既存の機能を変える

既にある機能の振る舞いを変える・足すときも、上の①〜⑥で進める。違うのは①の範囲と、既存の criteria・テストの扱い。

### 要件定義書を直すかの線引き

| 変更 | 要件定義書 | 確かめ方 |
|------|-----------|---------|
| 利用者が観測できる約束が変わる・増える（操作の結果、表示する条件、権限、上限、エラーのときの表示） | 直す（下の表） | criteria の1件のループ |
| 約束が変わらない（見た目の調整、意味の変わらない文言の言い換え、リファクタリング） | 直さない | 見た目は画面モックと Storybook で照合する。リファクタリングは「リファクタリング」の節 |

迷ったら、その変更を元に戻したときに困る利用者がいるかで決める。いれば約束なので criteria にする。

### 要件定義書の状態ごとの①

| 要件定義書 | ①ですること |
|-----------|------------|
| 新形式がある | `/requirements` で、変える約束の criteria を直す（下の「criteria を変える」） |
| 旧形式がある | 変える話題だけを新形式で書く（`/requirements <機能> の <話題>`。`requirements-{機能}-{話題}.md`）。旧ファイルの該当箇所は同じ変更の中でリンクに置き換え、ほかの話題は旧形式のまま残す（同じ約束を2か所に残さない） |
| 無い | 変える話題だけを新形式で新しく書く。変えない部分まで書き起こさない |

話題だけを書くときも、その話題について `/requirements` の情報源と観点を調べ切る（今の実装の振る舞いを、確かめずに約束にしない）。

### criteria を変える

- 意味を変えない書き直し（言葉を正確にする、曖昧な語を直す）は、同じ ID のまま statement を直す。
- 共通要件（`scope` を持つ criteria）は、入口ごとの判定と証拠を `e2e/ledger/common-criteria/` に書く（[台帳の作業手順](../../docs/testing/e2e-ledger-howto.md#共通要件を入口ごとに確かめるcommon-criteria)）。1つの入口で通ったことを、ほかの入口の成功扱いにしない。
- 約束の中身を変えるときは、古い criteria を `status: retired` にし、新しい ID の criteria を足す。やめた理由と新しい約束にした理由は decisions に書く。ID は使い回さない（テンプレートの規則）。
- active な criteria を retired・planned に下げる・消すと、台帳の移行記録が要る（[台帳の作業手順](../../docs/testing/e2e-ledger-howto.md) の「active の criteria を下げる・消す」）。

### 既存のテストを変える

- 新しい criteria の受け入れテストは、新しい機能と同じく `/gen-test` で書く。古い criteria を確かめていたテストがあるなら、それを新しい約束に書き換えて受け入れテストにし、今の実装で期待どおりに落ちる（Red）ことを確かめてから実装を変える。
- retired にした criteria にだけ結んでいたテストは消す。ほかの criteria や契約にも結んでいるなら、結び付け（`satisfies`・`meta.criteria`・`common-criteria/` の証拠・spec の tag）だけを外す。
- 機能を削除する・変えるときに、元の機能が無いことを確かめるテスト（「〇〇の案内は出ない」「消したページは 404」など）や、そう書いた criteria・ドキュメントを足さない。元の実装が無ければ意味をなさず、何の約束も守らないため。今もある規則による「出さない」（権限・状態での出し分け）は約束なので、これまでどおり確かめる。
- 変える部品に契約待ちの binding があれば、行を触った時点で契約とテストが要る（「台帳が動くリファクタリング」の2）。計画の時点で件数を数える。
- 画面の見た目が変わるなら、②で画面モックを直してから実装する（`/mock-design`）。

## 決め事・仕様が変わったら

①で書いたあとも、仕様はフローのどの段でも決まったり変わったりする。たとえば次のようなとき。

- ユーザーが質問に答えた
- 計画の決定事項を変えた
- 受け入れテストを書いて約束の不足に気づいた
- 内側の TDD や実装で制約が見つかった
- レビューの指摘を受けて振る舞いを変えた
- モックを直した
- バグを直すときに、決まっていなかった振る舞いを決めた

決まったら、その段で終わらせず、同じ変更（同じコミット）の中で次を行う。

1. その機能の要件定義書の criteria・decisions を直す（`/requirements refine`。意味を変えるなら旧 ID を retired にして新しい ID を足す。上の「criteria を変える」）。会話や計画にだけ決定を残さない。
2. 関連する定義書を探し、食い違いを無くす。
   - 同じ機能のほかの文書（`requirements-{機能}*.md`）の criteria・decisions・## 10
   - ほかの機能の文書のうち、この機能を前提にしているもの・除外しているもの（`git grep -n '<機能>\.' .claude/requirements/` と、話題の語での検索）
   - 進行中の計画の決定事項（`docs/plans/`）と、開いている Issue の本文（`gh issue list --state open --search '<話題の語>'`）
   - 同じ約束を2か所に書いていたら、1か所に寄せてもう片方はリンクにする（2か所に残すと、片方だけ直したときに食い違う）。
3. active な criteria を足す・変える・下げたら、`pnpm e2e:ledger:update` を流し、不足の基準と台帳を同じコミットに入れる。

Batch の締め（`plan-mode.md`）と⑤ 最終確認では、その間に決めたことを振り返り、計画の決定事項・会話で決めたことが要件定義書に入っているか、関連する定義書と食い違っていないかを、コミットの前に確かめる。

## 台帳と fixture の準備

新しいページ・Server Action・RPC を足すと、`pnpm e2e:ledger:update` が入口（`page:…`・`action:…#…`・`surface:…`）を抽出する。入口ごとに契約が要り、不足が比較元より増えると台帳の検査（pre-push と CI）が `NEW_PENDING_ITEM` で止まる（`docs/testing/e2e-ledger-howto.md`）。criteria の受け入れテストだけでは、criteria に対応しない入口（ページの `render`、補助のボタンなど）が埋まらない。

計画では次を決めておく。

1. 足す入口の一覧と、それぞれの契約の観点を、どの Step で書くか（criteria の Step で書く入口と、準備の Step で書く入口に分ける）
2. isolated と統合で使う fixture と actor（`e2e/ledger/fixtures.json`）。既存で足りなければ、fixture を足す Batch を criteria の Batch より前に置く。統合テストの fixture は今は日程・参加申請・通知・シナリオ検索だけで、通知の fixture（運営を含む6人）はフィードバックの統合テストでも使う。それ以外の機能の invariant・authorization は、fixture を広げる計画が先に要る（無いまま進めるなら、⑤のとおり不足として Issue にする）
3. page object（`e2e/pages/`）は、その画面を最初に使う Step で作る。画面ができる前の準備の Step で作ると、セレクタを推測で書くことになる
4. DB のマイグレーションは、ファイルを書くところまでを準備の Step にする。リモートの DB への適用（`/supabase-migrate` は `db push` する）はフローの中で行わず、本番に出すときに `/release` で行う（`plan-mode.md` の「リモートの DB への適用はリリースのときに行う」）。同じ Step で直すファイルは、下の「DB のスキーマを変えるとき」の一覧から選んで計画に書く

### DB のスキーマを変えるとき

テーブル・列・制約・enum・ポリシー・関数を足す・変える・消すと、マイグレーションのほかに次も直す。どれが当たるかは計画の時点で決め、準備の Step のファイル一覧に載せる（2026-12 の通知の作り直しでは、計画に無かったファイルがテストの失敗で後から見つかった）。

| 直すもの | 当たるとき |
|---------|-----------|
| `src/db/types.ts`（生成物の形のまま） | 必ず |
| `src/db/enum.ts`・`src/db/helpers.ts` | enum・行の型を使っているとき |
| `scripts/e2e/environmentCatalogExpected.ts`（catalog の期待値） | 必ず。値の取り方は下 |
| 列ごとの SELECT の権限（`GRANT SELECT (列) …`。無いと `permission denied` で読めない）。見てよい人が限られる列は権限を付けず、RPC で返す | `game_sessions`・`session_participants` に列を足すとき（この2表は `select('*')`・空の埋め込み `rel()`・引数の無い `.select()` も使えない） |
| `e2e/fixtures/fixtureCleanupRelations.ts` と、その件数を見る `scripts/e2e/fixtureCleanupRelations.test.ts` | `users`・`scenarios`・`game_sessions`・`feedbacks`・`tags` を参照する外部キーが変わるとき |
| `e2e/fixtures/sharedSeedSessionResources.ts` と `scripts/e2e/sharedSeedSessionCleanup.test.ts` | `session_id` と `created_at` を持つテーブルが増える・減るとき（型が登録を求める。テストは件数とモックの主キーの形を前提にしている） |

マイグレーションを書いたら、次の順で確かめる。

1. `pnpm e2e:environment:check` を流す。専用のローカル Supabase に migration と seed を流し、catalog を期待値と比べる（数分。品質ゲートの実行中は流さない）。終了時に表示される `workdir`（`test-results/environments/run-<ID>/`）の `catalog-check.json` にずれ、`catalog.json` に実際の値がある。ずれを読み、意図した変更だけであることを確かめてから、実際の値を期待値に写す。Postgres が整形した表記（CHECK の式など）は推測で書かず、`catalog.json` から写す
   - 関数の `body` は、マイグレーションの `AS $$` と `$$;` の間の文字列そのもの。関数の本文を変えたら、実行を待たずにファイルから期待値に写す
2. 型の生成物は手元で作る道具が無い（上の検査は終わると DB を消す）。`supabase gen types` が出す形（列の名前順・`Insert` の省略可・`Relationships`）に合わせて手で書き、リリースで適用したあとに `/supabase-migrate` が生成し直した結果と比べる
3. `pnpm typecheck` と、上の表で直した `scripts/e2e/` のファイルのテスト（コマンドは「内側の TDD の決まり」の表）を流す

### テストを足すときに直すもの

case の名前や件数を直書きしている照合の道具があり、テストを足すと思わぬ場所が落ちる。テストを足す Step の対象ファイルに、当たるものを計画の時点で書く。

| 直すもの | 当たるとき |
|---------|-----------|
| `scripts/e2e/db-test-files.json` の `verifiedFiles` | 統合テストのファイル（`*.integration.test.ts`）を足すとき |
| `scripts/e2e/integrationExpectations.ts` の `SCHEDULE_VARIANTS` | 日程の fixture で統合テストの case や variant を足すとき |
| `scripts/e2e/applicationIntegrationPolicy.ts` の `APPLICATION_VARIANT_ACTORS` | 参加申請の fixture で統合テストの case や variant を足すとき |
| `scripts/e2e/notificationIntegrationPolicy.ts` の `NOTIFICATION_CASES` | 通知の fixture で統合テストの case を足すとき |
| `scripts/e2e/scenarioSearchIntegrationPolicy.ts` の `SCENARIO_SEARCH_CASES` | シナリオ検索の fixture で統合テストの case を足すとき |
| `scripts/e2e/notificationIsolatedPolicy.ts` の `NOTIFICATION_INBOX_CASES` | 通知の受け手の isolated の case を足すとき |
| `scripts/e2e/scheduleCheckExpectations.ts`・`scheduleCheckEvidence.ts` の case ごとの条件と、`scripts/e2e/fixtures/scheduleCheck.ts` | 参加申請・投票の fixture で isolated の case を足すとき。1本だけ流した成功ではこの照合を通らず、PR の CI で初めて分かる |
| `git grep <古いID>` で見つかる台帳の外の直書き（`scripts/e2e/scheduleCheckExpectations.ts` など） | 部品の置き場所を変えて surface の ID が変わるとき |
| `pnpm typecheck` を流す | unit・component のテストに `meta.criteria`・`meta.commonEvidence` を書いたとき |
| `e2e/ledger/common-criteria/<機能>.json` | 新しい入口（ページ・Action・API・RPC・画面の操作）を足す、または `surface:` の ID が変わるとき |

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

1. **テストを1本だけ書き、アサーションで失敗することを確かめる。** import できない・型が合わないのは足場の段階で、関数の殻（空の中身や間違った値を返す実装）を作って通し、期待した値との差でアサーションが落ちるのを見てから実装に進む。
   反例（拒否する・未解決のままにする）のテストは、肯定のテストを通したあとに書き、今の実装で落ちることを確かめてから規則を足す。書いた時点で通る反例は、どの規則も確かめていない。
2. **そのテストを通す最小の実装をする。** 確信が無ければ仮実装（決め打ちの値）で通し、2本目のテストで一般化する（三角測量）。自明なら最初から本実装してよい。
3. **すべてのテストが通ったまま整える。** 重複・名前・責務の分け方を直す。整えている間は振る舞いを変えない。
4. 1〜3を、受け入れテストが通るまで繰り返す。実行は対象のファイルだけ（コマンドは下の表）にして、1回を秒単位に保つ。外側が isolated・統合・Storybook のときは、それらは数分かかるので、内側の Red → Green のたびには流さない。内側のテストがそろったところで外側を流して確かめる。
5. 次のテストの候補を思いついたら、メモにして今のテストを先に終わらせる。
6. 実装を壊して受け入れテストが落ちることを確かめたら、戻してから `pnpm e2e:ledger:update` と `pnpm e2e:ledger:check` を流し直す（壊した間の生成物が残ると、戻したあとのゲートが食い違いで止まる）。DB の関数を壊すときは、catalog の期待値の `body` も同じ書き換えで合わせ、終わったら両方を戻す。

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

未実装の機能・技術的な課題は GitHub Issue（`gh issue list`）で管理する。進行中の実装は `docs/plans/` の計画書のチェックボックスで追跡し、完了した計画は消す（経緯はコミットの本文に残す）。

## バグ修正フロー

`/fix-bug` スキルを使用:

1. **テストケース見直し**: バグはテスト不足の証拠
2. **再現テスト作成（Red）**: バグを再現するテストを書く
3. **修正（Green）**: 最小限の修正でテストをパス
4. **リファクタ（任意）**: 必要に応じてコード改善

## リファクタリング

振る舞いを変えずに構造を直す作業。TDD の中の「整える」（内側の TDD の3、criteria の1件のループの3、⑤ 最終確認）で行うものと、それだけを単独で行うもの（下の「リファクタリングだけを行う」）がある。

- 既存のテストを流し、通ったまま進める。テストの期待値を変えないと通らないなら、それは振る舞いの変更なので、リファクタリングではなく機能の変更として扱う。
- 単独のリファクタリングは `refactor` の型でコミットし、振る舞いを変えるコミットと混ぜない。TDD の中の「整える」は、その Batch のコミットに含めてよい。

### 台帳が動くリファクタリング

名前の変更や部品の分け直しでも、台帳の保留のキーや surface の ID が変わることがある。

1. 変える前に、[UI操作の抽出](../../docs/testing/e2e-surface.md) の「名前を変えたときに保留のキーが変わるか」の表で、何が変わるかを確かめる。定数・変数・引数・ローカル関数の名前と import の別名は変えても何も変わらない。部品・関数・プロパティ・JSX の属性の名前と、同じファイルの配列の名前を変えると、保留のキーか surface の ID が変わる。
2. 契約待ちの site の要素の行を変えると、リファクタリングでも、その場で契約とテストが要る（承認では通らない。[台帳の作業手順](../../docs/testing/e2e-ledger-howto.md) の手順4）。計画の時点で、触る部品の契約待ちの件数を数え、契約を書く Step を計画に入れるか、触る範囲を狭める。
3. 契約の付いた surface の ID が変わったら、同じコミットで、契約・case・spec の tag の参照を付け替え、`git grep <古いID>` で台帳の外の直書きも直す（手順4の1）。
4. 行を変えていない要素の診断の入れ替わりや新しい契約待ちは、増えた件数と中身をユーザーに示し、承認を得てから rebaseline する（手順4の3）。
5. 抽出器が追えない書き方に変わって診断が増えるなら、追える書き方を選ぶ（手順4の2）。抽出器の側で直すべきものは Issue にする。

### 後回しにするリファクタリング

PR の範囲を超える整理は、その PR に入れずに Issue にする。たとえば、ほかの機能のファイルに広がるもの、契約を大量に書き直すもの、別の設計判断が要るもの。

- 同じ計画で足したファイルどうしの重複は後回しにせず、⑤ 最終確認で直す。
- Issue には `refactoring` のラベルを付け、対象のファイル、何を直すか、後回しにした理由、見つけた PR を書く。起票はユーザーの承認を得てから（`起票` のラベルは付けない）。
- 計画を書くときは、触るファイルに関係する `refactoring` の Issue を探し（`gh issue list --label refactoring --search <ファイル名>`）、入れられるものは Batch に入れる。入れたら、PR の本文で Issue を閉じる。

### リファクタリングだけを行う

criteria の無い整理を単独で行うとき（後回しにした Issue、`/find-duplicates` や `/simplify` の結果など）。要件定義書と画面モックは要らない。

1. 範囲を決める。3ファイル以上か100行以上なら計画を書き（`plan-mode.md`）、決定事項に「振る舞いを変えない」ことと、台帳への影響（触る部品の契約待ちの件数、ID が変わる契約）を書く。
2. 変える場所の振る舞いを確かめるテストがあるかを見る。無ければ、先に今の振る舞いをそのまま確かめるテストを足し（`test` の型で先にコミットしてよい）、通ることと、実装を壊すと落ちることを確かめてから変える。
3. 小さく1つずつ変え、そのたびに対象のテストを流す（コマンドは「内側の TDD の決まり」の表）。
4. 締めは区切りの Batch と同じ（`plan-mode.md` の手元の検査 → `/review-diff` → コミット → push して PR の CI に任せる）。
5. PR の本文に、振る舞いを変えていない根拠（通したテスト、台帳の保留の増減）を書く。

### テストのコードを整える

テストのコードも整える対象にする。

- 同じ準備（データの組み立て、ログイン、画面の操作）が2つ目のテストに現れたら、ヘルパー・page object（`e2e/pages/`）・fixture にまとめる。
- 何を確かめているか（assertion と期待値）は、ヘルパーに隠さずテストの本文に残す。期待値を実装のコードから import して作らない（実装が壊れても一緒に変わり、テストが落ちなくなる）。
- まとめたあと、そのテストが今も落ちうることを、実装を壊して確かめる（「内側の TDD の決まり」の6）。
- 台帳に結んだテスト（spec の tag、統合テストの `meta.ledger`、`meta.criteria`、`meta.commonEvidence`）を動かす・名前を変える・まとめるときは、`pnpm e2e:ledger:update` と `pnpm e2e:ledger:check` を流して、case と criteria への結び付けが切れていないことを確かめる。Story のタイトルや書き出し名を変えると Story ID が変わるので、ID を参照するテストも直す（`react-rules.md`）。

## 要件定義書の配置

```
.claude/requirements/
├── requirements-{機能}.md          # 機能ごと
├── requirements-{機能}-{話題}.md   # 機能の中の大きな話題（投票など）
└── components/                     # 共通コンポーネントの仕様（旧形式）
```

新しく書く・書き直す要件定義書は `.claude/templates/requirements-template.md` の形にする。旧形式の文書（ブロックが無いもの）は、その機能の話題に取りかかるときに、その話題の分だけ `/requirements` で書き直す（上の「既存の機能を変える」）。

## スキル使い分けガイド

| 状況 | 使用するスキル |
|------|---------------|
| 新機能の開発・既存の機能の振る舞いの変更 | `/build-feature`（冒頭の「依頼を受けたら」） |
| バグ修正 | `/fix-bug` |
| 要件定義書の無い実装（開発用スクリプト・機械的な移行） | `/codex-implement` か直接実装 |
| 振る舞いを変えない整理だけを行う | 上の「リファクタリングだけを行う」（重複の検出は `/find-duplicates`） |
| コーディング規約チェック | `/review-diff`（指摘の反映は `/apply-review`） |
| アドホックな問題解決 | `/serena` |
