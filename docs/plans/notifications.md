# 通知

## Context

セッションへの参加申請・承認・日程の確定・中止や、フィードバックへの運営の対応は、相手が画面を開くまで伝わらない。これをヘッダーのベルと通知の画面（`/notifications`）で知らせる（GitHub Issue #21）。

- 要件定義書: `.claude/requirements/requirements-notifications.md`（active な criteria 78件、planned 4件、decisions 26件、未決定事項 2件）
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 の「通知」「BottomNav」のボードと、全画面のヘッダーの簡易通知。手元の部品は `docs/designs/mocks/frost/parts/Notifications.part.html`・`BottomNav.part.html`・`Applications.part.html`（ベルの `.nbell`）。統一ルールは `.skillshare/skills/mock-design/references/consistency.md` の「簡易通知（ヘッダー）」「通知の行」
- 今の状態:
  - DB には `notifications` テーブル（`0001`。`title`・`message`・`link_url` 列があり、enum は FEEDBACK の3値だけ）と RLS（`0028`。本人だけが SELECT でき、UPDATE できるのは `is_read`・`updated_at` だけ）しか無い
  - 通知を書き込む処理・画面・Action・テストは無い
  - サイドメニュー（`src/components/blocks/SideMenu/navItems.ts`）にも下のナビにも「通知」は無い

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| テーブルの扱い | `notifications` と `notification_type` を DROP して作り直す。`title`・`message`・`link_url`・`updated_at` は持たない | `text-built-on-display` と矛盾するため。後方互換は残さない。書き込む処理が無いので行は0件のはず（リモートの件数は未確認。適用前にユーザーと確かめる） |
| 主キー | `notification_id uuid DEFAULT gen_random_uuid()` | CLAUDE.md の「ID は ULID」の例外。トリガーの中で ID を作るが、DB に ULID を作る関数は無い。通知の ID は URL にも画面にも出ない |
| 受け手 | `recipient_id text NOT NULL REFERENCES users ON DELETE CASCADE` | `lifecycle.recipient-deleted` |
| 操作した人 | `actor_id text NULL REFERENCES users ON DELETE SET NULL`。NULL なら「退会したユーザー」と表示する | `actor-deleted`。「〜さんが申請しました」を表示するときの名前で組み立てる |
| 種類の enum | 10値: `APPLICATION_RECEIVED` `APPLICATION_APPROVED` `PARTICIPANT_ADDED` `PARTICIPANT_WITHDRAWN` `SCHEDULE_REQUESTED_ON_APPROVAL` `DATE_CONFIRMED` `SESSION_CANCELLED` `CHARACTER_SHEET_REQUESTED` `FEEDBACK_STATUS_CHANGED` `FEEDBACK_COMMENT` | 要件 §5.3 の表の行と1対1にする。統合と再調整の依頼は planned（`no-trigger-operation-yet`）なので、操作を作るときに値を足す |
| 対象の参照 | `session_id`（game_sessions）・`feedback_id`（feedbacks）・`comment_id`（feedback_comments）。どれも CASCADE。種類ごとにどの列を埋めるかを CHECK で縛る（排他的アーク）。コメントの通知は `feedback_id` と `comment_id` の両方を持つ | `cascade-on-target-delete`、`second-line-from-target`。`target_type`・`target_id` の組（ポリモーフィック関連）は外部キーを張れず、CASCADE と PostgREST の埋め込みが使えないので採らない（2026-12-12 に利用者と確認）。コメントの通知は、移る先のフィードバックを直接指し、後始末でもフィードバックの下で集められる |
| 状態変更の通知の状態 | `feedback_status feedback_status NULL`（`FEEDBACK_STATUS_CHANGED` のときだけ必須） | `status-kept-on-notice` |
| 既読 | `is_read boolean NOT NULL DEFAULT false`。authenticated の UPDATE は `is_read` 列だけ | `access.no-content-edit`、`create.unread-on-create` |
| DROP の書き方 | `DROP TABLE public.notifications;`・`DROP TYPE public.notification_type;`（CASCADE を付けない） | 想定外の依存があれば、適用が止まって気づける |
| 作成日時 | `created_at timestamptz NOT NULL DEFAULT now()` | 並び順・日ごとのまとまり・半年の削除 |
| 索引 | `(recipient_id, created_at DESC)`、未読の部分索引 `(recipient_id) WHERE NOT is_read`、`(created_at)`、外部キーの各列 | 一覧・件数・削除・cascade の速度 |
| RLS と権限 | anon には何も許さない。authenticated には SELECT と UPDATE(is_read) だけを許し、ポリシーは「受け手が本人」。INSERT・DELETE は付与しない | `access.*` |
| 関数の search_path | SECURITY DEFINER の関数（`create_notification`・トリガーの関数・`purge_expired_notifications`・`request_character_sheets`）は `SET search_path = ''` とし、本文は `public.` で修飾する | 前例 `0030`。search_path の差し替えで別の関数を呼ばされないようにする |
| 関数の実行権限 | `create_notification`・トリガーの関数・`purge_expired_notifications` は `REVOKE EXECUTE ... FROM PUBLIC, anon, authenticated`。`request_character_sheets` は PUBLIC・anon から REVOKE し、authenticated にだけ GRANT | 前例 `0030`。SECURITY DEFINER の内部関数を利用者が直接呼べないようにする |
| 作る仕組み | 内部関数 `public.create_notification(...)`（SECURITY DEFINER、EXECUTE は REVOKE）と、`session_participants`・`game_sessions`・`feedbacks`・`feedback_comments` の AFTER トリガー。キャラシの依頼だけは RPC `request_character_sheets(p_session_id)` で作る | `create-in-db`。`feedback_status_history`（0030）と同じ形。Server Action は利用者の JWT で DB を呼ぶので、トリガーの中の `current_app_user_id()` が操作した人になる |
| 自分には作らない | `create_notification` の中で、受け手が `current_app_user_id()` と同じなら作らない | `no-self-notice` |
| 操作した人が分からない書き込み | `current_app_user_id()` が NULL のとき（service_role・ダッシュボード・seed）は作らない | `no-trigger-operation-yet`。fixture と seed は service_role で行を入れるので、そこで通知を作ると既存の fixture の後始末と照合が壊れる |
| 各トリガーの条件 | 申請: `session_participants` の INSERT（PENDING）と、WITHDRAWN → PENDING の再申請。受け手は作成者<br>承認: PENDING → CONFIRMED。`schedule_phase='ADJUSTING'` なら `SCHEDULE_REQUESTED_ON_APPROVAL`、それ以外は `APPLICATION_APPROVED`（`schedule_phase` の既定は ADJUSTING（`0021`）なので、日程が確定する前の承認はスケジュールの依頼になる。要件の `create.schedule-requested-on-approval` のとおりで意図どおり）<br>追加: CONFIRMED での INSERT（`create_session_transaction` の招待メンバー）<br>辞退: CONFIRMED → WITHDRAWN。PENDING → WITHDRAWN と申請の DELETE では作らない<br>確定: `game_sessions.schedule_confirmed_at` が変わったとき<br>中止: `session_phase` が CANCELLED になったとき（`cancelSessionAction` と `updateSessionPhaseAction` のどちらからでも）。受け手は CONFIRMED と PENDING の参加者<br>状態: `feedbacks.status` が変わったとき<br>コメント: `is_official` の INSERT | 既存の更新経路（`participantAdapter.ts`、`replace_confirmed_schedule_time_blocks`（0032）、`create_session_transaction`（0020）、`feedback/adapter.ts`）に合わせる |
| 半年の削除 | `pg_cron` で毎日1回 `public.purge_expired_notifications()` を呼ぶ | `retention-180-days`。アプリは service_role の鍵を持たない。pg_cron がローカルと専用環境で使えるかは未確認（Step 19-2 の最初に確かめる） |
| 削除の受け入れテスト | フィードバックの削除は `deleteFeedbackAction` から起こせるので統合で確かめる（`lifecycle.feedback-deleted`）。セッション・コメント・利用者の削除と `purge_expired_notifications()` は pgTAP（`supabase/tests/`）で確かめる。品質ゲートで pgTAP を流す仕組みは別の計画（`docs/plans/pgtap-quality-gate.md`、これから書く）で足し、この計画の前提にする | アプリの操作から呼べない（2026-12-12 に利用者が決めた）。今の `supabase/tests/` は誰も流していない |
| 件数の取得 | ベルは Client Component。Route Handler `GET /api/notifications/summary`（未読の件数と新しい5件。応答に `Cache-Control: private, no-store`）を、TanStack Query の `queryOptions`（`notificationQueries.ts`）で読む。画面を移るたびに、`pathname` を見る effect 1か所から `refetch` する。未ログインでは取得しない。取得に失敗したら、バッジを出さないだけにする | `count-refresh-on-navigation`。レイアウトはクライアントでの画面移動では描き直されない。Next.js の公式ガイドでは Server Action は直列に送られ読み出しに向かない。既存の読み出し（`feedbackQueries.ts` と `/api/feedback/search`）と同じ形。ヘッダーには fetcher を渡す経路が無いので、Story とテストは QueryClient に値を入れる |
| 文言と移る先 | 純粋関数 `buildNotificationView(row, now)` で、種類・対象・操作した人から1行目・2行目・移る先・種類の言葉・カテゴリを作る | `text-built-on-display`。全種類をコンポーネントの層で確かめられる |
| 日時の基準 | 「今日・昨日」の区切りとキャラシの依頼の「1日」は Asia/Tokyo の暦日（`getTokyoDate`） | アプリの既存の基準 |
| URL | `/notifications?category=session\|feedback&view=all`。既定（`category=all`・`view=unread`）は URL に出さない。nuqs の `parseAsStringLiteral(...).withDefault(...)` | `filter-in-url`、`default-unread` |
| 一覧の取得と絞り込み | 180日分を1回で取得し（`listNotifications(userId)` は件数で区切らない）、種類と「未読だけ / すべて」の絞り込みはクライアントで行う（nuqs は shallow）。表示は30件ずつで、「もっと見る」で続きを出す | `list-all-show-in-pages`（2026-12-14 に利用者が決めた） |
| 既読にする | `markNotificationReadAction(id)` と `markAllNotificationsReadAction({ category })`。画面は `useOptimistic` で先に既読を出し、失敗したら戻す。成功したらベルの query を無効にする。1件の既読で0行なら `err`（本人の行が無い）。まとめて既読は0行でも成功（別のタブで先に既読にしていた場合に、表示を戻さない） | `read.rollback-on-failure`、`mark-all-read-scope` |
| 行を押したとき | 既読にする Action を呼んでから `router.push(移る先)`。既読が失敗しても移る | 移る先を開くことを優先する |
| PC のパネル | Ark UI の Popover を NotificationBell の中で直接使う | Escape で閉じてフォーカスを戻す動きがある。2つ目の使い手が出るまで汎用部品にしない |
| スマホのベル | GlobalHeader（lg 未満）のベルは `/notifications` へのリンク。PC と同じ未読のバッジを付け、アクセシブル名は「通知（未読 N件）」（0件なら「通知」） | `mobile-bell-to-list`（タブレットの幅もリンクになる。要件への指摘 9） |
| キャラシの依頼の1日1回 | RPC の中で `pg_advisory_xact_lock` をかけ、同じセッションで今日（JST）作った `CHARACTER_SHEET_REQUESTED` があれば `P0001` `ALREADY_REQUESTED_TODAY` で拒否 | 新しいテーブル・列を足さない |
| キャラシの依頼の受け手 | 確定した PLAYER のうち `character_sheet_url` が NULL か空文字の人 | `create.character-sheet-requested` |

