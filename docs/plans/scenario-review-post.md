# シナリオのレビューの投稿

## Context

シナリオ詳細の「レビューを書く」と「もっと見る」は押しても何も起きない。並び替えも読み込んだ10件の中だけで行っている。[Issue #17](https://github.com/kotyabuchi-labs/scenario-manager/issues/17) を、[要件定義書](../../.claude/requirements/requirements-scenarios-review.md) の criteria を満たす形で3つの PR に分けて実装する。

- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 （DialogsReview・ScenarioReviews・DetailGreen・SessionHistoryDetail。部品は `docs/designs/mocks/frost/parts/`）

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| PR の分け方 | 読み取り（Batch 1）・書き込み（Batch 2）・導線（Batch 3）を1つずつ PR にする | Issue #17 の決定 |
| 続きの取得 | 開始位置の件数ではなく、最後に表示したレビューの並びの値（評価・投稿日時・ID）を渡し、その次から10件を取る | 読んでいる間に投稿・削除があっても、重複も抜けも起きない（`scenarios.review.sort.no-duplicates`） |
| 続きがあるか | 11件取って判定し、総件数に頼らない | 総件数の取得だけが失敗しても続きを読める |
| 並び順と読み込んだ範囲 | URL に残さない | 詳細の中の1つの節の表示で、共有する条件ではない。開くと新着順という約束（`scenarios.review.sort.default`）を保つ |
| 取得の入口 | `GET /api/scenarios/[id]/reviews`。新着順の1ページ目はページの表示データを使う | 検索・フィードバックの一覧と同じ形。閲覧は未ログインでもできる |
| 保存 | レビューとプレイ済みを1つの RPC で保存する | `scenarios.review.post-with-played-atomic` |
| 投稿したレビューの位置 | 新着順に切り替え、一覧の先頭に出す | 高評価順の途中に入ると、投稿できたことが分からない |
| フォーカスの輪郭・失敗の表示 | 輪郭は `_focusVisible` だけ。失敗の文と「もう一度読み込む」は縦に並べる | 2026-12-25 のユーザーの指摘 |

## 前提条件

- 台帳と fixture: Batch 1 で `api:src/app/api/scenarios/[id]/reviews/route.ts#GET` を足す。統合テストは既存の scenario-search の fixture を使う
- リモートの DB への適用: Batch 2 の RPC の追加だけ。この計画では適用せず、リリースのとき（`/release`）に適用する。関数を足すだけなので、今の本番のコードは適用後も動く
- ゲートの区切り: Batch ごと（PR ごと）

## Batch 1: 並び替えと「もっと見る」

### Step 1-1. レビューの1ページを返す

- [x] 完了

- 満たす criteria: `scenarios.review.sort.rating-order`, `scenarios.review.sort.no-duplicates`
- 対象ファイル: `adapter.ts`・`interface.ts`・`viewModel.ts`・`src/app/api/scenarios/[id]/reviews/`

### Step 1-2. 一覧で並び替えと続きを読む

- [x] 完了

- 満たす criteria: `scenarios.review.list.first-page`, `scenarios.review.list.load-more`, `scenarios.review.list.loading-more`, `scenarios.review.list.more-failed`, `scenarios.review.list.load-focus`, `scenarios.review.sort.options`, `scenarios.review.error.count-load`, `scenarios.review.hide.focus-next`
- 対象ファイル: `reviewQueries.ts`・`_components/ReviewSection.tsx`・`_components/useScenarioReviews.ts`・Story

### Review Checkpoint: Batch 1

- [x] 受け入れテスト・`pnpm check`・`pnpm typecheck`・台帳の検査・`/review-diff`

## Batch 2: 投稿・編集・削除

### Step 2-1. レビューとプレイ済みを1つの処理で保存する

- [ ] 完了

- 満たす criteria: `scenarios.review.post-with-played-atomic`, `scenarios.review.validation.comment-length`
- 対象ファイル: `supabase/migrations/`・`src/db/types.ts`・`scripts/e2e/environmentCatalogExpected.ts`・`actions.ts`

### Step 2-2. フォームと確認のダイアログ

- [ ] 完了

- 満たす criteria: `scenarios.review.access.guest-write-prompts-login`, `scenarios.review.access.edit-entry-own-only`, `scenarios.review.list.empty`, `scenarios.review.post.*`, `scenarios.review.edit.*`, `scenarios.review.delete.*`, `scenarios.review.validation.comment-length-message`, `scenarios.review.error.save-failed`, `scenarios.review.error.already-posted`, `scenarios.review.error.delete-failed`, `scenarios.review.error.played-post-failed`, `scenarios.review.submit.no-double-submit`, `scenarios.review.a11y.dialog`, `scenarios.review.a11y.form-errors`

### Review Checkpoint: Batch 2

- [ ] Batch 1 と同じ検査と、`pnpm quality:changed --base <開始時の HEAD> --no-shadow`

## Batch 3: セッション完了後の導線

### Step 3-1. 完了ダイアログと履歴の詳細からレビューを書く

- [ ] 完了

- 満たす criteria: 着手するときにセッションの要件定義書に足す
- 履歴の詳細の右の列には「レビューを書く」を置かない（Issue #17 の決定）

### Review Checkpoint: Batch 3

- [ ] Batch 2 と同じ。この計画書を消す

## ファイル一覧

各 Step の対象ファイルのとおり。

## 検証方法

- `pnpm quality:changed --base $(git merge-base origin/develop HEAD) --no-shadow`
- Storybook の `Pages/Scenarios/詳細` を PC とスマホの幅で開き、モックと照合する
