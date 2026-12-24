# 登録済みの利用者へのDiscord DM通知の確認

## Context

DM通知に未回答の登録済みの利用者が Discord でログインしても、確認の画面が出ない（2026-12-23 に本番で確認）。新規登録の3手順目とプロフィール設定のスイッチは #236 で公開したが、登録済みの人向けのダイアログは残っていた（Issue #38）。

[認証・初回ログインの計画](auth-onboarding-discord-dm.md) の Batch 4・15・20・21・22・28 のうち、このダイアログに要る分だけを切り出す。終わったら、元の計画の「先行して実装した範囲」に反映し、この計画書は消す。

- 要件: [requirements-auth.md](../../.claude/requirements/requirements-auth.md) の 5.4・6・7・8
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 の `DialogsDiscordDM`（右側の「Discordの通知」。幅600相当、閉じるボタンと「戻る」は無い）

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| ログインした目印 | OAuth の code 交換が成功したとき、callback が HttpOnly の Cookie に本人の Auth ID（`auth.users` の ID）を入れる。画像の同期より前に出し、同期の失敗に左右されないようにする。共通レイアウトは「Cookie の ID がいまの本人と同じ」かつ「DB で未回答」のときだけダイアログを出す | 公開時点でログイン中の人には Cookie が無いので出ない（`auth.dm.wait-for-login`）。別のアカウントでは ID が合わないので出ない |
| 目印の署名 | しない。元の計画の署名鍵（`DISCORD_DM_PROMPT_SIGNING_KEY`）は使わない | Cookie が決めるのは、本人の画面に確認を出すかどうかだけ。書き換えても、できるのは自分の確認を出す・消すことだけで、回答も他人の情報も変わらない。鍵の管理と、鍵が無いときの失敗を増やさない |
| 目印の期限と後始末 | Supabase の認証 Cookie と同じ400日。ログアウトのときに消し、回答のときは消さない | 回答せずにブラウザーを閉じても、開き直せば確認が出る。回答済みかは DB が決める。共用の端末に認証の ID を残さないよう、ログアウトでは消す（ログインし直せば出し直される） |
| 初回答の保存 | 新しい RPC `answer_current_user_discord_dm(p_enabled)`。`discord_dm_answered_at IS NULL` を条件に本人の行を1文で更新し、保存したら true、回答済みなら false を返す。未登録は P0002 | 複数のタブから同時に送っても、行のロックと条件の再評価で1件だけが成功する（`auth.dm.concurrent-answer`）。設定画面の `set_current_user_discord_dm` は何度でも上書きする操作なので、分けておく |
| 開いたまま別の人に替わったとき | 画面を出したときのアプリの利用者 ID（`users.user_id`。目印の Auth ID とは別）を回答に添え、Action がいまの本人と比べる。違えば保存せず、画面を取り直す | 前の人に出した確認を、後からログインした人の回答にしない（`auth.dm.account-isolation`）。Action の中の認証情報は1つなので、RPC に ID を渡す必要は無い。同じ人の別セッションは区別しない（回答する人は同じ） |
| 失敗の理由 | Action は次の3つのどれかと文言を返す。本人の確認は `getCurrentUserId()` を使う。`already-answered`: 回答済み／`viewer-changed`: 未ログイン・未登録・利用者 ID の不一致・RPC の 42501 と P0002／`failed`: 認証や DB の障害 | 画面の動きが3通りに分かれる（閉じられるようにする・画面を取り直す・留まって再試行）。別のタブでログアウトした人を `failed` にすると、再試行も必ず失敗し、閉じられない画面に残ってしまう |
| 応答が届かなかったとき | 保存できたか分からないことを伝え、同じ回答ボタンで再試行する。保存済みなら `already-answered` になる。別の回答を押していた場合に備え、`already-answered` の文言で、いまの設定の確認と変更が設定の「通知」でできると案内する | 重ねて送っても二重に保存されないので、再試行がそのまま確認になる |
| 共通の部品 | 説明と回答の2ボタンを `src/components/blocks/DiscordDmConsent/` に移し、登録の3手順目と共有する | 2つ目の使い手が現れた。説明の文言を1か所にする |
| ダイアログの置き場所 | `(main)/_components/DiscordDmPrompt/` に作り、`MainLayoutContent` の `SignupModalWrapper` の隣（`AuthPromptProvider` の内側）に置く | 新規登録のダイアログと同じ階層。抽出器はこの内側の操作を surface として追えないので、契約の対象は `function:…#DiscordDmPrompt` にする |
| 開閉の持ち主 | 登録済みなら常に `key={userId}` で部品を置き、`needsAnswer` を渡す。開くのは「まだ閉じておらず、`needsAnswer` か回答済みのエラーを表示中」のとき | 保存のあとにレイアウトが取り直されても、閉じる動きが途中で切れず、再び開かず、エラーが読む前に消えない |
| フォーカス | 開いたときは質問の見出し（登録の3手順目と同じ）。回答済みと分かったら「閉じる」へ移す | 入力欄が無い。押したボタンが消えるとフォーカスを失う |
| 適用の順番 | マイグレーションは関数を1つ足すだけなので、**マージの前**に本番へ適用する（ユーザーの確認を取る） | main に入ると自動でデプロイされる。先に適用しても、いまのアプリには影響が無い |