## 前提条件

- 要件定義書: `.claude/requirements/requirements-notifications.md`（新形式）
- 先に決めること:
  - ## 10 の未決定事項（下の「未決定事項と決める時期」）
  - 末尾の「要件への指摘」の残り（8〜11）は、計画のレビューのあとに `/requirements` で直す
- pgTAP を品質ゲートで流す計画（`docs/plans/pgtap-quality-gate.md`）:
  - `supabase/tests/` の pgTAP は、package.json にも品質ゲートにも実行の経路が無い。専用環境での実行・receipt・台帳との結び付き・CI の分割にまたがるので、この計画とは別に書く
  - その計画が終わるまで、`lifecycle.target-deleted`・`lifecycle.recipient-deleted`・`lifecycle.retention` の受け入れテストは書けない。ID と理由を Issue にし、PR の本文に不足として書く（`tdd-workflow.md` の⑤）
  - その計画では、`supabase/tests/` のファイル名の決まりも決め、既存の `replace_availability_time_blocks_test.sql`（`*.test.sql` の形に合わない）を合わせる
  - Step 19-1・19-2 の仕組み（外部キーの CASCADE、削除の関数と pg_cron）はこの計画で作る。pgTAP のテストはその計画が終わってから書く
- マイグレーション:
  - ファイルを書くところまでを各 Step で行う。リモート DB への適用（`/supabase-migrate` の `db push`）はフローの中で行わず、PR の前にユーザーに確認してから行う。アプリのデプロイより先に適用する
  - 型は開発中はローカルの DB から `npx supabase gen types typescript --local` で作る（この環境で動くかは未確認）。リモートに適用したあと `/supabase-migrate` で作り直し、差分が無いことを確かめる
  - マイグレーションと同じ変更で `scripts/e2e/environmentCatalogExpected.ts` を直す
- 台帳と fixture（`tdd-workflow.md` の「台帳と fixture の準備」）:

  | 入口 | 種類 | 最低限の観点（`e2e-ledger-howto.md`） | 確かめる Step と層 |
  |------|------|------------------------------------|------------------|
  | `route:src/app/api/notifications/summary/route.ts` | read | response | 20-1（未ログインは 401、ログインしていれば 200。前例 `schedule-calendar-http.json`） |
  | `api:src/app/api/notifications/summary/route.ts#GET` | read | response | 20-1（統合。本人の件数と新しい5件だけが返る。応答に `Cache-Control: private, no-store` が付く） |
  | `action:…#markNotificationReadAction` | write | persist・authorization・validation | persist は 20-2（統合。本人の1件だけが既読になる）、authorization は 20-2（`access.mark-read-own-only`）、validation は 20-2（統合。UUID でない ID を拒む） |
  | `action:…#markAllNotificationsReadAction` | write | persist・authorization・validation | persist は 20-3（統合。種類を指定すると、その種類の本人の未読だけが既読になり、ほかの種類と他人の通知は変わらない）、authorization は 20-3（未ログインで拒否、他人の通知が変わらない）、validation は 20-3（知らない種類を拒む） |
  | `page:src/app/(main)/notifications/page.tsx` | support | render | 22-1（Storybook） |
  | `loading:src/app/(main)/notifications/loading.tsx` | support | render | 22-1（Storybook） |
  | `error:src/app/(main)/notifications/error.tsx` | support | render | 22-1（Storybook。`RouteErrorScreens.stories.tsx` と `route-error-screens.spec.ts` に足す） |
  | `rpc:request_character_sheets` | write | persist・authorization・rls・atomicity | persist は 27-1、authorization は 27-1（`access.remind-gm-only`）、rls は 27-1（受け手の通知は受け手にしか見えない）、atomicity は 27-2（同時に2回呼んでも、通知が1組しかできない） |
  | `action:src/app/(main)/sessions/[id]/actions.ts#requestCharacterSheetsAction` | write | persist・authorization・validation | persist・authorization は 27-1、validation は 27-1（セッションの ID の形を拒む） |
  | ベル・パネル・絞り込み・行・促すボタンの `surface` | support | render | 各 UI の Step（22-1〜28-1） |
  | `action:src/app/(main)/sessions/[id]/actions.ts#applyToSessionAction`（契約あり） | write | 既存の persist の requirement に、通知の case を結ぶ | 10-1 |
  | `action:…/sessions/[id]/actions.ts#cancelApplicationAction`（契約あり） | write | 同上 | 11-1 |
  | `action:…/sessions/[id]/applications/actions.ts#approveApplicationAction`（契約なし） | write | persist・authorization・validation | 7-1（統合） |
  | `action:…/sessions/[id]/actions.ts#withdrawFromSessionAction`（契約なし） | write | persist・authorization・validation | 8-1（統合） |
  | `rpc:create_session_transaction`（契約なし） | write | persist・authorization・rls・atomicity | 9-1（統合） |
  | `action:…/sessions/[id]/schedule/confirm/actions.ts#confirmScheduleTimeBlocksAction`（契約あり） | write | 既存の persist の requirement に、通知の case を結ぶ | 14-1 |
  | `action:…/sessions/[id]/actions.ts#cancelSessionAction`（契約なし） | write | persist・authorization・validation | 12-1（統合） |
  | `action:…/sessions/[id]/actions.ts#updateSessionPhaseAction`（契約なし） | write | persist・authorization・validation | 13-1（統合） |
  | `action:src/app/(main)/feedback/actions.ts#updateStatusAction`（契約なし） | write | persist・authorization・validation | 15-1（統合） |
  | `action:src/app/(main)/feedback/actions.ts#createCommentAction`（契約なし） | write | persist・authorization・validation | 16-1（統合） |
  | `action:src/app/(main)/feedback/actions.ts#deleteFeedbackAction`（契約なし） | write | persist・authorization・validation | 17-1（統合） |

  - 入口の ID の書き方（`route:` など）は、各 Step で `pnpm e2e:ledger:update` の抽出結果に合わせる
  - ヘッダー（DesktopHeader・GlobalHeader）と `(main)/layout.tsx` には今 surface が無く、ベルの surface の契約は作れない見込み。isolated の case（Step 26-2）の target は Route Handler の `response` にする。surface は Step 25-1 で抽出結果を見て決める
  - 同じ target の契約は台帳全体で1つ、観点も契約の中で1つ（`ledger.ts:53-56,126-131`）。通知の invariant の case は、その入口の契約の `persist` の requirement に結ぶ（別の契約を書かない）
  - 契約の無い既存の入口は、通知の Batch の前の準備の Batch（7〜9・12〜13・15〜17。1つの Batch に1つの入口）で、最低限の観点をすべて受け持つ契約とテストを書く。`notApplicable` は、ほかの契約で確かめている場合だけ使う
  - 入口の Action の実際のパス（`…` の部分）は、各 Step で `pnpm e2e:ledger:update` の抽出結果に合わせる
  - 統合の fixture は `schedule`・`session-application` の2つだけで、照合（`scripts/e2e/evidence/vitest.ts`）は「セッション1件・シナリオ1件・利用者4人」に固定されている。フィードバック・運営・通知の資源は無い。トリガーができると既存のテストでも通知の行ができ、後始末と照合で止まるので、Batch 2〜6 で fixture を広げてから criteria の Batch に入る

---

## Batch 1: 通知テーブルの作り直し（準備）

テーブルを決定事項の形にし、型・enum・DB の期待値をそろえる。

### Step 1-1. 通知テーブルを作り直すマイグレーションを書く

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `supabase/migrations/<タイムスタンプ>_recreate_notifications.sql`（新規）
- 変更内容:
  - `notifications` と `notification_type` を DROP し、新しい enum・テーブル（決定事項の列・CHECK・索引）を作る
  - `ENABLE ROW LEVEL SECURITY`、SELECT・UPDATE のポリシー、`REVOKE ALL ... FROM anon, authenticated` のあと `GRANT SELECT, UPDATE (is_read) ... TO authenticated`
  - トリガーはまだ作らない

### Step 1-2. 型・enum・DB の期待値・後始末の参照をそろえる

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `src/db/types.ts`、`src/db/enum.ts`、`scripts/e2e/environmentCatalogExpected.ts`、`e2e/fixtures/fixtureCleanupRelations.ts`、関係する `scripts/e2e/*.test.ts`
- 変更内容:
  - 型を再生成する。`NotificationTypes` を10値にし、`label`（種類の言葉）と `category`（session / feedback）を持たせる
  - catalog の期待値に新しい定義を書く
  - `FIXTURE_PARENT_REFERENCES` に `actor_id`・`session_id`・`feedback_id` を足し、`user_id` を `recipient_id` に替える（`comment_id` は足さない。コメントは fixture が作る親ではなく、通知は `feedback_id` の側で親のフィードバックとまとめて守られる）
  - 旧 E2E の後始末（`LEGACY_SESSION_CHILDREN`）に、セッションの子として通知を足す（本人あての通知だけを消す）
  - `.devcockpit` の ER のノード（列・外部キー・辺）を新しい定義に合わせる
- 検証: `pnpm typecheck`、`pnpm test:e2e-tools`

### Review Checkpoint: Batch 1

- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [ ] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 2: fixture の後始末を通知に広げる（準備）

トリガーが既存のテストの中で通知を作っても、後始末と照合が通るようにする。

### Step 2-1. 通知を fixture の資源にし、親の下で集めて消す

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `e2e/fixtures/fixtureSchema.ts`、`fixtureChildren.ts`、`fixtureCleanup.ts`、`e2e/fixtures/legacySessionCleanup.ts`、`scripts/e2e/` の後始末のテスト
- 変更内容:
  - 資源の種類 `notifications`（`id: uuid`、`recipientId`、`actorId`）と、受け手の users への依存を足す
  - `collectFixtureChildren` で通知を集め、親より先に消す。users の下では受け手（`recipient_id`）と操作した人（`actor_id`）の両方で集める。game_sessions と feedbacks の下でも集める（コメントの通知は `feedback_id` を持つので、フィードバックの下で集まる）
  - 旧 E2E の後始末（`legacySessionCleanup.ts`）が、セッションに残った通知で止まらないようにする。旧 E2E は画面から操作するので、トリガーができれば通知は作られる。受け手は actor 以外にもなる（承認なら申請者）ため、`LEGACY_SESSION_CHILDREN` の通知は所有者の列を持たせず（`owner: null`）、セッションの所有と作成時刻で照合する
  - 受け手が所有外なら OWNERSHIP_MISMATCH にする

