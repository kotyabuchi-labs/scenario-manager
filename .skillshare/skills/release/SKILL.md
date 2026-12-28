---
name: release
description: develop の変更を本番（main）に出す。全件テストが通ったコミットから release ブランチを切り、確かめることを書いた PR を main に作り、DB の適用の要否と、Bot も出るかを示す。hotfix を main に出すときも使う。「リリースして」「本番に出して」「hotfix を出して」「release」で起動。
---

# 本番に出す（/release）

main は本番に出したものだけを持つ。main への PR がマージされると、アプリが Cloudflare へ自動でデプロイされ、続けて Discord Bot も、本番と中身が違えば自動でデプロイされる。

**本番 DB への適用、main へのマージ（アプリと Discord Bot のデプロイを含む）、Bot だけの手動のデプロイ、版を戻す操作、タグを付けることは、毎回その場でユーザーの承認を取る。** 前に承認されたことを、次のリリースの承認とみなさない。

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
| マイグレーション | `git diff --name-status origin/main <SHA> -- supabase/migrations`。本番に適用済みかは `npx supabase@2.75.0 migration list` で確かめる（つながらない環境では MCP の `list_migrations` と比べる） |
| Discord Bot | `git diff --stat origin/main <SHA> -- src/workers/discord-bot` と、Bot が import する `src/`・依存パッケージの変更を読み、利用者への影響を PR に書く。出すかどうかはデプロイのときに中身を比べて決まるので、ここでは決めない |
| CI の変更 | `git diff --stat origin/main <SHA> -- .github`。`Release gate` は PR 側の内容で動くので、検査を弱める変更が無いかを読む |
| 環境変数・secrets | `git diff origin/main <SHA> -- wrangler.jsonc .github/workflows/deploy-cloudflare.yml` と、`git diff origin/main <SHA> -- src` で増えた `process.env.`。Bot は `src/workers/discord-bot` の `env.ts` と `wrangler.jsonc` を見て、増えた secrets をマージの前に Worker へ登録する |

マイグレーションは、**今の本番のコードが、適用したあとの DB でも動くか**を1件ずつ読んで判断する。

- 動く（テーブル・列・関数を足すだけ。または、前のリリースで使わなくなったものを消す）: main へのマージの前に適用する。
- 動かない（今の本番が使っているものを消す・名前を変える・権限を外す）: 使わなくなるリリースと消すリリースの2回に分ける。まとめて適用するのが前提なので、消すマイグレーションは次のリリースまで develop に入れない。もう入っていて分けられないときは、メンテナンス枠を取るかをユーザーに決めてもらう。

調べた結果を、開いているリリース Issue（`coding-standards.md` の「develop に入ったらリリース Issue に書き足す」。無ければその決まりで作る）と比べる。**正しいのは差分のほう**で、Issue の一覧だけを見て適用しない。

- 差分にあって Issue に無い行は足す。
- Issue にあって差分に無い行は、`<SHA>` より後に develop に入ったものなら、今回は出さないので残す（Step 5 で次の Issue に移す）。それ以外は理由を調べる。
- 食い違いは、Step 4 の表と一緒にユーザーに伝える。

## Step 3. PR を作る

```bash
git push origin <SHA>:refs/heads/release/<YYYY-MM-DD>
```

同じ日の2回目は `release/<YYYY-MM-DD>-2`。base を `main` にして PR を作る（ワークフローからは作らない。`GITHUB_TOKEN` で作った PR の CI は、人が承認するまで始まらない）。本文には次を書く。

- 利用者に何が変わるか（PR の題名の羅列でなく、使う人の言葉で）と、含まれる PR の一覧
- 全件テストの run の URL と SHA
- DB: 適用するマイグレーション、順番、今の本番のコードが動く根拠
- Discord Bot: マージのあとに自動で出る変更があるか
- 手で行うこと: 環境変数・secrets など。リリース Issue の番号も書く
- 戻し方: 画面だけなら前の版に戻せるか（DB を変えていたら、その版が今の DB で動くか）

job `Release gate` が通るのを待つ。リリースのブランチにはコミットを足さない。直すものがあれば develop で直し、全件を通してからブランチを切り直す。

## Step 4. 承認を取って出す

次を1つの表にして見せ、進めてよいかを聞く: 適用するマイグレーション、マージ（アプリのデプロイと、変更があれば Discord Bot のデプロイまで自動で進む）、付けるタグ。Bot に変更があるときは、マージの行に「Discord Bot も出る」と書く。承認された分だけを、この順で行い、1つ終えるごとにリリース Issue のその行にチェックを付ける。

