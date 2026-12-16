# PR の Artifacts タブを使う（画面の見比べ・構成図）

## Context

GitHub の PR に Artifacts タブが入った（2026-12-15 公開プレビュー。https://blog.github.com/changelog/2026-12-15-pull-request-artifacts-public-preview/ ）。Markdown か HTML の文書を、コミットに結び付けて PR に添付できる。HTML は操作できる。

このプロジェクトでは、次の2つを PR に付ける。

1. **画面の見比べ（Visual Diff）**: 変更で見た目が変わった Story を、比較元と PR の head で並べる。いまは見た目の変化をレビューで確かめる手段が無く、Storybook を手元で開くしかない。
2. **構成図（Architecture）**: データの流れや部品の分け方を変えた PR に、変更前後の構成を Mermaid の図で添える。

公式の手本: https://github.com/github/pr-artifacts-getting-started （`recipes/github.mjs` の公開手順、`publish-example-visual-diff.yml`）

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| 見比べの対象 | Storybook の Story | 認証・DB なしで決まった状態を出せる（`react-rules.md` で全部品・全ページに Story が必須）。アプリ本体のスクリーンショットは fixture と DB が要り、CI の E2E と同じ重さになる |
| 対象の絞り込み | `storybook build --stats-json` の `preview-stats.json`（モジュールの依存グラフ）で、変更したファイルに依存する Story だけを撮る | 全 1,283 Story を2回撮ると重い。Storybook の Vite builder が出すこのファイルは Chromatic の TurboSnap と同じ仕組み（原則6: 検証済みの解き方）。Storybook 10 の change detection は dev 専用で静的ビルドでは使えない |
| 依存グラフで追えない変更 | `.storybook/`・`panda.config.ts`・`src/styles/`・`package.json`・`pnpm-lock.yaml` の変更は全 Story を対象にし、上限を超えた分は「撮らなかった」と一覧に出す | トークンやレシピは CSS 生成を通るためグラフに出ない |
| 画面の大きさ | 各 Story の `globals.viewport` に従う（PC・スマホの Story が既に分かれている） | Story の表示名の決まり（`（スマホ）`）と揃い、倍に撮らずに済む |
| 差の判定 | `pixelmatch` + `pngjs` で画素を比べ、差があった Story だけを載せる | Playwright の `toHaveScreenshot` の比較器は公開 API ではない。どちらも広く使われ保守されているライブラリ |
| 出力 | 画像を埋め込んだ1枚の HTML（比較元/head の切り替えとスライダー、PC/スマホの絞り込み） | 公式の Visual Diff と同じ形。プレビュー用のサーバーが要らない |
| 公開 | `gh api --method PUT repos/{repo}/pulls/{n}/artifacts/{name}`（`type`・`commit_oid`・`body`）。`type` は Markdown が `generic`、HTML が `embedded_html`（`markdown` は 422 になる。2026-12-16 に PR #89 で確認）。公開の直前に PR の head と base が変わっていないかを確かめ、変わっていれば公開しない | 公式手本の `saveArtifact` と同じ。古い結果で上書きしない |
| CI での位置づけ | 情報用。必須チェックにしない。失敗しても PR のマージを止めない | 見た目の差は不具合とは限らず、合否はレビューで判断する |
| 動かす条件 | `pull_request`（opened・synchronize・reopened・ready_for_review）、同じリポジトリのブランチのみ、`src/**`・`.storybook/**` などが変わったとき。下書き PR でも動かす | fork の PR はトークンが読み取り専用で公開できない |
| 権限 | ジョブに `contents: read`・`pull-requests: write` だけを与える | 公式の例と同じ最小権限 |
| 構成図 | スクリプトでは作らない。Claude が PR を作るときに、構成が変わる PR では Mermaid の図を含む Markdown を `Architecture` の名前で公開する。手順をスキル（`.skillshare/skills/pr-artifact/`）にまとめ、issue の自動対応（`issue-pipeline.yml`）のプロンプトからも使う | 構成の意味はコードから機械的に作れない。図が要るかどうかも判断が要る |

## 前提条件

- 要件定義書: なし（開発用の道具。criteria は無い）
- 台帳と fixture: なし（`scripts/visual-diff/` は台帳の入口を足さない。`scripts/e2e/` には置かない）
- リモートの DB への適用: なし
- ゲートの区切り: Batch ごと
- 環境: リポジトリで PR artifacts が使えること（2026-12-16 に、クラウドのセッションの `gh api` から PR #89 へ `Architecture` を公開できることを確認済み）。Artifacts タブを見るには、各自が GitHub の Feature preview で「Pull Request Artifacts」を有効にする

---

## Batch 1: 公開の仕組みと構成図

### Step 1-1. 公開の手順を確かめる

- [ ] 完了

