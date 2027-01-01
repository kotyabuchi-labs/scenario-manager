# プッシュ通知（Web Push） 実装計画

## Context

アプリの通知は、サイトを開いてベルを見るまで気づけない。サイトを開いていなくても、PC・Android・ホーム画面に追加した iPhone の OS の通知で知らせる。

- 要件: [requirements-settings-push.md](../../.claude/requirements/requirements-settings-push.md)（criteria 28件）
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92（ボード AppSettings・AppSettingsMobile・PushNotifications・PushNotificationsMobile。2027-01-01 20:30 JST にユーザーが承認）

仕組みの流れ:

```
通知の行ができる（既存のトリガー・RPC） ─ DB のトリガー ─┐
10分ごとの Bot の定期処理（リマインダー） ─ RPC ────────┤
                                                        ▼
                                   push_deliveries（送る予定と送った記録。届け先ごとに1行）
                                                        ▼
                       1分ごとの Bot の定期処理: 残りの数を見る → 1件ずつ別の実行に分ける
                                                        ▼
                          （1件ごと）取り出す → 文を作る → 暗号化 → ブラウザの会社の配信サーバーへ
                                                        ▼
                              public/sw.js が受け取り、OS の通知を出す（見ている間はベルを更新）
```

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| 送信する場所 | Bot の Worker の1分ごとの定期処理（今の `* * * * *`）に足す | 2分以内に届けるには10分ごとでは足りない。無料プランの Cron はアカウントで5本、今3本で、新しい本数を使わずに済む。アプリは service role の鍵を持たない方針なので、送信は Bot に置く |
| 送る予定の持ち方 | 表 `push_deliveries` に、届け先ごとに1行を先に作る。出来事は `notifications` の INSERT のトリガー、リマインダーは Bot の10分ごとの処理から RPC で足す | 通知の行を作る処理（トリガー・RPC）が多く、作る側を1つずつ直さずに済む。`(subscription_id, event_key)` の一意制約と、取り出すときの印で、二重に送らないことを DB で守れる |
| 取り出しと二重送信 | `claim_push_delivery()` が期限内の1件を `FOR UPDATE SKIP LOCKED` で取り出し、`claimed_at` を付けて返す。届いていないと分かる失敗だけ印を外して送り直す（429・5xx は Retry-After に従い、無ければ5分後、長くても60分後。通知の中身を読めなければ1分後。鍵が合わず暗号化できなければ60分後）。返事が来なかったものは送り直さない | Discord の DM（`claimNotifications`）と同じ考え方。2回届くより、まれに届かないほうを選ぶ（`settings.push.once`） |
| 期限 | 行に `expires_at` を持つ。出来事は24時間、開始のリマインダーは開始時刻、毎日 20:00 の2種類はその日の終わり。過ぎた行は取り出さない。配信サーバーへの TTL も同じ時刻までにする | 長く止まったあとに古い通知がまとめて出るのを防ぐ。電源を切っていた端末には期限まで配信サーバーが預かる |
| 1回に送る数 | 定期処理は残りの数を1回で読み、最大20件まで、1件ごとに自分の Worker の別の入口 `PushSender` を `ctx.exports` で呼ぶ。取り出しも `PushSender` の中で1件ずつ行う | 無料プランは1回の実行に CPU 10ms で、暗号化は1件 約1.2〜2.5ms（Node での実測）。まとめて送ると超える。Cloudflare の文書では CPU と外部への呼び出しの上限は実行ごとで、入口の呼び出しは1つの要求から32回まで。CPU の数え方が想定と違って途中で打ち切られても、取り出していない行は残り、次の1分に続く。同時に開ける接続（6本）は呼び出し元と共有なので、5件ずつ送る。入口の呼び出しも外部への呼び出しに数えるので、「頼まれた削除」の予算からは、送った数と数を読む1回を引く |
| 送信のライブラリ | `@block65/webcrypto-web-push` 2.0.0 | Web Crypto だけで動き、Cloudflare Workers に対応と明記。今の標準（RFC 8291・8292）で、Apple にも通る。`web-push` は Node の API（createECDH・https）に頼る。`@pushforge/builder` も同じことができるが、CLI や鍵の道具まで入っていて大きい |
| 届け先の表 | `push_subscriptions`（endpoint は一意、鍵2つ、user_id）。利用者のロールには表の権限を一切付けず、本人専用の RPC（登録・削除・確認）だけを通す | endpoint を知っていると送信先として使えるので、本人にも読ませない。別の利用者が同じ endpoint で登録したら、古い行を消して新しい行を作る。前の人あての未送信が新しい人に渡らない（`settings.push.one-owner`） |
| ブラウザと届け先の結び付け | 登録した行の ID を HttpOnly の Cookie（オンにしてから400日。ブラウザの上限）に入れる。オンにするときは、古い Cookie の行があれば消す。アプリ設定を開いて、ブラウザに登録があるのにサーバーではオフなら、ブラウザの登録を取り消す | 設定を開いたとき、サーバーの描画の時点でオンかどうかが分かる。既存の `discordLoginMarker` と同じ形。Cookie だけが消えても、表示と実際の受け取りが食い違ったままにならない |
| ログアウトで止める | Action がサインアウトの前に Cookie の行を消す。未ログインになっていた・行がもう無いときはそのまま続け、通信や DB の失敗だけを「ログアウトできませんでした」にする。画面からのログアウトでは、成功のあとにブラウザの登録も取り消す | 行を消せば `/logout` を直接開いたときも止まる。ログインが切れていて行を消せないときは、ブラウザの登録の取り消しで止まる |
| ログアウトの範囲 | `signOut` を `scope: 'local'` にし、ログアウトするのは使っているブラウザだけにする | 今は既定の `global` で、PC でログアウトするとスマホも一緒にログアウトする。スマホで通知を受け取る人には、PC のログアウトで通知の先が開けなくなる（ユーザー決定 2027-01-01） |
| スイッチがオンの条件 | 「DB に本人の行がある」「ブラウザの許可がある」「ブラウザに登録がある」の全部 | どれか1つが欠けても届かないため |
| endpoint の検査 | https で2048文字以内、1人20台まで（超えたら古いものから消す）。送信時は転送先を追わない | 登録する値は利用者が自由に書ける。配信サーバーのホストの一覧で絞ると、ブラウザが新しいホストに変えたときに使えなくなる。1人あたりの数を絞れば悪用の余地は小さい |
| トリガーの失敗 | `enqueue_push_deliveries` は `SECURITY DEFINER`・`SET search_path = ''`・`REVOKE EXECUTE` にし、中の失敗は `WARNING` にして元の操作を通す | 例外をそのまま出すと、参加の承認や日程の確定ごと取り消される。プッシュ通知の不具合で本来の操作を止めない |
| 設定の並び | 「プッシュ通知」の欄は、Discord のまとまりの外に置く | 2027-01-01 のユーザーの指示で、Discord DM通知は「Discord 連携」のまとまりに入る（Google ログインのスレッドが担当）。先に develop に入ったほうに合わせて取り込む |
| 種類 | `notification_channel` に `WEB_PUSH`、`notification_opt_out_kind` に7つ（`PARTICIPATION`・`SESSION_REQUEST`・`DATE_DECISION`・`SESSION_CHANGE`・`VIDEO`・`APPLICATION`・`FEEDBACK`）を足し、DM と同じ `notification_opt_outs` に持つ | 既存の表と RLS がそのまま使える。DM の型は `DISCORD_DM_KINDS` で絞ったままにする。通知の型 → 種類の対応は DB の関数1か所に置き、対応の無い型があればテストが落ちるようにする |
| 出来事の文 | `buildNotificationView.ts` の文を作る部分を `src/lib/notificationText.ts` に移し、画面と Bot で共有する。入力は両方が満たす最小の型にし、セッション名は引数で渡す | 同じ文にする約束（`settings.push.content`）を、二重に書かずに守る。招待・GMの交代・見送り・外れたの4種類は、画面では本人の権限の計算列 `left_session_name` を使うが、Bot の権限では NULL になるので、Bot はセッションの名前を直接読んで渡す |
| 押したときの先 | 新しい Route Handler `/notifications/[id]/open` が、本人の権限で通知を読み、既読にして `notificationHref` の先へ移す。先が無い・読めない・未ログインなら `/notifications` へ | 移る先は「今その人が読めるか」で変わる。Bot は全部読めるので、Bot で決めると読めない画面に送ってしまう。リマインダーは対象がはっきりしているので、先を直接持たせる |
| 見ている間 | `sw.js` が、見えている画面に知らせて返事を待つ（1秒）。返事があり Safari・iOS でなければ、OS の通知を出さない。画面はベルの要約を取り直す | `settings.decision.push-not-while-viewing`。トップページのようにベルが無い画面では返事が来ないので、OS の通知を出す |
| `sw.js` の置き場所 | `public/sw.js`（素の JavaScript、import なし、fetch は扱わない） | 静的ファイルなので Worker の呼び出しを使わない。画面の読み込みには関わらせない |
| 鍵（VAPID） | 公開鍵は `src/lib/webPush/vapidPublicKey.ts` に定数で置く。秘密鍵は Bot の secret `VAPID_PRIVATE_KEY` だけに置く | 公開鍵はブラウザに配るもので、秘密ではない。ビルドの変数にすると2か所の設定がずれうる。署名の連絡先（subject）にはサイトの URL を使い、メールアドレスは載せない |
| 鍵が無い・合わないとき | Bot は取り出す前に鍵の有無を確かめ、無ければエラーを記録して何もしない | 取り出してから失敗すると、その通知が失われる |

