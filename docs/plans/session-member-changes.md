# メンバーの入れ替えと募集の再開

## Context

作ったあとのセッションでは、主催者が確定した参加者を外せず、欠員を補充する手段も無い（[Issue #385](https://github.com/kotyabuchi-labs/scenario-manager/issues/385)）。主催者が参加者を外す・直接加える・募集を再開できるようにする。

- 要件定義書: [participation](../../.claude/requirements/requirements-sessions-participation.md)・[detail](../../.claude/requirements/requirements-sessions-detail.md)・[notifications](../../.claude/requirements/requirements-notifications.md)
- 画面モック（2026-12-25 承認）: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 の DialogsSessionMembers・SessionsDetail
- 続く計画: [日程の再調整](session-reschedule.md)・[フォローと公開範囲](session-visibility.md)。3つの計画で PR を5本に分け、この順に出す（どれもセッション詳細と通知を触るため、同時に進めると衝突する）

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| 外す・加える処理 | それぞれ1つの SECURITY DEFINER の RPC（`remove_session_participant`・`add_session_participant`）。呼び出し元の役割・フェーズ・対象の状態を、行を押さえてから確かめる | 参加・席・GM・通知を1つのトランザクションにそろえる。直接呼ばれても同じ規則で拒否できる。`reject_pending_applications` と同じ形 |
| 利用者による直接の書き込み | `guard_session_participant_update()` で、主催者がほかの人の行に対して許す状態の変更を「申請中 → 確定」だけの許可リストにし、枠の変更も拒否する。直接の削除も、主催者には申請中の行だけを許す（今は確定した行も消せる）。本人の辞退・申請の取り下げと、承認・拒否は今のまま | 作成者を外す・上限を超える・知らせずに外す抜け道を残さない。禁止の列挙だと「辞退済み → 申請中 → 確定」の2段階で通る |
| 抜けた人の申請し直し | 読めないセッションへは戻れないことを、API を直接呼ぶ統合テストで確かめる。通ってしまう場合だけ、同じ守りの関数に「今も読めるときだけ」を足す | 更新にも読み出しの規則が当たるはずだが、DB で動かして確かめていない |
| 辞退の通知との区別 | `notify_participation()` の辞退の通知に、今の「ほかのトリガーの中の更新ではない」に加えて「操作したのが本人」の条件を足す。外した通知はメッセージを持つので RPC が作る | 本人の条件だけだと、今の GM が別の人の GM 申請を承認したとき、本人の辞退と取り違える。この場合に辞退の通知が0件であることもテストする |
| 行を押さえる順・自分自身 | 承認・一括拒否と同じく、参加の行 → セッションの行の順に押さえる。外す RPC は自分自身を拒否する。加える RPC は前の辞退の理由を消す | 互いに待ち合うのを防ぐ。自分が抜けるのは辞退で行う |
| 前に抜けた人を加えたとき | 辞退済みから確定に戻るときも、参加者に追加された通知を作る | 初めて加えたときと同じ知らせが要る |
| メッセージの列 | `notifications.rejection_reason` を `organizer_message` に改名し、一括拒否・外す・再調整で共用する。CHECK は種類の一覧で許す | 同じ意味の列を増やさない。改名前の列はまだ本番に出ていない（次のリリースの予定）。この PR より先に develop が本番に出たら、改名をやめ、列の追加と古い列の削除を2回のリリースに分ける（マージの前に確かめる） |
| 募集の再開 | 既存の `updateSessionPhaseAction` の遷移に「準備中 → 募集中」を足す。残りの席は変えない | 楽観ロックと権限の確認が既にある |
| 利用者の検索 | 検索の Action とフック（`useMemberSearch`）を `sessions/memberSearch/` へ、失敗の表示を `sessions/_components/SearchFailure/` へ移し、作成と詳細で共有する | どちらもセッションの画面なので `blocks/` には出さない。候補の見せ方は画面ごとに違うので、部品は分ける |
| 入力の保存 | 外す・加えるダイアログは `useFormDraft` につなぐ | ログイン切れの約束（requirements-common-login-expired.md） |

## 前提条件

- 台帳と fixture: 足す入口は `actions.ts` の外す・加える Action、RPC 2つ、カードのメニュー、ダイアログ2つ。DB の約束は通知の fixture（作成者・GM・参加者・申請者・部外者がそろう）、画面をまたぐ約束は session-application の fixture を使う。契約は各 Step で書く
- 触る部品の契約待ち: `SessionActions` 3件、`SessionParticipantCard`・`CharacterSheetEdit`・`RequestCharacterSheetsButton` 各1件、作成画面の `ParticipantsSection` 4件。行を触ったものはその Step で契約を書く
- リモートの DB への適用: この計画では適用せず、リリースのとき（`/release`）に適用する。アプリより先に適用する。今の本番のコードは主催者による参加の直接更新を承認・拒否にだけ使うので、守りを足しても動く
- ゲートの区切り: Batch 1〜4 を Batch 4、Batch 5・6 を Batch 6 でまとめる
- PR 333（会場のリンクの制限、ユーザーの PR）がセッション詳細を触っている。先に入ったら取り込んで合わせる

---

## Batch 1: DB と通知

### Step 1-1. 通知の種類と列

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `supabase/migrations/`（種類の追加と、使う側を別のファイルに分ける。番号は develop の最新より後）・`src/db/types.ts`・`src/db/enum.ts`・`scripts/e2e/environmentCatalogExpected.ts`・`src/app/(main)/notifications/{adapter,buildNotificationView}.ts`・`__mocks__/notificationMocks.ts`・`src/components/blocks/NotificationRow/NotificationTypeIcon.tsx`
- 変更内容: `PARTICIPANT_REMOVED` の追加、列の改名、CHECK と `left_session_name()` の対象の拡張

### Step 1-2. 外す RPC と直接の書き込みの守り

- [x] 完了

- 満たす criteria: `sessions.participation.rule.remove-leaves`, `sessions.participation.rule.remove-keeper-vacates`, `sessions.participation.rule.remove-ended-rejected`, `sessions.participation.rule.remove-allows-reapply`, `sessions.participation.access.remove-manager-only`, `sessions.participation.access.remove-creator-denied`, `sessions.participation.input.remove-reason-max`, `notifications.create.participant-removed`
- 対象ファイル: 同じマイグレーション・`sessions/participantAdapter.ts`・`sessions/[id]/{actions,schema}.ts`・`sessions/[id]/__tests__/removeParticipant.integration.test.ts`（新規）・`scripts/e2e/{notificationIntegrationPolicy.ts,db-test-files.json}`・`e2e/ledger/contracts/`

### Review Checkpoint: Batch 1

- [x] この Batch の criteria の受け入れテストがすべて通る（`pnpm e2e:environment:check`・`pnpm test:integration:local`）
- [x] 軽い検査（`plan-mode.md`）。区切りでまとめる（区切り: Batch 4）
- [x] `/review-diff` → 指摘修正 → コミット

## Batch 2: 参加者を加える DB の処理

### Step 2-1. 加える RPC

- [x] 完了

- 満たす criteria: `sessions.participation.rule.add-confirmed`, `sessions.participation.rule.add-withdrawn`, `sessions.participation.rule.add-existing-rejected`, `sessions.participation.rule.add-seat-limit`, `sessions.participation.rule.add-keeper`, `sessions.participation.rule.add-keeper-taken`, `sessions.participation.rule.add-ended-rejected`, `sessions.participation.access.add-manager-only`
- 対象ファイル: `supabase/migrations/`・`src/db/types.ts`・`scripts/e2e/environmentCatalogExpected.ts`・`sessions/participantAdapter.ts`・`sessions/[id]/{actions,schema}.ts`・`sessions/[id]/__tests__/addParticipant.integration.test.ts`（新規）・`scripts/e2e/{notificationIntegrationPolicy.ts,db-test-files.json}`・`e2e/ledger/contracts/`
- 注意: GM を加えるときは `game_sessions.keeper_id` と参加の行を同じ RPC で書く。席が無いときの文は `adjust_session_remaining_seats` の P0001 をそのまま使う

### Review Checkpoint: Batch 2

- [x] Batch 1 と同じ（区切り: Batch 4）

## Batch 3: 参加者を外す画面と通知

### Step 3-1. 参加者を外す

- [x] 完了

- 満たす criteria: `sessions.participation.access.member-controls-manager-only`, `sessions.participation.remove.entry`, `sessions.participation.remove.confirm`, `sessions.participation.remove.done`, `sessions.participation.remove.persists`, `sessions.participation.remove.keeper-warning`, `sessions.participation.error.remove`, `sessions.participation.a11y.member-menu-names`
- 対象ファイル: `sessions/[id]/_components/ParticipantsSection/{SessionParticipantCard,ParticipantMenu,RemoveParticipantDialog}.tsx` と Story・テスト・`src/components/blocks/ParticipantCard/`（メニューを置く場所）・`__mocks__/actions.ts`

### Step 3-2. 外された人への通知の表示

- [x] 完了

- 満たす criteria: `notifications.display.participant-removed`, `notifications.link.participant-removed`
- 対象ファイル: `notifications/buildNotificationView.ts`・`NotificationRow` の Story

### Review Checkpoint: Batch 3

- [x] この Batch の criteria の受け入れテスト・軽い検査。区切りでまとめる（区切り: Batch 4）
- [x] `/review-diff` → 指摘修正 → コミット

## Batch 4: 募集を再開する

### Step 4-1. 募集の再開

- [x] 完了

- 満たす criteria: `sessions.detail.phase.reopen-entry`, `sessions.detail.phase.reopen-recruiting`, `sessions.detail.phase.reopen-full-note`, `sessions.detail.phase.reopen-persists`, `sessions.detail.rule.phase-transitions-reopen`, `sessions.detail.rule.reopen-keeps`, `sessions.detail.error.reopen-dialog`
- 対象ファイル: `sessions/[id]/actions.ts`・`sessionPhase.ts`・`_components/{sessionActionsModel.ts,SessionActions.tsx}`
- 台帳: `sessions.detail.rule.phase-transitions` を retired にし、結んでいた2件の case と `sessionPhaseFlow.integration.test.ts` を `phase-transitions-reopen` に付け替え、`migrations.json` に記録する。requirements-v1.md のフェーズの説明も直す

### Review Checkpoint: Batch 4（区切り）

- [x] この Batch の criteria の受け入れテスト・`pnpm check`・軽い検査
- [ ] `pnpm quality:changed --base <Batch 1 の開始時の HEAD> --no-shadow`（クラウドの環境では起動できない。型・unit・統合・isolated・Storybook・台帳の検査を別々に流して代え、残りは CI で確かめる）
- [x] `/review-diff` → 指摘修正 → コミット

## Batch 5: 利用者の検索を共有する

### Step 5-1. 利用者の検索を共有する

- [x] 完了

- 満たす criteria: なし（準備）。作成画面の振る舞いは変えず、既存のテストが通ることを確かめる
- 対象ファイル: `sessions/memberSearch/`（Action・待ち合わせと失敗の状態を持つフック・文言）・`sessions/_components/SearchFailure/`（移動）・`sessions/new/_components/ParticipantsSection/`・`.storybook/preview.ts`
- 共有するのは検索の処理だけにする。モックでは、作成画面は選ぶたびに一覧へ足す候補の浮き出し、追加のダイアログは選んだまま残る候補の一覧で、見た目と操作が違うため、入力欄の部品は分ける

### Review Checkpoint: Batch 5

- [x] 作成画面の既存のテスト・軽い検査。区切りでまとめる（区切り: Batch 6）
- [x] コミット（`/review-diff` は、この検索を使う Batch 6 とまとめて行う）

## Batch 6: 参加者を直接加える

### Step 6-1. 参加者を追加するダイアログ

- [ ] 完了

- 満たす criteria: `sessions.participation.add.entry`, `sessions.participation.add.search`, `sessions.participation.add.search-status`, `sessions.participation.add.role`, `sessions.participation.add.done`, `sessions.participation.add.persists`, `sessions.participation.add.seat-full`, `sessions.participation.error.add`, `sessions.participation.error.add-search`
- 対象ファイル: `sessions/[id]/_components/ParticipantsSection/{ParticipantsSection,AddParticipantDialog}.tsx` と Story・テスト・`e2e/isolated/session-detail.spec.ts`・`e2e/pages/`・`scripts/e2e/sessionDetailIsolatedPolicy.ts`

### Step 6-2. 作成画面の文言

- [ ] 完了

- 満たす criteria: なし（モックに合わせる言い換え）
- 変更内容: 「メンバーを招待」を「参加者を追加」に変え、参加種別の自明な説明（「GMとして回す」など）を消す。招待はのちに別の機能の名前になる

### Review Checkpoint: Batch 6（区切り）

- [ ] この Batch の criteria の受け入れテスト・`pnpm check`・軽い検査
- [ ] `pnpm quality:changed --base <Batch 5 の開始時の HEAD> --no-shadow`
- [ ] 計画全体の差分で重複を見て、`/review-diff` → 指摘修正
- [ ] この計画書を消してコミット → PR（構成図の要否を判断）

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---------|------|
| `supabase/migrations/<番号>_add_participant_removed_notification.sql`・`<番号>_change_session_members.sql` | 種類の追加、RPC・守り・列 |
| `sessions/[id]/_components/ParticipantsSection/{ParticipantMenu,RemoveParticipantDialog,AddParticipantDialog}.tsx` | 操作 |
| `sessions/[id]/__tests__/{removeParticipant,addParticipant}.integration.test.ts` | DB の約束 |

### 変更ファイル

各 Step の対象ファイルのとおり。加えて requirements-common-login-expired.md の3章の表に、外す・加えるダイアログの行を、`e2e/ledger/common-criteria/{sessions-detail,notifications}.json` に新しい入口の判定を足す。

## 検証方法

### 自動テスト

- 上の区切りのゲート。全件は develop の6時間ごとの全件に任せる

### 手動テスト

- [ ] Storybook の `Pages/Sessions/詳細` を PC とスマホの幅で開き、モックと照合する
