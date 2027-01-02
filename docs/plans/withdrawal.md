# 画面からの退会

## Context

利用者は今、退会するのに問い合わせ窓口への連絡が要る。アプリ設定から自分で退会できるようにする（Issue #328）。終わっていないセッションがあっても止めず、主催者がいなくなるものは中止になると先に警告する（2027-01-02 にユーザーが決定）。

- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 （`DialogsWithdrawal`・`WithdrawalStates`、入口は `AppSettings`・`AppSettingsMobile`・`AppSettingsGoogle`）。2027-01-02 01:27 JST に承認
- 難しい所は、`public.users` を参照する行が多いこと。本当に消すと、レビュー・フィードバック・終わったセッションの外部キーで止まる。表示側にも、利用者を読めないと画面ごと失敗する所がある

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| 利用者の行 | 行を残し、個人情報を消して `withdrawn_at` を付ける。`users_select` を `USING (withdrawn_at IS NULL)` に変える | 下の比較 |
| 足す列 | `withdrawn_at timestamptz` と `withdrawal_id varchar(26) UNIQUE`（受付番号）。どちらにも SELECT の権限を付けない | 受付番号は、応答が届かないときの確かめ直しに使う |
| 残す行の値 | `user_name` は `gen_random_uuid()` から作る32桁の16進、`nickname` は「退会した利用者」、`role` は MEMBER、ほかは NULL か false | `user_name` は一意で NOT NULL。ULID を使うと、先に取られた名前で退会を妨げられる。`nickname` は、RLS を通らない Bot と DEFINER 関数にも正しい名前を見せるため |
| `auth_user_id` | NULL を許し、CHECK で「退会していない行は必ず持つ」「退会した行は個人情報を持たない」を守る | `current_app_user_id()` はこの列で引くので、外した時点で、残った JWT は未登録の人と同じになる |
| 処理の場所 | DB の関数1つ（`withdraw_current_user`、SECURITY DEFINER、対象の利用者を引数に取らない）で、`auth.users` の削除まで1トランザクション | 途中で失敗したら全部戻る。`discard_current_unregistered_account`（20270101123000）に前例がある |
| 中止の照合 | 確認で見せた「中止になるセッション」の ID を渡す。DB が求めた集合に、渡されていない ID が1つでもあれば `PT409` で全部やめる。減っているのは受け付ける | `settings.withdrawal.rule.unconfirmed-cancel` |
| 作成者の引き継ぎ | 抜けるセッションの `created_by_id` が本人なら、残った主催者（GM が先）へ移す。`organizer_id` は生成列なので自動で変わる | `set_session_managers` は主催者が空になると作成者に戻す。移さないと、あとで GM が抜けたときに退会した人だけが主催者になる |
| 応答が届かないとき | ダイアログを開くたびに受付番号を作る。送り直しで利用者がもういなければ、受付番号で済んだ退会を探す | 退会が済むとログインが無く、「済んだ」と「未ログイン」を分けられない |
| R2 のアバター | DB の確定のあとに `avatars/<user_id>/` を全部消す。失敗したら1回やり直し、だめならログに残して手で消す。退会は成功のまま返す | 先に消すと、DB が失敗したときに画像だけ無くなる |
| 終わったセッションの Discord チャンネル | 終了・中止でも、Bot が権限を「外す」操作だけ行う | 今の `processRecord` は終わったセッションの権限を見ず、削除までの7日間見え続ける |
| 呼び方 | 定数 `WITHDRAWN_USER_NAME = '退会した利用者'` を1つ作り、全画面で使う | `settings.decision.withdrawal-one-name` |

### 行の消し方の比較

| 観点 | 本当に消し、参照を NULL にする | 行を残して消す（採用） |
|------|------|------|
| 名前・画像・リンクなし | 参照が NULL | 埋め込みの `users(...)` が null。表示は「null なら退会した利用者」の1規則 |
| 一覧・検索に出ない | 出ない | RLS で出ない（利用者のページは今の「見つからない」） |
| 参加者数 | `session_participants` の主キー（session_id, user_id）を作り直す | 変わらない |
| 再登録 | できる | できる（一意な値を全部手放す） |
| 今の本番のコード | 型が変わり、null で落ちる所がある | 退会した人がいない間は結果が同じ |
| 変更の大きさ | 外部キー9つと主キー、型、画面 | 列2つ・ポリシー・関数。表示の null 対応はどちらでも要る |

