# シナリオのクイック検索 実装計画

## Context

どの画面からでも、名前だけで目当てのシナリオの詳細を開けるようにする（Issue 327）。

- 要件: [requirements-scenarios-quick-search.md](../../.claude/requirements/requirements-scenarios-quick-search.md)
- 画面モック（2026-12-31 に承認）: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92#artboard-ScenarioQuickSearch

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| 選ぶ部品 | Ark UI の `Listbox`（`Listbox.Input`） | フォーカスを入力欄に残したまま↑↓・Enter で選べ、変換中のキーも除いてくれる。`Combobox` は候補の開閉を持ち、Escape がダイアログと取り合う |
| 選ばれている行 | 状態から計算し、`highlightedValue` に渡す。結果が今の入力のものでない間は null | 前の言葉の結果を Enter で開かない約束を、1か所で守る |
| 取得 | `useQuery`。入力が 300ms 止まったら `/api/scenarios/search?q=…&sort=newest&limit=5` を読む | 専用の API を作らない決定。古い応答はキーが違うので出ない |
| 検索中の表示 | 前の結果を残し、届いたら入れ替える | 入力のたびにダイアログの高さが変わるのを防ぐ |
| 置き場 | `src/components/blocks/ScenarioQuickSearch/`。開く口は `AuthPrompt` と同じ Provider と context で、`MainLayoutContent` に1つ置く | PC とスマホのメニュー・キー操作の3か所から同じものを開くため |
| 上端の固定 | `Modal` に `placement="top"` のバリアントを足す | 専用のダイアログを作らず、共通部品で表す |
| 移動 | ダイアログを閉じてから `canLeave` を通す | 開いたまま離れる確認を出すと、一緒に閉じられる（`LeaveGuard` の注記と同じ） |
| ほかのダイアログの判定 | `[aria-modal="true"][data-state="open"]` が文書にあるか | ダイアログはすべて Ark UI で作られ、この印を持つ |

## 前提条件

- 要件定義書: 上のとおり（新形式、確定）
- 台帳: 新しいページ・Action・API・RPC は無い。抽出された画面の操作があれば、その契約を Step 2-3 で書く
- fixture: 増やさない。一覧と同じ一致の基準は、既存の統合テストの case（`scenario-search-normalized`）に結ぶ
- リモートの DB への適用: なし
- CI の区切り: Batch 2（最終）で push して PR の CI に確かめさせる

---

## Batch 1: 検索と結果

### Step 1-1. ダイアログの上端の固定

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `src/components/elements/modal/`（`modal.tsx`・`styles.ts`・Story）

### Step 1-2. 検索欄と結果

- [x] 完了

- 満たす criteria: `scenarios.quick-search.result.incremental`・`same-matching`・`plain-words`・`row`・`blank`・`latest-only`・`see-all`・`see-all-hidden`、`scenarios.quick-search.error.not-found`・`failed`・`retry`、`scenarios.quick-search.limit.length`、`scenarios.quick-search.a11y.keyboard-select`・`enter-while-searching`・`ime`・`announce`
- 対象ファイル: `ScenarioQuickSearch.tsx`・`ScenarioQuickSearchOption.tsx`・`useScenarioQuickSearch.ts`・`styles.ts`・Story・テスト、`e2e/ledger/scenarios/`（`scenario-search-normalized` の `satisfies`）

### Review Checkpoint: Batch 1

- [x] criteria の受け入れテスト・`pnpm check`・`pnpm typecheck` が通過。区切りでまとめる（区切り: Batch 2）
- [x] コミット（レビューは Batch 2 とまとめる）

## Batch 2: 開く口とつなぎ込み

### Step 2-1. Provider とキー操作

- [x] 完了

- 満たす criteria: `scenarios.quick-search.access.guest`、`scenarios.quick-search.open.shortcut`・`shortcut-over-dialog`・`close`・`reset`、`scenarios.quick-search.result.open-detail`、`scenarios.quick-search.a11y.initial-focus`・`return-focus`
- 対象ファイル: `ScenarioQuickSearchProvider.tsx`・`scenarioQuickSearchContext.ts`・`useQuickSearchShortcut.ts`、`MainLayoutContent.tsx`

### Step 2-2. メニューから開く

- [x] 完了

- 満たす criteria: `scenarios.quick-search.open.menu`、`scenarios.quick-search.result.unsaved-changes`
- 対象ファイル: `SpeedDialPanel.tsx`・`SpeedDialFAB.tsx`・`BottomNav.tsx` と、それぞれのテスト・`styles.ts`。`session-schedule.spec.ts` の「シナリオ検索」で移る確認は、ほかの項目に付け替える

### Step 2-3. 実ブラウザでの確認と台帳

- [x] 完了

- 満たす criteria: 上の Step のうち、フォーカスとダイアログの重なりが絡むもの（`open.shortcut`・`return-focus`・`unsaved-changes`）
- 対象ファイル: `.storybook/tests/scenario-quick-search.spec.ts`、`e2e/ledger/`

### Review Checkpoint: Batch 2

- [x] criteria の受け入れテスト・`pnpm check`・`pnpm typecheck`・台帳の検査が通過
- [x] `/review-diff` を計画全体の差分に流し、指摘を直す
- [x] コミットして push し、PR の CI に確かめさせる

## ファイル一覧

| ファイル | 変更 |
|---------|------|
| `src/components/blocks/ScenarioQuickSearch/*` | 新規 |
| `src/components/elements/modal/*` | `placement` を足す |
| `src/components/blocks/SpeedDialFAB/*`、`src/components/blocks/BottomNav/*` | メニューの項目を差し替える |
| `src/app/(main)/_components/MainLayoutContent/MainLayoutContent.tsx` | Provider を置く |
| `.storybook/tests/*`、`e2e/ledger/*` | テストと台帳 |

## 検証方法

- 自動: 部品のテスト、Storybook の実ブラウザのテスト、台帳の検査。全体の検査は PR の CI
- 手動: Story を PC とスマホの幅で描画し、モックと見比べる
