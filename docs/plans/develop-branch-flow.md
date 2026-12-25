# 開発の中心を develop に移す

## Context

いまは PR を main に直接入れている。main に入れるたびに、マージキューが全件テストを流し、通ると本番にデプロイされる。開発を develop に集め、全件テストは定期実行に、本番へ出す判断は develop → main に分ける。

2026-12-24 に調べた現状（main 6f973c50）:

| 項目 | 実測 |
|---|---|
| main へのマージ | 12/18〜12/24（UTC の日付）で1日3〜28件。12/24 は 09:00〜20:00 JST の11時間で28件 |
| キューの CI | 直近の成功40件のうち27件が全 job を実行。中央値は約19分、runner の合計は約69分/件 |
| PR の CI | 直近の成功40件すべてで旧 E2E（legacy）を含む全 job が起動。中央値は約21分、runner の合計は約72分/件 |
| 定期実行の遅れ | 3時間おきの設定の Issue Pipeline が、実際は1日1〜5回。日曜 18:30 UTC の Test は約3〜14時間遅れて始まっている |
| develop | 2026-02-19 で止まった古いブランチ（`fd8dba01`）。main の履歴に含まれ、main に無いコミットは無い |
| 開いている PR | 9件（すべて main 向け） |

キューから全件テストを外すだけでは、待ち時間は半分しか減らない。PR の CI でも、変更に関係するテストを選ぶ仕組みが働かず、毎回全件に広がっているため。

最近マージした PR 4件（#102・#282・#284・#286）で選択の処理を手元で動かすと、4件とも全件（784件）になった。原因は旧テストだけではない。

| 全件に広げる条件 | 効く範囲 |
|---|---|
| PandaCSS の生成物の由来を確かめられない（`UNVERSIONED_RUNTIME_INPUT`）。`scripts/e2e/pandaProvenance.ts` に固定した「確認済みの設定」の値が今の設定と違う | **すべての PR**。1行の型定義だけの PR も全件になる |
| 呼び出し先を静的にたどれないファイルが1つでもある（`UNKNOWN_DEPENDENCY`）。いまの main で711ファイル。PandaCSS の生成物を読めない分242、`render` を書いていない Story 280、props で受け取る関数や部品を1つに決められない分189 | `src/` を変えるすべての PR |
| 台帳・`scripts/`・`.github/`・共通部品・DB などの変更（`BROAD_CHANGE`・`DATABASE_WIDE`） | 直近60件のうち57件 |
| 未移行の旧テストに関係しうる（`LEGACY_UNMIGRATED`） | 上のどれかに当たる PR と、旧テストに関係する PR |

旧テストを無いものとして計算しても、4件とも全件のままだった。旧テストを台帳に結び付けても、旧 E2E の環境（app）は「全部流すか、流さないか」しか選べないので、app の332件は1件でも選ばれると全部流れる。