共用の「退会者」の行へ付け替える案は、同じセッションで2人が退会すると主キーがぶつかるので採らない。

### 退会の処理の順（1トランザクション）

1. `auth.uid()` が無ければ `42501`。`pg_advisory_xact_lock` で退会どうしを1件ずつにする（主催者2人の同時の退会は、あとの1人が自分だけの状態を見て `PT409` になる）
2. `auth.users` の本人の行を `FOR UPDATE`（`register_current_user` の `FOR KEY SHARE` と順番になる）。`public.users` に本人がいなければ `42501`
3. 関わる終わっていないセッションを集め、本人の `session_participants`（session_id 順）→ `game_sessions`（ID 順）の順にロックする。辞退・承認と同じ「参加の行 → セッション」の順
4. `public.users` の本人の行を `FOR UPDATE`。3 の集合を読み直し、ロックしていないセッションが増えていたら例外
5. `get_withdrawal_sessions()` で中止の集合を求め、渡された ID と照合する。足りなければ `PT409`
6. 中止の集合を `CANCELLED` にする。通知は今の `notify_session_state` が作る（本人は除かれる）。本人の参加は記録として残る
7. ほかに主催者がいるセッションで、本人の確定した参加を `WITHDRAWN` にする。席・次の GM・主催者・通知は今のトリガーが直す。参加の行が無い作成者だけは `notify_session_managers('PARTICIPANT_WITHDRAWN')` を1回呼ぶ。そのあと `created_by_id` を残った主催者へ移す。本人が作成者で、すでに主催者から外れているセッションも同じ
8. 本人の申請中の行を消す。終わっていなかったセッションの提出スケジュールを消す（ふつうの辞退では残す決まりなので、ここで明示して消す）
9. 残った本人の参加の行で `application_message`・`withdrawal_reason`・`character_sheet_url` を NULL にする
10. 投票・フォロー（両方向）・お気に入りとプレイ済み・届いた通知・通知の設定・`push_deliveries`・`push_subscriptions`・チャンネル構成のテンプレートを消す。`discord_guilds.configured_by_discord_id`（外部キーも CHECK も無い NOT NULL の列）が本人の番号なら空文字にする
11. 利用者の行の個人情報を消し、`withdrawn_at`・`withdrawal_id` を付ける
12. `auth.users` の行を消す（ログインの記録・ほかのブラウザーのセッションも CASCADE）。`user_id` を返す

**退会したあとに行が増えないようにする**: 行が残るので外部キーでは「直後に GM が本人を足す」を止められない。利用者の行を `withdrawn_at IS NULL` の条件で `FOR KEY SHARE` して確かめる BEFORE トリガー（関数は1つ、列名は引数）を付ける。

- 拒否する: `session_participants`（INSERT と、辞退以外への状態の変更）、`game_sessions.created_by_id`（INSERT）、`session_availability_time_blocks`、`user_follows`（2列）、`user_scenario_preferences`、`feedback_votes`、`notification_opt_outs`、`discord_channel_templates`、`push_subscriptions`
- 黙って作らない: `notifications.recipient_id`（元の操作を失敗させない）

**残るデッドロック**: 承認と同時のときなど、まれに `40P01` になり得る。退会は全部戻り、「退会できませんでした」からもう一度押せる。自動ではやり直さない。

### ほかのブラウザーに残るログイン

アプリは必ず `supabase.auth.getUser()` で確かめているので、`auth.users` が消えると `user_not_found` になり、`src/lib/authError.ts` が未ログインとして扱う。初回登録のダイアログは「ログインはあるが利用者の行が無い」ときだけ開くので開かない。期限までの JWT で DB を直接呼んでも、`current_app_user_id()` が NULL なので本人の行を読み書きできない。

### 退会した人を表示する所