## 前提条件

- 要件定義書: `.claude/requirements/requirements-settings-push.md`（新形式、状態は確定）
- 台帳と fixture:
  - 足す入口: `action:` 3つ（プッシュ通知をオンにする・オフにする・種類を保存する）、`api:src/app/(main)/notifications/[id]/open/route.ts#GET`、RPC、プッシュ通知の欄の `surface:`。契約は、それぞれの入口を足す Step で書く
  - 統合は既存の `notification` の fixture（actor 7種類）で足りる。case ごとに `notificationIntegrationPolicy.ts` へ1行足す。isolated は `notification-inbox` と、`settings-discord-dm.spec.ts` が使う fixture を使う
  - 実際の配信サーバー（Google・Apple）には、テストからつながない。Chromium に push を直接渡す口（CDP の `ServiceWorker.deliverPushMessage`）で `sw.js` を動かし、登録は `PushManager` を差し替えて確かめる
- リモートの DB への適用: この計画では適用せず、リリースのとき（`/release`）に適用する。足すのは enum の値・表・関数・トリガーだけで、今の本番のコードは opt-out を `channel = 'DISCORD_DM'` で絞って読むため、適用後もそのまま動く。enum の値を足すファイルと使うファイルは分ける
- CI の区切り: Batch 3（1〜3。ここでドラフトの PR を作る）、Batch 5（4〜5）、Batch 7（6〜7）
- ユーザーの操作: 鍵の組を作り、秘密鍵を Cloudflare に登録する（Batch 5 まで。スマホでもできるよう、ブラウザの中だけで鍵を作るページと手順を渡す。秘密鍵は会話・リポジトリに載せない）