一方、広げる条件を外し、app も除いて直接関係するテストだけを数えると、app 以外の452件のうち、#282（フィードバック）は21件、#102・#284（共通部品）は182件・203件になった。そこで、「判断できない分は全件に広げる」を「判断できない分は6時間ごとの全件に回す」に変える。

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| ブランチ | `develop` を既定のブランチにし、通常の PR はすべて develop に入れる。`main` は本番に出したものだけにする | 定期実行と Issue の自動クローズは既定のブランチが基準になる。新しいセッションも develop から始まる |
| PR の検査 | 変更に直接関係するテストだけ（lint・型・unit・道具のテスト・台帳・選ばれた integration / isolated / Storybook）。関係を判断できない分と、旧 E2E の環境（app）で流すテストは定期の全件に回す | 「フルテストは最後に回す」を PR にも及ぼす。安全側に全件へ広げる今の作りは、全件を最後に流す場所があれば要らない |
| 旧テストの整理 | 別のスレッド「ゲートの旧 E2E を整理する」で、台帳に結び付けるか、不要なら消す。この計画は完了を待たない | PR から app を外せば互いに待たずに進められる。整理が進むほど、定期の全件が短くなる |
| develop への取り込み | マージキューは残し、台帳の静的検査・lint・型と道具のテストだけを流す（道具のテストは 2026-12-25 に追加。PR 322 と 326 が統合テストの件数を別々に変え、組み合わせで落ちたのをキューが見逃したため。並行に流すので、延びるのは1分ほど）。見込みは4〜5分 | 並行する PR どうしの台帳の食い違いと型の壊れは件数が多く、6時間後に見つかると後続の PR がすべて止まる。キューを無くす案は、この理由で採らない |
| 全件テスト | develop の先端が前回の全件から変わっていて、前回の開始から6時間以上たっていれば流す | 変更が無ければ流さない。落ちた SHA も自動では流し直さない |
| 6時間の計り方 | GitHub の cron だけに頼らない。develop への push のたびと、1時間おきの cron で「流す時期か」だけを判定し、時期なら Test を起動する | cron は遅れたり落ちたりすると GitHub のドキュメントにあり、上の実測でも起きている |
| 全件が落ちたとき | Issue を1件作り、前回成功した SHA からの差分と失敗した run を載せる。次に通ったら閉じる。develop への取り込みは止めないが、本番には出せない | 気づけないまま積み上がるのを防ぐ |
| 本番に出す単位 | 全件が通った SHA から `release/<日付>` を切り、main への PR にする | develop から直接 PR にすると、あとから入った未検査の変更が混ざる |
| 本番に出す時期 | こちゃぶちさんが決めたとき（手動）。main への PR のマージが本番への承認になる | 下の「develop → main で見ること」に、人の判断が要るため |
| main のマージキュー | 外す | リリースの PR は1件ずつで、組み合わせを検査する必要が無い |

### 段ごとの役割

| 段 | 答える問い | 検査 |
|---|---|---|
| PR | この変更は正しいか | 変更に関係するテスト、レビュー |
| develop への取り込み | ほかの変更と合わせて開発を続けられるか | 台帳・lint・型・道具のテスト |
| 定期の全件 | develop 全体が壊れていないか | 全 required ＋ 旧 E2E 全件 |
| develop → main | いま本番に出してよいか | 下の表 |

### develop → main で見ること

テストは流し直さず、「その SHA で全件が通っているか」を証拠で確かめる。

| 観点 | 確かめ方 | 担当 |
|---|---|---|
| 全件が通った中身そのものか | PR の head の SHA に、成功した全件の run がある | 自動 |
| main だけにある変更を消さないか | main とマージした結果の中身が、head の中身と同じ。違えば hotfix の戻し忘れ | 自動 |
| 本番用にビルドできるか | `pnpm build:cloudflare`（いまはデプロイのときに初めて走る） | 自動 |
| DB を先に変える必要があるか | main との差分にあるマイグレーションの一覧と、本番に未適用のもの | 人が確認して適用 |
| 今の本番のコードが、適用後の DB で動くか | 足すだけの変更は先に適用。消す・権限を外す変更は、使わなくなるリリースと消すリリースの2回に分ける。分けられないときはメンテナンス枠を取る | 人 |
| ほかに手で出すものがあるか | `src/workers/discord-bot/` に差分があれば Deploy Discord Bot を main で手動起動。環境変数・secrets の追加 | 人 |
| 利用者に何が変わるか | 含まれる PR の一覧と、main と比べた Visual Diff | 人 |
| 出したあと動いているか | 本番 URL の主な画面が開くこと。書き込みはしない | 自動 |
| 戻せるか | 戻す先の Worker の版を控える。画面だけなら `wrangler rollback`。DB は戻らないので前に進めて直す | 人 |

### 受け入れるリスク