| 場所 | 今 | 直し方 |
|------|----|--------|
| レビュー（`scenarios/[id]/adapter.ts`・`ReviewCard.tsx`） | 利用者が必ずいる前提 | null なら定数、画像・リンクなし |
| シナリオの詳細のセッション（`SessionRow.tsx`） | GM が null だと「GM がいない」 | `keeper_id` があり利用者が null なら定数 |
| プレイ動画（`VideoRow.tsx`） | リンクが前提 | レビューと同じ |
| フィードバック（`feedback/adapter.ts`・`FeedbackCard`・`FeedbackDetailHeader`・`CommentSection`） | 型の言い切りで、null だと落ちる | 型を nullable にして同じ表示。「運営チーム」は変えない |
| セッションの詳細（`sessions/[id]/adapter.ts`・`viewModel.ts`・`BasicInfoSection.tsx`） | 作成者が null だと画面ごと失敗 | null を通す |
| 募集の詳細（`RecruitmentDetailContent`・`RecruitmentMembers`） | 利用者が前提 | 型に合わせる |
| 参加申請の管理（`sessions/[id]/applications/`） | 型の言い切りで、null だと画面ごと失敗 | null を通し、リンク・画像なし |
| 終わったセッション（`history/[id]/viewModel.ts`・`EndedSessionHeader`・`CompanionsSection`） | リンクが必ず付く | リンク・画像なし、役割は残す。**#35 と重なるので始めるときに見直す** |
| 履歴の一覧・セッション検索・カレンダー（`sessions/adapter.ts`・`users/[id]/adapter.ts`） | 「不明」か null | 定数 |
| 提出スケジュール（`scheduleMembers.ts`） | 「退会済みユーザー」 | 定数 |
| ホームの動き（`home/adapter.ts`） | 「不明さん」 | 定数。「さん」は付けない |
| 通知（`notificationText.ts`） | 「退会したユーザー」 | 定数 |
| 削除の記録（`FeedbackDeletionCard.tsx`） | 「退会した利用者」 | 定数に替えるだけ |
| Bot の DM・プッシュ | RLS を通らず `nickname` を読む | 直さない（残す行の `nickname` がその名前） |

## 前提条件

- 要件定義書: `.claude/requirements/requirements-settings-withdrawal.md`
- 先に develop に入るもの: PR #508 とその次の PR、#35。始めるときに `AccountSection.tsx`・規約・プライバシーポリシー・終わったセッションの詳細を読み直し、対象ファイルを合わせる
- 台帳と fixture: 契約と scenario に `settings-withdrawal`（画面と Server Action）・`settings-withdrawal-data`（RPC）・`settings-withdrawal-stories` を足す。fixture は今ある `notification`（6人）と `notificationInboxTest` を使う。後始末は退会した行を消せないので Step 4-3 で直す
- リモートの DB への適用: この計画では適用せず、リリースのとき（`/release`）に DB → Bot・アプリの順に行う。今の本番のコードが適用後も動く根拠: 退会した人がいない間は `users_select` の結果が同じ、足した列に権限が無く `select` に影響しない、`auth_user_id` は NOT NULL を外すだけ、トリガーは退会した行だけを拒否する
- CI の区切りと PR: Batch 3（PR 1「退会した人の表示をそろえる」。DB は変えない）、Batch 7（PR 2「退会した行の形と Bot の権限」。Batch 4 と 7。画面の入口は無い）、Batch 10（PR 3「アプリ設定から退会できるようにする」。Batch 5・6・8〜10）
- 退会の関数（Batch 5・6）を PR 3 に回すのは、台帳の `rpc:` の入口が、`src/` のコードが RPC を呼ぶまで抽出されず、統合テストを結べないため。Batch 5・6 の台帳（契約・scenario・`common-criteria/`・`db-test-files.json`・fixture の方針）は、Server Action を足す Batch 9 でまとめて書く

---

## Batch 1: 呼び方を1つにする

### Step 1-1. 定数と、名前だけを出す所

- [x] 完了

- 満たす criteria: `settings.withdrawal.done.name`（notification）
- 対象ファイル: `src/lib/withdrawnUser.ts`（新規）、`src/lib/notificationText.ts`、`src/lib/availability/scheduleMembers.ts`、`src/app/(main)/home/adapter.ts`、`FeedbackDeletionCard.tsx`、`NotificationRow` のテストと Story、`scheduleMembers.test.ts`

### Step 1-2. 要件定義書の呼び方

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `requirements-notifications.md`（`notifications.display.actor-deleted`）、`requirements-feedback.md`・`requirements-scenarios-review.md`（`feedback.detail.withdrawn-user`・`scenarios.review.list.withdrawn-user` は Batch 2 でテストを結ぶときに active にする）

### Review Checkpoint: Batch 1

