# シナリオの編集（Issue #18）

## Context

登録したシナリオに間違いがあっても、画面から直せない。編集の画面（`/scenarios/[id]/edit`）と、詳細の「編集」ボタンを作る。約束は `.claude/requirements/requirements-scenarios-edit.md`、画面モックは https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92#artboard-ScenarioEdit 。

登録と同じ部品・同じ確認を使うので、登録の側で残っている2つの不足も同じ処理で埋める。

- 重複したときに、既にあるシナリオへのリンクを出す（Issue #166）
- 登録に失敗したとき、アップロードした画像を消す（`scenarios.new.rule.unused-upload`）

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| 保存の経路 | DB の関数 `update_scenario`（SECURITY DEFINER）だけ。関数の中で登録者か運営かを確かめる。`scenarios`・`scenario_tags` への UPDATE・DELETE の権限とポリシーは足さない | 登録者の付け替えやタグだけの変更を、どの経路からもできなくする。運営が他人のシナリオのタグを置き換えられる |
| 保存の単位 | 全項目とタグの置き換え。行を `FOR UPDATE` で取り、変更前の画像の URL を返す | タグだけ失敗した状態を残さない。画像の後片付けに、実際に置き換えた URL を使う |
| フォーム | 登録の `ScenarioForm` に `scenarioId?` を足し、あれば編集として動かす。文言は `scenarioFormTexts.ts` の2組から選ぶ | 欄・検証・画像・ログイン切れの扱いが同じ。違うのは文言・戻り先・呼ぶ Action だけ |
| フォームの置き場所 | `new/_components/` のまま、編集のページから import する | 移すと、登録の画面の操作22件の台帳の ID がすべて変わり、作業中の PR #333 とも重なる。振る舞いは変わらない |
| 重複の確認 | `findScenarioDuplicate(input, current?)` に、名前と配布URLの確認をまとめる。編集では変えた項目だけを、自分を除いて確かめる | 登録の Action と `scenarioCreationCheck.ts` に分かれた確認を1つにする |
| 重複の表示 | 失敗の戻り値に `duplicate: { field, scenarioId }` を足す。欄の下に理由の文と「登録済みのシナリオを見る」を出す。上部のメッセージは出さない | 上部のメッセージは全画面の共通部品で、リンクを持たせると全画面に操作が増える。欄の下なら直す場所が分かる |
| 画像の後片付け | `deleteUnusedScenarioImage(url)`。自分たちの保存先の URL で、どのシナリオからも使われていないと DB で確かめられたときだけ消す | 使っている画像を消さない。確かめられないときは残す |
| 運営の判定 | `getCurrentViewer()` の `role` と、`canEditScenario(viewer, createdById)` | 詳細・編集の画面・Action の3か所で同じ判定を使う。DB の関数は別に守る |
| フォーカスの輪郭 | 既存の部品のまま（`_focusVisible`）。新しい部品でも `_focus` に輪郭を付けない | 2026-12-25 のユーザーの指摘 |
| 登録者の表示・削除・履歴・通知 | 作らない | Issue #18 の決定 |

## 前提条件

- 要件定義書: `.claude/requirements/requirements-scenarios-edit.md`、`requirements-scenarios-new.md`（`validation.duplicate-*`・`rule.unused-upload`）
- 台帳と fixture:
  - 足す入口は `page:…/[id]/edit/page.tsx`・`loading.tsx`・`error.tsx`、`action:…/[id]/edit/actions.ts#updateScenarioAction`、`rpc:update_scenario`、編集の画面の操作（登録と同じ約22件）、詳細の「編集」リンク、重複のリンク
  - Action と RPC の契約は Step 1-3、画面の契約は Step 2-5・3-3 で書く
  - 統合は `scenario-search` の fixture（`SCENARIO_SEARCH_CASES` に case を足す。運営は、テストの中で役割を変える既存のやり方）。isolated は `scenario-create` の fixture を使う
- リモートの DB への適用: この計画では適用せず、リリースのとき（`/release`）に適用する。関数を1つ足すだけなので、今の本番のコードは適用後もそのまま動く。アプリより先に適用しないと編集の保存だけが失敗する
- ゲートの区切り: Batch 3 でまとめる。クラウドでは `quality:changed` の専用環境の段が動かないので、同じ段（統合・isolated・Storybook）を手で立てた専用の Supabase で流し、全体は PR の CI で確かめる
- 環境: Node 24.12.0
- 事前実装: なし
- PR #333（`ScenarioForm.tsx`・`new/page.tsx` ほか）には手を入れない。後から develop に入る方が取り込む

---

## Batch 1: 保存の経路

### Step 1-1. マイグレーションと生成物

- [ ] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `supabase/migrations/<時刻>_update_scenario.sql`、`src/db/types.ts`、`scripts/e2e/environmentCatalogExpected.ts`
- 変更内容: `update_scenario` を足す。権限が無ければ 42501、行が無ければ P0002。`updated_at` は UTC で更新する。PUBLIC と anon の実行権限を外す

### Step 1-2. 確認・保存・画像の後片付け

- [ ] 完了

- 満たす criteria: `scenarios.edit.validation.server`、`scenarios.new.validation.duplicate-url-trailing-slash`（統合）
- 対象ファイル: `scenarios/scenarioDuplicate.ts`（新規）、`scenarioCreationCheck.ts`、`adapter.ts`、`new/actions.ts`、`[id]/canEditScenario.ts`（新規）、`[id]/edit/actions.ts`（新規）、`[id]/edit/adapter.ts`（新規）、`src/lib/storage/scenarioImages.ts`、`scenarios/unusedScenarioImage.ts`（新規）、`src/app/api/upload/route.ts`（バケットの取得を共有する）
- 変更内容: `updateScenarioAction(scenarioId, input)` は、利用者 → 今の行 → 権限 → 入力 → 重複 → 保存 → 前の画像の後片付け → 再検証の順。失敗が確定したら、新しい画像を後片付けする