### Step 2-2. 既存の申請 fixture の照合で通知の資源を許す

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/evidence/vitest.ts`（統合）、`scripts/e2e/scheduleCheckEvidence.ts`（isolated。`APPLICATION_RESOURCE_KIND_MISMATCH` の許す種類）とそれぞれのテスト
- 変更内容: 統合と isolated の申請の照合で、`notifications` の資源を許す（件数は数えない）。トリガーができると、既存の申請の case でも通知が journal に入るため
- 検証: `pnpm test:e2e-tools`、`pnpm e2e:verify:changed --base <比較元> --no-shadow`（既存の申請と日程の case が通る）

### Review Checkpoint: Batch 2

- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [ ] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 3: 通知の fixture の actor と資源の種類（準備）

### Step 3-1. 運営の actor と、通知の fixture の actor の組を足す

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `e2e/fixtures/fixtureSchema.ts`（actor の種類に `moderator`）、`e2e/fixtures/actors.ts`（`createNotificationActors`。運営は `users.role` を `MODERATOR` にし、保存された role も照合する）、`scripts/e2e/actors.test.ts`
- 変更内容: Batch 5 の表の actor を作れるようにする。既存の組は変えない。統合の fixture の種類 `notification`（`integrationSchema.ts`）は、照合の分岐と一緒に Step 5-1 で足す（分岐が無いまま足すと `schedule` として照合されるため）

### Step 3-2. フィードバックの資源を統合の通知 fixture で使えるようにする

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `e2e/fixtures/fixtureChildren.ts`・`fixtureCleanup.ts`、`scripts/e2e/` の後始末のテスト
- 変更内容: `feedbacks`・`feedback_comments`・`feedback_votes` の資源の種類は既にある（`fixtureSchema.ts:46-57`、`fixtureCleanup.ts:26-28`）。統合の通知 fixture で使うときの、通知との後始末の順（通知 → 投票・コメント → 状態の履歴 → フィードバック → 利用者）を決める。運営が状態を変えるとできる `feedback_status_history`（`0030`）は、フィードバックの子として集めて消す
  - 実装: `feedback_status_history` を資源の種類にした（主キーはフィードバックと変更日時、依存はフィードバックだけ）。フィードバックの下と、変えた人（`changed_by`）の利用者の下で集める。別の case のフィードバックの履歴が所有の利用者を指していれば、所有の不一致として利用者を残す
- 検証: `pnpm test:e2e-tools`

### Review Checkpoint: Batch 3

- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [ ] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 4: 通知の統合 fixture と呼び出し口（準備）

### Step 4-1. 通知の fixture を作る

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `e2e/fixtures/notification.ts`（新規）
- 変更内容: options で次を作る。どれも reserve してから作る（`fixtureManifest.ts` の「reserve完了前は作成禁止」）
  - セッションの状態（募集中・準備中など）、`schedule_phase`、確定した日程の有無
  - 申請中の参加者、確定した PLAYER（キャラシの登録の有無）
  - 作成者が投稿したフィードバック（状態、第三者の投票）、運営の公式コメント
  - セッションを作らない（`create_session_transaction` で作る case 用。セッションの ID と、RPC が作る参加者の行（作成者・招待メンバー）を reserve して返し、呼んだ後に record する）
- 実装: options は `session`（既定は募集中。`phase`・`scheduleConfirmed`・`pendingApplicant`・`characterSheetUrl`、または `'reserve-for-rpc'`）と `feedback`（既定は作らない。`status`・`vote`・`officialComment`）。セッションには作成者（観戦）・キーパー・確定した PLAYER を必ず入れる。`'reserve-for-rpc'` の招待メンバーは確定した PLAYER の actor で、返す `recordCreated()` は、RPC が行を作ったことを主キーと作成者で確かめてから record する。単体テストは `scripts/e2e/notificationFixture.test.ts`

### Step 4-2. 統合テストの呼び出し口を作る

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `src/__tests__/helpers/integrationFixture.ts`（`withNotificationIntegrationFixture` と、actor の JWT で通知を読む `readNotifications`）とそのテスト
- 変更内容: 既存の `withIntegrationFixture`・`withApplicationIntegrationFixture` と同じく、check の申告と journal の保存を行う
- 確かめ方: 既存の2つの呼び出し口と同じく、呼び出し口の単体テストは書かず、実際の環境で初めて使う Step 9-1 の統合テストで確かめる（専用の環境が要り、単体テストでは actor・fixture・後始末をすべてモックにすることになるため）

### Review Checkpoint: Batch 4

- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [ ] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 5: 通知の fixture の照合（準備）

### Step 5-1. 照合を fixture の種類で分け、通知の決まりを足す

- [x] 完了
  - 実装: 決まりの表は `notificationIntegrationPolicy.ts` の `NOTIFICATION_CASES`（今は空）。照合の本体は `scripts/e2e/evidence/notificationJournal.ts` の `checkNotificationJournal` で、case の定義を引数に受け取るので、表が空のうちから単体テストで決まりごとの反例を確かめた（決まりを1つずつ外すとテストが落ちることも確かめた）。`vitest.ts` は fixture の種類で分け、日程と参加申請の照合（`checkSessionFixture`）は中身を変えず、操作した actor の照合（`checkBindings`）を共通にした
  - 公式コメントは、Action がサーバーで作ったコメントと journal の上で見分けられないので、運営のコメントが1件以上あることを求める
  - 運営の role が MODERATOR であることは journal に載らないので、照合では確かめない。actor を作るとき（`createNotificationActors`）に、返った role を確かめて違えば止める

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/evidence/vitest.ts`、`scripts/e2e/integrationExpectations.ts`（`:93-99` が fixture を2種類に決め打ちしている）、`scripts/e2e/integrationSchema.ts`（`:129`）、`scripts/e2e/notificationIntegrationPolicy.ts`（新規）、それぞれのテスト
- 変更内容: 既存の分岐（`schedule`・`session-application`）の中身は変えずに、`notification` の分岐を足し、下の表の決まりで照合する。決まりごとに、満たさない journal で失敗するテストを書く
- case ごとの期待値: 既存の照合（`REQUIRED_VARIANTS`・`APPLICATION_VARIANT_ACTORS`）と同じく、case の ID ごとの期待値（actor の組・操作する actor・資源の件数）を `notificationIntegrationPolicy.ts` の表に固定する。テストが自分で申告した値を期待値に使わない。通知の fixture で case を足す Step は、その case の行をこの表に足す（各 Step の対象ファイルに書く）

| 項目 | 今（schedule / session-application） | 通知（notification） |
|------|------------------------------------|---------------------|
| actor の種類 | 5種類（applicant か keeper-only のどちらか） | 7種類: anonymous・creator-only・keeper-only・applicant・confirmed-player・outsider・moderator |
| ログインする利用者（auth-user・users の件数） | 4 | 6 |
| game_sessions・scenarios | 1件ずつ | options どおり（0件か1件ずつ）。0件のときは reserve したセッションの ID を1つ持つ |
| session_participants | 決まった組 | options で決めた組と一致する |
| feedbacks・feedback_comments・feedback_votes | 許さない | fixture が作ったものは options で決めた件数と一致する。Action（`createCommentAction` など）がサーバーで ID を作った行は、フィードバックの子として後始末で集めて消し、件数には数えない。フィードバックの投稿者は creator-only、公式コメントは moderator、投票は outsider |
| notifications | 許す（数えない。Batch 2） | 許す（数えない。後始末で消えていることだけを確かめる） |
| feedback_status_history | 許さない | 運営が状態を変えた case でだけ許す（数えない。フィードバックの子として後始末で消す） |
| 作成者の照合 | game_sessions・scenarios の作成者が creator-only | 同じ。加えて feedbacks の投稿者が creator-only |
| 運営 | なし | moderator の users の role が MODERATOR |
| 操作する actor（`operator`） | case ごと | case の actorBindings と一致する（既存と同じ） |

### Step 5-2. 台帳の fixture を登録する

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `e2e/ledger/fixtures.json`、`.skillshare/skills/gen-test/SKILL.md`（統合で使える fixture に `notification` と呼び出し口を足し、`pnpm skills:sync`）
- 変更内容: 照合の決まりは policy の単体テスト（`pnpm test:e2e-tools`）で確かめる。`scripts/e2e/fixtureCheck.ts` は Playwright の fixture の検査で利用者4人が前提なので使わない。実際の環境での照合は、通知の fixture を使う最初の case（Step 9-1）で確かめる
- 検証: `pnpm test:e2e-tools`

### Review Checkpoint: Batch 5

- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [ ] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 6: 通知の isolated の fixture（準備）

### Step 6-1. 通知を並べた isolated の fixture と page object を作る

- [x] 完了
  - 実装: fixture は `e2e/fixtures/notificationInbox.ts`（受け手の applicant と、通知を作ったキーパーの2人。`notificationInboxTest` の `seedNotificationInbox` を test の中で1回呼んで通知を並べる）。キーパーのシナリオとセッションを1つずつ作り、セッションを対象にした通知だけを作る。参加者の行は、Batch 10 以降のトリガーで通知が増えてベルの件数がずれるので作らない
  - 照合: 決まりの表は `scripts/e2e/notificationIsolatedPolicy.ts` の `NOTIFICATION_INBOX_CASES`（今は空。Step 24-3・26-2 で行を足す）、journal の照合は `scripts/e2e/evidence/notificationInboxJournal.ts`
  - 行の作り方（reserve → 作成 → 照合 → record）は `e2e/fixtures/ownedRow.ts` に切り出し、Batch 4 の fixture と共有した
  - page object（`e2e/pages/notifications-page.ts`）は、通知の画面（Batch 22）ができる前に作るとセレクタを推測で書くことになるので、最初に使う Step 24-3 で作る

- 満たす criteria: なし（準備）
- 対象ファイル: `e2e/fixtures/notification.ts`（isolated 用の seed）、`e2e/fixtures/test.ts`（`notificationTest`）、`e2e/pages/notifications-page.ts`（新規）、`scripts/e2e/scheduleCheckExpectations.ts`（`:76-83`）・`scheduleCheckEvidence.ts`（`:168-175`）とそれぞれのテスト（または isolated の通知用の policy を新しく作る）
- 変更内容:
  - isolated の照合が fixture と case の ID を決め打ちしているので、通知の fixture の期待値と照合の分岐を足す。決まりは Batch 5 の表と同じ形で書く（受け手1人と、通知を作った相手の利用者。通知は所有の資源として数える）
  - service_role で、受け手あての通知を作成日時・既読・種類を変えて直接 INSERT する
  - テストの途中で通知を1件足す `addNotification`（`bell.count-on-navigation` 用。作った行は journal に記録する）

### Review Checkpoint: Batch 6

- [x] `pnpm check` 通過
- [x] `pnpm typecheck`・`pnpm test:e2e-tools`・関係するテスト通過（品質ゲートは区切りでまとめる。区切り: Batch 9）
- [x] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [x] `/review-diff` 実行（5ファイル以下・100行以下なら最終 Batch にまとめてよい）
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 7: 承認の既存の入口の契約（準備）

### Step 7-1. `approveApplicationAction` の契約とテスト

