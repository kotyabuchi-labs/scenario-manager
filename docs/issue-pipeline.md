# issue 自動対応パイプライン

GitHub の issue に付けたラベルを合図に、Claude（GitHub Actions 上の Claude Code）が
**調査 → （人が承認）→ 実装 → PR 作成** を1件ずつ順番に進める仕組み。

## 流れとラベル

| ラベル | 付ける人 | 意味 | 次に起きること |
|--------|---------|------|---------------|
| `起票` | 人 | 調査してほしい | 自動で調査が始まる |
| `調査中` | 自動 | Claude が調査している | 終わると調査結果をコメントする |
| `調査済み` | 自動 | 調査結果と実装方針がコメントにある | 人が読んで判断する |
| `承認済み` | 人 | この方針で実装してよい | 自動で実装が始まる |
| `作業中` | 自動 | Claude が実装している | 終わると PR を作る |
| `レビュー中` | 自動 | PR ができた | 人がレビューしてマージする |
| `完了` | 自動 | PR がマージされた | issue は閉じる |
| `要確認` | 自動 | Claude が止まった（質問・失敗） | コメントを読んで回答し、ラベルを付け直す |

状態ラベル（上の8つ）は1つの issue に1つだけ付く。付け替えはワークフローが行う。

このほかに `前提待ち` がある。前提の issue / PR が片付いていない間、`起票` / `承認済み` と一緒に付き、Claude はその issue を後回しにする（下の「前提」参照）。

```
起票 ─▶ 調査中 ─▶ 調査済み ─(人が承認)─▶ 承認済み ─▶ 作業中 ─▶ レビュー中 ─(マージ)─▶ 完了
          │                                     │                  │
          └──────────────▶ 要確認 ◀─────────────┘     (マージせず閉じる)┘
```

### 使い方

1. issue を書いて `起票` を付ける（`priority:high` などがあれば優先度順に処理する）
2. しばらくすると「調査結果（Claude）」がコメントされ、`調査済み` になる
3. 方針でよければ `承認済み` を付ける。直したいところがあれば、先に issue へコメントで指示を書いてから付ける
4. 実装が終わると PR ができて `レビュー中` になる。PR の CI が落ちたら Claude が直しにいく（下の「CI が落ちたとき」）。直してほしい点は PR の会話欄に `@claude ...` とコメントする（コードの行へのレビューコメントでは動かない。下の「認証」参照）
5. PR をマージすると issue が閉じて `完了` になる

`要確認` になったら、Claude のコメントに回答を書いてから、調査からやり直すなら `起票`、実装からなら `承認済み` を付け直す。
調査を飛ばしていきなり `承認済み` を付けてもよい（その場合は実装の中で調べる）。

### 前提（先に片付いている必要がある issue / PR）

次のどちらか（両方でもよい）で指定する。

- **本文の「前提」欄**: issue フォーム「タスク」の「前提」欄に、番号を1行に1つ書く（例: `#36`）。フォームを使わない場合も、本文に `### 前提` という見出しを作り、その下に書けば同じく読む。PR も指定できる
- **GitHub の Blocked by**: issue 右側の Relationships から設定する依存関係

解決とみなす条件は、PR なら「マージ済み」、issue なら「完了としてクローズ済み」。「対応しない」でクローズされた issue や、マージされずに閉じた PR は解決とみなさない（前提から外すか、別の前提に書き換える）。

本体は issue を選ぶたびに、`起票` / `承認済み` が付いたすべての issue の前提を確認する。未解決があれば `前提待ち` を付けて、何を待っているかを1回だけコメントし、その issue を飛ばして次へ進む。片付けば `前提待ち` を自動で外し、順番に入れる。タイトルに「（PR #36 マージ後）」と書いただけでは判定しないので、前提欄か Blocked by に書くこと。

## 仕組み

