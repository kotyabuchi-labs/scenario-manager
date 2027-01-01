# 終わったセッションの振り返り

## Context

Issue #35。遊び終わったあとに、主催者が結果と振り返りを残し、いっしょに遊んだ人が履歴の詳細で読めるようにする。
要件は `.claude/requirements/requirements-sessions-recap.md`、画面モックは https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 の SessionHistoryRecap・SessionHistoryDetail・DialogsSessionGM（2027-01-02 にユーザーが承認。完了のダイアログの GMメモ欄は外す）。

## 決定事項

| 項目 | 決定 | 理由 |
|------|------|------|
| 置き場所 | `game_sessions` に `recap_result`・`recap_body` を足す | セッションに1つずつで、完了と同じ UPDATE で書ける（途中で片方だけ残らない） |
| 完了したときだけ書ける | CHECK 制約（`session_phase = 'COMPLETED'` でなければ両方 NULL） | 表を直接書く経路でも守れる。完了から戻る遷移は無い |
| 文字数の上限 | Zod と DB の CHECK の両方 | 直接の書き込みでも超えない |
| 読み出し | SELECT の権限を付けず、RPC `get_session_recap` で主催者と参加が確定した人にだけ返す | この表は列ごとに SELECT を絞っている（`sessions.decision.detail-private-fields-db` と同じ形） |
| 書き込み | 2列の UPDATE の権限を authenticated に付け、行は既存の RLS（主催者だけ）で守る | 既存の GMメモと同じ |
| 読み出しに失敗したとき | 詳細の読み込みの失敗にする | 書かれていないことと取り違えない |
| 完了メモ（`completion_note`） | アプリからの書き込みをやめる。列と `get_session_manager_notes` は残し、本番に出たあとの別の PR で消す | 今の本番のコードが使っている |
| 保存の送り直し | 編集は `confirmRepeatableSave`（全体の置き換え）。完了は今の `confirmSave` のまま、済んでいるかの判定を完了メモから結果・振り返りの比較に替える | 編集は何度送っても結果が同じ。完了は版の照合があるので、違う内容の送り直しを成功にしない |
| 空欄 | 前後の空白を除き、空なら NULL で保存する | 空白だけの節を出さない |
| 更新が0行のとき | `session_phase = 'COMPLETED'` で絞り、0行なら失敗にする | RLS で外れた更新と、空のままの保存が成功に見えるのを防ぐ |
| 読み出しを呼ぶ相手 | 完了したセッションの主催者と確定した参加者だけ | 未ログインで呼ぶと RPC が拒否され、詳細ごと開けなくなる |
| 同時の編集 | 後から保存したほうを残す | セッション詳細の GMメモと同じ |
| 入力欄 | 完了のダイアログと履歴の編集で `SessionRecapFields` を共有する | 同じ2つの欄 |

## 前提条件

- 分岐点は `git merge-base origin/develop HEAD`。出す前に develop を取り込み、マイグレーションの番号が最後になっていることを確かめる
- 完了メモを前提にした契約とテスト（`session-detail-operation-stories.json`・`session-detail-actions.json`・`.storybook/tests/session-detail-operations.spec.ts` ほか）は、結果と振り返りに書き換える。欄の部品が変わるので surface の ID も付け替える
- 列と RPC が無いと、新しいコードで主催者と参加者の履歴の詳細が開けない。本番では、DB に適用してからコードを出す（リリース Issue のマイグレーションの節）。適用だけを先にしても、今の本番のコードは動く

## Batch 1: DB

### Step 1-1. 列・制約・権限・RPC

- [ ] マイグレーション、`src/db/types.ts`、catalog の期待値、pgTAP
- 満たす criteria: `sessions.recap.access.read-db`・`sessions.recap.rule.completed-only` の DB 側

### Review Checkpoint

区切りでまとめる（区切り: Batch 3）

## Batch 2: 保存と読み出し

### Step 2-1. 完了と同時の保存

- [ ] `sessionRecapSchema`、`completeSession`・`completeSessionAction`、完了のダイアログ、`SessionRecapFields`
- 満たす criteria: `sessions.detail.complete.confirmed`・`sessions.recap.input.*`

### Step 2-2. あとからの保存と読み出し

- [ ] `updateSessionRecapAction`（履歴の詳細を再検証する）、`getSessionRecap`・`updateSessionRecap`、viewModel
- 満たす criteria: `sessions.recap.access.write-manager-only`・`write-requires-login`・`read-db`・`rule.completed-only`

### Review Checkpoint

区切りでまとめる（区切り: Batch 3）

## Batch 3: 履歴の詳細

### Step 3-1. 振り返りの節と目次

- [ ] `SessionRecapSection`（ログインが切れたときの下書きを含む）、目次、Story、画面のテスト
- 満たす criteria: `sessions.recap.access.viewers`・`access.edit-hidden`・`view.*`・`edit.save`・`edit.cancel`・`error.*`・`sessions.history.detail.toc-sections`

### Step 3-2. 通しの確認と台帳

- [ ] isolated の spec、契約・case・共通要件・移行の記録
- 満たす criteria: `sessions.recap.complete.saved`・`edit.persists`

### Review Checkpoint

区切り。手元の検査と `/review-diff` のあと push して PR を出す

## ファイル一覧

| ファイル | 種別 |
|---------|------|
| `supabase/migrations/*_add_session_recap.sql`、`supabase/tests/session_recap.test.sql` | 新規 |
| `src/app/(main)/sessions/history/[id]/{schema,actions,adapter,messages}.ts`、`__mocks__/actions.ts` | 新規 |
| `src/app/(main)/sessions/history/[id]/_components/{SessionRecapSection,SessionRecapFields}.tsx` と Story・テスト | 新規 |
| `src/app/(main)/sessions/[id]/{actions,adapter,schema,sessionFormDrafts}.ts`、`_components/CompleteSessionDialog.tsx` | 変更 |
| `src/app/(main)/sessions/history/[id]/{viewModel,interface,sections}.ts`、`_components/EndedSessionDetailContent.tsx` | 変更 |
| `src/app/(main)/sessions/interface.ts`、`.storybook/preview.ts`、`.storybook/tests/session-detail-operations.spec.ts`、`e2e/isolated/session-history-detail.spec.ts` | 変更 |
| `src/db/types.ts`、`scripts/e2e/environmentCatalogExpected.ts`、`e2e/ledger/**` | 変更 |

## 検証方法

- 単体・部品のテスト、pgTAP と統合テスト（専用のローカル Supabase）、Storybook でモックと照合
- isolated の spec は PR の CI で流す