- [x] 完了
  - case: `session-application-approve`（作成者）、`session-application-approve-deny`（匿名・非参加者・申請者本人・承認済み参加者）、`session-application-approve-invalid`（セッション ID・申請者 ID）。拒否の文言は既存のまま、ID の検証の文言は「無効なセッションIDです」「無効な利用者IDです」
  - 承認すると残りの席がトリガーで1つ減ることも確かめる。`rejectApplicationAction` の契約はこの計画の範囲外なので不足のまま残す
  - 件数を直書きしている `integrationExpectations.test.ts`（必要条件の数）と `testClassification.test.ts`（検証済みの DB テストの数）も直した

- 満たす criteria: なし（台帳の準備）
- 対象ファイル: `e2e/ledger/contracts/` の該当の契約、`e2e/ledger/scenarios/`、`src/app/(main)/sessions/[id]/applications/__tests__/approveApplication.integration.test.ts`（新規）、`scripts/e2e/db-test-files.json`、`scripts/e2e/integrationExpectations.ts`（申請の fixture の case の期待値。`APPLICATION_VARIANT_ACTORS` などに行を足す）
- 変更内容（統合。fixture は既存の `session-application`（通知の fixture に頼らず、準備の Batch を先に進められる）。test は既存の `sessionApplicationApply.integration.test.ts` の形に合わせる）: persist（申請が承認されて参加者になる）、authorization（未ログインと、作成者・GM 以外の承認を拒む）、validation（形の正しくないセッション・参加者の ID を拒む。今の Action には ID の検証が無いので、`feedback/actions.ts` と同じく `isValidUlid` の検証を Action に足し、内側の TDD で作る）

### Review Checkpoint: Batch 7

- [x] `pnpm check` 通過
- [x] `pnpm typecheck`・`pnpm test:e2e-tools`・関係するテスト通過（品質ゲートは区切りでまとめる。区切り: Batch 9）
- [x] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 8: 辞退の既存の入口の契約（準備）

### Step 8-1. `withdrawFromSessionAction` の契約とテスト

- [x] 完了
  - case: `session-withdraw`（承認済み参加者。残りの席がトリガーで1つ戻ることも確かめる）、`session-withdraw-deny`（匿名・非参加者）、`session-withdraw-invalid`（空白だけ・201文字の辞退理由）
  - 件数を直書きしている `integrationExpectations.test.ts`・`testClassification.test.ts` も直した

- 満たす criteria: なし（台帳の準備）
- 対象ファイル: 契約・シナリオ、`src/app/(main)/sessions/[id]/__tests__/withdrawFromSession.integration.test.ts`（新規）、`db-test-files.json`、`scripts/e2e/integrationExpectations.ts`（申請の fixture の case の期待値。`APPLICATION_VARIANT_ACTORS` などに行を足す）
- 変更内容（統合。fixture は既存の `session-application`（通知の fixture に頼らず、準備の Batch を先に進められる）。test は既存の `sessionApplicationApply.integration.test.ts` の形に合わせる）: persist（参加者が辞退の状態になる）、authorization（未ログインと、そのセッションに参加していない人を拒む。辞退するのは Cookie の本人だけで、他人を指す経路は無い。`applyToSessionAction` の契約と同じ書き方）、validation（辞退の理由が空のときと200文字を超えるときを拒む。`withdrawSchema`）

### Review Checkpoint: Batch 8

- [x] `pnpm check` 通過
- [x] `pnpm typecheck`・`pnpm test:e2e-tools`・関係するテスト通過（品質ゲートは区切りでまとめる。区切り: Batch 9）
- [x] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 9: セッション作成の RPC の契約（準備）

### Step 9-1. `create_session_transaction` の契約とテスト

- [x] 完了
  - case: `session-create-rpc`（作成者）、`session-create-rpc-deny`（匿名・キーパーが作成者を名乗る本人不一致）、`session-create-rpc-atomic`（同じ利用者を2回招待し、参加者の主キー違反で全体が戻る）
  - rls は、日程の RPC の契約と同じく notApplicable にした（SECURITY DEFINER で、テーブルの RLS を評価する経路ではない）。未ログインの拒否は authorization で確かめる
  - 生成型が null を表せない引数は、`sessions/new/adapter.ts` の `CreateSessionRpcArgs` を書き出して使う

- 満たす criteria: なし（台帳の準備）
- 対象ファイル: 契約・シナリオ、`src/app/(main)/sessions/__tests__/createSessionTransaction.integration.test.ts`（新規）、`db-test-files.json`、`scripts/e2e/notificationIntegrationPolicy.ts`（case の期待値の行）
- 変更内容（統合。fixture は通知の fixture。test は既存の `sessionApplicationApply.integration.test.ts` の形に合わせる）: persist（セッションと参加者の行ができる）、authorization（`p_user_id` が本人でない呼び出しを拒む）、rls（未ログインでは呼べない）、atomicity（`game_sessions` の INSERT の後で失敗する入力（招待メンバーの重複など。招待メンバーの存在確認は INSERT より前なので使わない。`0020:333-351`）のとき、セッションも参加者も残らない。どの入力が INSERT の後で失敗するかは、この Step の最初に RPC の本文で確かめる）。セッションの ID は fixture が reserve して渡す

### Review Checkpoint: Batch 9

- [x] `pnpm check` 通過
- [x] 区切りのゲート: `pnpm quality:changed --base <Batch 6 の開始時の HEAD> --no-shadow` 通過（Batch 6〜9 をまとめる。落ちたら直すコミットを足して流し直す）
- [x] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 10: 参加の出来事の通知（申請・承認・追加）

### Step 10-1. 参加申請が届いた通知

- [x] 完了

- 満たす criteria: `notifications.create.application-received`
- 対象ファイル: `supabase/migrations/<タイムスタンプ>_notify_participation.sql`（新規。`create_notification` と `session_participants` のトリガー）、`src/app/(main)/sessions/__tests__/participationNotifications.integration.test.ts`（新規）、`scripts/e2e/db-test-files.json`、台帳、catalog の期待値、`scripts/e2e/notificationIntegrationPolicy.ts`（case の期待値の行）
- 変更内容: `applyToSessionAction` を申請者の JWT で呼び、作成者に1件できることを確かめる
- 実装メモ: 辞退した人の再申請（WITHDRAWN → PENDING の UPDATE）も申請なので、同じ case の2つ目の変種（`notify-creator-on-reapply`）で確かめた。通知の関数は `20261213090000_notify_participation.sql`。受け手のほかの利用者に通知が無いことは `readOtherUsersNotifications`（`integrationFixture.ts`）で確かめる

### Step 10-2. 承認の通知（調整中ならスケジュールの依頼だけ）

- [x] 完了

- 満たす criteria: `notifications.create.application-approved`, `notifications.create.schedule-requested-on-approval`
- 変更内容: `approveApplicationAction` を `schedule_phase` が CONFIRMED と ADJUSTING の2通りで呼ぶ

### Step 10-3. 参加者に追加された通知

- [x] 完了

- 満たす criteria: `notifications.create.participant-added`
- 変更内容: `createSessionAction` はセッションの ULID をサーバーの中で作るので、fixture の journal（reserve してから作る）と両立しない。代わりに、作成者の JWT で RPC `create_session_transaction` を、fixture が reserve した `p_game_session_id` と招待メンバーを渡して呼ぶ（台帳の入口は `rpc:create_session_transaction`）。招待された人にだけ1件でき、作成者にはできないことを確かめる。RPC が作る参加者の行（作成者と招待メンバー）は、Step 4-1 の options で呼ぶ前に reserve し、呼んだ後に journal に record する
- 実装メモ: RPC の補助関数を使うので、受け入れテストは `createSessionTransaction.integration.test.ts` に置いた

### Review Checkpoint: Batch 10

- [x] この Batch の criteria の受け入れテストがすべて通る
- [x] `pnpm check` 通過
- [x] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [x] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 11: 参加の出来事の通知（辞退・取り下げ・共通の決まり）

### Step 11-1. 辞退の通知と、取り下げでは作らないこと

- [x] 完了

- 満たす criteria: `notifications.create.participant-withdrawn`, `notifications.create.no-notice-on-application-withdrawal`
- 変更内容: 確定した参加者の `withdrawFromSessionAction`。申請者の `cancelApplicationAction` と、PENDING からの `withdrawFromSessionAction`
- 実装メモ: 取り下げの2つの経路は入口が違うので case を分けた（`notifications-create-no-notice-on-cancel`・`-on-pending-withdrawal`）。三角測量で、辞退の分岐を「WITHDRAWN になったら」と書くと申請中の辞退と再申請のテストが落ちることを確かめてから、CONFIRMED → WITHDRAWN に絞った

### Step 11-2. 自分には作らないことと、未読で始まること

- [x] 完了

- 満たす criteria: `notifications.create.no-self-notice`, `notifications.create.unread-on-create`
- 実装メモ: 自分には作らないことは、セッション作成の RPC で作成者自身の行（確定した参加者の INSERT）から本人あての通知ができないことで確かめる。通知の fixture の RPC の case は招待を1人入れる前提なので、招待ありの形にした（招待した人には届く）

### Review Checkpoint: Batch 11

- [x] この Batch の criteria の受け入れテストがすべて通る
- [x] `pnpm check` 通過
- [x] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [x] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 12: 中止の既存の入口の契約（準備）

### Step 12-1. `cancelSessionAction` の契約とテスト

- [x] 完了

- 満たす criteria: なし（台帳の準備）
- 対象ファイル: 契約・シナリオ、`src/app/(main)/sessions/[id]/__tests__/cancelSession.integration.test.ts`（新規）、`db-test-files.json`、`scripts/e2e/integrationExpectations.ts`（申請の fixture の case の期待値。`APPLICATION_VARIANT_ACTORS` などに行を足す）
- 変更内容（統合。fixture は既存の `session-application`（通知の fixture に頼らず、準備の Batch を先に進められる）。test は既存の `sessionApplicationApply.integration.test.ts` の形に合わせる）: persist（中止の状態になる）、authorization（未ログインと、作成者・GM 以外の中止を拒む）、validation（中止の理由が500文字を超えるときを拒む）
- 実装メモ: 申請の fixture には GM がいない（keeper_id は NULL）ので、成功は作成者、拒否は匿名・非参加者・確定した参加者で確かめた。契約は `e2e/ledger/contracts/session-cancel.json`、case は `scenarios/session-cancel.json`

### Review Checkpoint: Batch 12

- [x] `pnpm check` 通過
- [x] `pnpm typecheck`・`pnpm test:e2e-tools`・関係するテスト・`pnpm e2e:ledger:check --base <Batch 12 の開始時の HEAD>` 通過（品質ゲートは区切りでまとめる。区切り: Batch 13）
- [x] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 13: 状態の変更の既存の入口の契約（準備）

### Step 13-1. `updateSessionPhaseAction` の契約とテスト

- [x] 完了