---

## Batch 1: DB

### Step 1-1. enum の値を足す

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `supabase/migrations/<番号>_add_web_push_kinds.sql`
- 変更内容: `notification_channel` に `WEB_PUSH`、`notification_opt_out_kind` に7つの値を足すだけ

### Step 1-2. 届け先と送る予定の表・関数・トリガー

- [x] 完了

- 満たす criteria: なし（準備。守りの確認は Step 3-1・5-1・5-3 の統合テスト）
- 対象ファイル: `supabase/migrations/<番号>_add_push_notifications.sql`
- 変更内容:
  - `push_subscriptions`: `subscription_id` uuid、`user_id`（users の削除で連鎖）、`endpoint` 一意、`p256dh`、`auth`、`created_at`。RLS 有効、利用者のロールの権限なし
  - `push_deliveries`: `delivery_id` uuid、`user_id`（連鎖）、`subscription_id`（削除で NULL）、`event_key`、`notification_id`（連鎖。リマインダーは NULL）、`payload` jsonb（リマインダーの題・本文・先。出来事は NULL）、`expires_at`、`available_at`（この時刻から送ってよい。一時的な失敗のあと先へ延ばす。延ばさないと、同じ実行の中で取り直し続け、ほかの通知が送れない）、`claimed_at`、`created_at`。`(subscription_id, event_key)` 一意。`notification_id` か `payload` のどちらか一方だけを持つ CHECK。RLS 有効、権限は service_role だけ
  - 本人専用の RPC: `save_push_subscription(p_endpoint, p_p256dh, p_auth)`（同じ人の同じ endpoint は鍵だけ更新、別の人の行は消して作り直す、20台まで）、`delete_push_subscription(p_subscription_id)`、`has_push_subscription(p_subscription_id)`
  - `push_kind_of(notification_type)`: 通知の型 → 種類
  - トリガー `enqueue_push_deliveries`（`notifications` の AFTER INSERT）: 受け手の届け先のうち、その種類を断っていないものに行を足す
  - service_role 専用の RPC: `count_pending_push_deliveries()`、`claim_push_delivery()`、`enqueue_push_reminders(p_reminders jsonb)`（断っていない届け先に足す。同じ利用者に同じ `event_key` の行が1つでもあれば足さない。オフにしてオンに戻しても、同じリマインダーが2回出ないようにするため）
  - 7日を過ぎた `push_deliveries` を毎日消す定期処理（`purge_expired_notifications` と同じ形）