## 前提条件

- 要件定義書: 上の新形式の文書。criteria は足さない。上の「目印」「別の人に替わったとき」「失敗の理由」の決定を decisions に足す
- 台帳と fixture:
  - 足す入口は、Action 1つ・RPC 1つ。ダイアログは `function:` を対象に契約を書く。契約・case・共通要件の判定は、入口を作る Step で書く（共通要件は下の表）
  - 統合テストは `notification` の fixture（`creator-only`・`outsider`・`anonymous`）、isolated は `notification-inbox`（`applicant`）を使う。どちらも未回答の登録済みの利用者を持つので、fixture は足さない
  - isolated では Discord の認証を通せないので、テストが目印の Cookie を入れる。callback が Cookie を出すことは、callback の単体テストで確かめる
- リモートの DB への適用: 途中では適用せず、PR をマージする前に1回、確認を取ってから適用する
- ゲートの区切り: Batch 1〜4 を Batch 4 でまとめる（全件は PR の CI に任せる）

### 新しい Action・RPC の共通要件と証拠

新しい入口では不足を増やせない（`NEW_COMMON_CRITERIA_PENDING`）。認可と不変条件の要件には、統合テストの証拠が必ず要る。

| 要件（`common.error.*`） | Action | RPC |
|---|---|---|
| `action-reason` | 単体: 3つの理由を返し分ける | 対象外（画面から直接呼ばない） |
| `auth-distinction` | 単体: 未ログイン・認証の障害・未登録・取得の障害 | 統合: 未ログインは 42501、未登録は P0002 |
| `authorization-unknown`・`precondition-read` | 統合: 認証の障害と本人の取得の障害のそれぞれで、行が変わらない | 統合: 未ログインでは行が変わらない（本人の確認は同じ SQL の中で行う） |
| `retry-duplicate` | 統合: 保存後にもう一度送っても、設定も回答日時も変わらない | 同左 |
| `zero-affected` | 単体: RPC の false を失敗にする | 統合: 回答済みは false |
| `write-result`・`safe-response`・`diagnostic-log` | 単体: 失敗を成功にしない・内部の文を返さない・記録を残す | 統合: NULL は 23502 で失敗し、行が変わらない。記録は Action が残すので、RPC では対象外 |
| `atomic-operation`・`destructive-compensation` | 対象外（書き込みは1文だけ・後片付けの削除をしない） | 同左 |

- 障害は、`withIntegrationRequest` の本人確認が済んだあと、操作の間だけ該当の通信（`/auth/v1/user`、`rpc/get_current_user`）を失敗させて起こす。
- 未登録は、テストが所有する行の `auth_user_id` を一時的に外して作り、必ず戻す。

## 範囲外

- 登録側の統合テストがそろうまで結べない `auth.dm.save-accept`・`save-decline`・`atomic-answer`・`default-off`・`no-implicit-consent`（登録・確認・設定やBotの連携など、ほかの入口にも当てはまる約束のため。確認側のテストは書く）
- 本人の取得に失敗したときの表示（`auth.signup.lookup-failure`・Issue #218）。取得に失敗したらダイアログは出さず、次の表示で確かめ直す
- Bot の送信（`auth.dm.delivery-opt-in`）

---

## Batch 1: 初回答の保存

見積もり 18 ファイル・450 行（うち台帳3・件数や型の期待値7）。RPC と Action を分けると使われない RPC だけのコミットになるので、1つにまとめる。

### Step 1-1. 初回答の RPC

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `supabase/migrations/20261223140000_answer_current_user_discord_dm.sql`（新規）、`src/db/types.ts`、`scripts/e2e/environmentCatalogExpected.ts`・`environmentCatalog.test.ts`（関数 28）
- 変更内容: `SECURITY DEFINER`・`search_path = ''`。未ログインは 42501、NULL は列の NOT NULL が 23502 で拒否。実行の権限は `authenticated` だけ。`pnpm e2e:environment:check` で catalog を確かめる

### Step 1-2. 初回答の Action と統合テスト

- [x] 完了