- app の E2E でしか見つからない不具合と、静的な追跡から漏れた影響は、develop に入ってから見つかる。発見は6時間ほど遅れることがあり、12/24 のペース（11時間で28件）なら、1回の全件に15件ほどの PR が混ざる。
- 代わりに、いまはマージのたびに本番へ出ているのが、全件と人の確認を通ったものだけになる。

### この計画に入れないもの

- develop を実際に触れる検証環境。いまはマージすれば本番で見られるが、切り替え後はリリースまで見られない。必要なら DB と費用の検討が要るので別の計画にする。
- 旧 E2E そのものの整理・改名（上の別スレッド）。
- app のテストを1件ずつ選んで流せるようにすること。整理のあとに残る件数を見て決める。

## 前提条件

- 要件定義書: なし（開発の道具の変更）
- 台帳と fixture: 新しい入口は無い
- リモートの DB への適用: なし
- ゲートの区切り: Batch ごと。`scripts/e2e` を変えるので、全件は PR の CI に任せる
- 先に決着させる PR: #306（`test.yml` を変える。Batch 1 の前に main へ入れる）、#230（キューの再利用判定を速くする。Batch 4 で再利用判定ごと消すので閉じる）
- GitHub の設定変更は管理者の操作。Batch 3 でこちゃぶちさんが行う

---

## Batch 1: CI を develop に対応させる（main に入れる）

main 向けの動きは変えず、develop 向けの動きを足す。

### Step 1-1. develop のキューを軽い検査にする

- [x] 完了

- 満たす criteria: なし（道具）
- 対象ファイル: `.github/workflows/test.yml`、`scripts/e2e/githubEvent.ts`、`githubEventSchema.ts`、`ciPartition.ts`、`prepareChangedVerification.ts`、`ciAggregate.ts` と各テスト
- 変更内容: `merge_group` の base が develop のときの実行方針 `static-only` を足す。台帳の静的検査は今と同じく組の親と比べ、shard はすべて空にする。`quality` は check:ci と typecheck だけ、`fixtures` は飛ばす。`E2E verification gate` は、この方針のときだけ `fixtures` の skipped を正常とし、ほかの skipped は従来どおり失敗にする
- 反例: main のキューで `fixtures` が skipped なら失敗する。`static-only` で shard が空でなければ失敗する

### Step 1-2. develop 向けの PR は直接関係するテストだけにする

- [x] 完了

- 対象ファイル: `scripts/e2e/select.ts`、`projectSelection.ts`、`selectionSchema.ts`、`ciPartition.ts`、`prepareChangedVerification.ts`、`githubEvent.ts`、`githubEventSchema.ts`、`impactRulesSchema.ts`、`e2e/ledger/impact-rules.json` と各テスト
- 変更内容:
  - base が develop の PR では、全件に広げる条件に当たっても、依存の追跡・機能の対応表・テストのファイルから選んだケースと固定の smoke だけを流す。広げなかった理由は「定期の全件に回した」として manifest に残す
  - app の登録と未移行の旧テストは流さない。app しか選ばれない PR は smoke だけになる
  - テストの環境そのもの（`e2e/fixtures/`・`supabase/`・各 runner の設定）を変えた PR は、app 以外の全件を流す。関係するケースを1件ずつ決められず、壊すとほぼ全部が落ちるため。`e2e/ledger/` と `scripts/` だけの変更は対象にしない
  - 台帳の静的検査は、今と同じく全体を見る