- 満たす criteria: なし（台帳の準備）
- 対象ファイル: 契約・シナリオ、`src/app/(main)/sessions/[id]/__tests__/updateSessionPhase.integration.test.ts`（新規）、`db-test-files.json`、`scripts/e2e/integrationExpectations.ts`（申請の fixture の case の期待値。`APPLICATION_VARIANT_ACTORS` などに行を足す）
- 変更内容（統合。fixture は既存の `session-application`（通知の fixture に頼らず、準備の Batch を先に進められる）。test は既存の `sessionApplicationApply.integration.test.ts` の形に合わせる）: persist（許された遷移で状態が変わる）、authorization（作成者・GM 以外を拒む）、validation（`VALID_TRANSITIONS` に無い遷移を拒む）。`updateSessionPhaseAction` は `expectedUpdatedAt` を要る（`sessions/[id]/adapter.ts:294-308`）ので、fixture のセッションの `updated_at` を読んで渡す
- 実装メモ: 入力の検証には、許されない遷移（募集中 → 完了）に加えて、古い `updated_at`（楽観的ロックの競合）の拒否も入れた。契約は `e2e/ledger/contracts/session-phase.json`、case は `scenarios/session-phase.json`

### Review Checkpoint: Batch 13

- [x] `pnpm check` 通過
- [x] 区切りのゲート: `pnpm quality:changed --base <Batch 12 の開始時の HEAD> --no-shadow` 通過（Batch 12〜13 をまとめる。落ちたら直すコミットを足して流し直す）
- [x] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成
- 区切りのゲート: main（順番待ちのキュー）を取り込んだあと、`pnpm quality:changed --base 70586fb1 --no-shadow` が full-required で 531/531 通った（qualityId `bb3deebf88c3`）。それまでの3回は、道具のテストのワーカーとの通信のタイムアウト（2回）と専用環境の取り合い（1回）で落ちた。取り込んだキューのテストが子processの起動の遅さで時間切れになるのを `579df4cf` で直した

## Batch 14: セッションの状態の通知を作る

### Step 14-1. 日程が確定した通知

- [x] 完了

- 満たす criteria: `notifications.create.date-confirmed`
- 対象ファイル: `supabase/migrations/<タイムスタンプ>_notify_session_state.sql`（新規）、`src/app/(main)/sessions/__tests__/sessionStateNotifications.integration.test.ts`（新規）、台帳、`db-test-files.json`、catalog の期待値、`scripts/e2e/notificationIntegrationPolicy.ts`（case の期待値の行）
- 変更内容: `confirmScheduleTimeBlocksAction` で、確定と再編集の2回を確かめる
- 実装メモ: トリガーは `supabase/migrations/20261214090000_notify_session_state.sql` の `notify_session_state`（`game_sessions` の AFTER UPDATE OF `schedule_confirmed_at`, `session_phase`）。確定前の fixture は枠を持たないので、テストで1週間後の枠を作る。申請中の人には届かないことも確かめた

### Step 14-2. 中止の通知

- [x] 完了

- 満たす criteria: `notifications.create.session-cancelled`
- 変更内容: `cancelSessionAction`。確定した参加者と申請中の人に1件ずつでき、操作した本人にはできない。`updateSessionPhaseAction` で中止にした場合も同じになることを、別の case で確かめる（case の check は target と観点の組なので、入口が違えば case を分ける。`expectedUpdatedAt` には fixture のセッションの `updated_at` を読んで渡す）

### Review Checkpoint: Batch 14

- [x] この Batch の criteria の受け入れテストがすべて通る
- [x] `pnpm check` 通過
- [x] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [x] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成
- ゲート: `pnpm quality:changed --base 1777a0bc --no-shadow` が full-required で 535/535 通った（qualityId `1a38e585d0b1`）。状態の変更で中止にする case は日程が確定済みの fixture にし、確定した日時が変わったときだけ日程の通知を作る条件を外すとその case だけが落ちることを確かめた。レビューは必須・推奨0件（`docs/reviews/diff-review-2026-12-14.md`）。中止済みの卓で RPC を直接呼ぶと日程の通知が届く件は、RPC にフェーズの検査が無い既知の課題として最後に Issue にする

## Batch 15: 状態の変更（フィードバック）の既存の入口の契約（準備）

### Step 15-1. `updateStatusAction` の契約とテスト

- [x] 完了

- 満たす criteria: なし（台帳の準備）
- 対象ファイル: 契約・シナリオ、`src/app/(main)/feedback/__tests__/updateStatus.integration.test.ts`（新規）、`db-test-files.json`、`scripts/e2e/notificationIntegrationPolicy.ts`（case の期待値の行）
- 変更内容（統合。fixture は通知の fixture。test は既存の `sessionApplicationApply.integration.test.ts` の形に合わせる）: persist（状態が変わり、履歴が残る）、authorization（運営以外を拒む）、validation（知らない状態を拒む）
- 確かめること: 実 DB で状態の履歴ができる最初の case なので、後始末が履歴を `changed_at` の文字列で exact に消せること（PostgREST が返す表記のまま照合している。Batch 3 はモックでしか確かめていない）を、fixture の後始末の結果（cleanup が complete）で確かめる
- 実装メモ: 運営が NEW → IN_PROGRESS に変える成功、匿名・投稿者・非参加者の拒否、知らない状態の拒否を確かめた。統合テスト 80/80 で後始末も完了し、履歴を実 DB で消せることを確かめた。契約は `e2e/ledger/contracts/feedback-status.json`

### Review Checkpoint: Batch 15

- [x] `pnpm check` 通過
- [x] `pnpm typecheck`・`pnpm test:e2e-tools`・関係するテスト・`pnpm e2e:ledger:check --base <Batch 15 の開始時の HEAD>` 通過（品質ゲートは区切りでまとめる。区切り: Batch 17）
- [x] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 16: コメントの既存の入口の契約（準備）

### Step 16-1. `createCommentAction` の契約とテスト

- [x] 完了

- 満たす criteria: なし（台帳の準備）
- 対象ファイル: 契約・シナリオ、`src/app/(main)/feedback/__tests__/createComment.integration.test.ts`（新規）、`db-test-files.json`、`scripts/e2e/notificationIntegrationPolicy.ts`（case の期待値の行）
- 変更内容（統合。fixture は通知の fixture。test は既存の `sessionApplicationApply.integration.test.ts` の形に合わせる）: persist（コメントが保存される）、authorization（未ログインを拒む。一般の利用者は公式にできない）、validation（空や上限を超える本文を拒む）
- 実装メモ: 一般の利用者（outsider）と運営の2つの variant で、公式かどうかをサーバーが役割で決めることを確かめた。空白だけと1001文字を拒む。統合テスト 85/85。契約は `e2e/ledger/contracts/feedback-comment.json`

### Review Checkpoint: Batch 16

- [x] `pnpm check` 通過
- [x] `pnpm typecheck`・`pnpm test:e2e-tools`・関係するテスト・`pnpm e2e:ledger:check --base <Batch 15 の開始時の HEAD>` 通過（品質ゲートは区切りでまとめる。区切り: Batch 17）
- [x] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 17: フィードバック削除の既存の入口の契約（準備）

### Step 17-1. `deleteFeedbackAction` の契約とテスト

- [x] 完了

- 満たす criteria: なし（台帳の準備）
- 対象ファイル: 契約・シナリオ、`src/app/(main)/feedback/__tests__/deleteFeedback.integration.test.ts`（新規）、`db-test-files.json`、`scripts/e2e/notificationIntegrationPolicy.ts`（case の期待値の行）
- 変更内容（統合。fixture は通知の fixture。test は既存の `sessionApplicationApply.integration.test.ts` の形に合わせる）: persist（投稿が消える）、authorization（本人以外と、NEW でない投稿の削除を拒む）、validation（形の正しくない ID を拒む）
- 実装メモ: 匿名・非参加者・運営と、投稿者でも受付中でない投稿（fixture の状態を TRIAGED にする variant）の削除を拒む。統合テスト 91/91。契約は `e2e/ledger/contracts/feedback-delete.json`

### Review Checkpoint: Batch 17

- [x] `pnpm check` 通過
- [x] 区切りのゲート: `pnpm quality:changed --base <Batch 15 の開始時の HEAD> --no-shadow` 通過（Batch 15〜17 をまとめる。落ちたら直すコミットを足して流し直す）
- [x] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成
- 区切りのゲート: `pnpm quality:changed --base 5002e108 --no-shadow` が full-required で 551/551 通った（qualityId `2e045973ef1c`）

## Batch 18: フィードバックの通知

### Step 18-1. 状態が変わった通知

- [x] 完了

- 満たす criteria: `notifications.create.feedback-status-changed`
- 対象ファイル: `supabase/migrations/<タイムスタンプ>_notify_feedback.sql`（新規）、`src/app/(main)/feedback/__tests__/feedbackNotifications.integration.test.ts`（新規）、台帳、`db-test-files.json`、catalog の期待値、`scripts/e2e/notificationIntegrationPolicy.ts`（case の期待値の行）
- 変更内容: 運営の JWT で `updateStatusAction` を呼び、変わった後の状態が通知に入ることを確かめる

### Step 18-2. 公式のコメントの通知と、一般のコメントでは作らないこと

- [x] 完了

- 満たす criteria: `notifications.create.feedback-official-comment`, `notifications.create.no-notice-on-unofficial-comment`
- 実装の注意: 通知の `feedback_id` は、トリガーが受け取った値ではなく、そのコメントの `feedback_id` から引いて入れる（DB は `comment_id` と `feedback_id` の組の整合を縛らないため）

### Step 18-3. 投票した人には作らないこと

- [x] 完了

- 満たす criteria: `notifications.create.no-voter-notice`
- 変更内容: 投票した人に、状態とコメントの通知が無いことを確かめる（統合の通知は planned）
- 実装メモ: 投票した人（outsider）がいる fixture で、状態とコメントの受け入れテストが全利用者の通知を読み直すので、この2本に含めた。一般のコメントのテストはトリガーが無くても通るため、トリガーの `is_official` の条件を外すと落ちることを確かめた。統合テスト 94/94

### Review Checkpoint: Batch 18

- [x] この Batch の criteria の受け入れテストがすべて通る
- [x] `pnpm check` 通過
- [x] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [x] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成
- 品質ゲート: `pnpm quality:changed --base bddd13b7 --no-shadow` が full-required で 554/554 通った（qualityId `74671ff9e64e`）

## Batch 19: 通知の削除

### Step 19-1. 対象・受け手を消したら通知も消えること

- [x] 完了

- 満たす criteria: `notifications.lifecycle.feedback-deleted`, `notifications.lifecycle.target-deleted`, `notifications.lifecycle.recipient-deleted`
- 前提: `target-deleted`・`recipient-deleted` の受け入れテストは pgTAP の計画（`docs/plans/pgtap-quality-gate.md`）が終わってから書く。終わっていなければ、仕組みだけを作り、2件を Issue にする
- 対象ファイル: Step 1-1 のマイグレーション（外部キーの CASCADE）、`src/app/(main)/feedback/__tests__/feedbackNotifications.integration.test.ts`、`supabase/tests/notifications_lifecycle.test.sql`（新規。pgTAP の計画のあと）、`scripts/e2e/notificationIntegrationPolicy.ts`（case の期待値の行）
- 変更内容:
  - `feedback-deleted`（統合）: 準備として、状態が NEW の作成者の投稿に、運営の JWT で `createCommentAction`（公式コメント）を呼んで通知を作る（削除は NEW の本人の投稿だけ。`feedback/adapter.ts:509-524`）。そのあと投稿者の JWT で `deleteFeedbackAction` を呼び、コメントの通知が消えることを確かめる
  - `target-deleted`・`recipient-deleted`（pgTAP）: セッション・コメント・利用者の行を消すと、それを指す通知が消えることを確かめる