- 満たす criteria: `auth.dm.concurrent-answer`、`auth.dm.account-isolation`
- 対象ファイル: `src/app/(main)/_components/DiscordDmPrompt/{actions,adapter,schema}.ts`・`__mocks__/actions.ts`・`__tests__/actions.test.ts`・`__tests__/answer.integration.test.ts`、`.storybook/preview.ts`、`scripts/e2e/notificationIntegrationPolicy.ts`・`integrationExpectations.test.ts`・`testClassification.test.ts`・`db-test-files.json`、台帳（`contracts/`・`scenarios/`・`common-criteria/`）
- 変更内容:
  - 統合テスト:
    - 未回答の本人が受け取る・受け取らないで答えると、本人の2列だけが保存される
    - 同時の2回答: 1つの `withIntegrationRequest` の中で Action を `Promise.all` で2回呼ぶ。成功1件・回答済み1件で、保存値は成功した方
    - アカウントの切り替わり: A の画面からの回答を B のログインで送ると拒否され、2人とも変わらない。A が回答したあとも、B は未回答・オフのまま（2人分の role を `NOTIFICATION_CASES` に書く）
    - 未ログイン・他人の行・真偽値でない値・未回答の行への NULL（23502。両列が元のまま）と、上の表の障害
  - 単体テスト: 失敗の理由の分け方・内部のエラー文を返さないこと・ログ（`meta.commonEvidence`）
  - 保存できたら `revalidatePath('/', 'layout')`（共通レイアウトとプロフィール設定を取り直す）

### Review Checkpoint: Batch 1

- [ ] この Batch の criteria の受け入れテストがすべて通る（`pnpm test:integration:local`）
- [ ] `pnpm check`・`pnpm typecheck`・`pnpm test:e2e-tools`・台帳の検査（区切りでまとめる。区切り: Batch 4）
- [ ] `/review-diff` 実行・指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 2: 説明と回答ボタンの共有

見積もり 9 ファイル・200 行。登録の画面の見た目と動きは変えない。

### Step 2-1. 説明と回答ボタンを共有の部品にする

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `src/components/blocks/DiscordDmConsent/`（`DiscordDmExplanation.tsx`・`DiscordDmAnswerButtons.tsx`・`styles.ts`・Story・`index.ts`）、`src/components/blocks/SignupModal/`（`SignupNotification.tsx` を削除、`SignupNotificationFooter.tsx`・`SignupModal.tsx`・`styles.ts`）
- 変更内容: 送信中の文言（「登録中...」「保存中...」）だけを props で受ける。連続押しの2回目を回答にしない処理も共有する。既存の `SignupModal.test.tsx` は、期待値を変えずに通す。移す部品に結んだ契約・契約待ちは0件（2026-12-23 に確認）で、変わるのは台帳の生成物だけ

### Review Checkpoint: Batch 2

- [ ] `SignupModal` の既存のテストと Story が通る
- [ ] `pnpm check`・`pnpm typecheck`・`pnpm test:e2e-tools`・台帳の検査（区切り: Batch 4）
- [ ] `/review-diff` 実行・指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 3: 確認のダイアログ

見積もり 12 ファイル・450 行。まだ画面には出さない。

### Step 3-1. 確認のダイアログ

- [x] 完了

- 満たす criteria: `auth.dm.existing-cannot-dismiss`、`auth.dm.existing-close`、`auth.dm.pending`、`auth.dm.existing-save-failure`、`auth.dm.concurrent-answer-error`、`auth.dm.concurrent-answer-dismiss`、`auth.dm.explanation`、`auth.dm.optional-consent`、`auth.dm.change-later`、`auth.dm.delivery-caveat`、`auth.a11y.dm-dialog`、`auth.a11y.dm-focus`、`auth.a11y.dm-error`、`auth.layout.dm-mobile`、`auth.dm.existing-viewer-changed`（Batch 1 のレビューで、別の利用者に替わったときの約束として足した）
- 対象ファイル: `src/app/(main)/_components/DiscordDmPrompt/`（`DiscordDmPrompt.tsx`・Story・test・`index.ts`）、`dmConsentScreens.test.tsx`（登録の3手順目と確認の両方を確かめる）、`.storybook/tests/discord-dm-consent.spec.ts`（新規）、`e2e/ledger/contracts/`・`scenarios/`
- 変更内容:
  - 題名「Discordの通知」。押したあとの表示・失敗・回答済み・取り直しは component テストで確かめる
  - 回答済みと分かったら回答ボタンを「閉じる」に替え、Escape でも閉じられるようにする
  - 「新規・既存いずれも」と、どちらのDM確認にも当てはまる criteria（`explanation`・`optional-consent`・`change-later`・`delivery-caveat`・`dm-dialog`・`dm-focus`・`dm-error`・`dm-mobile`）は、**1つのテストの中で登録の3手順目と確認のダイアログの両方を確かめ**、その1本にだけ結ぶ。画面ごとに分けると、片方が消えても台帳が気づかない
  - フォーカスの閉じ込めとスマホでの到達は、実ブラウザーの Storybook の spec で確かめる。契約の対象は `function:…#DiscordDmPrompt` と `function:…#SignupModal`