### Step 1-3. 型と照合の期待値

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `src/db/types.ts`、`scripts/e2e/environmentCatalogExpected.ts`、`e2e/fixtures/fixtureCleanupRelations.ts`、`scripts/e2e/fixtureCleanupRelations.test.ts`、`src/app/(main)/settings/adapter.ts`、`src/workers/discord-bot/notifications/{types,repository}.ts`
- 変更内容: enum が11種類に広がるので、DM の読み出しと Bot の `DmKind` を DM の4種類に絞る（絞らないと型が合わない）。`tdd-workflow.md` の「DB のスキーマを変えるとき」の手順。`pnpm e2e:environment:check` で実際の値を確かめる（クラウドで流せなければ `local-integration-repro` の手順、それも無理なら CI で確かめる）

### Review Checkpoint: Batch 1

- [x] `pnpm check`・`pnpm typecheck`・直した `scripts/e2e/` のテストが通過、`pnpm e2e:ledger:check --base $(git merge-base origin/develop HEAD)`。区切りでまとめる（区切り: Batch 3）
- [x] `/review-diff` 実行・指摘修正
- [x] レビュー通過後にコミット作成

## Batch 2: 「プッシュ通知」の欄とブラウザの状態

### Step 2-1. ブラウザの状態を読んで見せる

- [x] 完了

- 満たす criteria: `settings.push.unsupported`, `settings.push.iphone-add-first`, `settings.push.device-label`, `settings.push.blocked`, `settings.push.unblocked`
- 対象ファイル: `src/lib/webPush/pushEnvironment.ts`（端末とブラウザの見分け）、`_components/usePushPermission.ts`、`_components/PushSection.tsx`（Story・テスト）、`_components/PushBlockedGuide.tsx`（Story）、`_components/styles.ts`、`AppSettings.tsx`、`sections.ts`
- 変更内容: 非対応 → iPhone で未追加 → ブロック中 → 押せる、の順に決める。許可の変化は Permissions API の `change` と、画面に戻ったときの読み直しで拾う。サーバーの描画では判定できないので、判定が済むまでスイッチを押せない状態にする。欄をアプリ設定につなぐところまで行い、切り替えは Batch 3 で足す（先に部品だけを作ると未使用の検査で止まるため）

