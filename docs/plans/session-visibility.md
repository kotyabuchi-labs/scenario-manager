# フォローと公開範囲・招待

## Context

身内だけの募集を作れない（[Issue #386](https://github.com/kotyabuchi-labs/scenario-manager/issues/386)）。「フォロワー限定公開」の設定はあるが、フォローの仕組みが無いので、参加者以外には誰にも見えない。フォローを作り、公開範囲を「全体公開」「フォロワーのみ」「URLを知っている人だけ」の3つにし、URL を知っている人だけの募集へアプリの中で招待を送れるようにする。

- 要件定義書: [sessions](../../.claude/requirements/requirements-sessions.md)・[users-follow](../../.claude/requirements/requirements-users-follow.md)・[notifications](../../.claude/requirements/requirements-notifications.md)
- 画面モック（2026-12-25 承認）: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 の DialogsFollow・SessionVisibility・SessionNew・UserDetail・RecruitMain

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| PR の分け方 | フォローとフォロワーのみ（Batch 1〜4）、公開範囲（Batch 5・6）、招待（Batch 7）の3本 | フォローは単独で動く。招待は公開範囲が前提 |
| フォローの表 | `user_follows(follower_id, followee_id, created_at)`。主キーは2つの ID、自分自身は CHECK で禁止。読めるのは本人たちだけ、足せるのはフォローする本人だけ、消せるのは本人たち | 重複と自分自身を DB で防ぐ。フォロワーを外す操作も同じ削除で済む |
| フォロワーのみの判定 | セッションに、募集の主催として出る人の生成列 `organizer_id`（GM、いなければ作成者）を足す。読み出しの規則は「`organizer_id` が、自分がフォローしている人の集合を返す関数に含まれるか」で判定し、募集の絞り込みは `organizer_id` からフォローの表を結合して絞る | 「誰のフォロワーか」の決め方を1か所にする。集合を返す関数はクエリごとに1回の評価で済む（`current_user_session_ids()` と同じ形）。セッションの行全体を引数に取る関数は、列ごとの読み出しの制限（#144）と両立しないので使わない |
| URL を知っている人だけの守り | 画面が読むセッションの ID を要求のヘッダーで DB に渡し、読み出しの規則が「公開範囲が URL 限定で、ID がヘッダーと同じ行」だけを許す。`createDbClient({ sessionId })` で渡す | ID を知らなければ1件も読めず、条件での一覧にも出ない（`sessions.decision.access-link-only-by-id`）。参加者・リンク・申請の規則は親のセッションが読めるかを見ているので、同じ要求の中でそのまま従う |
| ヘッダー以外の案 | ID を引数に取る読み出しの関数を作る案は採らない | 詳細・参加者・リンク・申請のすべてに専用の関数が要り、今の読み出しと二重になる |
| 詳細を見せるかの判定 | `resolveSessionViewer` の「フォロワーのみなら関係者以外を見つからない扱い」を消し、DB が返した行を見せる | 判定を DB に寄せる。二重に書くと食い違う |
| 公開範囲の値 | enum に `LINK_ONLY` を足す | 既存の列と規則を使う |
| 選ぶ部品 | `SessionVisibilitySwitch` を消し、3択の `SessionVisibilityField` に置き換える | スイッチでは3つを表せない |
| 通知の移り先 | 外れたセッションの通知は、「今読めるか」「URL 限定か」のどちらかなら詳細へ移す。URL 限定かは `left_session_name` と同じ形の関数で、受け取った本人にだけ返す | URL 限定のセッションは一覧の読み出しでは見えないので、通知の結合だけでは分からない |
| 招待 | RPC `invite_to_session(セッション, 利用者の一覧)` が通知だけを作る。同じセッション・同じ人の招待の通知は、部分一意インデックスで1件に限る | 参加の表に触らないので、参加にならない約束が崩れない。通知は180日で消え、そのあとは招待し直せる（`sessions.invite.once`） |
| 招待済みの表示 | 主催者にだけ、そのセッションで招待済みの利用者の ID を返す関数を足す | 通知は受け取った本人しか読めない |
| 招待の通知の表示 | 受け取った人は URL 限定のセッションを一覧の形では読めないので、セッション名は `left_session_name` の対象に招待を足して返し、移り先は通知が持つセッションの ID から募集の詳細を組み立てる | 今の実装は、セッションを読めない通知を一覧に出さない |
| 招待した人の名前 | 通知に既にある `actor_id` に招待した人を入れ、表示名を結合で読む | 「あおいさんから」を出すため |
| 検索エンジン | URL 限定のページは `robots: { index: false }` をメタデータで出す | `sessions.access.link-only-noindex` |

## 前提条件

- 事前実装: メンバーの入れ替え（session-member-changes、0038a83d）（利用者の検索の共有、外された通知）。日程の再調整（session-reschedule、2b5e9b20）のあとに出す
- 台帳と fixture: 足す入口はフォローの Action 3つ・募集の一覧の絞り込み・公開範囲の入力・URL のコピー・招待の Action と RPC。DB の約束は通知の fixture（作成者・GM・部外者・未ログイン）を使い、`user_follows` の行を fixture に足す（`fixtureCleanupRelations.ts` も直す）
- 触る部品の契約待ち: `RecruitmentFilters` 21件・`RecruitmentFilterFields` 12件・`recruitments/layout.tsx` 232件・`users/[id]/page.tsx` 13件・`OtherSection` 3件・`BasicInfoEditForm` 1件。絞り込みは既存の行を触らず、項目を足すだけにする。触った行の契約は、その Step で書く。解析が追えない箇所が増えたら、中身を示して承認を得る
- リモートの DB への適用: この計画では適用せず、リリースのときにアプリより先に適用する。表・値・関数を足し、読み出しの規則を広げるだけで、今の本番のコードは動く（フォローが0件なら見える範囲は変わらない）
- ゲートの区切り: Batch 4・6・7（PR ごと）

---

## Batch 1: フォローの DB と操作

### Step 1-1. 表と規則

- [ ] 完了

- 満たす criteria: `users.follow.access.login-required`, `users.follow.access.own-only`, `users.follow.access.private-relations`, `users.follow.rule.unique`, `users.follow.rule.no-self`
- 対象ファイル: `supabase/migrations/`・`src/db/types.ts`・`scripts/e2e/environmentCatalogExpected.ts`・`e2e/fixtures/{fixtureCleanupRelations,fixtureSchema}.ts`・`scripts/e2e/{fixtureCleanupRelations.test.ts,notificationIntegrationPolicy.ts,db-test-files.json}`・`src/app/(main)/users/[id]/{follow/adapter,follow/actions}.ts`・`__tests__/follow.integration.test.ts`

### Step 1-2. 利用者のページのボタン

- [ ] 完了

- 満たす criteria: `users.follow.access.button-hidden-self`, `users.follow.access.guest-button`, `users.follow.toggle.on`, `users.follow.toggle.off`, `users.follow.toggle.persists`, `users.follow.error.toggle-failed`, `users.follow.a11y.toggle-state`
- 対象ファイル: `users/[id]/_components/{UserProfilePanel,FollowButton}.tsx`・`users/[id]/{viewModel,interface}.ts`・`users/[id]/follow/__mocks__/actions.ts`・`.storybook/preview.ts`・Story

### Review Checkpoint: Batch 1

- [ ] criteria の受け入れテスト・軽い検査。区切りでまとめる（区切り: Batch 4）
- [ ] `/review-diff` → 指摘修正 → コミット

## Batch 2: フォロー中・フォロワーの一覧

### Step 2-1. 一覧とフォロワーを外す操作

- [ ] 完了

- 満たす criteria: `users.follow.list.own`, `users.follow.list.others-hidden`, `users.follow.list.empty`, `users.follow.list.remove-follower`, `users.follow.error.remove-failed`
- 対象ファイル: `users/[id]/_components/FollowListDialog/`・Story・`e2e/isolated/user-follow.spec.ts`

### Review Checkpoint: Batch 2

- [ ] criteria の受け入れテスト・軽い検査。区切りでまとめる（区切り: Batch 4）
- [ ] `/review-diff` → 指摘修正 → コミット

## Batch 3: フォロワーのみの募集

### Step 3-1. フォロワーのみの読み出し

- [ ] 完了

- 満たす criteria: `sessions.access.followers-can-view`, `sessions.access.followers-only-unrelated-denied`, `sessions.access.followers-only-unrelated-not-found`, `sessions.access.followers-apply`, `sessions.access.unfollow-denied`, `notifications.link.left-session-follower`
- 対象ファイル: `supabase/migrations/`（生成列・集合の関数・読み出しの規則）・`sessions/[id]/viewModel.ts`・`sessions/__tests__/sessionAccess.integration.test.ts`・`supabase/tests/game_sessions_visibility.test.sql`
- 台帳: `sessions.access.followers-only-others-denied`・`sessions.access.followers-only-not-found`・`sessions.access.followers-only-withdrawn-denied`・`notifications.link.left-session-followers-only` を retired にし、結んでいたテストを新しい約束に書き換えて `migrations.json` に記録する

### Review Checkpoint: Batch 3

- [ ] criteria の受け入れテスト・軽い検査。区切りでまとめる（区切り: Batch 4）
- [ ] `/review-diff` → 指摘修正 → コミット

## Batch 4: フォロー中の主催者の募集

### Step 4-1. 募集の一覧と主催者のページ

- [ ] 完了

- 満たす criteria: `users.follow.recruitments.filter`, `users.follow.recruitments.filter-guest`, `users.follow.recruitments.profile`
- 対象ファイル: `sessions/adapter.ts`（`searchPublicSessions`）・`src/app/api/sessions/search/route.ts`・`recruitments/_components/RecruitmentFilters/`・`users/[id]/adapter.ts`・`src/components/blocks/RecruitmentSessionCard/`
- 注意: 通常の検索は全体公開だけのまま。絞り込みと主催者のページだけがフォロワーのみを含める

### Review Checkpoint: Batch 4（区切り・PR 1本目）

- [ ] criteria の受け入れテスト・`pnpm check`・軽い検査・`pnpm quality:changed --base <Batch 1 の開始時の HEAD> --no-shadow`
- [ ] `/review-diff` → 指摘修正 → コミット → PR

## Batch 5: URL を知っている人だけの守り

### Step 5-1. ID を渡した読み出しだけを許す

- [ ] 完了

- 満たす criteria: `sessions.access.link-only-open`, `sessions.access.link-only-enumerate-denied`, `sessions.access.link-only-apply`
- 対象ファイル: `supabase/migrations/`（値の追加と、使う規則を別のファイルに分ける）・`src/lib/supabase/server.ts`・`sessions/[id]/adapter.ts`・`sessions/participantAdapter.ts`・`sessionAccess.integration.test.ts`
- 注意: 未ログイン用とログイン用の両方の規則に足す。ヘッダーは、URL の ID からページを開く読み出しと、その ID への申請だけで渡す。一覧・検索・通知・履歴の読み出しには渡さない

### Step 5-2. ページと通知

- [ ] 完了

- 満たす criteria: `sessions.access.link-only-page`, `sessions.access.link-only-unlisted`, `sessions.access.link-only-noindex`, `notifications.link.left-session-link-only`
- 対象ファイル: `recruitments/[id]/page.tsx`・`sessions/(browse)/[id]/page.tsx`・`sessions/history/[id]/page.tsx`・`notifications/{adapter,buildNotificationView}.ts`・`e2e/isolated/session-visibility.spec.ts`

### Review Checkpoint: Batch 5

- [ ] criteria の受け入れテスト・軽い検査。区切りでまとめる（区切り: Batch 6）
- [ ] `/review-diff` → 指摘修正 → コミット

## Batch 6: 公開範囲を選ぶ

### Step 6-1. 3択の入力と表示

- [ ] 完了

- 満たす criteria: `sessions.visibility.choices`, `sessions.visibility.default`, `sessions.visibility.created`, `sessions.visibility.changed`, `sessions.visibility.copy-link`
- 対象ファイル: `src/components/blocks/SessionVisibilityField/`（新規。`SessionVisibilitySwitch/` は消す）・`sessions/sessionVisibilitySchema.ts`・`src/db/enum.ts`・`sessions/new/{schema.ts,_components/OtherSection.tsx,_components/SessionRecruitmentPreview.tsx}`・`sessions/[id]/_components/BasicInfoSection/`・Story

### Review Checkpoint: Batch 6（区切り・PR 2本目）

- [ ] criteria の受け入れテスト・`pnpm check`・軽い検査・`pnpm quality:changed --base <Batch 5 の開始時の HEAD> --no-shadow`
- [ ] `/review-diff` → 指摘修正 → コミット → PR

## Batch 7: 招待

### Step 7-1. 招待の RPC と通知

- [ ] 完了

- 満たす criteria: `sessions.invite.not-organizer-denied`, `sessions.invite.not-participation`, `sessions.invite.once`, `sessions.invite.recruiting-link-only`, `notifications.create.session-invited`, `notifications.display.session-invited`
- 対象ファイル: `supabase/migrations/`・`src/db/{types,enum}.ts`・`sessions/[id]/{adapter,actions}.ts`・`sessions/[id]/__tests__/invite.integration.test.ts`・`notifications/{adapter,buildNotificationView,notificationHref}.ts`・`NotificationRow/NotificationTypeIcon.tsx`・`scripts/e2e/{notificationIntegrationPolicy.ts,db-test-files.json}`

### Step 7-2. 「招待を送る」のダイアログ

- [ ] 完了

- 満たす criteria: `sessions.invite.entry`, `sessions.invite.following-first`, `sessions.invite.search`, `sessions.invite.status`, `sessions.invite.done`, `sessions.invite.error`
- 対象ファイル: `sessions/[id]/_components/InviteDialog/`・Story・`src/components/blocks/MemberSearchInput/`・requirements-common-login-expired.md（3章の表）

### Review Checkpoint: Batch 7（区切り・PR 3本目）

- [ ] criteria の受け入れテスト・`pnpm check`・軽い検査・`pnpm quality:changed --base <Batch 7 の開始時の HEAD> --no-shadow`
- [ ] 計画全体の差分で重複を見て、`/review-diff` → 指摘修正
- [ ] この計画書を消してコミット → PR

## ファイル一覧

各 Step の対象ファイルのとおり。加えて `e2e/ledger/common-criteria/{users,recruitments,sessions-detail,notifications}.json` に新しい入口の判定を足す。

## 検証方法

### 自動テスト

- 上の区切りのゲート。全件は develop の6時間ごとの全件に任せる
- 守りは、画面を通さず DB の API を直接呼ぶ統合テストで確かめる（ヘッダー無し・違う ID・条件での一覧・子の表の直接の読み出し）

### 手動テスト

- [ ] Storybook の利用者のページ・募集の一覧・作成画面・詳細を、PC とスマホの幅で開き、モックと照合する
