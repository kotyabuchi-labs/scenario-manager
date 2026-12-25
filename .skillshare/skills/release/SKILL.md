---
name: release
description: develop の変更を本番（main）に出す。全件テストが通ったコミットから release ブランチを切り、確かめることを書いた PR を main に作り、DB の適用と Bot のデプロイの要否を示す。hotfix を main に出すときも使う。「リリースして」「本番に出して」「hotfix を出して」「release」で起動。
---

# 本番に出す（/release）

main は本番に出したものだけを持つ。main への PR がマージされると、Cloudflare へ自動でデプロイされる。

**本番 DB への適用、main へのマージ、Bot のデプロイ、版を戻す操作は、毎回その場でユーザーの承認を取る。** 前に承認されたことを、次のリリースの承認とみなさない。

## Step 1. 出すコミットを決める

`git fetch origin main develop` のあと、develop で最後に全件テストが通ったコミットを探す。

```bash
gh run list --workflow test.yml --event workflow_dispatch --branch develop --status success --limit 1 --json headSha,url,createdAt
```

- develop の先端ではなく、このコミットを出す。先端には全件を通っていない変更が混ざる。
- 通ったものが無い、または main から変わっていなければ、そう伝えて終わる。
- 「全件テスト失敗」の Issue が開いていれば、伝える。その前に通ったコミットを出すことはできる。

## Step 2. 差分を調べる

`<SHA>` は Step 1 のコミット。

| 調べること | コマンド・見る所 |
|---|---|
| 含まれる PR | `git log --merges --format='%s%n%b' origin/main..<SHA>` の `Merge pull request #…` |
| main だけにある変更 | `git merge-tree --write-tree origin/main <SHA>` の結果が `git rev-parse '<SHA>^{tree}'` と同じか。違う・コンフリクトするなら hotfix の戻し忘れなので、main を develop に取り込む PR（「hotfix を出す」の5）を入れて全件を通すまで止まる |
| マイグレーション | `git diff --name-status origin/main <SHA> -- supabase/migrations`。本番に適用済みかは `npx supabase migration list` で確かめる |
| Discord Bot | `git diff --stat origin/main <SHA> -- src/workers/discord-bot` に差分があれば Bot のデプロイが要る。Bot が import する `src/` の変更も見る |
| CI の変更 | `git diff --stat origin/main <SHA> -- .github`。`Release gate` は PR 側の内容で動くので、検査を弱める変更が無いかを読む |
| 環境変数・secrets | `git diff origin/main <SHA> -- wrangler.jsonc .github/workflows/deploy-cloudflare.yml` と、`git diff origin/main <SHA> -- src` で増えた `process.env.` |

マイグレーションは、**今の本番のコードが、適用したあとの DB でも動くか**を1件ずつ読んで判断する。

- 動く（テーブル・列・関数を足すだけ。または、前のリリースで使わなくなったものを消す）: main へのマージの前に適用する。
- 動かない（今の本番が使っているものを消す・名前を変える・権限を外す）: 使わなくなるリリースと消すリリースの2回に分ける。`db push` は未適用の分をまとめて適用し、一部だけは選べないので、消すマイグレーションは次のリリースまで develop に入れない。もう入っていて分けられないときは、メンテナンス枠を取るかをユーザーに決めてもらう。

## Step 3. PR を作る

```bash
git push origin <SHA>:refs/heads/release/<YYYY-MM-DD>
```

同じ日の2回目は `release/<YYYY-MM-DD>-2`。base を `main` にして PR を作る（ワークフローからは作らない。`GITHUB_TOKEN` で作った PR の CI は、人が承認するまで始まらない）。本文には次を書く。

- 利用者に何が変わるか（PR の題名の羅列でなく、使う人の言葉で）と、含まれる PR の一覧
- 全件テストの run の URL と SHA
- DB: 適用するマイグレーション、順番、今の本番のコードが動く根拠
- 手で行うこと: Bot のデプロイ、環境変数・secrets
- 戻し方: 画面だけなら前の版に戻せるか（DB を変えていたら、その版が今の DB で動くか）

job `Release gate` が通るのを待つ。リリースのブランチにはコミットを足さない。直すものがあれば develop で直し、全件を通してからブランチを切り直す。

## Step 4. 承認を取って出す

次を1つの表にして見せ、進めてよいかを聞く: 適用するマイグレーション、マージ、Bot のデプロイ。承認された分だけを、この順で行う。

1. マイグレーションの適用。`supabase link` 済みで変更の無い作業ツリーを `git switch --detach <SHA>` で出すコミットに合わせる（develop のまま適用すると、まだ出さないものまで入る）。`npx supabase db push --dry-run` の一覧が承認されたものと同じことを確かめ、`npx supabase db push` で適用する。`/supabase-migrate` は型の作り直しまで行うので使わない
2. main へのマージ（Merge commit）。**直前に必ず `Release gate` を流し直し、通ってからマージする。** main が進んでも検査は自動では流れず、前の成功が残る
3. `Deploy to Cloudflare Pages` の run が終わるのを待つ。主な画面が開くことは、この run の最後に確かめる
4. Bot のデプロイ。main で Deploy Discord Bot を手動で起動する（`gh workflow run deploy-discord-bot.yml --ref main`）。Bot が使う DB の変更を先に適用しておく

## Step 5. 出したあと

- マイグレーションを適用したら、同じ作業ツリーで `/supabase-migrate` の Step 4・5 を流し、手で書いた型と違わないか比べる。違いは develop への PR で直し、比べた作業ツリーの変更は捨てる。
- 変わった画面を本番の URL で開いて確かめる。書き込みはしない。
- 出した PR、適用したマイグレーション、残っている手作業を報告する。
- おかしければ、すぐユーザーに伝える。画面だけの問題なら、デプロイの run の要約に控えた版へ `wrangler rollback <Version ID>` で戻せる。DB は戻らないので、直す変更を出す。

## hotfix を出す

develop の次の全件とリリースを待てない、本番の不具合だけに使う。

1. `origin/main` から `hotfix/<名前>` を切り、再現テストと最小の修正を入れる（`/fix-bug`）。台帳の比較元は `git merge-base origin/main HEAD`。push 前の検査は飛ばされるので、`pnpm e2e:ledger:check --base $(git merge-base origin/main HEAD)` を手で流す
2. push して `gh workflow run test.yml --ref hotfix/<名前>` で全件を流す
3. main に PR を作る。Step 2 の確認と Step 3 の本文は同じ（`<SHA>` は hotfix の先端）
4. 全件が通ったら `Release gate` を流し直し、Step 4・5 と同じく承認を取って出す
5. **出したらすぐ、main を develop に取り込む PR を作る。** develop から切ったブランチで `git merge origin/main` し、Merge commit のまま入れる。同じ修正を cherry-pick や手で入れ直すと履歴がつながらず、あとで同じ行を変えたときに次のリリースがコンフリクトする。戻し忘れると、次のリリースが `Release gate` で止まる
