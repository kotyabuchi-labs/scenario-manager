# プレイ動画の登録と削除、登録の通知 実装計画

## Context

シナリオ詳細のプレイ動画の節は、一覧を見せるだけで登録する手段が無い（Issue #20）。完了したセッションの関係者が動画を登録し、自分の動画を削除でき、同じセッションのほかの関係者に通知が届くようにする。

- 要件: [プレイ動画](../../.claude/requirements/requirements-scenarios-video.md)、[通知](../../.claude/requirements/requirements-notifications.md)
- 画面モック（2026-12-31 に承認）: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 の ScenarioVideos・DialogsVideo

PR は1本。

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| 同じ動画の判定 | 登録時に URL を正規形（`https://www.youtube.com/watch?v=<ID>`・`https://www.nicovideo.jp/watch/<ID>`）に直して保存する。DB は CHECK で正規形だけを受け付け、既存の `UNIQUE (video_url)` で重複を防ぐ | サイトと動画の ID の列を別に持たずに、どの経路からも「同じ動画は1件」と「対応サイトだけ」を守れる |
| 受け付ける URL の書き方 | YouTube は `watch?v=`・`youtu.be`・`shorts`・`live`・`embed`（`www`・`m`・`music` を含む）。ニコニコ動画は `www`・`sp` の `/watch/` と `nico.ms`。ID は YouTube が11文字、ニコニコ動画が `sm`・`nm`・`so` と数字 | 共有のボタンやアドレス欄から貼られる形。`http://` も受け付け、保存は `https://` にする |
| タイトル | `video_links.title`（NOT NULL、CHECK で前後の空白を除いて1〜100文字） | 登録した人が入力する決定のため。本番の `video_links` は0件（2026-12-31 に確認）なので既定値も埋め込みも要らない |
| 書き込みの守り | RPC を作らず、`authenticated` に必要な列だけの INSERT と、DELETE の権限を付け、RLS のポリシーで守る。UPDATE の権限は付けない | 1つの表に1行を書くだけで、まとめる処理が無い。`created_at` は権限を付けず、偽れないようにする |
| 登録できる人 | ポリシーで、`created_by_id` が本人・セッションが完了・セッションのシナリオと一致・主催者か GM（`is_session_manager`）か確定した参加者（観戦者を含む）を確かめる | 画面を通さない呼び出しも拒否するため |
| 通知 | 種類 `VIDEO_REGISTERED` を足し、`video_links` の AFTER INSERT のトリガーから `create_notification` を呼ぶ。受け手は主催者・GM・確定した参加者を重ならないようにまとめたもの | ほかの通知と同じ作り方。登録した本人を除くのは `create_notification` が行う |
| 通知の移る先 | `/scenarios/<ID>#videos`。通知の読み取りに、セッションのシナリオの ID を足す | 既にある節の ID を使う |
| 見えない動画との重複 | 自分に見えないセッションの動画と重なったときも、同じ「既に登録されています」を出す | 1件までの約束を守るには拒否が要り、別の文にすると原因が伝わらない。分かるのは登録の有無だけで、セッションは分からない |
| 一覧の更新 | 登録と削除を `useOptimistic` で重ね、Server Action の `revalidatePath` で読み直した値に置き換える | 一覧は20件までをサーバーから渡すだけなので、レビューのような続きの読み込みは要らない |
| 動画の ID | 画面で ULID を採番し、Action が形を確かめる | 保存を待たずに出した行と、読み直した行を同じものとして扱うため（レビューと同じ） |
| URL の処理の置き場 | `scenarios/[id]/videoUrl.ts` に、正規形への変換と、サイト・サムネイルの判定をまとめる。`VideoSection.tsx` の判定は消す | 保存する URL が正規形だけになり、短縮 URL や対応外のサイトの表示が要らなくなる |

## 前提条件