この計画の PR に、`Architecture` の名前で Mermaid を含む Markdown を手で公開し、タブに図が描かれるか・`commit_oid` が表示されるかを確かめる（描かれなければ構成図は SVG を添付する形に変える）。

- 満たす criteria: なし（準備）

### Step 1-2. 公開スクリプト

- [ ] 完了

- 対象ファイル: `scripts/pr-artifacts/publish.ts`、`scripts/pr-artifacts/publish.test.ts`
- 変更内容: PR を読み、生成の前後で head・base・state が変わっていないかを確かめてから PUT する。`gh` の呼び出しは引数配列で渡す（シェルを通さない）。名前は `encodeURIComponent`

### Step 1-3. 構成図のスキル

- [ ] 完了

- 対象ファイル: `.skillshare/skills/pr-artifact/SKILL.md`（`pnpm skills:sync` で `.claude/skills/`・`.agents/skills/` に配る）、`.github/workflows/issue-pipeline.yml` のプロンプト
- 変更内容: 構成図を付ける条件（データの流れ・層・部品の分け方が変わる、3ファイル以上にまたがる）、図の書き方（変更前/変更後の Mermaid、変わった所の説明）、公開のコマンド

### Review Checkpoint: Batch 1

- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [ ] `/review-diff` 実行（ファイル数 > 5 or 変更行数 > 100 の場合）
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 2: 画面の見比べ

### Step 2-1. 撮る Story の選び方

- [ ] 完了

- 対象ファイル: `scripts/visual-diff/affectedStories.ts`、`scripts/visual-diff/affectedStories.test.ts`
- 変更内容: `git diff --name-status <merge-base>...HEAD` と head の `preview-stats.json` から、変わったファイルに（間接に）依存する Story ファイルを集め、`index.json` で Story ID に引く。全件扱いのファイルの判定、上限（既定 80 Story）

### Step 2-2. 撮影と比較

- [ ] 完了

- 対象ファイル: `scripts/visual-diff/capture.ts`、`scripts/visual-diff/compare.ts`（+ test）
- 変更内容: 比較元と head の静的ビルドを別ポートで配信し、Playwright で `iframe.html?id=<id>&viewMode=story&globals=viewport:<値>` を撮る。アニメーションを止め、フォントの読み込みと `play` の終わりを待つ。`pixelmatch` で差の割合を出し、差なし・追加・削除・変化に分ける

### Step 2-3. HTML の組み立て

- [ ] 完了

- 対象ファイル: `scripts/visual-diff/report.ts`（+ test）
- 変更内容: 変化した Story をタイトル順に、比較元/head のスライダーで並べる1枚の HTML。追加・削除・撮れなかった Story・上限で省いた Story の一覧も載せる。外部の資源を読まない

### Step 2-4. ワークフロー

- [ ] 完了

- 対象ファイル: `.github/workflows/pr-visual-diff.yml`
- 変更内容: head を `fetch-depth: 0` で取得 → merge-base の worktree を作る → 両方で `pnpm install --frozen-lockfile`・`pnpm prepare`・`storybook build --test --stats-json` → 撮影・比較 → 変化が無ければ「変化なし」の短い Markdown を公開 → `Visual Diff` の名前で公開。`concurrency` で同じ PR の古い実行を止める

### Review Checkpoint: Batch 2

- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [ ] この PR 自体で Visual Diff が公開されることを確かめる（見た目を変える小さな差分を一時的に入れて確かめ、戻す）
- [ ] `/review-diff` 実行（最終 Batch は必須）
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

---

## ファイル一覧

| ファイル | 新規/変更 | 内容 |
|---------|----------|------|
| `scripts/pr-artifacts/publish.ts` | 新規 | 公開（PUT）と head の確認 |
| `scripts/visual-diff/affectedStories.ts` | 新規 | 撮る Story の選択 |
| `scripts/visual-diff/capture.ts` | 新規 | Playwright での撮影 |
| `scripts/visual-diff/compare.ts` | 新規 | 画素の比較 |
| `scripts/visual-diff/report.ts` | 新規 | HTML の組み立て |
| `.github/workflows/pr-visual-diff.yml` | 新規 | PR ごとの実行 |
| `.skillshare/skills/pr-artifact/SKILL.md` | 新規 | 構成図の作り方と公開 |
| `.github/workflows/issue-pipeline.yml` | 変更 | PR を作るときに構成図を付ける指示 |
| `package.json` | 変更 | `pixelmatch`・`pngjs` を devDependencies に |

## 検証方法

- 単体: 選択・比較・HTML・公開の各テスト（`scripts/` の vitest）
- 結合: この PR で実際に `Visual Diff` と `Architecture` が Artifacts タブに出ること（Feature preview を有効にして確認）
- 失敗時: Visual Diff のジョブが落ちても他の必須チェックに影響しないこと