- PandaCSS の「確認済みの設定」による証明は、develop 向けの PR では使わない。使うと `src/styles/` を変えたかどうかで証明の成否が変わり、同じ変更でも選ぶケースが揺れるため。値は今の設定と違ったままで、手元の `quality:changed` でも証明は成立していない。更新しても、たどれないファイルが残るかぎり `src/` の変更は全件になるので、仕組みごと外す（Step 4-3）
- 反例: 選択の失敗（依存の追跡が作れないなど）は、smoke だけにせず app 以外の全件に戻す。main 向けの動きは変わらない
- 計測（2026-12-24、直近にマージした PR 40件。いまの依存関係と全件の計画に各 PR の変更ファイルを当てはめた近似）: 変更前は40件すべて全件（833件＋旧テスト）。変更後は app が常に0件で、app 以外は中央値166件（全件は501件）。smoke だけが11件、絞れたものが15件、app 以外の全件に広がったものが14件。広がった原因は `e2e/fixtures/`・`supabase/`・`.storybook/` の設定・`next.config.ts` などの環境の変更

### Review Checkpoint: Batch 1

- [x] `pnpm check`・`pnpm typecheck`・`pnpm test:e2e-tools`・actionlint が通過
- [x] `/review-diff` → 指摘修正 → コミット

## Batch 2: 定期の全件と、本番に出す道を作る（main に入れる）

### Step 2-1. 6時間ごとの全件

- [x] 完了

- 対象ファイル: `.github/workflows/full-test-kick.yml`（新規）、`.github/scripts/full-test/kick.cjs`・`runs.cjs`（新規。依存の install が要らない `actions/github-script` で動かす。`issue-pipeline` と同じ形）、テスト `scripts/e2e/fullTest.test.ts`、`test.yml`
- 変更内容: develop への push と cron `23 * * * *` で起動し、次のどれかなら何もしない: 全件が実行中／前回の全件の SHA が先端と同じ（成否を問わず、中断は除く）／前回の開始から6時間未満。どれでもなければ `workflow_dispatch` で develop の Test を起動する
- `test.yml` の `push: develop` と週1回の `schedule` は消す。全件の run を `workflow_dispatch` だけにすると、「この SHA で全件が通った」を run の成功だけで判定でき、判定だけで終わった run と混ざらない。`GITHUB_TOKEN` からの起動でも `workflow_dispatch` は動く。`push`・`schedule` のイベントを読む `scripts/e2e/githubEvent.ts` などの分岐は使われなくなるので、Step 4-3 で消す
- 切り替え前は develop が古いので、既定のブランチが develop のときだけ起動する

### Step 2-2. 全件が落ちたときの Issue

- [x] 完了

- 対象ファイル: `.github/workflows/full-test-report.yml`（新規。Test の `workflow_run`）、`.github/scripts/full-test/report.cjs`（新規）
- 変更内容: develop の `workflow_dispatch` の Test が失敗したら、Issue を1件作るか追記する。前回成功した SHA との比較リンクと、その間の PR を載せる。成功したら閉じる
- 揺れと判断したときは、run の「Re-run all jobs」で流し直す

### Step 2-3. リリースの検査

- [x] 完了

- 対象ファイル: `.github/workflows/release-gate.yml`（新規）、`.github/scripts/release/gate.cjs`（新規）とテスト `scripts/e2e/releaseGate.test.ts`、`.github/workflows/deploy-cloudflare.yml`
- 変更内容: main 向けの PR のうち、head が `release/` か `hotfix/` のものに job `Release gate` を流す。全件の証拠・マージ結果の一致・本番用ビルドを確かめる。それ以外の head は、切り替え後は失敗にする
- デプロイのあとに、本番の主な画面が開くことを確かめる step を足す。戻す先の版も実行結果に残す

### Step 2-4. リリースの手順をスキルにする

- [x] 完了

- 対象ファイル: `.skillshare/skills/release/SKILL.md`（新規）と生成物
- 変更内容: `/release` で、最後に全件が通った SHA を探す → `release/<日付>` を切る → 上の表を埋めた PR を main に作る → マイグレーションの適用と Bot のデプロイの要否を示して確認を取る。本番 DB への適用と main へのマージは、毎回こちゃぶちさんの承認を待つ
- PR をワークフローから作らないのは、`GITHUB_TOKEN` で作った PR の CI は人の承認まで始まらないため