1. マイグレーションの適用。`supabase link` 済みで変更の無い作業ツリーを `git switch --detach <SHA>` で出すコミットに合わせる（develop のまま適用すると、まだ出さないものまで入る）。適用の仕方は、下の「マイグレーションを適用する」に従う。`/supabase-migrate` は型の作り直しまで行うので使わない
2. main へのマージ（Merge commit）。Bot もこのあと自動で出るので、Bot が使う DB の変更は必ず1で適用しておく。**直前に必ず `Release gate` を流し直し、通ってからマージする。** main が進んでも検査は自動では流れず、前の成功が残る
3. `Deploy to Cloudflare Pages` の run が終わるのを待つ。job `deploy` の最後に主な画面が開くことを確かめ、そのあとの job `Discord Bot` が、本番と中身が違うときだけ Bot を出す。Bot を出したか、同じなので出さなかったかを、run の表示で確かめる
4. job `Discord Bot` が失敗していたら、原因がコードの外（Cloudflare の障害・鍵・Cron の上限など）なら、取り除いてから main で Deploy Discord Bot を手動で起動する（`gh workflow run deploy-discord-bot.yml --ref main`。いまの main の Bot を必ず出す）。コードが原因なら、直したものを main に入れれば、そのデプロイで出る。古い run は流し直さない（その run のコミットのアプリと Bot が出て、新しいものを上書きする）
5. main のマージコミットに、リリース Issue の番号で `vX.Y.Z` のタグを付けて push する。バージョンはタグで持ち、`package.json` の `version` は変えない（リリースのブランチにコミットを足さないため）

### マイグレーションを適用する

本番の適用の記録（`supabase_migrations.schema_migrations`）の番号は、必ずファイルの番号と同じにする。ずれると `db push` が止まり、直し方を誤ると適用済みのものがもう一度流れる（#243）。**MCP の `apply_migration` は、ファイルの番号でなく適用した時刻を記録するので、本番に使わない。**

CLI が本番につながるとき:

1. `npx supabase@2.75.0 db push --dry-run` の一覧が、承認されたものと同じことを確かめる（版は CI と同じものに固定する。3.8.0 は `config.toml` の `[inbucket]` を読めずに止まる）
2. 「Found local migration files to be inserted before the last migration」で止まったら、適用済みのものより古い番号が未適用で残っている。`--include-all` を付けた dry-run の一覧を、承認されたものと比べる
3. 1か2で確かめたのと同じ引数から `--dry-run` だけを外して適用する

「Remote migration versions not found」で止まったら、案内に出る `migration repair --status reverted …` を実行しない（適用済みのものが未適用の扱いになる）。記録とファイルのどこがずれたかを調べ、直す SQL をユーザーに見せて承認を取る。

CLI がつながらないとき（クラウドのセッションなど）は、MCP の `execute_sql` で、ファイル1つごとに番号順に流す。enum に足した値は同じトランザクションの中では使えないので、複数のファイルを1つにまとめない。

```sql
begin;
-- ここにファイルの中身をそのまま入れる
insert into supabase_migrations.schema_migrations (version, name)
values ('<ファイル名の番号>', '<ファイル名の番号より後ろ（.sql を除く）>');
commit;
```

どちらの場合も、終わったら `migration list`（または `list_migrations`）で、出すコミットのファイルと記録が1対1になったことを確かめる。

## Step 5. 出したあと

- マイグレーションを適用したら、同じ作業ツリーで `/supabase-migrate` の Step 4・5 を流し、手で書いた型と違わないか比べる。違いは develop への PR で直し、比べた作業ツリーの変更は捨てる。
- 変わった画面を本番の URL で開いて確かめる。書き込みはしない。
- リリース Issue に今回出さなかった行が残っていれば次のリリース Issue に移し、今回の行がすべて済んだら、出した PR の番号を書いて閉じる。
- 出した PR、適用したマイグレーション、残っている手作業を報告する。
- おかしければ、すぐユーザーに伝える。画面だけの問題なら、デプロイの run の要約に控えた版へ `wrangler rollback <Version ID>` で戻せる。DB は戻らないので、直す変更を出す。Bot だけを前の版に戻した（`-c src/workers/discord-bot/wrangler.jsonc` を付ける）ときは、次に main に入ったとき、その時点の main の Bot がまた出る。それまでに直す変更を入れる。

## hotfix を出す

develop の次の全件とリリースを待てない、本番の不具合だけに使う。

1. `origin/main` から `hotfix/<名前>` を切り、再現テストと最小の修正を入れる（`/fix-bug`）。台帳の比較元は `git merge-base origin/main HEAD`。push 前の検査は飛ばされるので、`pnpm e2e:ledger:check --base $(git merge-base origin/main HEAD)` を手で流す
2. push して `gh workflow run test.yml --ref hotfix/<名前>` で全件を流す
3. main に PR を作る。Step 2 の確認と Step 3 の本文は同じ（`<SHA>` は hotfix の先端）。リリース Issue は作らず、開いているものは次のリリースのまま残す。手で行うことは PR の本文にだけ書き、タグは最後の番号を上げる
4. 全件が通ったら `Release gate` を流し直し、Step 4・5 と同じく承認を取って出す
5. **出したらすぐ、main を develop に取り込む PR を作る。** develop から切ったブランチで `git merge origin/main` し、Merge commit のまま入れる。同じ修正を cherry-pick や手で入れ直すと履歴がつながらず、あとで同じ行を変えたときに次のリリースがコンフリクトする。戻し忘れると、次のリリースが `Release gate` で止まる