- 要件定義書: 上の2本（新形式）。実装を始める前に、プレイ動画の文書の状態を「確定」にする
- 既存の約束の置き換え（移行の記録 `migrations.json` に書く）: `scenarios.video.unique-url` を retired にし、`scenarios.video.unique-video` に置き換える（Batch 1）
- 台帳: 足す入口は、Action `createVideoAction`（Batch 4）・`deleteVideoAction`（Batch 5）と、画面の操作（登録のボタン・フォーム・削除・確認）。契約はそれぞれの Step で書く。`VideoSection` の契約待ちの件数は Batch 2 の前に数え、行を触る分の契約もその Step で書く
- fixture と actor: 統合テストはシナリオ検索の fixture（`withScenarioSearchIntegrationFixture`）を使い、`SCENARIO_SEARCH_CASES` に登録する。動画の URL が `https://example.com/videos/<ID>` なので、CHECK に合うニコニコ動画の形に変え、タイトルも足す（Batch 1）。通知は通知の fixture と `NOTIFICATION_CASES` を使う。完了したセッションが作れるかを Step 6-1 の最初に確かめ、無ければ足す
- リモートの DB への適用: この計画では適用せず、リリースのとき（`/release`）に適用する。(1) 種類の追加と (2) 表の変更は、アプリを出す前に適用する。新しいアプリは「すべて既読」で全種類の名前を使うので、(1) が無いと失敗する。どちらも今の本番のコードは読むだけなので動く。(3) トリガーと CHECK も、アプリを出す前に適用してよい。古いアプリには登録の操作が無く、表示できない種類の通知は作られないため
- CI の区切り: Batch 4 と Batch 6
- マイグレーションの番号は、実装を始めるときに develop の最新より後ろで決める

---

## Batch 1: DB と守り

### Step 1-1. マイグレーションと型

- [ ] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `supabase/migrations/<番号>_register_video_links.sql`（列・CHECK・権限・ポリシー）、`src/db/types.ts`、`scripts/e2e/environmentCatalogExpected.ts`、`e2e/fixtures/scenarioSearch.ts`、既存の `scenarioReviewsAndVideos.integration.test.ts`
- 変更内容: 通知の種類の追加は、表示の分岐が型エラーになるので、ここに入れず Batch 6 でまとめて行う

### Step 1-2. 書き込みの権限と不変条件

- [ ] 完了

- 満たす criteria: `scenarios.video.access.register-participant-only`、`scenarios.video.access.register-as-self`、`scenarios.video.access.delete-own-only`、`scenarios.video.access.no-edit`、`scenarios.video.unique-video`、`scenarios.video.supported-sites`
- 対象ファイル: `src/app/(main)/scenarios/[id]/__tests__/scenarioVideoWrite.integration.test.ts`、`scripts/e2e/{db-test-files.json,scenarioSearchIntegrationPolicy.ts}`、`supabase/tests/video_links.test.sql`、台帳
- 変更内容: 主催者・GM・PL・観戦者は登録でき、申請中の人・部外者・未ログインは表を直接呼んでも拒否されることを確かめる。主催者・GM・観戦者のように fixture の actor に無い立場は pgTAP で確かめる

### Review Checkpoint: Batch 1

- [ ] この Batch の criteria の受け入れテストがすべて通る（`pnpm test:integration:local`）
- [ ] `pnpm check` 通過
- [ ] `pnpm typecheck` と変えたところのテスト、`pnpm e2e:ledger:check --base $(git merge-base origin/develop HEAD)` が通過。区切りでまとめる（区切り: Batch 4）
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 2: URL の変換と一覧の表示

### Step 2-1. URL の変換

- [ ] 完了

- 満たす criteria: なし（準備。`unique-video` の「書き方が違っても」の変換は、Step 4-1 で Action を通して確かめる）
- 対象ファイル: `src/app/(main)/scenarios/[id]/videoUrl.ts` とそのテスト
- 変更内容: 対応する書き方と、再生リスト・チャンネル・似たホスト名（`youtube.com.example.com`）・ID の長さ違いを受け付けないことを、1件ずつ TDD で書く