### Review Checkpoint: Batch 2

- [ ] 判定のテストが通過（変更なし／6時間未満／実行中／落ちた SHA／中断の5通りと、証拠なし・hotfix の戻し忘れ）
- [ ] `pnpm check`・`pnpm typecheck`・`pnpm test:e2e-tools`・actionlint が通過
- [ ] `/review-diff` → 指摘修正 → コミット

## Batch 3: 切り替え（設定の操作）

1日のうち PR の動きが少ない時間に、続けて行う。所要は30分ほどの見込み。

### Step 3-1. キューを空にし、develop を main に合わせる

- [x] 完了（2026-12-25）

- 2026-12-24 に、こちゃぶちさんの依頼で develop を main の `1849aae6` まで進めた。develop は main の履歴に含まれるので、強制 push も退避用の tag も要らない
- 切り替えまでは develop に直接コミットを入れず、main から早送りするだけにする。`push: develop` の全件を何度も起動しないよう、合わせ直すのは Batch 2 が main に入ったあと（`push: develop` が無くなる）と、切り替えの直前にする

1. main のキューに入っている PR が終わるのを待ち、新しく入れない
2. develop を main の先端まで早送りする（`git push origin origin/main:refs/heads/develop`。早送りできなければ止めて、develop だけにあるコミットを調べる）

### Step 3-2. GitHub の設定（こちゃぶちさん）

- [x] 完了（2026-12-25）

1. 既定のブランチを develop にする（マージ後のブランチの自動削除がオンなので、リリースの PR より先に行う）
2. develop のルールセットを作る: PR 必須、必須の検査 `E2E verification gate`、マージキュー（今の main と同じ値）、削除と force-push の禁止
3. main のルールセットを変える: マージキューを外す、必須の検査を `Release gate` に替える、PR 必須、マージ方法は Merge commit だけ、削除と force-push の禁止
4. Claude の API 接続（WIF）の設定を使っていれば、許可する ref を `refs/heads/develop` に変える

### Step 3-3. 開いている PR を develop に向け直す

- [x] 完了（2026-12-25）

- 開いている PR の base を API で develop に変える。develop と main の先端が同じなので分岐点は変わらず、通っている CI の結果はそのまま使える
- 進行中のほかのスレッドと PC のセッションに、新しい base と `git remote set-head origin -a` を知らせる

### Review Checkpoint: Batch 3

- [x] PR を develop のキューに通し、軽い検査だけで入ること（PR 322・326・324・314・330、約3分）、本番へのデプロイが動かないこと
- [x] 1回目の定期の全件が自動で始まること（2026-12-25 09:24 JST に `0465dd1e` で始まり、約16分ですべて成功）
- [x] その全件が終わったとき Full Test Report が動くこと → 動かなかった（`GITHUB_TOKEN` で起動した run の終了では `workflow_run` が動かない）。`test.yml` の最後の job から呼ぶ形に変えた

問題があれば、既定のブランチと main のルールセットを元の値に戻し、PR の base を main に戻す。

## Batch 4: 規約と道具を develop に合わせる（最初に develop に入れる PR）

切り替え前に入れると、古い develop との分岐点で比べてしまうため、切り替えの直後に入れる。すぐ要る Step 4-1〜4-2b と、急がない Step 4-3 の2つの PR に分ける。Step 4-1 では、切り替えまでの間だけの条件（`full-test-kick`・`release-gate` の「既定のブランチが develop のときだけ」）も外す。

### Step 4-1. 比較元を origin/develop に変える

- [x] 完了

- 対象ファイル: `scripts/pre-push-check.mjs`、`scripts/req-viewer/`（`build.ts` と、GitHub の参照先の既定が main の `index.html`）、`lefthook.yml`（コメント）、`.github/workflows/`（`claude.yml`・`issue-pipeline.yml`・`issue-pipeline-ci-fix.yml`・`pr-visual-diff.yml`・`duplicates.yml`）
- 変更内容: `origin/main` と `--base main` を develop に変える。Visual Diff は develop と main の両方の PR で動かす。`release/`・`hotfix/` のブランチと main への push では、台帳の push 前検査を飛ばす