| ファイル | 役割 |
|---------|------|
| `.github/workflows/issue-pipeline.yml` | 本体。待ち行列から1件選び、調査または実装をする |
| `.github/workflows/issue-pipeline-kick.yml` | `起票` / `承認済み` が付いたとき、issue のクローズ、PR のマージで本体を起動する |
| `.github/workflows/issue-pipeline-pr.yml` | パイプラインの PR が閉じたら issue のラベルを更新する |
| `.github/workflows/issue-pipeline-ci-fix.yml` | パイプラインの PR で CI（Test）が落ちたら、Claude が直して push する |
| `.github/workflows/claude.yml` | issue / PR の会話欄の `@claude` に応える（PR の修正依頼など） |
| `.github/scripts/issue-pipeline/` | 本体から呼ぶスクリプト（ラベル定義・選択・前提の判定・結果の反映） |
| `.github/ISSUE_TEMPLATE/task.yml` | issue フォーム「タスク」（前提欄つき） |
| `scripts/issue-pipeline/setup-labels.sh` | ラベルを作る |

- **1件ずつ**: 本体は `concurrency: issue-pipeline` で同時に1つしか動かない。1件終えるたびに自分をもう一度起動し、待ち行列が空になるまで続ける。取りこぼし対策として3時間おきにも起動する。

#### きっかけと連鎖

| きっかけ | 動くワークフロー | すること | 操作に使うトークン |
|---------|-----------------|---------|------------------|
| 人が `起票` / `承認済み` を付ける | kick | 本体を起動する | GITHUB_TOKEN |
| issue がクローズされる / PR がマージされる | kick | 本体を起動する（前提待ちが動けるようになったかもしれないため） | GITHUB_TOKEN |
| 本体: 選ぶ | 本体 | 前提を確かめ、`前提待ち` を付け外しし、1件選ぶ | GITHUB_TOKEN |
| 本体: 開始・終了 | 本体 | 状態ラベルの付け替え、結果のコメント | GITHUB_TOKEN |
| 本体: 実装 | 本体 | push と PR の作成 | Claude GitHub App のトークン |
| 本体: 1件終えた | 本体 | 自分をもう一度起動する | GITHUB_TOKEN |
| パイプラインの PR の CI が落ちる | CI 修正 | Claude が直して push する（または CI を流し直す） | push は Claude GitHub App、コメント・流し直しは GITHUB_TOKEN |
| パイプラインの PR が閉じる | PR 連動 | `完了` / `要確認` にする | GITHUB_TOKEN |
| 3時間ごと | 本体 | 選び直す（取りこぼし対策） | GITHUB_TOKEN |

GitHub の仕様で、GITHUB_TOKEN で行ったラベル変更やクローズでは他のワークフローが起動しない（無限ループ防止）。そのため本体が付けたラベルで kick が動くことはなく、続きは「本体が自分を起動し直す」ことで進める（`workflow_dispatch` だけは GITHUB_TOKEN でも起動できる）。PR を GITHUB_TOKEN で作ると CI も動かないので、PR だけは Claude GitHub App のトークンで作る。フォークからの PR のマージでは kick が起動できないが、3時間ごとの定期実行で拾う。
- **順番**: `承認済み`（実装）を `起票`（調査）より先に、同じ段階なら `priority:high` → `mid` → `low` → なし、同じ優先度なら古い順。
- **権限**: `起票` / `承認済み` を付けたのが書き込み権限のある人（admin / maintain / write）の場合だけ処理する。Claude に渡す issue のコメントも、書き込み権限のある人とパイプライン自身のものだけに絞る（公開リポジトリなので、他人のコメントによるプロンプトインジェクションを防ぐため）。
- **ラベルとコメントはワークフローが付ける**: Claude には gh での issue 編集を禁止し、結果を JSON（`--json-schema`）で返させる。実装段階では PR が本当にできたかを GitHub に問い合わせてから `レビュー中` にする。
- **認証**: Claude API には APIキーを使わず、Workload Identity Federation で認証する。GitHub が実行ごとに発行する OIDC トークン（`id-token: write`）を、Console のルールに一致した場合だけ Claude API のトークンに交換する。ルールは develop ブランチ（既定のブランチ）の実行（`repo:kotyabuchi-labs/scenario-manager:ref:refs/heads/develop`）だけを通すので、PR のブランチやフォークからは使えない。本体は `workflow_dispatch` / `schedule`、CI 修正（`issue-pipeline-ci-fix.yml`）は `workflow_run`、`claude.yml` は `issue_comment` で動き、どれも develop 扱いになる。PR のレビューやコード行へのコメント（subject が `pull_request` になる）では動かないため、`claude.yml` はそれらを受け付けない。リポジトリにはキーが無いので、漏れて使い回される心配がない。
- **PR は Claude GitHub App のトークンで作る**: `GITHUB_TOKEN` で作った PR では CI（`test.yml`）が動かないため。
- **品質ゲートは PR の CI に任せる**: 実装の段では E2E と Supabase を使う段（`pnpm quality:changed` を含む）を回さない。同じ検査を CI が流すため、ワークフローの中で二重に回して時間と API 費用を使わない。Claude は `pnpm check` / `pnpm typecheck` / 関係する Vitest に加え、`src`・`e2e`・`supabase` を変えたときは `pnpm e2e:ledger:update` と `pnpm e2e:ledger:check --base origin/develop` まで確認する。Codex ハーネスも使わない。`.github/workflows/` は Claude GitHub App の権限で変更できない。
- **Claude の作業中は CI の環境変数を外す**: Actions では `CI` と `GITHUB_ACTIONS` が付き、E2E の台帳の道具は CI の検証役として動く（台帳の更新を拒み、比較元を起動イベントから決める）。Claude は変更を書く側なので、`claude-code-action` の `settings` で Claude の作業中だけ両方を空にし、手元と同じ動きにしている（実装の段・CI 修正・`@claude`）。PR の CI（`test.yml`）は変えていない。

