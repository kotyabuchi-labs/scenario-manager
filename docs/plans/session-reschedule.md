# 日程の再調整と延期

## Context

日程を確定したあとは、予定が合わなくなっても調整に戻せず（[Issue #22](https://github.com/kotyabuchi-labs/scenario-manager/issues/22)）、開始時刻を過ぎて自動で進行中になった当日の延期もできない（[Issue #387](https://github.com/kotyabuchi-labs/scenario-manager/issues/387)）。主催者が確定した日程を取り消し、調整をやり直せるようにする。

- 要件定義書: [schedule](../../.claude/requirements/requirements-sessions-schedule.md)・[detail](../../.claude/requirements/requirements-sessions-detail.md)・[notifications](../../.claude/requirements/requirements-notifications.md)
- 画面モック（2026-12-25 承認）: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 の DialogsSessionReschedule・ScheduleResubmit

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| 再調整の処理 | SECURITY DEFINER の RPC `reschedule_session(セッション, 残す日程の ID, メッセージ)` 1つ | 日程の取り消し・フェーズ・通知をまとめて成功か失敗かにする |
| 状態の戻し方 | `schedule_phase = 'ADJUSTING'`、`schedule_date`・`schedule_confirmed_at` は空。進行中なら準備中へ | 一覧の「予定あり」・自動の進行・確定日時がすべて `schedule_date` か `schedule_phase` を見ているので、流れた日程で動かない |
| 残した日程 | 確定した日程の行（`game_schedule_time_blocks`）だけを残す。`schedule_date` には写さない | 過ぎた日が「次の日程」として一覧に出るのを防ぐ。履歴とカレンダーは日程の行から出す |
| 調整中の日程の表示 | 「調整中のセッションでは、日程の行を開催日に使わない」という規則を `src/lib/sessionSchedule.ts` の1か所に置き、開催日を出す画面のすべてがそれを使う。カレンダーは、残した過ぎた日に出す | 詳細のほか、ホーム・一覧・参加申請・募集・通知の2行目も、日程の行があれば開催日として出すため |
| 再調整中の印 | セッションに `rescheduled_at` を持たせ、再調整の RPC で記録し、確定の RPC で空に戻す | `ADJUSTING` だけでは初めての調整と区別できない |
| 開いたままの確定画面 | 残す日程の `updated_at` を更新する | 競合の確認が最終の更新時刻の一致なので、更新しないと古い画面からの確定が通る |
| おすすめ候補 | 過ぎた時間帯を候補の入力から除く | 前の提出を残すと、選べない過去の候補が並ぶ |
| Discord の催促 | 再調整中は、これからの時間帯を1つも出していない人を未提出と数える。変更が無い人の出し直しは求めない | 前の提出が残るので、そのままだと過去の提出だけで「全員揃いました」が GM に届く |
| 残した日程と履歴の並び | 日程を残して再調整したまま中止したセッションは、履歴で日程なしの位置に並ぶ。受け入れる | まれで、日付の表示は正しい |
| 残した日程を含めて確定し直したとき | 開始時刻を過ぎた日程を含むので、次の定期処理（10分ごと）で進行中になる。このまま受け入れる | 何日かに分けて遊ぶセッションの途中なので、進行中が正しい |
| 残せる日程 | RPC の中で、そのセッションのもので開始時刻を過ぎた日程だけを受け付ける。ほかの ID が混ざれば全体を失敗にする | 画面の選択だけに頼らない |
| 提出済みのスケジュール | 触らない。提出画面は、残っている提出をいつもどおり編集で開く | 2026-12-25 のユーザーの決定 |
| 通知 | 主催者を除く確定した参加者に、再調整の種類を1件ずつ RPC が作る。メッセージは `organizer_message`（前の計画で改名した列）に持つ | メッセージを通知の側に持つため、トリガーからは作れない |

## 前提条件

- 事前実装: メンバーの入れ替え（session-member-changes、0038a83d）が develop に入っていること（通知の列を使う）
- 台帳と fixture: 足す入口は再調整の Action・RPC・ダイアログ。DB の約束は通知の fixture（日程を確定した準備中の卓の variant がある）、画面をまたぐ約束は schedule の fixture を使う。過ぎた日程は fixture に過去の日程の variant を足す
- Discord の Bot: 提出の数え方を変えるので、リリースのときに Bot のデプロイも要る
- リモートの DB への適用: この計画では適用せず、リリースのときにアプリより先に適用する。種類・列・関数を足すだけで、確定の RPC も引数は変えないので、今の本番のコードは動く
- ゲートの区切り: Batch 1〜3 を Batch 3 でまとめる

---

## Batch 1: DB と通知

### Step 1-1. 再調整の RPC

- [ ] 完了

- 満たす criteria: `sessions.schedule.rule.reschedule-clears-dates`, `sessions.schedule.rule.reschedule-phase`, `sessions.schedule.rule.reschedule-rejected`, `sessions.schedule.rule.reschedule-no-auto-start`, `sessions.schedule.rule.reschedule-atomic`, `sessions.schedule.access.reschedule-manager-only`, `sessions.schedule.validation.reschedule-reason-max`, `notifications.create.schedule-requested-on-reschedule`
- 対象ファイル: `supabase/migrations/`（種類の追加と使用を別のファイルに分ける。`rescheduled_at` の列と、確定の RPC の作り直しを含む）・`src/db/{types,enum}.ts`・`scripts/e2e/environmentCatalogExpected.ts`・`sessions/[id]/{adapter,actions,schema}.ts`・`sessions/[id]/__tests__/reschedule.integration.test.ts`（新規）・`scripts/e2e/{notificationIntegrationPolicy.ts,db-test-files.json}`・`e2e/ledger/contracts/`

### Step 1-2. 通知の表示

- [ ] 完了

- 満たす criteria: `notifications.display.schedule-requested-on-reschedule`
- 対象ファイル: `notifications/{adapter,buildNotificationView,notificationHref}.ts`・`NotificationRow/NotificationTypeIcon.tsx`・Story

### Step 1-3. 提出の数え方

- [ ] 完了

- 満たす criteria: `sessions.schedule.reschedule.reminder-missing`, `sessions.schedule.reschedule.reminder-ready`
- 対象ファイル: `src/workers/discord-bot/notifications/{repository,plan,types}.ts` とテスト

### Review Checkpoint: Batch 1

- [ ] この Batch の criteria の受け入れテスト・軽い検査。区切りでまとめる（区切り: Batch 3）
- [ ] `/review-diff` → 指摘修正 → コミット

## Batch 2: 調整中の日程の表示

### Step 2-1. 残した日程を開催日に出さない

- [ ] 完了

- 満たす criteria: なし（準備。残した日程がある調整中の表示を、部品のテストで確かめる）
- 対象ファイル: `src/lib/{sessionSchedule,recruitmentCard}.ts`・`home/adapter.ts`・`sessions/_components/{SessionList/SessionList,SessionCompactList/SessionCompactRow}.tsx`・`sessions/[id]/applications/{adapter.ts,interface.ts,_components/SessionSummaryCard.tsx}`・`recruitments/[id]/_components/RecruitmentDetailContent/RecruitmentSummary.tsx`・`notifications/buildNotificationView.ts`・`sessions/[id]/_components/{SessionDetailContent,SessionActions}.tsx`

### Review Checkpoint: Batch 2

- [ ] 関係するテスト・軽い検査。区切りでまとめる（区切り: Batch 3）
- [ ] `/review-diff` → 指摘修正 → コミット

## Batch 3: 再調整の画面

### Step 3-1. 「日程の再調整」のダイアログ

- [ ] 完了

- 満たす criteria: `sessions.schedule.reschedule.entry`, `sessions.schedule.reschedule.confirm`, `sessions.schedule.reschedule.played-choice`, `sessions.schedule.error.reschedule-failed`, `sessions.schedule.reschedule.start`
- 対象ファイル: `sessions/[id]/_components/{sessionActionsModel.ts,SessionActions.tsx,RescheduleDialog.tsx}` と Story・テスト・`viewModel.ts`・`__mocks__/actions.ts`

### Step 3-2. 再調整中の提出と確定

- [ ] 完了

- 満たす criteria: `sessions.schedule.reschedule.keep-submissions`, `sessions.schedule.reschedule.candidates`, `sessions.schedule.reschedule.played-preselected`, `sessions.schedule.reschedule.review-guide`, `sessions.schedule.reschedule.future-hint`
- 対象ファイル: `sessions/[id]/schedule/availability/{page.tsx,adapter.ts,_components/SubmitAvailabilityPageContent.tsx,_components/SubmitSidebarContent/}`・`schedule/confirm/`（`adapter.ts` の候補の入力を含む）・`e2e/isolated/schedule-*.spec.ts`・`scripts/e2e/{scheduleCheckExpectations,scheduleCheckEvidence}.ts`・`scripts/e2e/fixtures/scheduleCheck.ts`

### Review Checkpoint: Batch 3（区切り）

- [ ] この Batch の criteria の受け入れテスト・`pnpm check`・軽い検査
- [ ] `pnpm quality:changed --base <Batch 1 の開始時の HEAD> --no-shadow`
- [ ] 計画全体の差分で重複を見て、`/review-diff` → 指摘修正
- [ ] この計画書を消してコミット → PR

## ファイル一覧

各 Step の対象ファイルのとおり。加えて requirements-common-login-expired.md の3章の表に、再調整のダイアログの行を、`e2e/ledger/common-criteria/{sessions-detail,sessions-schedule,notifications}.json` に新しい入口の判定を足す。

## 検証方法

### 自動テスト

- 上の区切りのゲート。全件は develop の6時間ごとの全件に任せる

### 手動テスト

- [ ] Storybook の `Pages/Sessions/詳細` とスケジュールの提出・確定の画面を、PC とスマホの幅で開き、モックと照合する