### Step 2-2. タイトルの表示

- [ ] 完了

- 満たす criteria: `scenarios.video.list.entered-title`
- 対象ファイル: `VideoSection.tsx`、`VideoRow.tsx`（1ファイル1コンポーネントに分ける）、`styles.ts`、Story、テスト
- 変更内容: 仮の名前（`getVideoTitle`）と、対応外のサイトの表示を消す

### Review Checkpoint: Batch 2

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] `pnpm typecheck` と変えたところのテスト、台帳の検査が通過。区切りでまとめる（区切り: Batch 4）
- [ ] `/review-diff` 実行（ファイル数 > 5 or 変更行数 > 100 の場合）
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 3: 登録のフォーム

### Step 3-1. 登録できるセッションの読み取りと、登録の入口

- [ ] 完了

- 満たす criteria: `scenarios.video.access.register-entry`、`scenarios.video.register.form`、`scenarios.video.register.session-choices`
- 対象ファイル: `adapter.ts`、`viewModel.ts`、`interface.ts`、`VideoSection.tsx`、`VideoFormDialog.tsx`、`schema.ts`、`ScenarioDetailPanel/`、Story、テスト
- 変更内容: ログイン中だけ、関係者である完了したセッションを開催日の新しい順に読む。読めなかったときは記録して、登録のボタンを出さない（一覧はそのまま見せる）

### Review Checkpoint: Batch 3

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] `pnpm typecheck` と変えたところのテスト、台帳の検査が通過。区切りでまとめる（区切り: Batch 4）
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 4: 保存

### Step 4-1. 保存

- [ ] 完了

- 満たす criteria: `scenarios.video.validation.title-length`、`scenarios.video.register.shows`、`scenarios.video.register.persists`、`scenarios.video.validation.title-message`、`scenarios.video.validation.url-message`、`scenarios.video.register.duplicate-message`、`scenarios.video.error.register-failed`、`scenarios.video.error.register-unknown`、`scenarios.video.submit.no-double-submit`（register）、`scenarios.video.a11y.form-errors`、`scenarios.video.a11y.dialog`（登録）
- 対象ファイル: `actions.ts`、`__mocks__/actions.ts`、`adapter.ts`、`messages.ts`、`VideoFormDialog.tsx`、`VideoSection.tsx`、`useVideoChanges.ts`、Story、テスト、統合テスト、台帳
- 変更内容: 一意制約の違反（23505）だけを「既に登録されています」に変え、URL の欄に出す。ログインが切れていたときは、レビューのフォームと同じく `useFormDraft` で入力を残し、`requirements-common-login-expired.md` の表に行を足す

### Review Checkpoint: Batch 4

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] `pnpm typecheck` と変えたところのテスト、台帳の検査が通過
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成
- [ ] push し、ドラフトの PR の CI が通過（区切り）

## Batch 5: 削除

### Step 5-1. 自分の動画の削除

- [ ] 完了

- 満たす criteria: `scenarios.video.access.delete-entry`、`scenarios.video.delete.confirm`、`scenarios.video.delete.removes`、`scenarios.video.delete.persists`、`scenarios.video.error.delete-failed`、`scenarios.video.error.delete-unknown`、`scenarios.video.submit.no-double-submit`（delete）、`scenarios.video.a11y.delete-button-name`、`scenarios.video.a11y.dialog`（削除）、`scenarios.video.a11y.focus-after-delete`
- 対象ファイル: `actions.ts`、`__mocks__/actions.ts`、`adapter.ts`、`messages.ts`、`DeleteVideoDialog.tsx`、`VideoRow.tsx`、`VideoSection.tsx`、Story、テスト、統合テスト、台帳
- 変更内容: RLS で対象が0行になったときも失敗として扱う

### Review Checkpoint: Batch 5

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] `pnpm typecheck` と変えたところのテスト、台帳の検査が通過。区切りでまとめる（区切り: Batch 6）
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 6: 通知と最終確認

### Step 6-1. 通知を作る