- [x] この Batch の criteria の受け入れテストがすべて通る（isolated は PR の CI で確かめる）
- [x] `pnpm check` 通過
- [x] `pnpm typecheck`・`pnpm check:deps`・`pnpm check:unused`・`pnpm check:unused-prod`、変えたところのテスト、（台帳の入力を変えたら）`pnpm e2e:ledger:check --base $(git merge-base origin/develop HEAD)` が通過。区切りでまとめる（区切り: Batch 3）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 2: シナリオとフィードバックの表示

### Step 2-1. レビュー・プレイ動画・シナリオの詳細のセッション

- [x] 完了

- 満たす criteria: `settings.withdrawal.done.name`（review）、`scenarios.review.list.withdrawn-user`
- 対象ファイル: `src/app/(main)/scenarios/[id]/` の `adapter.ts`・`interface.ts`・`SessionRow.tsx`・`VideoRow.tsx`、`src/components/blocks/ReviewCard/` とテスト
- 変更内容: `user` を nullable にする。「レビューを隠す」などのボタンの名前にも定数を使う

### Step 2-2. フィードバック

- [x] 完了

- 満たす criteria: `settings.withdrawal.done.name`（feedback）、`feedback.detail.withdrawn-user`
- 対象ファイル: `src/app/(main)/feedback/` の `adapter.ts`・`interface.ts`・`FeedbackCard.tsx`・`FeedbackDetailHeader.tsx`・`CommentSection.tsx` とテスト
- 変更内容: `as unknown as` の言い切りをやめる。投稿とコメントの両方を確かめる

### Review Checkpoint: Batch 2

- [x] この Batch の criteria の受け入れテストがすべて通る（isolated は PR の CI で確かめる）
- [x] `pnpm check` 通過
- [x] `pnpm typecheck`・`pnpm check:deps`・`pnpm check:unused`・`pnpm check:unused-prod`、変えたところのテスト、（台帳の入力を変えたら）`pnpm e2e:ledger:check --base $(git merge-base origin/develop HEAD)` が通過。区切りでまとめる（区切り: Batch 3）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 3: セッションの表示

### Step 3-1. 終わったセッションの詳細と履歴

- [x] 完了

- 満たす criteria: `settings.withdrawal.done.name`（session）
- 対象ファイル: `sessions/history/[id]/` の `viewModel.ts`・`interface.ts`・`EndedSessionHeader.tsx`・`CompanionsSection.tsx`、`sessions/adapter.ts`、`users/[id]/adapter.ts` とテスト（#35 のあとに見直す）

### Step 3-2. セッションの詳細と募集の詳細

- [x] 完了

- 満たす criteria: なし（3-1 と同じ約束を、中止したセッションの詳細でも守る）
- 対象ファイル: `sessions/[id]/` の `adapter.ts`・`viewModel.ts`・`BasicInfoSection.tsx`、`sessions/interface.ts`、`RecruitmentDetailContent.tsx`・`RecruitmentMembers.tsx` とテスト
- 変更内容: 作成者が null でもエラーにしない。権限の判定に使う ID は、埋め込みの利用者ではなく `created_by_id` の列から取る

### Review Checkpoint: Batch 3

- [x] この Batch の criteria の受け入れテストがすべて通る（isolated は PR の CI で確かめる）
- [x] `pnpm check` 通過
- [x] `pnpm typecheck`・`pnpm check:deps`・`pnpm check:unused`・`pnpm check:unused-prod`、変えたところのテスト、（台帳の入力を変えたら）`pnpm e2e:ledger:check --base $(git merge-base origin/develop HEAD)` が通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成
- [ ] push して PR の CI が通過（区切り）

## Batch 4: 退会した行の形（DB）

### Step 4-1. 列・制約・ポリシー

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `supabase/migrations/<日時>_add_user_withdrawal.sql`（新規）、`supabase/tests/user_withdrawal.test.sql`（新規）、`src/db/types.ts`、`scripts/e2e/environmentCatalogExpected.ts`
- 確かめ方: pgTAP で、退会した行が誰からも読めない、足した列を読めない、ほかの行の見え方が変わらない、CHECK が半端な行を拒否する。`pnpm e2e:environment:check`

### Step 4-2. 退会したあとに行を増やさないトリガー

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: 4-1 と同じ
- 確かめ方: pgTAP で、表ごとの拒否、通知だけは黙って作られず元の操作が通ること、辞退への変更は通ること