### Step 1-3. 統合テストと契約

- [ ] 完了

- 満たす criteria: `scenarios.edit.access.requires-login`・`owner-or-moderator`・`ownerless-moderator-only`、`scenarios.edit.rule.*`、`scenarios.edit.validation.duplicate-server`・`duplicate-unchanged`、`scenarios.new.rule.unused-upload`
- 対象ファイル: `[id]/edit/__tests__/updateScenario.integration.test.ts`、`new/__tests__/createScenario.integration.test.ts`、`e2e/ledger/{contracts,scenarios}/scenario-edit.json`、`e2e/ledger/common-criteria/scenarios-edit.json`、`scripts/e2e/db-test-files.json`、`scripts/e2e/scenarioSearchIntegrationPolicy.ts`

### Review Checkpoint: Batch 1

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] 軽い検査が通過（区切り: Batch 3）
- [ ] `/review-diff` 実行・指摘修正
- [ ] コミット作成

## Batch 2: 編集の画面

### Step 2-1. フォームを編集でも使えるようにする

- [ ] 完了

- 満たす criteria: `scenarios.edit.form.prefilled`・`form.thumbnail-current`・`form.cancel`・`form.terms-note`、`scenarios.edit.submit.success`・`submit.playtime-kept`・`submit.no-double-submit`、`scenarios.edit.validation.required`、`scenarios.edit.error.save-failed`・`error.upload-failed`、`scenarios.edit.a11y.submit-blocked-announced`
- 対象ファイル: `new/_components/` の `ScenarioForm.tsx`・`scenarioFormTexts.ts`（新規）・`ScenarioCreationSidebar.tsx`・`ScenarioSubmitBar.tsx`・`ScenarioTermsNote.tsx`・`scenarioDraft.ts`・各 Story とテスト、`CreationLayout/CreationSubmitNote.tsx`、`[id]/edit/toFormValues.ts`（新規。今の行を欄の値にする）

### Step 2-2. 重複したシナリオへのリンク

- [ ] 完了

- 満たす criteria: `scenarios.edit.validation.duplicate-message`、`scenarios.new.validation.duplicate-name`・`duplicate-url`
- 対象ファイル: `new/_components/DuplicateScenarioLink.tsx`（新規。Story も）、`BasicSection.tsx`、`DistributionSection.tsx`、`ScenarioForm.tsx`

### Step 2-3. ページ・読み込み中・失敗

- [ ] 完了

- 満たす criteria: `scenarios.edit.access.guest-login-required`・`form-for-editors`・`not-allowed-message`、`scenarios.edit.error.not-found`・`error.load-failed`
- 対象ファイル: `[id]/edit/page.tsx`・`loading.tsx`・`error.tsx`・`_components/ScenarioEditDenied.tsx`・`viewModel.ts`、`new/_components/ScenarioFormSkeleton.tsx`（`new/loading.tsx` の中身を移し、両方で使う）

### Step 2-4. Story と Action のモック

- [ ] 完了

- 満たす criteria: `scenarios.edit.a11y.no-violations`
- 対象ファイル: `[id]/edit/ScenarioEditPage.stories.tsx`、`[id]/edit/__mocks__/actions.ts`、`.storybook/preview.ts`

### Step 2-5. 画面の操作の契約

- [ ] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `.storybook/tests/scenario-edit-form.spec.ts`、`e2e/ledger/{contracts,scenarios}/scenario-edit-form-stories.json`、`e2e/ledger/common-criteria/scenarios-edit.json`

### Review Checkpoint: Batch 2

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] 軽い検査が通過（区切り: Batch 3）
- [ ] `/review-diff` 実行・指摘修正
- [ ] コミット作成

## Batch 3: 入口と通しの確認

### Step 3-1. 詳細の「編集」ボタン

- [ ] 完了

- 満たす criteria: `scenarios.edit.entry.button`・`entry.button-hidden`
- 対象ファイル: `[id]/viewModel.ts`（`canEdit`）、`src/lib/pageViewerId.ts`（役割も返す版を足す）、`ScenarioDetailPanel.tsx`、`ScenarioDetailActions.tsx`、それぞれの Story とテスト

### Step 3-2. ヘッダー

- [ ] 完了

- 満たす criteria: `scenarios.edit.entry.header-hidden`
- 対象ファイル: `GlobalHeader/index.tsx`、`DesktopHeader.tsx` とテスト

### Step 3-3. 通しの E2E と台帳

- [ ] 完了

- 満たす criteria: `scenarios.edit.submit.persisted`・`submit.list-follows`
- 対象ファイル: `e2e/isolated/scenario-edit.spec.ts`、`e2e/pages/scenario-edit-page.ts`、`e2e/ledger/{contracts,scenarios}/scenario-edit.json`、`e2e/ledger/migrations.json`

### Review Checkpoint: Batch 3

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] 軽い検査と、統合・isolated・Storybook の関係するテストが通過（区切り）
- [ ] 計画全体の差分で重複を確かめる
- [ ] `/review-diff` 実行・指摘修正
- [ ] 計画書を消してコミット作成

---

## ファイル一覧

各 Step の「対象ファイル」のとおり（パスは、書いていなければ `src/app/(main)/scenarios/` から）。

## 検証方法

### 自動テスト

```bash
pnpm quality:changed --base $(git merge-base origin/develop HEAD) --no-shadow
```

### 手動テスト

- [ ] PC とスマホの幅で、編集の画面の Story をモックと見比べる
- [ ] キーボードの Tab で移ったときだけ輪郭が出る