### Review Checkpoint: Batch 2

- [x] 受け入れテストが通る
- [x] `pnpm check`・`pnpm typecheck`・`pnpm check:deps`・`pnpm check:unused`・`pnpm check:unused-prod`・変えたところのテスト・台帳の検査。区切りでまとめる（区切り: Batch 3）
- [x] `/review-diff` 実行・指摘修正
- [x] レビュー通過後にコミット作成

## Batch 3: オン・オフの保存

### Step 3-1. 届け先の登録・削除

- [x] 完了

- 満たす criteria: `settings.push.own-only`, `settings.push.one-owner`
- 対象ファイル: `src/app/(main)/settings/{pushActions,pushAdapter}.ts`、`_components/pushSchema.ts`、`__mocks__/pushActions.ts`、`.storybook/preview.ts`、`src/lib/webPush/subscriptionCookie.ts`、`__tests__/push.integration.test.ts`、`scripts/e2e/db-test-files.json`、`scripts/e2e/notificationIntegrationPolicy.ts`、台帳
- 変更内容: `enablePush(subscription)`（保存して Cookie を付ける）と `disablePush()`（Cookie の行を消して Cookie も消す）

### Step 3-2. 切り替える

- [x] 完了

- 満たす criteria: `settings.push.ask-permission`, `settings.push.permission-pending`, `settings.push.per-browser`, `settings.push.persists`, `settings.push.save-failure`, `settings.push.a11y-switches`
- 対象ファイル: `_components/usePushSubscription.ts`、`PushSection.tsx`、`viewModel.ts`、`src/lib/webPush/vapidPublicKey.ts`、`public/sw.js`（登録に要る最小の形）、`e2e/isolated/settings-push.spec.ts`、`e2e/pages/` の設定の page object、台帳
- 変更内容: 許可を求める → `sw.js` を登録 → ブラウザに登録 → 保存。iOS は押した直後にしか許可を求められないので、許可の前に通信を挟まない。保存に失敗したら表示を戻し、ブラウザの登録も取り消す。返事が届かないときは `confirmRepeatableSave` で同じ endpoint を送り直す（同じ endpoint の保存は何度でも同じ結果になり、Cookie も送り直しの応答で付く）

### Review Checkpoint: Batch 3

- [x] 受け入れテストが通る（統合は `pnpm test:integration:local`、流せなければ CI。isolated は PR の CI で確かめる）
- [x] `pnpm check`・`pnpm typecheck`・`pnpm check:deps`・`pnpm check:unused`・`pnpm check:unused-prod`・変えたところのテスト・台帳の検査
- [x] `/review-diff` 実行・指摘修正
- [x] レビュー通過後にコミット作成
- [ ] push してドラフトの PR を作り、CI が通過（区切り）

## Batch 4: ログアウトと種類のスイッチ

### Step 4-1. ログアウトで止める

- [x] 完了

- 満たす criteria: `settings.push.logout-stops`
- 対象ファイル: `src/app/(auth)/logout/actions.ts`、`__tests__/actions.test.ts`、`src/hooks/useLogout.ts`、`e2e/isolated/logout.spec.ts`、ログアウトの要件定義書（範囲が決まったら decisions に書く）
- 変更内容: 決定事項の「ログアウトで止める」「ログアウトの範囲」のとおり

### Step 4-2. 行とアイコンの共有

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `_components/DiscordDmKindRow.tsx` → `NotificationKindRow.tsx`、`DiscordDmKindIcon.tsx` → `NotificationKindIcon.tsx`、Story、使う側
- 変更内容: 2つ目の使い手ができるので、届け先によらない部品にする。名前が変わると台帳の `surface:` の ID が変わるため、着手の前に契約待ちの件数を数え、参照を同じコミットで付け替える

### Step 4-3. 種類を保存する

- [x] 完了

