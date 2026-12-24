# GM の承認・交代・辞退

## Context

GM の枠の参加申請を承認しても、申請者がセッションの GM（`keeper_id`）にならない（#139）。GM の側から辞退する入口も画面に無い（#201）。GM を募集する卓を成り立たせ、交代できるようにする。GM が辞退したら `keeper_id` を空にする処理は、`20261224130000_invited_keeper_manages_session.sql` で入っている。

画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| GM にする場所 | `session_participants` が申請中から確定に変わったときの DB のトリガー | 承認と GM の書き換えが、どちらも起きるかどちらも起きないかになる。利用者の更新では `keeper_id` を変えられない（`guard_game_session_managers`） |
| 書き換えの順番 | セッションの行を押さえ、新しい GM を書いてから、前の GM の参加を辞退済みにする | 先に辞退済みにすると、GM を空にするトリガーが動く。同時に2件を承認しても、後の1件が前の1件を置き換える |
| 前の GM への通知 | 種類 `KEEPER_REPLACED` を足し、交代のトリガーで作る。置き換えによる辞退済みへの変化では、主催者あての「辞退しました」を作らない | 本人が辞退したのではない。GM が自分で承認した交代は、自分の操作なので作らない（`notifications.decision.no-self-notice`） |
| 種類の追加 | enum に値を足すマイグレーションと、それを使うマイグレーションを分ける | 足した値は、同じトランザクションの中では使えない |
| 外れたセッションの名前 | 通知の受け手にだけセッションの名前を返す計算列 `left_session_name` を足す（通知の取得と1回で済む） | フォロワーのみの卓から外れた前の GM は、セッションの行を読めない。閲覧の権限を広げると、詳細まで開けてしまう。名前は表示する時点のものを使う（`text-built-on-display`） |
| 移る先 | 全体公開なら詳細。フォロワーのみなら移る先を持たない行にする | `notifications.link.left-session-*` |
| 交代の確認 | 参加申請の管理画面の「承認する」から、共通の `Modal` で開く。今の GM が確定しているときだけ挟む | 既にある確認のダイアログと同じ部品と並び。最初のフォーカスは「キャンセル」 |
| GM の辞退の入口 | 主催者の操作のメニューの「セッションを取り消す」の上に「辞退する」を足す。確定した GM の参加があるときだけ出す | 作成者で参加していない人には出さない。普段使わない操作なのでメニューに置く |
| 残す記録 | 前の GM のスケジュールは消さない | `sessions.schedule.withdrawn-kept` |

## 前提条件

- 要件定義書: `requirements-sessions-participation.md`、`requirements-notifications.md`
- 事前実装: #184（承認・拒否・辞退の直し）と #143 が先に入っていること
- 台帳と fixture: 承認の統合テストは `scenario-search`、通知は `notification`（6人）を使う。新しい入口は、外れたセッションの名前を読む経路だけ
- リモートの DB への適用: 途中では適用せず、最後に1回、確認を取ってから適用する
- ゲートの区切り: Batch 3

## Batch 1: 承認で GM になる・置き換わる

### Step 1-1. 通知の種類を足す

- [ ] 完了
- 満たす criteria: なし（準備）
- 対象ファイル: `supabase/migrations/20261224220000_add_keeper_replaced_notification.sql`、`src/db/types.ts`、`src/db/enum.ts`、`buildNotificationView.ts`、`NotificationRow.tsx`、`environmentCatalogExpected.ts`

### Step 1-2. 承認のトリガー

- [ ] 完了
- 満たす criteria: `sessions.participation.rule.keeper-approval`、`rule.keeper-approval-replaces`、`rule.keeper-replaced-leaves`、`rule.keeper-replaced-creator-stays`、`access.replaced-keeper-approve-denied`、`access.replaced-keeper-reject-denied`、`notifications.create.keeper-replaced`
- 対象ファイル: `supabase/migrations/20261224230000_replace_session_keeper_on_approval.sql`、`environmentCatalogExpected.ts`、統合テスト、台帳

### Review Checkpoint: Batch 1

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] 軽い検査が通過。区切りでまとめる（区切り: Batch 3）
- [ ] `/review-diff` 実行・指摘修正・コミット

## Batch 2: 交代の通知の表示

### Step 2-1. 外れたセッションの名前と移る先

- [ ] 完了
- 満たす criteria: `notifications.display.keeper-replaced`、`notifications.link.left-session-public`、`notifications.link.left-session-followers-only`
- 対象ファイル: 通知の `adapter.ts`・`interface.ts`・`buildNotificationView.ts`・`notificationHref.ts`、`NotificationRow`、計算列のマイグレーション

### Review Checkpoint: Batch 2

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] 軽い検査が通過。区切りでまとめる（区切り: Batch 3）
- [ ] `/review-diff` 実行・指摘修正・コミット

## Batch 3: 画面の確認と GM の辞退

### Step 3-1. 交代の確認

- [ ] 完了
- 満たす criteria: `sessions.participation.review.keeper-replace-warning`、`review.keeper-replace-cancel`、`a11y.keeper-replace-focus`
- 対象ファイル: `applications/adapter.ts`・`interface.ts`・`ApplicationApprovalContent.tsx`・交代の確認の部品と Story

### Step 3-2. GM の辞退

- [ ] 完了
- 満たす criteria: `sessions.participation.withdraw.keeper-warning`、`a11y.keeper-warning-described`
- 対象ファイル: `sessionActionsModel.ts`、`WithdrawDialog.tsx`、`viewModel.ts` と Story

### Review Checkpoint: Batch 3

- [ ] 画面モックに確認と辞退のダイアログがあるかを確かめ、無ければ足す
- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `/review-diff` 実行（必須）・指摘修正・コミット
- [ ] 計画書を消す

## ファイル一覧

各 Step の対象ファイルのとおり。

## 検証方法

- 統合テスト: GM なし・GM あり・作成者が GM・前の GM が自分で承認の4通りで、GM・参加・通知・席の数を確かめる
- 画面: 参加申請の管理画面・詳細・通知の一覧の部品のテストと、Storybook での PC・スマホの確認