- [ ] 完了

- 満たす criteria: `notifications.create.video-registered`
- 対象ファイル: `supabase/migrations/<番号>_add_video_registered_notification.sql`（enum の値だけ）、`<番号>_notify_video_registered.sql`（CHECK とトリガー）、`src/db/types.ts`、`scripts/e2e/environmentCatalogExpected.ts`、通知の統合テスト、`scripts/e2e/notificationIntegrationPolicy.ts`、台帳
- 変更内容: 主催者と GM が同じ人・GM が参加者にもいるときも1人1件になること、登録した本人に届かないこと、申請中の人に届かないことを確かめる

### Step 6-2. 通知を表示する

- [ ] 完了

- 満たす criteria: `notifications.display.video-registered`
- 対象ファイル: `src/db/enum.ts`、`src/components/blocks/NotificationRow/{NotificationRow,NotificationTypeIcon,NotificationRow.stories}.tsx`、`src/app/(main)/notifications/{adapter,buildNotificationView,notificationHref}.ts`、`__mocks__/notificationMocks.ts`、テスト
- 変更内容: シナリオの ID が読めないときは、移る先をセッションの詳細にする

### Step 6-3. 最終確認

- [ ] 完了

- 満たす criteria: なし
- 変更内容: ファイルをまたぐ重複を見る。active な criteria すべてに受け入れテストがあるかを確かめる。移行の記録を分岐点の1件にまとめる。この計画を消し、要件定義書のリンクを直す。通知の作られ方が増えるので `/pr-artifact` で構成図を付ける。PR の本文に、マイグレーション3件の適用の順番を書く

### Review Checkpoint: Batch 6

- [ ] active な criteria すべてに受け入れテストがある
- [ ] `pnpm check` 通過
- [ ] `pnpm typecheck` と変えたところのテスト、台帳の検査が通過
- [ ] `/review-diff` 実行（必須）
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成
- [ ] push して PR の CI が通過（区切り）

---

## ファイル一覧

### 新規ファイル

`src/app/(main)/scenarios/[id]/` の下は、そこからのパスで書く。

| ファイル | 用途 |
|---------|------|
| `supabase/migrations/` の3件 | 種類の追加・表の変更・通知のトリガー |
| `supabase/tests/video_links.test.sql` | 立場ごとの書き込みの可否 |
| `videoUrl.ts`・`videoUrl.test.ts` | URL の正規化とサイトの判定 |
| `_components/VideoRow.tsx`・`VideoFormDialog.tsx`・`DeleteVideoDialog.tsx` と Story | 行・登録・削除の確認 |
| `_components/useVideoChanges.ts` | 楽観的更新と失敗の扱い |
| `__tests__/scenarioVideoWrite.integration.test.ts` | 保存・削除・権限 |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `actions.ts`・`adapter.ts`・`schema.ts`・`messages.ts`・`viewModel.ts`・`interface.ts`・`__mocks__/actions.ts` | 登録と削除、登録できるセッション |
| `_components/VideoSection.tsx`・`styles.ts`・Story・テスト、`ScenarioDetailPanel/` | 節の表示 |
| `src/db/{types,enum}.ts` | 列と通知の種類 |
| 通知の部品と `src/app/(main)/notifications/` | 新しい種類の表示 |
| `e2e/fixtures/scenarioSearch.ts`・`scripts/e2e/`・`e2e/ledger/` | fixture・期待値・台帳 |

## 検証方法

### 自動テスト

- 手元: `pnpm check`・`pnpm typecheck`・変えたところのテスト・`pnpm test:integration:local`（Batch 1・4・5・6）・`pnpm e2e:environment:check`（Batch 1・6）
- 手元に残す検査: `NotificationRow` とシナリオ詳細を見る共有 seed E2E があれば、その spec だけ
- 全体: PR の CI と、develop の6時間ごとの全件（手元では流さない）

### 手動テスト

- [ ] Storybook のページ全体の Story を PC とスマホで開き、モックと見比べる