- 満たす criteria: `settings.push.kind-save`, `settings.push.kind-persists`, `settings.push.kind-save-failure`
- 対象ファイル: `_components/PushKindList.tsx`（Story・テスト）、`_components/pushKinds.ts`、`_components/usePushKinds.ts`、`pushActions.ts`、`viewModel.ts`、`__tests__/push.integration.test.ts`、`e2e/isolated/settings-push.spec.ts`、台帳
- 変更内容: 既存の `saveDiscordDmKind` を、届け先の種類を引数に取る形にして共有する。11種類を「参加するセッション」「主催するセッション」「フィードバック」に分けて並べる。`useDiscordDmSettings.ts` の種類の保存と同じ処理は共有のフックにする

### Review Checkpoint: Batch 4

- [x] 受け入れテストが通る
- [x] `pnpm check`・`pnpm typecheck`・`check:deps`・`check:unused`・変えたところのテスト・台帳の検査。区切りでまとめる（区切り: Batch 5）
- [ ] `/review-diff` 実行・指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 5: 出来事を届ける

### Step 5-1. 送る予定を作る・取り出す

- [x] 完了

- 満たす criteria: `settings.push.kind-delivery`
- 対象ファイル: `src/workers/discord-bot/push/__tests__/push.integration.test.ts`、`scripts/e2e/db-test-files.json`、`scripts/e2e/notificationIntegrationPolicy.ts`、台帳
- 変更内容: すべての `notification_type` に種類の対応があること、断った種類に行ができないこと、ヘッダーの通知の行は断っていても作られること、トリガーの中が失敗しても元の操作が通ることを確かめる

### Step 5-2. 文を共有する

- [x] 完了

- 満たす criteria: `settings.push.content`
- 対象ファイル: `src/lib/notificationText.ts`（新規）、`src/app/(main)/notifications/buildNotificationView.ts`、両方のテスト
- 変更内容: 文を作る部分だけを移す。画面の文は変えない（既存のテストを期待値を変えずに通す）

### Step 5-3. 送る

- [x] 完了

- 満たす criteria: `settings.push.deliver-event`, `settings.push.once`, `settings.push.gone-removed`
- 対象ファイル: `src/workers/discord-bot/push/{run,repository,send,message}.ts` とテスト、`src/workers/discord-bot/{index,env,schedules}.ts`（1分ごとの処理の名前と説明を、2つの仕事に合わせて直す）、`channels/requestedDeletion.ts`、`notifications/__tests__/delivery.integration.test.ts` と同じ形の `push/__tests__/push.integration.test.ts`、`src/__tests__/helpers/discordBotNetwork.ts`（偽の配信サーバー）、`scripts/e2e/` の統合の登録、`wrangler.jsonc`（secret の名前と Cron の説明）、`package.json`、`pnpm-lock.yaml`
- 変更内容: 鍵を確かめる → 残りの数だけ `PushSender` を呼ぶ → 1件取り出す → 通知の中身を読む → 文を作る → 暗号化して送る。201 は完了、404・410 は届け先を消す、429・5xx は印を外す、そのほかは記録して送り直さない。1件の例外でほかの件を止めない。統合テストで `worker.scheduled` を動かし、2回動かしても1回しか送らないこと、404・410 のあと届け先が消えて次から送られないこと、セッション名を本人が読めない4種類でも文が出ることを確かめる。急ぎ（urgency: high）で送る（Android が眠っている間も2分以内に出すため）。本文は配信の上限（3993バイト）に収まる長さで切る。endpoint と鍵はログに出さない

### Review Checkpoint: Batch 5

- [x] 受け入れテストが通る
- [x] `pnpm check`・`pnpm typecheck`・`check:deps`・`check:unused`・変えたところのテスト・台帳の検査
- [x] `/review-diff` 実行・指摘修正
- [x] レビュー通過後にコミット作成
- [ ] push して PR の CI が通過（区切り）

## Batch 6: 受け取る・押す

### Step 6-1. OS の通知とアイコン

- [x] 完了