- 実装メモ: pgTAP の計画が終わっていないので、`feedback-deleted` だけを統合テストで書いた（準備で状態の通知2件とコメントの通知1件ができたことを確かめてから消す）。外部キーの CASCADE は Batch 1 のマイグレーションのまま。CASCADE を外すと削除そのものが外部キー（`SET NULL` なら通知の CHECK 制約）で失敗し、テストは削除の成功で落ちるので、崩して流す確認はしていない。`target-deleted`・`recipient-deleted` は Issue にする。統合テスト 95/95

### Step 19-2. 半年たった通知の削除

- [x] 完了

- 満たす criteria: `notifications.lifecycle.retention`
- 前提: Step 19-1 と同じ
- 対象ファイル: 同じマイグレーション、`supabase/tests/notifications_lifecycle.test.sql`（pgTAP の計画のあと）
- 変更内容: pg_cron の拡張・`purge_expired_notifications`・`cron.schedule`。最初に pg_cron が専用環境で使えるかを確かめる。180日を超えた行だけが消えることと、`cron.job` に毎日1回の job が登録されていることを pgTAP で確かめる（catalog の期待値は今、拡張機能も cron の job も見ていないので使わない）
- 実装メモ: `supabase/migrations/20261214130000_purge_expired_notifications.sql`。pg_cron は専用環境でエラー無く有効になった（catalog のずれは新しい関数だけ）。job は毎日 18:00 UTC（日本時間 3:00）。受け入れテストは pgTAP の計画のあとなので Issue にする

### Review Checkpoint: Batch 19

- [x] この Batch の criteria の受け入れテストがすべて通る（`lifecycle.target-deleted`・`lifecycle.recipient-deleted`・`lifecycle.retention` の3件は、pgTAP の計画が終わっていなければ Issue にする）
- [x] `pnpm check` 通過
- [x] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [x] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成
- 品質ゲート: `pnpm quality:changed --base a183401b --no-shadow` が full-required で 555/555 通った（qualityId `a8848e4af342`）

## Batch 20: 通知の読み出しと既読の権限

### Step 20-1. 通知を読む adapter と、ベル用の Route Handler

- [x] 完了

- 満たす criteria: `notifications.access.anon-cannot-read`, `notifications.access.read-own-only`
- 対象ファイル: `src/app/(main)/notifications/interface.ts`・`adapter.ts`（新規）、`src/app/api/notifications/summary/route.ts` と `__tests__/route.test.ts`（新規）、`src/app/(main)/notifications/notificationQueries.ts`（新規。`queryOptions` と注入できる `fetcher`。`feedbackQueries.ts` と同じ形）、`src/app/(main)/notifications/__tests__/notificationAccess.integration.test.ts`（新規）、台帳、`db-test-files.json`、`scripts/e2e/notificationIntegrationPolicy.ts`（case の期待値の行）
- 変更内容:
  - 最初に、統合の層から Route Handler の `GET` を呼べるか（`withIntegrationRequest` などで、利用者の Cookie を付けて呼べるか）を確かめる。前例は isolated だけ。呼べなければ、`route:`・`api:` の契約は isolated の case で確かめ、Batch 6 の isolated の fixture を使う
  - `listNotifications(userId)`: 対象を埋め込みで取る（操作した人の名前、セッション名、確定した日程、フィードバックの題名、コメントの本文）。`users` を指す外部キーが2本（受け手・操作した人）あるので、埋め込みは `actor:users!notifications_actor_id_fkey(...)` の形で外部キーを名指しする
  - `countUnread(userId)` と、Route Handler `GET /api/notifications/summary`（未ログインは 401）
  - 統合テスト: 未ログインと第三者が、他人あての通知を読めない（Route Handler と直接の SELECT の両方）

### Step 20-2. 1件を既読にする Action

- [x] 完了

- 満たす criteria: `notifications.access.mark-read-own-only`
- 対象ファイル: `src/app/(main)/notifications/actions.ts`・`__mocks__/actions.ts`（新規）、`.storybook/preview.ts`（`sb.mock` の登録）、`notificationAccess.integration.test.ts`、台帳、`scripts/e2e/notificationIntegrationPolicy.ts`（case の期待値の行）
- 変更内容: `markNotificationReadAction(id)`（UUID を Zod で検証。更新が0行なら `err`）。受け入れテストに加え、台帳の persist（本人の1件だけが既読になる）と validation（UUID でない ID を拒む）を統合で確かめる

### Step 20-3. まとめて既読にする Action と、直接の作成・書き換えを拒むこと

- [x] 完了

- 満たす criteria: `notifications.access.no-direct-create`, `notifications.access.no-content-edit`
- 変更内容:
  - `markAllNotificationsReadAction({ category })` を足す（`category` は Zod の enum）
  - 台帳の persist を統合で確かめる: 種類を指定すると、その種類の本人の未読だけが既読になり、ほかの種類の通知と他人の通知は変わらない。validation は知らない種類を拒むこと
  - 利用者の JWT で直接 INSERT すると 42501、`type`・`recipient_id`・`created_at` などの UPDATE も 42501 で変わらないことを確かめる
  - 台帳では、この2件を Action の契約の `rls` の観点として書く（付けられなければ `table:notifications` を target にできるか確かめる。未確認）

### Review Checkpoint: Batch 20

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [ ] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 21: 通知の行（文言と移る先）

### Step 21-1. セッションの通知の文言

- [x] 完了

- 満たす criteria: `notifications.display.application-received`, `notifications.display.application-approved`, `notifications.display.participant-added`, `notifications.display.participant-withdrawn`, `notifications.display.schedule-requested-on-approval`, `notifications.display.date-confirmed`, `notifications.display.session-cancelled`, `notifications.display.character-sheet-requested`, `notifications.display.actor-deleted`
- 対象ファイル: `src/app/(main)/notifications/buildNotificationView.ts`（新規）と内側のテスト、`_components/NotificationRow/NotificationRow.tsx`・`styles.ts`・`NotificationRow.stories.tsx`・`NotificationRow.test.tsx`（受け入れ。コンポーネントの層）
- 変更内容: 種類ごとのアイコンと地の色はモックの `types` に合わせる。日程の2行目は「12月5日（土） 13:00～18:00」（JST）。時刻の表示（今日「10:24」、昨日「昨日 21:40」、それより前「11月30日」）はモックに合わせる（criteria には無い）

### Step 21-2. フィードバックの通知の文言

- [x] 完了

- 満たす criteria: `notifications.display.feedback-status-changed`, `notifications.display.feedback-comment`
- 変更内容: 状態の言葉は、通知に持たせた状態（`status-kept-on-notice`）の `FeedbackStatuses` の label。コメントの先頭は CSS の1行省略で出す

### Step 21-3. 未読の表示

- [x] 完了

- 満たす criteria: `notifications.display.unread-label`

### Step 21-4. 押したときに移る先

- [x] 完了

- 満たす criteria: `notifications.link.application-received`, `notifications.link.schedule-requested`, `notifications.link.other-session`, `notifications.link.feedback`
- 対象ファイル: `src/app/(main)/notifications/notificationHref.ts`（新規）、NotificationRow
- 変更内容: 参加申請 `/sessions/{id}/applications`、スケジュールの依頼 `/sessions/{id}/schedule/availability`、そのほかのセッション `/sessions/{id}`、フィードバック `/feedback/{id}`

### Review Checkpoint: Batch 21

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [ ] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 22: 通知の画面（外枠と並び）

前提: ## 10「今週の境目」「件数が多いとき」が決まっていること。

### Step 22-1. ページ、未ログイン、並び順、日ごとのまとまり

- [x] 完了

- 満たす criteria: `notifications.access.guest-page-login-required`, `notifications.list.order-newest`, `notifications.list.group-today-yesterday`, `notifications.list.group-this-week`, `notifications.list.show-more`
- 対象ファイル:
  - 新規: `src/app/(main)/notifications/page.tsx`・`loading.tsx`・`error.tsx`・`viewModel.ts`・`styles.ts`、`_components/NotificationsContent/NotificationsContent.tsx`・`NotificationList.tsx`
  - Story: `NotificationsPage.stories.tsx`（`Pages/Notifications/一覧`）、`loading.stories.tsx`
  - テスト: `.storybook/tests/notifications-page.spec.ts`、台帳（page・loading・error の render）
- 変更内容:
  - 未ログインなら `LoginRequired`（`profile/page.tsx` と同じ形）
  - 左の列に「通知の種類」と件数、半年で消える旨の説明（モックのとおり）
  - Story: PC・スマホ、未読あり、未読0件、通知0件、読み込み中、エラー、未ログイン

### Review Checkpoint: Batch 22

- [x] この Batch の criteria の受け入れテストがすべて通る
- [x] `pnpm check` 通過
- [x] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [x] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 23: 通知の画面（絞り込みと空の表示）

### Step 23-1. 種類と「未読だけ / すべて」の絞り込み

- [x] 完了

- 満たす criteria: `notifications.list.default-unread`, `notifications.list.filter-category`, `notifications.list.filter-all`, `notifications.list.filter-unread`, `notifications.list.filter-in-url`, `notifications.a11y.filter-pressed`
- 対象ファイル: `src/app/(main)/notifications/searchParams.ts`（新規）、`_components/NotificationFilters.tsx`、そのテスト（`withNuqsTestingAdapter` で URL を与える）
- 注意: 受け入れの層を comp にしているのは、絞り込みをクライアントで行う前提だから。Batch 20 の前に「件数が多いとき」を決め、絞り込みをサーバーで行うことになったら、`list.default-unread`・`list.filter-*` の層を統合（読み出しの結果）と Storybook（URL と表示）に見直し、この表と対応表を直す

### Step 23-2. 空の表示

- [x] 完了

- 満たす criteria: `notifications.list.empty`, `notifications.list.empty-unread`, `notifications.list.empty-unread-show-all`

### Review Checkpoint: Batch 23

- [x] この Batch の criteria の受け入れテストがすべて通る
- [x] `pnpm check` 通過
- [x] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [x] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 24: 通知の画面（既読にする）

前提: ## 10「失敗したときのエラーの出し方」が決まっていること。

### Step 24-1. 種類の中で「すべて既読にする」

- [x] 完了

- 満たす criteria: `notifications.list.mark-all-read-in-category`, `notifications.list.mark-all-read-disabled`
- 対象ファイル: NotificationsContent、`NotificationsPage.stories.tsx`、`.storybook/tests/notifications-page.spec.ts`

### Step 24-2. 行を押すと既読になること、失敗したら戻すこと

- [x] 完了

- 満たす criteria: `notifications.list.open-marks-read`, `notifications.read.rollback-on-failure`, `notifications.read.error-message`
- 変更内容: `useOptimistic` で先に既読を出す。失敗の Story は `beforeEach` で `mocked(markNotificationReadAction).mockResolvedValue(err(...))`。「未読の件数も元に戻る」は、左の列の種類ごとの件数と、Story で QueryClient に値を入れたベルのバッジで確かめる