### Review Checkpoint: Batch 3

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] モックと Storybook を PC・スマホで照合する
- [ ] `pnpm check`・`pnpm typecheck`・`pnpm test:e2e-tools`・台帳の検査（区切り: Batch 4）
- [ ] `/review-diff` 実行・指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 4: ログインのあとに出す

見積もり 19 ファイル・350 行（うち台帳3・文書3）。

### Step 4-1. 目印を出し、共通レイアウトで判定する

- [ ] 完了

- 満たす criteria: `auth.dm.existing-prompt`、`auth.dm.wait-for-login`、`auth.dm.answered-no-prompt`、`auth.access.guest-no-onboarding`
- 対象ファイル: `src/lib/discordLoginMarker.ts`（新規。Cookie の名前・値の組み立て・照合だけの純粋な関数。`next/headers` は使う側で読む）と単体テスト、`src/app/(auth)/auth/callback/route.ts`・`logout/actions.ts` とそれぞれのテスト、`src/app/(main)/layout.tsx`・`layout.test.tsx`、`MainLayoutContent.tsx`、`.storybook/components/PageStoryFrame.tsx`、`profile/_components/useDiscordDmPreference.ts` とテスト、`e2e/isolated/discord-dm-prompt.spec.ts`・`e2e/pages/discord-dm-prompt.ts`（新規）、`scripts/e2e/notificationIsolatedPolicy.ts`、台帳
- 変更内容:
  - callback: code 交換に成功し、本人を確認できたら Cookie を出す（HttpOnly・SameSite=Lax・https なら Secure・Path=/）。失敗・キャンセルでは出さない
  - 始めに `pnpm e2e:ledger:update` を流し、レイアウトの既存の診断が入れ替わって承認が要らないかを確かめる
  - テストの `next/headers` の共通モックには `get` が無いので、レイアウトと callback のテストで差し替える
  - プロフィール設定のスイッチは、最初に受け取った値を持ち続ける。/profile の上で回答したときに古い表示が残らないよう、受け取る値が変わったら保存値を合わせる
  - レイアウト: 本人の行に `discord_dm_answered_at` を足して読み、出すかどうかをサーバーで決める。利用者 ID を `key` にし、別の人に替わったら画面の状態を引き継がない
  - isolated（PC・スマホ）: 目印のある未回答の人に出て、回答すると閉じ、開き直しても出ない／目印の無い未回答の人には開き直しても出ず、目印が付くと出る／受け取る・受け取らないのどちらで回答済みでも、目印があっても出ない／ホーム画面で確認を開いたまま別のタブでログアウトして回答すると、保存しなかったことを知らせ、閉じるとゲストの画面になる（`/home` は未ログインの要求を `/` へ転送するので、Action の応答が届くかを確かめる）

### Step 4-2. 文書をそろえる

- [ ] 完了

- 満たす criteria: なし
- 対象ファイル: `requirements-auth.md`（decisions）、`docs/plans/auth-onboarding-discord-dm.md`（決定事項・先行して実装した範囲・Batch 4 の署名鍵の取りやめ）、この計画書（削除）
- 変更内容: Issue #38 のチェックは、本番への適用後に更新する

### Review Checkpoint: Batch 4

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] 軽い検査と、`pnpm quality:changed --base <Batch 1 の開始時の HEAD> --no-shadow` が通過（区切り）
- [ ] 計画全体の差分で、ファイルをまたぐ重複が無いか見る
- [ ] `/review-diff` 実行（必須）・指摘修正
- [ ] レビュー通過後にコミット作成

---

## ファイル一覧

| 種別 | ファイル |
|---|---|
| 新規 | マイグレーション1本、`DiscordDmPrompt/`、`blocks/DiscordDmConsent/`、`src/lib/discordLoginMarker.ts`、isolated と Storybook の spec、page object、台帳の契約・シナリオ・共通要件の判定 |
| 変更 | callback、ログアウトの Action、共通レイアウト、`PageStoryFrame`、プロフィール設定のスイッチのフック、`MainLayoutContent`、`SignupModal` の3手順目、`src/db/types.ts`、catalog と件数の期待値、`.storybook/preview.ts`、要件定義書、元の計画書 |
| 削除 | `SignupNotification.tsx`（共有の部品に移す） |

## 検証方法

- 自動: 各 Step の受け入れテスト、区切りの品質ゲート、PR の CI（全件）
- 手動: Storybook でモックと照合（PC・スマホ）。本番では、適用とデプロイのあとに Discord でログインし直し、確認が出ること・回答後に出ないこと・設定のスイッチに回答が反映されることを確かめる