- 満たす criteria: `settings.push.icon`, `settings.push.while-viewing`
- 対象ファイル: `public/sw.js`、`src/__tests__/serviceWorker.test.ts`、`src/app/(main)/_components/MainLayoutContent/PushMessageListener.tsx`（テスト）、`MainLayoutContent.tsx`、`public/icons/icon-192.png`・`icon-512.png`、`src/app/apple-icon.png`、`e2e/isolated/push-receive.spec.ts`、`biome.json`・`knip.jsonc`（要れば）
- 変更内容: アイコンはファビコンの絵から作り直す（256px までしか元が無ければ、元の `mascot.svg` から同じ構図で書き出す）。中身が壊れた push でも、既定の文で通知を出す（出さないと iOS が登録を取り消すため）

### Step 6-2. 押したときの先

- [x] 完了

- 満たす criteria: `settings.push.open`
- 対象ファイル: `src/app/(main)/notifications/[id]/open/route.ts` とテスト、`wrangler.jsonc`（`run_worker_first` に `/notifications/*`）、`e2e/isolated/push-receive.spec.ts`、台帳
- 変更内容: 他人の通知の ID では既読にせず `/notifications` へ移す。移る先はこのアプリの中だけにする。開くと既読になるので、`<Link>` から使わない（先読みで既読になる）ことをコメントに残す

### Review Checkpoint: Batch 6

- [x] 受け入れテストが通る（isolated は PR の CI で確かめる）
- [x] `pnpm check`・`pnpm typecheck`・`check:deps`・`check:unused`・変えたところのテスト・台帳の検査。区切りでまとめる（区切り: Batch 7）
- [x] `/review-diff` 実行・指摘修正
- [x] レビュー通過後にコミット作成

## Batch 7: リマインダーと仕上げ

### Step 7-1. リマインダー

- [ ] 完了

- 満たす criteria: `settings.push.deliver-reminder`, `settings.push.reminder-content`, `settings.push.reminder-open`
- 対象ファイル: `src/workers/discord-bot/notifications/{plan,run,repository,types}.ts`、`push/reminderMessage.ts`、テスト
- 変更内容: `plan.ts` を「誰に・何のリマインダーか」を決める部分と、DM の形にする部分に分け、前半をプッシュ通知でも使う。プッシュ通知の分は `enqueue_push_reminders` の1回の呼び出しで足し、送るのは1分ごとの処理に任せる。DM の条件と文は変えない。DB の呼び出しが1回増えて無料プランの上限まで余裕が無くなるので、`MAX_DISCORD_REQUESTS` を34から32に下げる（既存のテストを期待値を変えずに通す）

### Step 7-2. プライバシーポリシー

- [ ] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `src/app/(main)/privacy/_components/content.ts`、`.claude/requirements/requirements-privacy.md`、関連するテスト
- 変更内容: 集める情報（通知の届け先と受け取る種類）、Cookie の用途、通知の配信で使う外部のサービス（利用者のブラウザの提供元。中身は暗号化して渡す）、保存期間、改定日

### Step 7-3. 最終確認

- [ ] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `.claude/requirements/requirements-settings-push.md`、この計画書（削除）
- 変更内容: 決めたことが要件定義書に入っているかを確かめ、criteria とテストの対応を確かめる。計画全体の差分の重複を見る

### Review Checkpoint: Batch 7

- [ ] 受け入れテストが通る
- [ ] `pnpm check`・`pnpm typecheck`・`check:deps`・`check:unused`・`check:unused-prod`・変えたところのテスト・台帳の検査
- [ ] `/review-diff` 実行（必須）・指摘修正
- [ ] レビュー通過後にコミット作成
- [ ] push して PR の CI が通過（区切り）。`/pr-artifact` で構成図を付ける