### Step 4-3. テストの後始末

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `e2e/fixtures/fixtureCleanup.ts`、`scripts/e2e/fixtureCleanup.test.ts`、`src/__tests__/helpers/integrationFixture.ts`
- 変更内容: 主キーが一致し、`auth_user_id` が NULL で `withdrawn_at` がある行を自分の行とみなして消す。別の `auth_user_id` が付いた行は今までどおり消さない

### Review Checkpoint: Batch 4

- [x] この Batch の criteria の受け入れテストがすべて通る（isolated は PR の CI で確かめる）
- [x] `pnpm check` 通過
- [x] `pnpm typecheck`・`pnpm check:deps`・`pnpm check:unused`・`pnpm check:unused-prod`、変えたところのテスト、（台帳の入力を変えたら）`pnpm e2e:ledger:check --base $(git merge-base origin/develop HEAD)` が通過。区切りでまとめる（区切り: Batch 7）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 5: 退会の関数（セッション）

Batch 5・6 で1つのマイグレーションを育てる（PR 3 が入るまで未適用なので書き換えてよい）。

### Step 5-1. 確認に出すセッションを返す関数

- [ ] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `supabase/migrations/<日時>_withdraw_current_user.sql`（新規）、`settings/__tests__/withdrawalSessions.integration.test.ts`（新規）、`src/db/types.ts`、catalog
- テストの後始末: 作成者を移したセッションは、後始末の前に元へ戻す（`src/__tests__/helpers/withdrawalIntegration.ts`、新規）
- 変更内容: `get_withdrawal_sessions()`（DEFINER、authenticated だけ）。ID・名前・開催日・`will_cancel`（`manager_ids = ARRAY[本人]`）・本人の役割と状態・本人を除く確定と申請中の人数を、開催日の早い順（未定は最後）で返す。開催日の求め方は `src/lib/sessionSchedule.ts` と合わせる

### Step 5-2. セッションから抜ける・中止にする

- [ ] 完了

- 満たす criteria: `settings.withdrawal.access.self-only`, `settings.withdrawal.rule.sole-manager-cancelled`, `settings.withdrawal.rule.cancel-notified`, `settings.withdrawal.rule.leaves-sessions`, `settings.withdrawal.rule.pending-removed`, `settings.withdrawal.rule.unconfirmed-cancel`
- 対象ファイル: 5-1 のマイグレーション、`withdrawalRules.integration.test.ts`（新規）、`scripts/e2e/db-test-files.json`、`scripts/e2e/notificationIntegrationPolicy.ts`、台帳の契約・scenario・`common-criteria/`
- 変更内容: 処理の順の 1〜8 と、仮の 11・12
- 確かめ方: `leaves-sessions` は、PL・次の GM がいる GM・いない GM・参加していない作成者・観戦者で、残った主催者ごとに通知が1件であることまで見る。作成者を移したあとで残った GM が抜けても、退会した人が主催者に戻らないことも見る。`unconfirmed-cancel` は、渡さなかった ID と、2つの接続での同時の退会の両方

### Review Checkpoint: Batch 5

- [ ] この Batch の criteria の受け入れテストがすべて通る（isolated は PR の CI で確かめる）
- [ ] `pnpm check` 通過
- [ ] `pnpm typecheck`・`pnpm check:deps`・`pnpm check:unused`・`pnpm check:unused-prod`、変えたところのテスト、（台帳の入力を変えたら）`pnpm e2e:ledger:check --base $(git merge-base origin/develop HEAD)` が通過。区切りでまとめる（区切り: Batch 10）
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 6: 退会の関数（個人情報と再登録）

### Step 6-1. 個人情報を消し、残すものを残す

- [ ] 完了

- 満たす criteria: `settings.withdrawal.rule.personal-data-removed`, `settings.withdrawal.rule.private-session-fields-removed`, `settings.withdrawal.rule.contents-kept`, `settings.withdrawal.rule.atomic`
- 対象ファイル: 5-1 のマイグレーション、`withdrawalPersonalData.integration.test.ts`（新規）、`supabase/tests/user_withdrawal.test.sql`、台帳
- 確かめ方: 本人の残った JWT・他人・匿名・管理用の接続で読む。`atomic` は pgTAP で、最後の削除が失敗するトリガーをテストの中だけで付け、全部の表が前のままなことを見る。pgTAP は台帳に結べない（`/gen-test`）ので、統合テストの管理用の接続で同じ失敗を起こせるなら統合に置き、できなければ不足として Issue にする。`users` を参照する外部キーを `pg_constraint` から並べ、「消す・残す・移す」のどれかに分類されていることも pgTAP で見る（表が増えたときの漏れを止める）