### Step 24-3. 押して移ったあとに戻っても既読のまま

- [x] 完了

- 満たす criteria: `notifications.list.open-marks-read-persists`
- 対象ファイル: `e2e/isolated/notifications.spec.ts`（新規）、`e2e/pages/notifications-page.ts`（新規。Step 6-1 から移した）、台帳、`scripts/e2e/notificationIsolatedPolicy.ts`（case の期待値の行）

### Review Checkpoint: Batch 24

- [x] この Batch の criteria の受け入れテストがすべて通る
- [x] `pnpm check` 通過
- [x] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [x] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 25: ヘッダーのベル（PC）

前提: ## 10「バッジの件数の上限表示」が決まっていること。

### Step 25-1. ベルとバッジ、未ログインでは出さないこと

- [x] 完了

- 満たす criteria: `notifications.bell.badge-count`, `notifications.bell.no-badge-when-zero`, `notifications.bell.badge-cap`, `notifications.a11y.bell-name`, `notifications.access.guest-no-bell`
- 対象ファイル:
  - 新規: `src/components/blocks/NotificationBell/NotificationBell.tsx`・`useNotificationSummary.ts`・`styles.ts`・`NotificationBell.stories.tsx`・`NotificationBell.test.tsx`
  - 変更: `src/app/(main)/_components/DesktopHeader/DesktopHeader.tsx`（UserMenu の左）、`DesktopHeader.test.tsx`（`createQueryTestWrapper` で包む）、`.storybook/components/StoryQueryProvider.tsx`（必要なら、Story ごとに summary の値を入れる口）
- 変更内容:
  - `useNotificationSummary` が `notificationQueries.ts` の query（キー `['notifications', 'summary']`）を使う。fetcher は props で受け取らない（ヘッダーに fetcher を渡す経路が無く、同じキーを fetcher の違う部品が使うと結果が揺れる）
  - Story と部品のテストでは、QueryClient に `setQueryData(['notifications', 'summary'], …)` で値を入れる。ページの Story で値を入れなければ取得は失敗し、ベルはバッジなしで描かれる
  - 画面を移るたびの取り直しは、`pathname` を見る effect を1か所（`useNotificationSummary` を呼ぶ側の1つ、PC とスマホで共有）に置き、`refetch` を呼ぶ。既定の `staleTime`（60秒、`queryClient.ts`）には頼らない
  - 未ログインでは `enabled: false` で取得しない。取得に失敗したらバッジを出さない

### Step 25-2. PC のパネル

- [x] 完了

- 満たす criteria: `notifications.bell.panel-latest-five`, `notifications.bell.panel-to-list`, `notifications.a11y.panel-escape`, `notifications.bell.mark-all-read`
- 対象ファイル: `src/components/blocks/NotificationBell/NotificationPanel.tsx`（新規）、stories、`.storybook/tests/notification-bell.spec.ts`
- 変更内容: 幅400。見出し「通知 未読 N件」、「すべて既読にする」、行（NotificationRow の詰めた形）、「すべての通知を見る」。「すべて既読にする」は先に query の値を書き換え、失敗したら戻す

### Review Checkpoint: Batch 25

- [x] この Batch の criteria の受け入れテストがすべて通る
- [x] `pnpm check` 通過
- [x] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [x] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 26: ヘッダーのベル（スマホと画面の往復）

### Step 26-1. スマホではベルから通知の画面へ移る

- [x] 完了

- 満たす criteria: `notifications.bell.mobile-to-list`
- 対象ファイル: `src/components/blocks/GlobalHeader/index.tsx`（アバターの左にベルのリンク）、test・stories、`.storybook/tests/notification-bell.spec.ts`（mobile のビューポート）
- 変更内容: PC と同じ未読のバッジを付け、アクセシブル名は「通知（未読 N件）」（0件なら「通知」）。件数は Step 25-1 の query を共有する。`GlobalHeader.test.tsx` を `createQueryTestWrapper` で包む

### Step 26-2. 画面を移ると件数が増え、既読は再読み込み後も残る

- [x] 完了

- 満たす criteria: `notifications.bell.count-on-navigation`, `notifications.bell.mark-all-read-persists`
- 対象ファイル: `e2e/isolated/notification-bell.spec.ts`（新規）、台帳（ベルの surface の契約）、`scripts/e2e/notificationIsolatedPolicy.ts`（case の期待値の行）

### Review Checkpoint: Batch 26

- [x] この Batch の criteria の受け入れテストがすべて通る
- [x] `pnpm check` 通過
- [x] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [x] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 27: キャラシの登録を促す依頼（RPC と Action）

前提: 「キャラシが未登録のプレイヤーがいないときのボタン」と「失敗したときのエラーの出し方」は決まった（`notifications.decision.remind-no-targets`・`remind-day-boundary`・`error-at-top`）。

### Step 27-1. 依頼の RPC と Action

- [x] 完了

- 満たす criteria: `notifications.create.character-sheet-requested`, `notifications.access.remind-gm-only`
- 対象ファイル:
  - 新規: `supabase/migrations/<タイムスタンプ>_request_character_sheets.sql`、`src/app/(main)/sessions/[id]/__tests__/requestCharacterSheets.integration.test.ts`
  - 変更: `src/app/(main)/sessions/[id]/adapter.ts`・`actions.ts`（`requestCharacterSheetsAction`）・`__mocks__/actions.ts`、`src/db/types.ts`、catalog の期待値、台帳（rpc と action）、`db-test-files.json`
- 変更内容: RPC は `is_session_manager` で確かめ、だめなら 42501。Action も `isSessionManager` で先に拒む

### Step 27-2. 同じセッションでは1日1回まで

- [x] 完了

- 満たす criteria: `notifications.remind.once-per-day`, `notifications.remind.no-targets-rejected`
- 変更内容: 日付は日本時間で区切る。促す相手が0人なら `NO_PENDING_PLAYERS` で拒否し、その日の回数を使わない（同じ日にあとで未登録の人が出れば促せる）。同じ日の2回目は `ALREADY_REQUESTED_TODAY` で拒否され、通知が増えない。台帳の atomicity は、書き込みの前の拒否では確かめられないので、同じセッションで2回を同時に呼んでも、通知が1組（受け手ごとに1件）しかできないこと（advisory lock とトランザクション）で確かめる

### Review Checkpoint: Batch 27

- [x] この Batch の criteria の受け入れテストがすべて通る
- [x] `pnpm check` 通過
- [x] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [x] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 28: キャラシの登録を促すボタン

### Step 28-1. セッション詳細の「登録を促す」ボタン

- [ ] 完了

- 満たす criteria: `notifications.access.remind-button-gm-only`, `notifications.remind.sent`, `notifications.remind.no-targets-disabled`, `notifications.remind.once-per-day-message`, `notifications.remind.error-message`
- 対象ファイル: `src/app/(main)/sessions/[id]/_components/ParticipantsSection/RequestCharacterSheetsButton.tsx`（新規）と stories・test、`ParticipantsSection` 本体、`viewModel.ts`、`.storybook/tests/` の spec、台帳（surface）
- 変更内容: 見た目はモックの SessionsDetail ボードに従う（手元の部品にはボタンが見当たらない。キャンバスで確かめる）

### Review Checkpoint: Batch 28

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [ ] 入口・契約を変えたら `pnpm e2e:ledger:update` を流し、`e2e/ledger/pending-baseline.json`・`inventory.generated.json` の更新をコミットに含める（古いままだと `STALE_BASELINE_ITEM`・`STALE_ARTIFACT`）
- [ ] `/review-diff` 実行（最終 Batch なので必須）
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

---

## criteria と Step の対応（active 75件。planned 4件は末尾）

層: 統合 = DB を通す統合テスト、comp = コンポーネント（jsdom）、SB = Storybook、iso = isolated E2E。ID の先頭の `notifications.` は省く。

| criteria ID | kind | 層 | Step |
|---|---|---|---|
| access.guest-no-bell | behavior | comp | 25-1 |
| access.guest-page-login-required | behavior | SB | 22-1 |
| access.anon-cannot-read | authorization | 統合 | 20-1 |
| access.read-own-only | authorization | 統合 | 20-1 |
| access.mark-read-own-only | authorization | 統合 | 20-2 |
| access.no-direct-create | authorization | 統合 | 20-3 |
| access.no-content-edit | authorization | 統合 | 20-3 |
| access.remind-gm-only | authorization | 統合 | 27-1 |
| access.remind-button-gm-only | behavior | comp | 28-1 |
| bell.badge-count | behavior | comp | 25-1 |
| bell.badge-cap | behavior | comp | 25-1 |
| bell.no-badge-when-zero | behavior | comp | 25-1 |
| bell.count-on-navigation | behavior | iso | 26-2 |
| bell.panel-latest-five | behavior | SB | 25-2 |
| bell.panel-to-list | behavior | SB | 25-2 |
| bell.mobile-to-list | behavior | SB（mobile） | 26-1 |
| bell.mark-all-read | behavior | SB | 25-2 |
| bell.mark-all-read-persists | behavior | iso | 26-2 |
| list.order-newest | behavior | comp | 22-1 |
| list.group-today-yesterday | behavior | comp | 22-1 |
| list.group-this-week | behavior | comp | 22-1 |
| list.show-more | behavior | comp | 22-1 |
| list.filter-category | behavior | comp | 23-1 |
| list.default-unread | behavior | comp | 23-1 |
| list.filter-all | behavior | comp | 23-1 |
| list.filter-unread | behavior | comp | 23-1 |
| list.filter-in-url | behavior | comp | 23-1 |
| list.empty | behavior | comp | 23-2 |
| list.empty-unread | behavior | comp | 23-2 |
| list.empty-unread-show-all | behavior | comp | 23-2 |
| list.mark-all-read-in-category | behavior | SB | 24-1 |
| list.mark-all-read-disabled | behavior | SB | 24-1 |
| list.open-marks-read | behavior | SB | 24-2 |
| list.open-marks-read-persists | behavior | iso | 24-3 |
| display.application-received | behavior | comp | 21-1 |
| display.application-approved | behavior | comp | 21-1 |
| display.participant-added | behavior | comp | 21-1 |
| display.participant-withdrawn | behavior | comp | 21-1 |
| display.schedule-requested-on-approval | behavior | comp | 21-1 |
| display.date-confirmed | behavior | comp | 21-1 |
| display.session-cancelled | behavior | comp | 21-1 |
| display.character-sheet-requested | behavior | comp | 21-1 |
| display.feedback-status-changed | behavior | comp | 21-2 |
| display.feedback-comment | behavior | comp | 21-2 |
| display.actor-deleted | behavior | comp | 21-1 |
| display.unread-label | behavior | comp | 21-3 |
| link.application-received | behavior | comp | 21-4 |
| link.schedule-requested | behavior | comp | 21-4 |
| link.other-session | behavior | comp | 21-4 |
| link.feedback | behavior | comp | 21-4 |
| remind.sent | behavior | SB | 28-1 |
| remind.no-targets-disabled | behavior | comp | 28-1 |
| create.application-received | invariant | 統合 | 10-1 |
| create.application-approved | invariant | 統合 | 10-2 |
| create.schedule-requested-on-approval | invariant | 統合 | 10-2 |
| create.participant-added | invariant | 統合 | 10-3 |
| create.participant-withdrawn | invariant | 統合 | 11-1 |
| create.no-notice-on-application-withdrawal | invariant | 統合 | 11-1 |
| create.date-confirmed | invariant | 統合 | 14-1 |
| create.session-cancelled | invariant | 統合 | 14-2 |
| create.character-sheet-requested | invariant | 統合 | 27-1 |
| create.feedback-status-changed | invariant | 統合 | 18-1 |
| create.feedback-official-comment | invariant | 統合 | 18-2 |
| create.no-notice-on-unofficial-comment | invariant | 統合 | 18-2 |
| create.no-self-notice | invariant | 統合 | 11-2 |
| create.no-voter-notice | invariant | 統合 | 18-3 |
| create.unread-on-create | invariant | 統合 | 11-2 |
| lifecycle.feedback-deleted | invariant | 統合 | 19-1 |
| lifecycle.target-deleted | invariant | DB（pgTAP。別の計画が前提） | 19-1 |
| lifecycle.recipient-deleted | invariant | DB（pgTAP。別の計画が前提） | 19-1 |
| lifecycle.retention | invariant | DB（pgTAP。別の計画が前提） | 19-2 |
| read.rollback-on-failure | behavior | SB | 24-2 |
| read.error-message | behavior | SB | 24-2 |
| remind.once-per-day-message | behavior | SB | 28-1 |
| remind.error-message | behavior | SB | 28-1 |
| a11y.bell-name | constraint | comp | 25-1 |
| a11y.filter-pressed | constraint | comp | 23-1 |
| a11y.panel-escape | constraint | SB | 25-2 |
| remind.once-per-day | constraint | 統合 | 27-2 |
| remind.no-targets-rejected | constraint | 統合 | 27-2 |