### Step 4-2. 規約・手引き

- [x] 完了

- 対象ファイル: `.claude/rules/coding-standards.md`・`tdd-workflow.md`・`plan-mode.md`、`.claude/templates/plan-template.md`、`CLAUDE.md`、`README.md`、`docs/testing/e2e-quality.md`・`e2e-ledger-howto.md`・`e2e-surface.md`、`docs/issue-pipeline.md`、`AGENTS.md`（生成）、進行中の計画のうち `git merge-base origin/main HEAD` を使うもの（`docs/plans/auth-onboarding-discord-dm.md`・`ledger-extractor-inference.md`。残っていれば）
- 変更内容: 分岐点を `git merge-base origin/develop HEAD` に。マージ・リリース・hotfix の手順を書く。DB の適用は「PR のマージの前」から「リリースのとき」に変える。Issue は develop に入った時点で閉じる（本番に出た時点ではない）と明記する

### Step 4-2b. スキルとコマンド

- [x] 完了

2026-12-24 に `.skillshare/skills`・`.claude/commands`・`.claude/agents` を「main」「分岐」「ブランチ」「マージ」「リモート」「db push」で洗い出した結果。スキルの本文に `origin/main` や「main に PR」と書いた箇所は無いが、main が本番に直結する前提の手順がある。

| 対象ファイル | いまの前提 | 直し方 |
|---|---|---|
| `.claude/commands/vibe.md` | 新しい worktree の既定の分岐元が main（5か所と例） | `git fetch origin develop` のうえで `origin/develop` から切る。hotfix は `origin/main` から切ると書く |
| `.skillshare/skills/supabase-migrate/SKILL.md` | 作業中のブランチから本番 DB に `db push` する | 本番への適用は `/release` の中で、リリースするコミットの作業ツリーから行うと書く。develop だけにあるマイグレーションを先に適用しないため |
| `.skillshare/skills/exec-plan/SKILL.md` | 本番 DB への適用は「計画の最後に1回」 | 計画の中では適用せず「リリースのとき」に変える（`plan-mode.md` と同じ） |
| `.skillshare/skills/build-feature/SKILL.md`・`.claude/commands/fix-bug.md` | 「マージ後に閉じる」 | develop に入ったら閉じる、と行き先を明記する |
| `.skillshare/skills/pr-writing/SKILL.md`（Codex 用） | PR の base を書いていない | base は develop、hotfix だけ main と書く |

- `review-diff`・`gen-test`・`pr-artifact` などは、取り込み先のブランチを前提にしていないので変えない
- スキルは正本を直し、`pnpm skills:sync` で `.claude/skills`・`.agents/skills` に配る

### Step 4-3. 使わなくなったものを消す

- [x] CI のイベント処理（下の1・2つ目。PR を分ける）
- [x] PandaCSS の証明（下の3つ目）。UI 台帳の v1 からの初期移行（旧 `surfaceMigrationObservation.ts` の再観測）も証明を使っていたが、移行は済んでいて、証明が成立しない今は流しても必ず止まるので、あわせて消した。移行の履歴の再生（`surfaceMigrationReplay.ts`）は残す