### Step 6-2. 受付番号と再登録

- [ ] 完了

- 満たす criteria: `settings.withdrawal.rule.rejoin-as-new`
- 対象ファイル: 5-1 のマイグレーション、`withdrawalRejoin.integration.test.ts`（新規）、catalog、`src/db/types.ts`、台帳
- 変更内容: `find_withdrawal(p_withdrawal_id)`（DEFINER、anon と authenticated）。済んでいれば `user_id`、無ければ NULL。番号は本人のブラウザーだけが知る ULID
- 確かめ方: 同じ Discord と Google で登録でき、`user_id` が新しく、前のユーザーID も使え、前の記録が結び付かない。残った JWT では登録できない

### Review Checkpoint: Batch 6

- [ ] この Batch の criteria の受け入れテストがすべて通る（isolated は PR の CI で確かめる）
- [ ] `pnpm check` 通過
- [ ] `pnpm typecheck`・`pnpm check:deps`・`pnpm check:unused`・`pnpm check:unused-prod`、変えたところのテスト、（台帳の入力を変えたら）`pnpm e2e:ledger:check --base $(git merge-base origin/develop HEAD)` が通過。区切りでまとめる（区切り: Batch 10）
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 7: Discord の権限と通知

### Step 7-1. 終わったセッションでも閲覧権限を外す

- [x] 完了

- 満たす criteria: `settings.withdrawal.rule.discord-stops`
- 対象ファイル: `src/workers/discord-bot/channels/` の `maintenance.ts`・`permissionSync.ts`・`sync.ts` と単体テスト。退会の関数を使う `channels/__tests__/withdrawal.integration.test.ts` と台帳は Batch 9 で足す
- 変更内容: 番号が消えたあとも外せるのは、`session_discord_channels` に記録した番号と今見られる人の差で外すため。終了・中止では、削除の告知・削除の前に「外す」操作だけを行う。名前の変更や権限の追加はしない
- 確かめ方: 終わっていないセッションと中止のセッションで外れる。DM とプッシュの対象に入らない。退会の瞬間に送信中だった1通だけは止められない。外れるのは次の定期処理から（1回20件）

### Review Checkpoint: Batch 7

- [x] この Batch の criteria の受け入れテストがすべて通る（isolated は PR の CI で確かめる）
- [x] `pnpm check` 通過
- [x] `pnpm typecheck`・`pnpm check:deps`・`pnpm check:unused`・`pnpm check:unused-prod`、変えたところのテスト、（台帳の入力を変えたら）`pnpm e2e:ledger:check --base $(git merge-base origin/develop HEAD)` が通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成
- [ ] push して PR の CI が通過（区切り）

## Batch 8: 退会の確認のダイアログ

### Step 8-1. ダイアログの部品

- [ ] 完了

- 満たす criteria: `settings.withdrawal.a11y.scroll`
- 対象ファイル: `src/components/elements/modal/modal.tsx`・`styles.ts` と Story、`settings/_components/WithdrawalDialog/` の `WithdrawalDialog.tsx`・`styles.ts`・`WithdrawalDialog.stories.tsx`（新規）
- 変更内容: `ConfirmDialog` は入力欄も本文と一緒にスクロールするので、`Modal` を使う。`Modal` に、見出しの右の要素・スマホでも下を固定する指定・本文の名前（付けるとキーボードでスクロールできる）を足す。今の使い方の見た目は変えない

### Step 8-2. 中身

- [ ] 完了

- 満たす criteria: `settings.withdrawal.confirm.contents`, `settings.withdrawal.confirm.cancelled`, `settings.withdrawal.confirm.leaving`, `settings.withdrawal.confirm.typed`
- 対象ファイル: `WithdrawalDialog/` の `WithdrawalSessions.tsx`（新規）・`WithdrawalDialog.test.tsx`（新規）・`WithdrawalDialog.tsx`、`settings/interface.ts`
- 変更内容: 並び順は DB の順のまま。参加者も申請中の人もいなければ、通知の札と GM の文を出さない。未入力のボタンは `aria-disabled`

### Review Checkpoint: Batch 8

