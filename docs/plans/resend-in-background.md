# 応答が途切れたときに、裏で送り直して確かめる

## Context

更新を送ったあとに通信が途切れると、画面は「結果を確認できませんでした。ページを再読み込みして確かめてください」と出し、利用者に一覧や画面で確かめてもらっていた。2027-01-01 のユーザーの決定で、アプリが裏で確かめて成否を決める形に替える。共通の約束は `requirements-common.md` の `common.decision.error-answer-lost` と `common.decision.error-id-taken`。

画面モック: https://claude.ai/artifact/ce50a52b-7edc-44cc-ad93-eca2a8433f5d の「結果が分からないときの知らせ方」（2027-01-01 に承認）

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| 確かめ方 | 別の読み取りを足さず、同じ操作を裏で送り直す（`src/lib/confirmSave.ts`）。受け取る側は、済んでいれば成功を返す | 1件を取得して比べる処理を操作の数だけ作らずに済み、届いていなかったときはそのまま保存できる |
| 待ち時間 | 1秒後と3秒後に送り直し、途切れてから10秒で打ち切る（`src/lib/resendTiming.ts`） | モックの仕様（最長10秒） |
| 新しい行の ID | 画面で決めて送る。サーバーで作っている4つ（シナリオ・セッション・フィードバック・コメント）も画面へ移し、Server Action で ULID の形を確かめる | 送り直しを同じ行への操作にするため |
| ID の重なり | DB が断った制約の名前と、行の持ち主で判定する。自分の同じ行なら成功、ほかの行なら ID を振り直して1回だけ送り直す（`src/lib/sendNewRow.ts`） | 推測で「登録済み」と扱うと、保存していないのに成功と出るため |
| 済んでいる状態 | 削除・参加の承認や拒否・日程の確定などは、送り直しのときだけ、済んでいれば成功にする | 1回目では、ほかの人が先に済ませたことを知らせる今の約束を保つため |
| 切り替え | 投票とプレイ済みは、反転ではなく目的の状態を送る | 送り直しで元に戻ってしまうのを防ぐため |
| 楽観ロック | 基本情報・完了・フェーズの変更は、送り直しで版が食い違っても、いまの内容が送った内容と同じなら成功にする | 1回目が済んでいると版が進んでいるため |

## 前提条件

- 要件定義書: 各機能の要件定義書に、話題ごとの `error.answer-lost` を足し、古い約束を retired にする
- 台帳と fixture: 新しい入口は無い
- リモートの DB への適用: なし
- CI の区切り: Batch 1 を1本目の PR、Batch 2〜5 を2本目の PR にまとめる（台帳の承認の依頼を1回で済ませるため）。テンプレートは先方の PR のあとなので、遅れるなら別の PR に分ける

---

## Batch 1: 共通のしくみとレビュー・動画

### Step 1-1. 共通のしくみ、レビューと動画の保存・削除

- [x] 完了

- 満たす criteria: `scenarios.review.error.answer-lost`, `scenarios.review.error.save-no-answer`, `scenarios.review.error.delete-no-answer`, `scenarios.review.error.resend-single`, `scenarios.video.error.answer-lost`, `scenarios.video.error.register-no-answer`, `scenarios.video.error.delete-no-answer`, `scenarios.video.error.resend-single`
- 対象ファイル: `src/lib/confirmSave.ts`, `src/lib/sendNewRow.ts`, `src/app/(main)/scenarios/[id]/`, `src/components/blocks/ReviewEditor/`

### Review Checkpoint: Batch 1

- [x] 手元の検査・`/review-diff`・コミット・PR

## Batch 2: シナリオの登録・編集、お気に入り・プレイ済み、フォロー

### Step 2-1. ID を画面で決め、送り直しを入れる

- [x] 完了

- 満たす criteria: `scenarios.new.rule.resend-single`, `scenarios.new.error.answer-lost`, `scenarios.new.error.no-answer`, `scenarios.edit.error.answer-lost`, `scenarios.edit.error.no-answer`, `scenarios.detail.error.preference-answer-lost`, `scenarios.detail.error.preference-no-answer`, `users.follow.error.answer-lost`, `users.follow.error.toggle-no-answer`, `users.follow.error.remove-no-answer`
- 対象ファイル: `src/app/(main)/scenarios/new/`, `src/app/(main)/scenarios/adapter.ts`, `src/hooks/usePreferenceToggle.ts`, `FollowPeopleDialog`

### Review Checkpoint: Batch 2

- [x] 手元の検査・`/review-diff`・コミット（区切りでまとめる。区切り: Batch 5）

## Batch 3: セッションの作成・基本情報・募集・日程

### Step 3-1. 作成、基本情報の編集、募集の再開・再調整、日程の提出と確定

- [x] 完了

- 満たす criteria: 同上
- 対象ファイル: `src/app/(main)/sessions/new/`, `src/app/(main)/sessions/[id]/_components/`, `src/app/(main)/sessions/[id]/schedule/`

### Review Checkpoint: Batch 3

- [x] 手元の検査・`/review-diff`・コミット（区切りでまとめる。区切り: Batch 5）

## Batch 4: 参加者・参加申請・招待

### Step 4-1. 参加の申請・承認・拒否・追加・外す・招待・PC 番号・キャラクターシート

- [x] 完了

- 満たす criteria: 同上
- 対象ファイル: `src/app/(main)/sessions/[id]/_components/ParticipantsSection/`, `src/app/(main)/sessions/[id]/applications/`, `InviteDialog`, `RecruitmentApplyCard`

### Review Checkpoint: Batch 4

- [x] 手元の検査・`/review-diff`・コミット（区切りでまとめる。区切り: Batch 5）

## Batch 5: 設定・テンプレート・プロフィール・フィードバック

### Step 5-1. 残りの画面と、共通の約束の置き換え

- [ ] 完了

- 満たす criteria: 同上。共通の `common.error.unknown-outcome-ui` を置き換え、`UNKNOWN_SAVE_OUTCOME` を消す
- 対象ファイル: `src/app/(main)/settings/`, `src/app/(main)/profile/`, `src/app/(main)/feedback/`, `src/components/blocks/FeedbackModal/`, `biome-plugins/no-vague-failure-text.grit`

### Review Checkpoint: Batch 5

- [ ] 手元の検査・`/review-diff`・コミット・PR

## ファイル一覧

| ファイル | 種別 | 内容 |
|---------|------|------|
| `src/lib/confirmSave.ts`・`src/lib/sendNewRow.ts`・`src/lib/resendTiming.ts` | 新規 | 送り直しと ID の振り直し |
| 各 Batch の対象ファイル | 変更 | 送り直しの組み込みと、受け取る側の判定 |

## 検証方法

- 自動: `confirmSave` の単体テスト、画面ごとのコンポーネントのテスト（応答が届かない・送り直しで成功・ずっと届かない・ID の重なり）、統合テスト（同じ ID の2回目で行が増えない・他人の行では成功にしない）
- 手動: Storybook の「結果が分からない」の Story をモックと照合する