- 対象ファイル: `test.yml` の `reuse` job と main 向けの条件、`scripts/e2e/mergeQueueReuse.ts` とテスト、main のキュー用の全件の分岐（`docs/testing/e2e-quality.md` の main のキューと `reuse` の説明、`test.yml` のコメントも）、`pull_request` の対象の main（リリースの PR は `Release gate` が確かめ、全件は同じ SHA で流してあるため）、`feat/ui-local-test-prerequisite` の指定
- `scripts/e2e/githubEvent.ts`・`githubEventSchema.ts`・`migrationBase.ts` などの `push`・`schedule` の分岐と、push 専用の外部承認（`E2E_LEDGER_BOOTSTRAP_APPROVAL` のうち push の分）、`docs/testing/e2e-quality.md` のその説明を消す。全件は `workflow_dispatch` だけになったため
- PandaCSS の生成物の由来の証明（`scripts/e2e/pandaProvenance.ts` と、選択で使う `UNVERSIONED_RUNTIME_INPUT` の扱い）を消す。いまは証明が成立しておらず、消しても手元の選択は変わらない

### Review Checkpoint: Batch 4

- [x] `git grep -nE "origin/main|main (から|に|へ|を|との)|--base main"` の残りが、リリース・hotfix と過去の記録だけ。検索に出ない前提（本番 DB への適用、Issue を閉じる時期）は、上の表で1つずつ確かめる
- [x] `pnpm check`・`pnpm typecheck`・`pnpm test:e2e-tools`・actionlint が通過
- [x] `/review-diff` → 指摘修正 → コミット

## Batch 5: 最初のリリースで通し確認

### Step 5-1. `/release` で main に出す

- [ ] 完了

- 全件が通った SHA で PR を作り、Release gate・デプロイ・デプロイ後の確認まで通す
- 全件が通っていない SHA のリリースの PR が、Release gate で止まることも確かめる
- 1週間後に、PR の CI・キュー・全件の所要時間、全件で初めて見つかった不具合の数をまとめ、PR を直接関係するテストに絞った判断を見直す
- 計画書を消す（`plan-mode.md` の「完了した計画」）

### Review Checkpoint: Batch 5

- [ ] 本番に出たこと、次のリリースに main からの戻しが要らないことを確認

---

## 急ぎの修正（hotfix）

1. main から `hotfix/<名前>` を切って直す
2. そのブランチで Test を手動で起動し、全件を通す（約20分）
3. main への PR を Release gate に通してマージする
4. main を develop に取り込む PR を入れる（Merge commit。cherry-pick だと履歴がつながらず、次のリリースがコンフリクトしうる）。忘れると、次のリリースが Release gate で止まる

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---------|------|
| `.github/workflows/full-test-kick.yml` | 全件を流す時期かを判定して起動する |
| `.github/workflows/test.yml` の `full-test-report` | 全件の失敗を Issue にする |
| `.github/workflows/release-gate.yml` | main に出してよいかの検査 |
| `.github/scripts/full-test/` | 6時間・変更ありの判定と、失敗の Issue |
| `.github/scripts/release/` | 全件の証拠とマージ結果の照合 |
| `.skillshare/skills/release/SKILL.md` | リリースの手順 |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `.github/workflows/test.yml` と `scripts/e2e/` の CI の道具 | develop のキューを軽くし、PR を直接関係するテストに絞る |
| `.github/workflows/deploy-cloudflare.yml` | デプロイ後の確認 |
| ほかのワークフロー・規約・手引き・pre-push | main 中心の記述と比較元を develop に変える |

## 検証方法

### 自動テスト

- `pnpm test:e2e-tools`（実行方針・分割・集約・全件の判定・リリースの判定）
- Batch 1・2・4 の PR の CI

### 手動テスト

- [ ] develop へのマージで本番のデプロイが動かない
- [ ] 6時間以内の2回目のマージで全件が始まらず、6時間を過ぎると始まる
- [ ] develop に変更が無い間は全件が始まらない
- [ ] 全件が通っていない SHA を main に出せない

## 参考

- [GitHub Docs: Events that trigger workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)（schedule は既定のブランチだけで動き、遅延・欠落がありうる）
- [GitHub Docs: GITHUB_TOKEN](https://docs.github.com/en/actions/concepts/security/github_token)（`workflow_dispatch` は起動できる。作った PR の CI は承認待ちになる）