---

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---------|------|
| `supabase/migrations/<番号>_add_web_push_kinds.sql`・`<番号>_add_push_notifications.sql` | enum の値／表・関数・トリガー |
| `public/sw.js` | push を受け取り、OS の通知を出す |
| `src/lib/webPush/{pushEnvironment,subscriptionCookie,vapidPublicKey}.ts` | 端末の見分け・Cookie・公開鍵 |
| `src/lib/notificationText.ts` | 通知の文（画面と Bot で共有） |
| `src/app/(main)/settings/{pushActions,pushAdapter}.ts`・`__mocks__/pushActions.ts` | 保存 |
| `src/app/(main)/settings/_components/` の `PushSection`・`PushBlockedGuide`・`PushKindList`・`usePush*`・`pushKinds`・`pushSchema` | 設定の欄 |
| `src/app/(main)/_components/MainLayoutContent/PushMessageListener.tsx` | 見ている間にベルを更新する |
| `src/app/(main)/notifications/[id]/open/route.ts` | 押したときに既読にして移す |
| `src/workers/discord-bot/push/` | 送信とリマインダーの文 |
| `src/app/(main)/settings/__tests__/push*.integration.test.ts`・`e2e/isolated/{settings-push,push-receive}.spec.ts`・`src/__tests__/serviceWorker.test.ts` | テスト |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `src/db/types.ts`・`scripts/e2e/environmentCatalogExpected.ts`・`e2e/fixtures/fixtureCleanupRelations.ts` とテスト | DB の変更に合わせる |
| `src/app/(main)/settings/{adapter,viewModel}.ts`・`_components/{AppSettings,sections,styles,DiscordDm*}` | 欄を足し、行を共有する |
| `src/app/(auth)/logout/actions.ts`・`src/hooks/useLogout.ts` | 届け先を消す |
| `src/app/(main)/notifications/buildNotificationView.ts` | 文を `src/lib/` に移す |
| `src/workers/discord-bot/{index,env,schedules}.ts`・`channels/requestedDeletion.ts`・`notifications/*` | 送信とリマインダー |
| `public/icons/*`・`src/app/apple-icon.png` | ファビコンの絵にそろえる |
| `wrangler.jsonc`・`.storybook/preview.ts`・`package.json` | 登録 |
| `src/app/(main)/privacy/_components/content.ts`・`requirements-privacy.md` | 集める情報など |

## リリースで行うこと（リリース Issue に足す）

- マイグレーション2件を、アプリと Bot より先に適用する（ユーザーの承認が要る）
- Bot の secret `VAPID_PRIVATE_KEY` を、Bot を出す前に登録する（名前と場所だけを書く）
- 出したあと、Bot の1分ごとの処理と `PushSender` の CPU 時間・エラーを Cloudflare で確かめ、1回に送る数を見直す

## 範囲外にしたもの

- ブラウザが自分で届け先を変えたとき（`pushsubscriptionchange`）の自動の登録し直し: 起きるのはまれで、起きたらスイッチがオフに見えるので、オンにし直せば直る

## 検証方法

### 自動テスト

- 手元: `pnpm check`・`pnpm typecheck`・変えたところのテスト（`src/app/(main)/settings`・`src/app/(main)/notifications`・`src/app/(auth)/logout`・`src/workers/discord-bot`・`src/__tests__/serviceWorker.test.ts`・直した `scripts/e2e/`）
- 手元に残す検査: 共有 seed の spec が設定・ログアウト・通知を確かめていれば、その spec だけ。Bot の依存が増えるので、`wrangler deploy --dry-run` で Bot がまとまること
- 全体: PR の CI と、develop の6時間ごとの全件（手元では流さない）
- 要件定義書の active な criteria 29件が、すべて受け入れテストで満たされていること（不足として残すものは ID と理由を Issue にする）

### 手動テスト（実機。本番に出したあとに、ユーザーに頼む）

- [ ] PC の Chrome: サイトを閉じて、2分以内に届く。押すと対象の画面が開く
- [ ] Android の Chrome: 届く。アイコンの位置と、ブロックを解除する場所の案内が合っている
- [ ] iPhone: ホーム画面に追加 → ログイン → オン → 届く。アイコンがファビコンの絵になる
- [ ] ログアウトしたブラウザに届かない