planned（この計画では作らない。`no-trigger-operation-yet`）: `create.feedback-merged`、`display.feedback-merged`、`create.schedule-requested-on-reschedule`、`display.schedule-requested-on-reschedule`

## 未決定事項（## 10）と決める時期

| 項目 | 決める時期 | 理由 |
|------|-----------|------|
| 通知の画面の件数が多いときの扱い | Batch 20 の前 | adapter の読み方と、絞り込みの実行場所が決まる |
| 「今週」と「それより前」の境目 | Batch 22 の前 | 日ごとのまとまりの作り方 |
| 既読にする操作・促す操作が失敗したときのエラーの出し方 | Batch 24 の前 | 戻したあとの表示の作り方（Step 25-2・28-1 でも使う） |
| バッジの件数の上限表示 | Batch 25 の前 | consistency.md は「9+」と決めている（要件への指摘 10） |
| 取り下げと再申請を繰り返したときの申請の通知 | 運用で問題が出たとき | 今は1回ごとに作る。同じ申請者・同じセッションで短い間隔の重複を作らない決まりにするか |

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---------|------|
| `supabase/migrations/…_recreate_notifications.sql` | テーブル・enum・RLS・権限 |
| `supabase/migrations/…_notify_participation.sql` | `create_notification` と参加のトリガー |
| `supabase/migrations/…_notify_session_state.sql` | 日程確定・中止のトリガー |
| `supabase/migrations/…_notify_feedback.sql` | フィードバックのトリガー、半年の削除 |
| `supabase/migrations/…_request_character_sheets.sql` | キャラシの依頼の RPC |
| `e2e/fixtures/notification.ts` | 統合・isolated の通知 fixture |
| `scripts/e2e/notificationIntegrationPolicy.ts` | 通知 fixture の照合の決まり |
| `e2e/pages/notifications-page.ts` | page object |
| `e2e/isolated/notifications.spec.ts`・`notification-bell.spec.ts` | 永続と画面移動の受け入れテスト |
| `src/app/(main)/notifications/page.tsx`・`loading.tsx`・`error.tsx`・`loading.stories.tsx`・`NotificationsPage.stories.tsx` | ページ |
| `src/app/(main)/notifications/interface.ts`・`adapter.ts`・`viewModel.ts`・`actions.ts`・`__mocks__/actions.ts`・`notificationQueries.ts`・`searchParams.ts`・`styles.ts` | データと Action と query |
| `src/app/api/notifications/summary/route.ts` と `__tests__/route.test.ts` | ベルの読み出し |
| `src/app/(main)/notifications/buildNotificationView.ts`・`notificationHref.ts` | 文言と移る先 |
| `src/app/(main)/notifications/_components/*`（NotificationsContent・NotificationList・NotificationFilters・NotificationRow） | 画面の部品と Story・テスト |
| `src/app/(main)/notifications/__tests__/*` | 内側のテスト・統合テスト |
| `src/app/(main)/sessions/__tests__/participationNotifications.integration.test.ts`・`sessionStateNotifications.integration.test.ts` | 作る仕組みの受け入れテスト |
| `src/app/(main)/feedback/__tests__/feedbackNotifications.integration.test.ts` | 同上 |
| `src/app/(main)/sessions/[id]/__tests__/requestCharacterSheets.integration.test.ts` | 同上 |
| `src/components/blocks/NotificationBell/*` | ヘッダーのベル（Bell・Panel・hook・styles・stories・test） |
| `src/app/(main)/sessions/[id]/_components/ParticipantsSection/RequestCharacterSheetsButton.tsx` と stories・test | 促すボタン |
| `.storybook/tests/notifications-page.spec.ts`・`notification-bell.spec.ts`・促すボタンの spec | Storybook の受け入れテスト |
| `e2e/ledger/contracts/notifications*.json`・`e2e/ledger/scenarios/notifications*.json` | 台帳 |
| `supabase/tests/notifications_lifecycle.test.sql` | 削除の連鎖と半年の削除（pgTAP） |
| 既存の入口の統合テスト（`approveApplication`・`withdrawFromSession`・`createSessionTransaction`・`cancelSession`・`updateSessionPhase`・`updateStatus`・`createComment`・`deleteFeedback` の `*.integration.test.ts`）と契約・シナリオ | Batch 7〜9・12〜13・15〜17 の台帳の準備 |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `src/db/types.ts`、`src/db/enum.ts` | 新しいテーブルと enum |
| `scripts/e2e/environmentCatalogExpected.ts` | DB の期待値（各マイグレーションと同時に直す） |
| `e2e/fixtures/fixtureSchema.ts`・`fixtureChildren.ts`・`fixtureCleanup.ts`・`fixtureCleanupRelations.ts`・`actors.ts`・`test.ts` | 通知の資源と運営の actor |
| `src/__tests__/helpers/integrationFixture.ts` | `withNotificationIntegrationFixture` |
| `scripts/e2e/integrationSchema.ts`・`evidence/vitest.ts` と各テスト | fixture の種類と照合 |
| `scripts/e2e/db-test-files.json`、`e2e/ledger/fixtures.json` | 登録 |
| `.storybook/preview.ts` | `sb.mock` に notifications の actions を足す |
| `src/app/(main)/_components/DesktopHeader/DesktopHeader.tsx`・test | ベルを置く |
| `src/components/blocks/GlobalHeader/index.tsx`・test・stories | スマホのベル（リンク） |
| `src/app/(main)/sessions/[id]/actions.ts`・`adapter.ts`・`viewModel.ts`・`__mocks__/actions.ts`・`ParticipantsSection` | キャラシの依頼 |
| `scripts/e2e/integrationExpectations.ts`・`scheduleCheckExpectations.ts`・`scheduleCheckEvidence.ts`・`e2e/fixtures/legacySessionCleanup.ts` | 通知の fixture の照合と後始末 |
| `src/app/(main)/_components/DesktopHeader/DesktopHeader.test.tsx`、`src/components/blocks/GlobalHeader` の test | QueryClient で包む |
| `RouteErrorScreens.stories.tsx`・`route-error-screens.spec.ts` | 通知の画面の error |
| `.skillshare/skills/gen-test/SKILL.md` | pgTAP の層の注意を、別の計画を指すように直す |
| 既存の契約（申請・申請の取り下げ・日程の確定） | 通知の case を、既存の `persist` の requirement に結ぶ（同じ契約に同じ観点を2つ書かない） |
| `.claude/requirements/requirements-notifications.md` | 関連する計画と、下の指摘の反映（`/requirements` で行う） |

## 検証方法

### 自動テスト

```bash
pnpm vitest <対象ファイル>                                        # 内側の TDD
pnpm test:e2e-tools                                               # fixture・照合の変更（Batch 1〜6）
pnpm e2e:verify:changed --base <比較元> --no-shadow               # 統合・isolated
pnpm quality:changed --base $(git merge-base origin/main HEAD)    # PR の前に全件 shadow で1回
```

- 要件定義書の active な criteria が、すべて受け入れテストで満たされていること。入口が無くて書けない criteria は、ID と理由を Issue にし、PR の本文に書く
- ヘッダーにボタンが増えるので、旧 E2E（role とアクセシブル名で探すもの）と既存のページの Story に影響が出うる。PR の前の全件の品質ゲートで確かめる

### 手動テスト

- [ ] ローカルで2人のアカウントを使い、申請 → ベルの件数 → パネルから申請の画面へ移る → 承認 → 申請者のベル、を確かめる
- [ ] 通知の画面で種類と「未読だけ / すべて」を切り替え、再読み込みでも保たれること（PC・スマホ）
- [ ] スマホの幅でベルが通知の画面へのリンクになること
- [ ] リモートの DB に適用する前に `notifications` の行が0件であることをユーザーと確かめ、適用後に型を再生成して差分が無いこと

## 要件への指摘

計画を立てて見つかった、要件定義書の不足と矛盾。

反映済み（2026-12-12）:

- 状態変更の通知は、変わった後の状態を持たせる（`status-kept-on-notice`）
- 件数はベルが画面を移るたびに取り直す（`count-refresh-on-navigation` を直した）
- 統合と再調整の通知は planned（`no-trigger-operation-yet`）
- 削除の invariant は pgTAP で確かめる（gen-test の層の表にも足した）
- 却下の通知を範囲外にする理由を直した
- テーブルの作り直しを decision にした（`recreate-table`）
- 操作した人が退会したら「退会したユーザー」と出す（`actor-deleted` と criteria を足した）

残り（計画のレビューのあとに `/requirements` で直す）:

8. **スケジュールの依頼の受け手。** 「確定した参加者それぞれ」には観戦者も入る。`src/lib/availability/scheduleMembers.ts` の決まりとそろえる
9. **「スマホの幅」の範囲。** ベルがリンクになるのは GlobalHeader（lg 未満）なので、タブレットの幅でもパネルは出ない
10. **バッジの上限は統一ルールで決まっている。** consistency.md の「10件以上は 9+」で、## 10 の該当行は決定済みにできる
11. **モックにあって criteria に無いもの。** 種類ごとの件数、時刻の表示、パネルの見出しの「未読 N件」。必要なら criteria にする