### CI が落ちたとき

パイプラインの PR（`claude/pipeline-issue-` で始まる同じリポジトリのブランチ）で Test が落ちると、`issue-pipeline-ci-fix.yml` が動く。

1. 失敗したのが PR の最新の commit で、issue が `レビュー中` のときだけ扱う（人が引き取って `要確認` などにした issue は触らない）
2. 失敗したジョブのログと CI のアーティファクト（E2E の `failure.json` など）を書き出して Claude に渡す
3. Claude が原因を直して同じブランチに push する。push で CI がもう一度走る
4. コードの問題ではない（不安定なテストなど）と Claude が判断したときは、コードを変えずに CI を全部流し直す（失敗したジョブだけの再実行では E2E の集計が落ちるため）
5. 1つの PR で直しにいくのは2回まで（流し直しも1回と数える）。超えたとき、または直せなかったときは issue を `要確認` にして経緯をコメントする

回数は PR に付くワークフローのコメント（目印 `<!-- issue-pipeline:ci-fix -->`）で数える。GITHUB_TOKEN で流し直した CI が再び落ちても、GitHub の仕様でこのワークフローが起動しないことがある。そのときは PR に `@claude` で頼む。

## 最初の設定（リポジトリの管理者が1回だけ）

1. **Claude の API 組織を作る**: claude.ai の「設定 → 請求 → API クレジット」の「組織を作成」から Claude Console の組織を作る。Max プランの月 $100 の API クレジットがこの組織に入る。
2. **使いすぎ防止**: Console の Settings → Limits で月の利用上限（spend limit）を **$100** にし、Billing の自動チャージ（auto reload）は切っておく。クレジットを使い切ると API が止まるだけで、追加請求は起きない。
3. **キー不要の接続（Workload Identity Federation）を作る**: APIキーは使わない。GitHub Actions が実行ごとに発行する短命の OIDC トークンを、Claude API のトークンに交換して認証する。
   1. Console の [Workload identity](https://platform.claude.com/keys/workload-identity) を開き（「Claude API に接続」→「CI パイプライン」からも行ける）、**Connect workload** →「GitHub Actions」を選ぶ
   2. 発行元（issuer）はそのまま（`https://token.actions.githubusercontent.com`、discovery）
   3. 一致条件（match）は次のとおりにする。develop ブランチで動くこのリポジトリのワークフローだけを通す
      - subject prefix: `repo:kotyabuchi-labs/scenario-manager:ref:refs/heads/develop`
      - audience: `https://api.anthropic.com`
      - claims（追加のクレーム条件。値はどれも文字列として完全一致で比べる）:
        - `ref` = `refs/heads/develop`
        - `repository` = `kotyabuchi-labs/scenario-manager`
        - `repository_owner` = `kotyabuchi-labs`
        - `repository_owner_id` = `365076315`（Organization の数値 ID。名前を手放して別人が同じ名前を取っても通さないため。`gh api repos/kotyabuchi-labs/scenario-manager --jq .owner.id` で確かめられる）
   4. サービスアカウントとルールの名前は例えば `scenario-manager-actions`。scope は `workspace:developer`、トークンの寿命は既定（600秒）のままでよい（長い実行でもアクションが自動で取り直す）。ワークスペースは1つに絞る
   5. 作成後、次の4つの値を控える: 組織 ID（[Organization](https://platform.claude.com/settings/organization) ページ）、ルール ID（`fdrl_...`）、サービスアカウント ID（`svac_...`）、ワークスペース ID（`wrkspc_...`）
   6. ウィザードは作成後15分間、交換の成功を待つ。ここで動作確認しなくてもよい（ルールの詳細ページからあとで確かめられる）
4. **GitHub に登録する**: リポジトリの Settings → Secrets and variables → Actions → **Variables** タブ → New repository variable で、次の4つを作る（どれも秘密情報ではないので Secrets ではなく Variables）
   - `ANTHROPIC_ORGANIZATION_ID`
   - `ANTHROPIC_FEDERATION_RULE_ID`
   - `ANTHROPIC_SERVICE_ACCOUNT_ID`
   - `ANTHROPIC_WORKSPACE_ID`

   この4つが未設定の間、本体は issue を選ばずに終わり、CI 修正も動かない（ラベルを付けても失敗にはならず、待つだけ）。
5. **Claude GitHub App**: https://github.com/apps/claude がこのリポジトリに入っていることを確かめる（入っていなければインストールする）。
6. **ラベル**: このリポジトリには作成済み（`前提待ち` を含む9つ）。作り直すときや別のリポジトリで使うときは `bash scripts/issue-pipeline/setup-labels.sh` を実行する。

任意: リポジトリの Variables に `CLAUDE_ISSUE_MODEL` を作るとモデルを変えられる（既定は `claude-opus-5-5`）。安く済ませたいなら `claude-sonnet-5-5`。

## Claude が失敗したとき

claude-code-action は Claude の出力を隠すため、失敗の理由はアクションのログには出ない。
本体と CI 修正では、Claude が失敗したあとに「Claude が止まった理由をログに出す」が動き、実行記録の最後の結果（エラーの種類・HTTP ステータス・エラー文）だけを出す。実行の概要にも注釈で出る。

- `api_error_status` が 401 / 403: WIF の設定（ルールの条件、Variables の4つ）を疑う
- 404: モデル名（`CLAUDE_ISSUE_MODEL`）や、ワークスペースで使えるモデルを疑う
- 400 で `Credit balance is too low`: WIF のルールがある組織の API クレジット残高が足りない。Console の Billing で残高を確かめる

## 費用の目安

API は使った分だけ月 $100 のクレジットから引かれる（Claude Opus 5.5 は入力 $4 / 出力 $20、100万トークンあたり）。
1回あたりの目安は調査で数十セント〜$2、実装で $2〜$8 ほど（issue の大きさで大きく変わる）。実際の額は Console の Usage で確認する。
暴走を防ぐため、1回の上限を調査 60 ターン・40 分、実装 200 ターン・100 分、CI 修正 150 ターン・70 分（1つの PR で2回まで）にしている。
GitHub Actions の実行時間は公開リポジトリなので無料。

## 止めたいとき

- 一時停止: GitHub の Actions → Issue Pipeline → 「…」→ Disable workflow（Issue Pipeline Kick・Issue Pipeline CI Fix も同様）
- 特定の issue だけ止める: その issue の `起票` / `承認済み` を外す（実行中のものは Actions の画面から Cancel）
- 実行が途中で強制終了して `調査中` / `作業中` のまま残ったら、ラベルを付け直せばやり直せる