- [ ] この Batch の criteria の受け入れテストがすべて通る（isolated は PR の CI で確かめる）
- [ ] `pnpm check` 通過
- [ ] `pnpm typecheck`・`pnpm check:deps`・`pnpm check:unused`・`pnpm check:unused-prod`、変えたところのテスト、（台帳の入力を変えたら）`pnpm e2e:ledger:check --base $(git merge-base origin/develop HEAD)` が通過。区切りでまとめる（区切り: Batch 10）
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 9: アプリ設定につなぐ

### Step 9-1. 読み込みと送信

- [ ] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `settings/withdrawalActions.ts`・`withdrawalAdapter.ts`（新規）と `__mocks__/withdrawalActions.ts`・`.storybook/preview.ts` の登録、`src/lib/storage/discordAvatar.ts`、`src/__tests__/helpers/integrationBucket.ts`、`withdrawalAction.integration.test.ts`（新規）、台帳の契約
- あわせて行うこと: Batch 5・6 の統合テストと、Batch 7 の `settings.withdrawal.rule.discord-stops` の統合テストを台帳に結ぶ
- 変更内容: `withdraw({ withdrawalId, confirmedCancelIds })` は入力を Zod で検証して RPC を呼ぶ。`PT409` は「一覧が変わった」。ほかの失敗と未ログインは `find_withdrawal` で確かめ、済んでいれば成功に進む。成功のあとに、画像の削除・この端末のサインアウト・ログインの印とプッシュの番号の Cookie の削除・`redirect('/')`。ここでの失敗はログに残し、退会は成功のまま返す
- 確かめ方: 成功で画像が無い。DB が失敗したら画像が残る。R2 が失敗しても成功になる。同じ受付番号の2回目も成功になる

### Step 9-2. 画面の流れ

- [ ] 完了

- 満たす criteria: `settings.withdrawal.entry`, `settings.withdrawal.a11y.initial-focus`, `settings.withdrawal.error.load`, `settings.withdrawal.confirm.not-blocked`, `settings.withdrawal.confirm.open-session`, `settings.withdrawal.error.failed`, `settings.withdrawal.error.cancelled-changed`, `settings.withdrawal.error.double-submit`, `settings.withdrawal.error.answer-lost`, `settings.withdrawal.error.no-answer`
- 対象ファイル: `settings/_components/AccountSection.tsx`、`WithdrawalDialog/useWithdrawal.ts`（新規）、`src/hooks/useLogout.ts`、`src/lib/confirmRedirect.ts`（新規。redirect の合図を成功に読み替える処理を `useLogout` と共用）、`settingsPage.test.tsx`、`WithdrawalDialog.stories.tsx`、台帳
- 変更内容: 送信は `confirmRepeatableSave`、応答が無いときの文は `unconfirmedMessage('退会できた')`。「一覧が変わった」ときは読み直して入力を空にする。読み直しも失敗したら読み込み失敗の状態にする。成功したら書きかけの入力とプッシュの購読を消し（`useLogout` と同じ）、「退会しました」を出してトップへ移る
- 取り消せない操作なので楽観的更新はしない（`react-rules.md` の例外。成功する前に退会した表示を出さない）

### Review Checkpoint: Batch 9

- [ ] この Batch の criteria の受け入れテストがすべて通る（isolated は PR の CI で確かめる）
- [ ] `pnpm check` 通過
- [ ] `pnpm typecheck`・`pnpm check:deps`・`pnpm check:unused`・`pnpm check:unused-prod`、変えたところのテスト、（台帳の入力を変えたら）`pnpm e2e:ledger:check --base $(git merge-base origin/develop HEAD)` が通過。区切りでまとめる（区切り: Batch 10）
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 10: 通しの確認と、規約・プライバシーポリシー

### Step 10-1. 実際のブラウザーで退会する

- [ ] 完了

- 満たす criteria: `settings.withdrawal.done`, `settings.withdrawal.done.other-browsers`, `settings.withdrawal.done.user-page`
- 対象ファイル: `e2e/isolated/settings-withdrawal.spec.ts`（新規）、`e2e/pages/settings-page.ts`、`e2e/ledger/scenarios/settings-withdrawal.json`、必要なら `scripts/e2e/evidence/notificationInboxJournal.ts`
- 変更内容: 同じ利用者で2つのブラウザーを開き、片方で退会してもう片方を開き直す

### Step 10-2. 規約とプライバシーポリシー

- [ ] 完了

- 満たす criteria: 規約・プライバシーポリシーの要件定義書で、`privacy.content.withdrawal` などを置き換える新しい ID
- 対象ファイル: `terms`・`privacy` の `content.ts` とテスト、`requirements-terms.md`・`requirements-privacy.md`・`requirements-settings.md`・`requirements-sessions-schedule.md`、`Terms.part.html`・`Privacy.part.html`、台帳
- 変更内容: 退会はアプリ設定からでき、取り消せないこと。操作できない方は窓口で受け付けること。終わっていないセッションの扱い。消すものと「退会した利用者」として残すもの。規約の「退会の前に他の参加者に連絡」は残す。本文はマージの前にユーザーに読んでもらい、改定日はリリースの日にする

### Review Checkpoint: Batch 10

- [ ] この Batch の criteria の受け入れテストがすべて通る（isolated は PR の CI で確かめる）
- [ ] `pnpm check` 通過
- [ ] `pnpm typecheck`・`pnpm check:deps`・`pnpm check:unused`・`pnpm check:unused-prod`、変えたところのテスト、（台帳の入力を変えたら）`pnpm e2e:ledger:check --base $(git merge-base origin/develop HEAD)` が通過
- [ ] `/review-diff` 実行（最終 Batch は必須）
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成
- [ ] push して PR の CI が通過（区切り）

---

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---------|------|
| `src/lib/withdrawnUser.ts`・`src/lib/confirmRedirect.ts` | 呼び方の定数・redirect の読み替え |
| `supabase/migrations/<日時>_add_user_withdrawal.sql`・`<日時>_withdraw_current_user.sql` | 列・制約・ポリシー・トリガー、関数3つ |
| `supabase/tests/user_withdrawal.test.sql` | 権限・制約・全部戻ること・外部キーの分類 |
| `settings/withdrawalActions.ts`・`withdrawalAdapter.ts`・`__mocks__/` | 読み込みと送信 |
| `settings/_components/WithdrawalDialog/*` | ダイアログ・hook・テスト・Story |
| `settings/__tests__/withdrawal*.integration.test.ts`・`src/__tests__/helpers/withdrawalIntegration.ts` | 統合テスト |
| `channels/__tests__/withdrawal.integration.test.ts`・`e2e/isolated/settings-withdrawal.spec.ts` | Bot・通しの確認 |
| `e2e/ledger/{contracts,scenarios}/settings-withdrawal*.json` | 台帳 |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| 「退会した人を表示する所」の表のファイル | null の利用者の表示 |
| `modal.tsx`・`AccountSection.tsx`・`useLogout.ts`・`discordAvatar.ts` | 下の固定・入口・共通の処理・画像の削除 |
| Bot の `maintenance.ts`・`permissionSync.ts` | 終わったセッションでも権限を外す |
| `src/db/types.ts`・`environmentCatalogExpected.ts`・`fixtureCleanup.ts` ほかテストの道具 | DB の変更に合わせる |
| 規約・プライバシーポリシーと関連する要件定義書・モック | 退会の説明 |

## 検証方法

### 自動テスト

- 手元: `pnpm check`・`pnpm typecheck`・変えたところのテスト
- 手元に残す検査: `pnpm e2e:environment:check`、変えた統合テスト（`pnpm test:integration:local`）
- 全体: PR の CI と、develop の6時間ごとの全件（手元では流さない）
- 要件定義書の active な criteria が、すべて受け入れテストで満たされていること（不足として残すものは ID と理由を Issue にする）

### 手動テスト

- [ ] スマホで、キーボードを出したまま入力欄とボタンが見え、一覧がスクロールできる
- [ ] リリースのあと、テスト用のアカウントで退会し、チャンネルが見えなくなり、同じアカウントで登録し直せる。R2 の `avatars/<user_id>/` が空になっている

## 始めるときに確かめること

- #508・#35 のあとの対象ファイル。#35 が `users` を参照する表を足していれば、処理の順とトリガーの一覧に足す
- `notificationInbox` の証跡の検査が、利用者の消えた case を通すか（Step 10-1）
- `Modal` の下の部分に入力欄を入れたときの余白と、シートの指の操作への影響（Step 8-1）
- 観戦者の辞退でも主催者に通知されるか（Step 5-2）
