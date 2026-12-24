# フィードバックに画面の要素を添える 実装計画（#33）

## Context

送るダイアログから画面の要素を1つ選び、文言・種類・位置・CSS セレクタ・見た目の画像を運営だけに届ける。あわせて、次の2つも行う。

- すべての投稿に、送った人が開いていた画面のコミット ID を記録する。
- 投稿の削除を「画像を消してから投稿を消す」順に変える。

画面モック（承認済み）: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 の FeedbackElementPick・FeedbackElementPickMobile・DialogsFeedbackElement・FeedbackElementAdmin・FeedbackDetail。

対象の criteria は47件。内訳は `requirements-feedback-element.md` の39件と、`requirements-feedback.md` の8件（追加・planned からの変更が7件、文言の変わった `feedback.screenshot.remove` が1件）。

## 決定事項

| 項目 | 方針 | 理由 | 却下した案 |
|---|---|---|---|
| 要素の保存先 | 別テーブル `feedback_elements`。`feedback_id` が主キーで FK（CASCADE） | `feedbacks` は anon にも全行・全列の select が開いている（#55 未対応）。主キーで「1投稿に1つ」も守れる | `feedbacks` に列を足す: 誰でも読める |
| 列 | `label`(null 可、80文字以下)、`kind`(1〜32文字)、`selector`(1〜1000文字)、`position_x`・`position_y`・`width`・`height`(整数、大きさは0以上)、`has_image` | 種類の一覧はアプリ側の定数に置く。増やすたびのマイグレーションを避ける | enum |
| RLS と権限 | select は `is_moderator()`、insert は自分の投稿だけ。anon は全て REVOKE。authenticated は SELECT と INSERT だけ | 方針1のとおり。UPDATE・DELETE は要らない | — |
| 保存 | 要素の有無にかかわらず `create_feedback` RPC（SECURITY INVOKER）に一本化。`user_id` は引数にせず `current_app_user_id()` で決める。RETURNING は使わない | 1つのトランザクションになる。投稿者は要素の行を select できないので RETURNING は使えない | 2回の insert、SECURITY DEFINER |
| 要素の画像キー | `feedback-elements/{feedback_id}`（拡張子なし。形式は R2 の httpMetadata） | 投稿者が要素の行を読めなくても、削除時にキーが決まる。`feedbacks` から漏れない | キーを返す DEFINER 関数（入口と契約が増える）、`feedbacks` にキーを置く（公開される） |
| 要素の画像の route | `GET /api/feedback/elements/[feedbackId]/image`。未ログインは401、運営以外は404、`Cache-Control: private, no-store` | 権限を失ったあとに画像が残らない。`isScreenshotKeyReferenced` は変えない | 既存の route に足す |
| 削除の順序 | 本人と NEW を確認 → 画像を R2 から削除（要素のキーは常に対象）→ 投稿を DELETE。画像の削除に失敗したら投稿を残す | `feedback.decision.delete-images-first`。R2 では無いキーの削除も成功するので、再試行できる | 現在の順（投稿が先） |
| 最後の DELETE の条件 | `status='NEW'` を外し、受け付けた時点の判定で完了させる | 画像の削除と DELETE の間に運営が状態を変えると、画像だけ無く、二度と消せない投稿が残る | 条件を残す |
| スクリーンショットの参照の確認 | `screenshot_url` の部分索引を UNIQUE に替え、削除時の参照の確認をやめる | 1画像1投稿を DB で保証する。他人のキーを自分の投稿に入れて、消す・残させる操作も防ぐ | 参照が残っていれば消さない: 削除の完了と画像の削除が一致しない |
| コミット ID の保存先 | `feedbacks.app_version`。CHECK は `^[0-9a-f]{40}$`、列の INSERT を GRANT | リポジトリは PUBLIC で、SHA は秘密ではない。画面のデータでは運営以外に渡さない | 運営専用の別テーブル: 得るものが少ない |
| コミット ID の埋め込み | `deploy-cloudflare.yml` の build に `NEXT_PUBLIC_APP_VERSION: ${{ github.sha }}` を渡す。`next.config.ts` は変えない | `NEXT_PUBLIC_*` は Next が埋め込む。E2E のビルドキャッシュの鍵は `NEXT_PUBLIC_*` を含むが、`GITHUB_SHA` は含まない | `next.config.ts` で `GITHUB_SHA` を読む: キャッシュに古い SHA が残る |
| Action の ID | ビルドの環境変数 `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` を固定する | 鍵が ID の salt になる。毎回変わると、古い画面からの送信が届かない | 何もしない |
| ダイアログの隠し方 | `FeedbackModal` の `open` は true のまま、内側の `Modal` にだけ `open && !isPicking` を渡す | zag の後始末で、フォーカストラップ・スクロールロック・aria-hidden・`pointer-events` が確実に外れる。RHF の値と選んだ要素は `FeedbackModal` に残る | 開いたまま `modal` などを切り替える（effect は開いた時に1回だけ prop を読む）、CSS だけで隠す（トラップが残る） |
| 選んでいる間の操作の止め方 | `window` の capture で pointer・mouse・click・auxclick・contextmenu・dragstart・submit・Enter・Space・Esc を止める。押せない部品と iframe は、選んでいる間だけ `pointer-events: none` にし、座標と矩形で探す | 画面のスクロールをそのまま使える。押せない部品がイベントを出さないブラウザーでも選べる | 透明な全画面の層: 内側のスクロール領域のホイール・指の操作を奪う |
| 選択画面の置き場所 | body の**先頭**に Portal の入れ物を差し込み、始まったら案内にフォーカスを移す | 末尾に置くと、案内の次の Tab がブラウザーの外に出る | body の末尾 |
| 画像化 | `captureElementImage(element): Promise<File \| null>` に隔離し、動的 import する。クローンの入力値の消去、500KB以下への縮小、失敗時の null はこの関数の責務 | 初期の読み込みを増やさない。テストで差し替えられる | — |
| 画像化ライブラリ | `modern-screenshot` 4.7.0（MIT、依存なし、圧縮後約14KB）。`onCloneEachNode` で要素ごとに入力値を消し（`onCloneNode` は一番外側の1回しか呼ばれず、中の入力欄に残る）、`timeout` を短くする | 手元の Chromium で試し、`oklch()`・`color-mix()`・疑似要素・SVG を描けた。別ドメインの画像が読めなくても、そこだけ空けて描き切る。300枚のカードを含む大きい要素でも約0.9秒 | `html-to-image` 2.3.3: 別ドメインの画像が読めないと既定では全体が失敗し、2系は直近2日で10回以上リリースされている。`html2canvas`: CSS の色を自前で解釈する作りで、`oklch()` に合わないと判断した（試していない） |
| ×ボタン | 共通部品 `AttachmentRemoveButton`（見た目26px、押せる範囲44px、`#e3e8e5` 相当のトークン）。フォーカスリングは `_focusVisible`（キーボードで操作しているとき）だけ出す | スクリーンショットと要素で同じ見た目にする。要素を選んだあとの戻り先になるので、キーボードの人に位置が見える必要がある | 個別に作る、リングを常に出さない |

## 前提条件

- 要件定義書: `.claude/requirements/requirements-feedback-element.md`、`.claude/requirements/requirements-feedback.md`
- 事前実装: 要件・モックをコミットしたあと、Batch 1 の前に `origin/main`（14コミット先）を取り込む。`consistency.md` と `criteria-pending.json` は両方で変わっているので、後者は取り込み後に `pnpm e2e:ledger:update` で作り直す。#236 と #242 は main に入っており、`createFeedbackAction` は `get_current_user` を使う形に変わっている。
- 台帳と fixture:
  - 統合テストは既存の `withNotificationIntegrationFixture`（投稿つき。actor は anonymous・creator-only・outsider・moderator など）で書ける。足りないのは、要素つきの投稿、R2 の偽物、Action が作った投稿の後始末。Batch 1・2 で足す。
  - isolated は、要素つきの投稿と運営がそろう fixture が無い。Batch 10 で足す。
- リモートの DB への適用: 途中では適用せず、最後に1回、確認を取ってから適用する。
  - **#243 が片付くまで `/supabase-migrate`（`db push`）を流さない。**
  - main へのマージで自動デプロイされるので、適用は**マージの前**に行う。変更は追加だけなので、適用後も今の本番のコードは動く。
- ゲートの区切り: Batch 4・8・11 の3回。

### 新しい入口と契約

| 入口 | 観点 | 書く Step |
|---|---|---|
| `rpc:create_feedback` | persist・authorization・atomicity | 3-3、3-4 |
| `action:…/FeedbackModal/actions.ts#createFeedbackAction`（今は契約待ち） | persist・authorization | 3-2、3-3 |
| `action:…/feedback/actions.ts#deleteFeedbackAction`（契約あり。画像の削除を足す） | persist・error | 4-1、4-2 |
| `api:`・`route:src/app/api/feedback/elements/[feedbackId]/image/route.ts` | response・authorization | 4-4 |
| surface: 画面の要素を選ぶ／選んだ要素を外す／キャンセル／案内を上へ移す／この要素を選ぶ／セレクタのコピー／コミットのリンク／ページのリンク | それぞれの操作 | 5〜10 |

### 触る部品の契約待ち（`origin/main` の台帳）

| 部品 | 契約待ち | 扱い |
|---|---|---|
| `FeedbackModal.tsx` の `RadioGroup.Root` | 1 | この要素の行は触らない |
| `ScreenshotField.tsx`・`AdminSection.tsx`・`ActionSection.tsx` | 0 | — |
| `SpeedDialFAB`・`BottomNav`・`FeedbackPostAction` | 0（台帳に載るのは Story だけ） | 変更しない |
| `modal.tsx` の `Drawer.Root`／`Dialog.Root`／`ModalDismissButton` | 4／12／4 | 要素の行は触らず、`rootProps` と props の型だけを変える |

### criteria の割り当て（47件）

接頭辞の `feedback.element.` は省略。`feedback.` で始まるものは完全な ID。

| criteria | 層 | Step |
|---|---|---|
| `validation.server-limits`、`validation.image-limits` | 統合 | 3-2 |
| `rule.saved-with-post`、`rule.one-per-post` | 統合 | 3-3 |
| `access.moderator-only-read`、`access.own-post-only` | 統合 | 3-4 |
| `feedback.rule.app-version-of-sender`、`feedback.rule.app-version-format` | 統合 | 3-5 |
| `rule.image-gone-on-delete`、`feedback.rule.screenshot-file-deleted` | 統合 | 4-1 |
| `feedback.error.delete-image-failed` | 統合 | 4-2 |
| `rule.cascade-on-delete` | 統合 | 4-3 |
| `access.image-moderator-only` | 統合 | 4-4 |
| `feedback.screenshot.remove` | component | 5-1 |
| `pick.entry`、`pick.not-in-edit` | component | 5-2 |
| `pick.start`、`pick.cancel`、`a11y.start-announced` | Storybook | 6-1 |
| `pick.hover-outline`、`pick.nearest-control` | Storybook | 6-2 |
| `pick.click`、`pick.no-page-action`、`pick.disabled-control` | Storybook | 6-3 |
| `pick.touch-confirm`、`pick.touch-change` | Storybook（スマホ） | 7-1 |
| `pick.touch-guide-move` | Storybook（スマホ、ページ全体） | 7-2 |
| `a11y.keyboard`、`a11y.focus-return` | Storybook | 7-3 |
| `selected.summary`、`validation.label-truncated` | component | 8-1 |
| `selected.preview`、`selected.preview-fit` | Storybook | 8-3 |
| `privacy.no-input-values` | Storybook（実ブラウザー） | 8-2 |
| `error.preview-failed` | component | 8-3 |
| `selected.remove`、`selected.reset-on-close`、`error.keeps-selection` | component | 8-4 |
| `admin.shown`、`access.detail-hidden` | isolated | 10-1 |
| `admin.image`、`admin.image-missing` | Storybook | 10-2 |
| `admin.snapshot-notice`、`admin.copy-selector` | component | 10-2 |
| `feedback.admin.context`、`feedback.admin.app-version`、`feedback.admin.app-version-unknown` | component | 9-2 |

R2 を伴うもの: `next start` に R2 は無い。統合テストで、実際の DB と実際の保存コードに、メモリー上のバケットを組み合わせて確かめる。

---

## Batch 1: DB と後始末の準備

### Step 1-1. マイグレーション

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `supabase/migrations/<着手日>_add_feedback_elements.sql`（番号は `20261223150000`。`20261223140000` は main の検索のマイグレーションが使っている）
- 変更内容:
  - `feedback_elements`、CHECK、RLS のポリシー2件、GRANT・REVOKE
  - `feedbacks.app_version` と CHECK、`GRANT INSERT (app_version)`（`feedbacks` の INSERT は列単位の GRANT）
  - `feedbacks_screenshot_url_idx` を UNIQUE の部分索引に作り直す
  - `create_feedback`: `SET search_path = ''`、PUBLIC と anon から REVOKE
  - 冒頭のコメントに、`0035` の「一意制約にはしない」を改める理由を書く

### Step 1-2. 型と catalog

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `src/db/types.ts`、`scripts/e2e/environmentCatalogExpected.ts`、`scripts/e2e/environmentCatalog.test.ts`
- 変更内容: `tdd-workflow.md` の順（`pnpm e2e:environment:check` → 期待値へ写す）で直す。件数の見込みは次のとおり。#237 が先に入ると制約は+1。

| 項目 | 今 | 変更後 |
|---|---|---|
| テーブル | 21 | 22 |
| 列 | 192 | 202 |
| 制約 | 77 | 84 |
| ポリシー | 48 | 50 |
| 関数 | 27 | 28 |

### Step 1-3. fixture の後始末

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `e2e/fixtures/{fixtureCleanupRelations,fixtureChildren,fixtureSchema,fixtureCleanup}.ts`、`scripts/e2e/fixtureCleanupRelations.test.ts`、`scripts/e2e/fixtureFeedbackElementCleanup.test.ts`（新規）、`scripts/e2e/evidence/notificationJournal.ts` とそのテスト、`scripts/e2e/notificationIntegrationPolicy.ts`
- 変更内容:
  - `feedbacks` → `feedback_elements` の参照を足す
  - リソースの種類に `feedback_elements` を足し、`feedbacks` より先に消す
  - `users` の子に `feedbacks`（`user_id`）を足す。Action が ID を作る投稿は事前に予約できないため
  - 統合テストの証跡の照合が、定義にある要素の行だけを通すようにする
  - 子の探索は今1段だけなので、見つけた投稿の子もたどるようにする

### Review Checkpoint: Batch 1

- [x] `pnpm check`、`pnpm typecheck`、`pnpm test:e2e-tools`、`pnpm e2e:environment:check`
- [x] 区切りでまとめる（区切り: Batch 4）。`/review-diff` → 修正 → コミット

## Batch 2: 統合テストの土台

### Step 2-1. メモリー上の R2

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `src/__tests__/helpers/integrationBucket.ts`（新規）、`vitest.integration.verified.setup.ts`
- 変更内容:
  - `getCloudflareContext` が返す環境に、put・get・delete（配列も可）と「次の操作を失敗させる」機能を持つバケットを入れる。テストごとに空にする
  - 置き換えるのは R2 の境界だけ。`src/lib/storage` は実物を使う

### Step 2-2. 要素つきの投稿の fixture

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `e2e/fixtures/notification.ts`、`src/__tests__/helpers/integrationFixture.ts`、`scripts/e2e/notificationIntegrationPolicy.ts`
- 変更内容: `feedback` に `element` の指定を足す。`NOTIFICATION_CASES` の行は、case を書く各 Step で足す

### Review Checkpoint: Batch 2

- [x] `pnpm check`、`pnpm typecheck`、`pnpm test:e2e-tools`、既存の統合テスト
- [x] 区切りでまとめる（区切り: Batch 4）。コミット

## Batch 3: 保存

統合テストを足す Step では、`integrationExpectations.test.ts`（main で126）、`testClassification.test.ts`、`db-test-files.json`、`NOTIFICATION_CASES`、契約と scenario の JSON もあわせて直す。

### Step 3-1. 保存先の共通化

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `src/lib/storage/feedbackScreenshots.ts`、`src/lib/storage/feedbackImages.ts`（共用）・`feedbackElementImages.ts`・`feedbackImageRules.ts`、`src/lib/feedbackElement.ts`（新規）
- 変更内容: 形式の判定（先頭のバイト）とバケットの取得を共用し、要素のキー・put を足す。スクリーンショットのキーの形式検査は変えない（`feedback-elements/…` を `screenshot_url` に入れて、他人の画像を読む・消す操作を防いでいる）

### Step 3-2. 要素の入力の検査

- [x] 完了

- 満たす criteria: `feedback.element.validation.server-limits`、`feedback.element.validation.image-limits`
- 対象ファイル: `src/components/blocks/FeedbackModal/{schema,actions}.ts`・`feedbackFormData.ts`・`saveFeedback.ts`（新規）、`__tests__/actions.test.ts`、統合テスト `src/components/blocks/FeedbackModal/__tests__/createFeedback.integration.test.ts`（新規）
- 変更内容: 要素が不正なら投稿ごと拒否する（`pageUrl` のように切り詰めない）。文字数はコードポイントで数え、Postgres の `char_length` に合わせる。要素は FormData に入れず、Action の2つ目の引数で渡す（JSON に詰めると、台帳の抽出器が送信の経路を追えなくなる）

### Step 3-3. 投稿と要素と画像をまとめて保存する

- [x] 完了

- 満たす criteria: `feedback.element.rule.saved-with-post`、`feedback.element.rule.one-per-post`
- 対象ファイル: Step 3-2 と同じ
- 変更内容:
  - 画像を R2 へ → `create_feedback` → 失敗したら置いた画像を消す
  - RPC の応答が途切れたときは、`feedback_id` で投稿の有無を確かめてから画像を消す（保存できた投稿の画像を消さない）
  - 画像の put、2枚目の put、RPC の各段の失敗を統合テストで起こす

### Step 3-4. 要素の読み書きの権限

- [x] 完了

- 満たす criteria: `feedback.element.access.moderator-only-read`、`feedback.element.access.own-post-only`
- 対象ファイル: `src/app/(main)/feedback/__tests__/feedbackElements.integration.test.ts`（新規）
- 変更内容: anon・投稿者・ほかの利用者・運営で、DB を直接呼んで確かめる。ほかの人の `screenshot_url` を自分の投稿に入れると、一意索引が拒否することも確かめる（索引は catalog の検査の対象外で、Step 4-1 がこの一意性を前提にするため）

### Step 3-5. コミット ID の保存

- [x] 完了

- 満たす criteria: `feedback.rule.app-version-of-sender`、`feedback.rule.app-version-format`
- 対象ファイル: Step 3-2 と同じ
- 変更内容: 40桁の16進以外は null にして保存する。サーバー側の版と違う値を送り、送った値が残ることを確かめる

### Review Checkpoint: Batch 3

- [x] 5つの Step の受け入れテスト、軽い検査
- [x] 区切りでまとめる（区切り: Batch 4）。`/review-diff` → 修正 → コミット

## Batch 4: 削除と画像の取得

### Step 4-1. 画像を先に消す

- [x] 完了

- 満たす criteria: `feedback.element.rule.image-gone-on-delete`、`feedback.rule.screenshot-file-deleted`
- 対象ファイル: `src/app/(main)/feedback/adapter.ts`、`__tests__/{adapter.test,deleteFeedback.integration.test}.ts`、`src/lib/storage/feedbackScreenshots.ts`
- 変更内容:
  - 決定事項の順に直し、スクリーンショットと要素のキーを1回の delete でまとめて消す
  - 削除時の `lookupScreenshotReference` の呼び出しをやめる（画像の配信側の確認は残す）
  - 474行と489行の「#33 で添付列が増えたら加える」というコメントは、今回の方針と逆なので直す

### Step 4-2. 画像を消せないとき

- [x] 完了

- 満たす criteria: `feedback.error.delete-image-failed`
- 対象ファイル: Step 4-1 と同じ
- 変更内容: バケットの失敗で投稿が残り、2回目に削除できることを確かめる。利用者に出す文言は既存の `feedback.error.delete-failed` に合わせ、詳細はログに残す

### Step 4-3. 要素の行の連鎖削除

- [x] 完了

- 満たす criteria: `feedback.element.rule.cascade-on-delete`
- 対象ファイル: `deleteFeedback.integration.test.ts`
- 変更内容: 運営の接続で、要素の行が無くなったことを見る

### Step 4-4. 要素の画像の route

- [x] 完了

- 満たす criteria: `feedback.element.access.image-moderator-only`
- 対象ファイル: `src/app/api/feedback/elements/[feedbackId]/image/route.ts`（新規）と単体テスト・統合テスト、`e2e/ledger/{contracts,scenarios}/feedback-element-image.json`（新規。応答も拒否も統合テストで確かめられるので、`e2e/storage-routes.spec.ts` には足さない）
- 変更内容: ULID の検査 → ログイン → 運営 → 要素の行（RLS を通す）→ R2（`feedbackElementImages.ts` に get を足す）。`Content-Type` は PNG・JPEG・WebP のどれかに限り、`X-Content-Type-Options: nosniff` を付ける。運営には送ったものと同じバイト列が返ることも確かめる

### Review Checkpoint: Batch 4（区切り1）

- [ ] `pnpm quality:changed --base <Batch 1 の開始時の HEAD> --no-shadow`
- [x] `/review-diff` → 修正 → コミット

## Batch 5: 添付欄

### Step 5-1. ×ボタンの共通部品

- [x] 完了

- 満たす criteria: `feedback.screenshot.remove`
- 対象ファイル: `src/components/blocks/FeedbackModal/AttachmentRemoveButton.tsx` と Story（新規）、`ScreenshotField.tsx`・`ScreenshotField.stories.tsx`、`styles.ts`、`FeedbackModal.test.tsx`
- 変更内容: 画像の右上の角に重ねる。サムネイルは128×72にする

### Step 5-2. 入口

- [x] 完了

- 満たす criteria: `feedback.element.pick.entry`、`feedback.element.pick.not-in-edit`
- 対象ファイル: `ElementField.tsx` と Story（新規）、`FeedbackModal.tsx`、`FeedbackModal.test.tsx`
- 変更内容: 画像を縮小している間は押せない

### Review Checkpoint: Batch 5

- [x] 受け入れテスト、軽い検査（区切り: Batch 8）。`/review-diff` → コミット

## Batch 6: 要素の選択（PC）

### Step 6-1. 始める・やめる

- [x] 完了

- 満たす criteria: `feedback.element.pick.start`、`feedback.element.pick.cancel`、`feedback.element.a11y.start-announced`
- 対象ファイル: `elementPicker/{ElementPicker.tsx,PickerGuide.tsx,ElementHighlight.tsx,findElementAt.ts,styles.ts}`（新規）、`FeedbackModal.tsx`、`src/styles/tokens/zIndex.ts`、`.storybook/tests/feedback-element-picker.spec.ts`（新規）
- 変更内容:
  - `isPicking` の間は `Modal` を閉じ、`onExitComplete` での `reset` をしない
  - `role="status"` の枠を先に出し、文言をあとから入れて読み上げさせる
  - 重なりの順は `dropdown`（1350）より上のトークンを足す
  - 閉じる動きの間（約200ms）は、ダイアログ自身を選ぶ対象から外す
  - Ark の Drawer は、親が `open` を false にして閉じたときも、閉じる動きの終わりに `onOpenChange` を呼ぶ。選んでいる間は親に伝えず、書きかけを残す（本物の入口から始める受け入れテストで確かめる）
  - 選んでいる間にブラウザーの「戻る」などで部品が外れたら、`window` の監視と `pointer-events` の変更を必ず元に戻す

### Step 6-2. 枠と札

- [x] 完了

- 満たす criteria: `feedback.element.pick.hover-outline`、`feedback.element.pick.nearest-control`
- 対象ファイル: Step 6-1 と同じ
- 変更内容:
  - 枠がある間は1フレームごとに位置を測り、スクロール・画面の大きさの変化・画像の読み込みによるずれに枠を追従させる。要素が消えたら枠も消す。枠の位置は CSS 変数で渡す（`biome-ignore` に理由を書く）
  - 内側の TDD で `elementPicker/describeElement.ts`（新規）を作る。最寄りの操作部品への昇格、種類の判定、文言（aria-label → 画面の文字 → placeholder の順）
  - 文言からは、`input`・`textarea`・`select`・編集できる領域のほか、**Ark の Select の値の表示（`data-part="value-text"`）も除く**

### Step 6-3. クリックで選ぶ

- [x] 完了

- 満たす criteria: `feedback.element.pick.click`、`feedback.element.pick.no-page-action`、`feedback.element.pick.disabled-control`
- 対象ファイル: Step 6-1 と同じ
- 変更内容:
  - `describeElement.ts` に、位置と大きさの整数化と CSS セレクタを足す。セレクタは1000文字に収まるまで先祖を落とす（サーバーで投稿ごと拒否されないため）。React と Ark が自動で付ける id は使わない
  - 決定事項の「止め方」を実装する。最初に、内側がスクロールする2ペインの画面と通常の画面で、方式が成り立つかを短く試す

### Review Checkpoint: Batch 6

- [x] 受け入れテスト、軽い検査（区切り: Batch 8）。`/review-diff` → コミット

## Batch 7: スマホとキーボード

### Step 7-1. タップで確かめて選ぶ

- [x] 完了

- 満たす criteria: `feedback.element.pick.touch-confirm`、`feedback.element.pick.touch-change`
- 対象ファイル: `elementPicker/*`、`.storybook/tests/feedback-element-picker.spec.ts`
- 変更内容: `pointerType` で分ける。スクロールになった指の動き（`pointercancel`）はタップにしない

### Step 7-2. 案内を移す

- [x] 完了

- 満たす criteria: `feedback.element.pick.touch-guide-move`
- 対象ファイル: Step 7-1 と同じ
- 変更内容: 下のナビを含むページ全体の Story で確かめる

### Step 7-3. キーボードとフォーカス

- [x] 完了

- 満たす criteria: `feedback.element.a11y.keyboard`、`feedback.element.a11y.focus-return`
- 対象ファイル: Step 7-1 と同じ、`FeedbackModal.tsx`
- 変更内容: 内側の TDD で `src/components/elements/modal/modal.tsx` に `finalFocus` を足し、`rootProps` の `finalFocusEl` に渡す（選んだあとに閉じると、開く前の要素が選択画面のボタンになり、フォーカスが失われるため。既定の動きは変えない）。フォーカスの移動で枠を動かす。ただし案内のボタンの上の Enter は、そのボタンの操作にする。戻り先は `initialFocus` に関数で渡す

### Review Checkpoint: Batch 7

- [x] 受け入れテスト、軽い検査（区切り: Batch 8）。`/review-diff` → コミット

## Batch 8: 見た目の画像と送信

### Step 8-1. 選んだ要素の表示

- [x] 完了

- 満たす criteria: `feedback.element.selected.summary`、`feedback.element.validation.label-truncated`
- 対象ファイル: `ElementField.tsx`、`FeedbackModal.tsx`、テスト

### Step 8-2. 画像化

- [x] 完了

- 満たす criteria: `feedback.element.privacy.no-input-values`
- 対象ファイル: `elementPicker/{captureElementImage,drawElement,readUsedFontCss}.ts` とテスト（新規）、`src/lib/image.ts`、`package.json`、`pnpm-lock.yaml`
- 変更内容: `modern-screenshot` を入れる。入力欄・選択欄・`value-text` はクローンで空にする。文言と画像の両方を確かめる
  - レビューで足したもの: 書きかけの内容を映す場所（検索欄の写し、作成・プロフィールの「見え方」、タグ入力）に `data-user-value` を付けて除く。フォントは要素の文字に使うファイルだけを埋め込む（日本語のフォントは124個に分かれ、既定ではすべて取りに行く）。スクロールの位置・単独のアイコンの色と大きさ・段落の余白を画面に合わせ、何も描けていない画像は失敗にする

### Step 8-3. 見た目の表示

- [x] 完了

- 満たす criteria: `feedback.element.selected.preparing`、`feedback.element.selected.preview`、`feedback.element.selected.preview-fit`、`feedback.element.error.preview-failed`
- 対象ファイル: `ElementField.tsx`、Story、`.storybook/tests/feedback-element-picker.spec.ts`
- 変更内容: 画像を作っている間は送信を止める。外す・選び直すと、古い結果を捨てる

### Step 8-4. 送信と外す操作

- [x] 完了

- 満たす criteria: `feedback.element.selected.remove`、`feedback.element.selected.reset-on-close`、`feedback.element.error.keeps-selection`
- 対象ファイル: `FeedbackModal.tsx`、`__mocks__/actions.ts`、テスト
- 変更内容: FormData に要素・画像・`appVersion` を入れる

### Review Checkpoint: Batch 8（区切り2）

- [ ] 品質ゲート: 手元は負荷で不安定なので、下書きの PR の CI で確かめる（2026-12-23 ユーザー）
- [x] `/review-diff` → 修正 → コミット

## Batch 9: 管理者設定

### Step 9-1. 運営だけに渡すデータ

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `src/app/(main)/feedback/{adapter,interface}.ts`、`[id]/loadDetailViewModel.ts` とテスト
- 変更内容: 運営以外には `pageUrl`・`browserInfo`・`appVersion` を null にする（今は前の2つが画面のデータに渡っている）。要素を運営のときだけ別に読む処理は、表示する Batch 10 で足す

### Step 9-2. 送ったときの情報

- [x] 完了

- 満たす criteria: `feedback.admin.context`、`feedback.admin.app-version`、`feedback.admin.app-version-unknown`
- 対象ファイル: `[id]/_components/FeedbackContextInfo.tsx` と Story（新規）、`AdminSection.tsx`、テスト
- 変更内容: `page_url` は送った人が書き換えられるので、http と https だけをリンクにする。別のサイトへのリンクと見分けられるように、パスだけでなく URL の全体を出す

### Review Checkpoint: Batch 9

- [x] 受け入れテスト、軽い検査（区切り: Batch 11）。`/review-diff` → コミット

## Batch 10: 管理者設定に選ばれた要素を出す

### Step 10-1. 選ばれた要素

- [ ] 完了

- 満たす criteria: `feedback.element.admin.shown`、`feedback.element.access.detail-hidden`
- 対象ファイル: `[id]/_components/FeedbackElementInfo.tsx` と Story（新規）、`e2e/fixtures/{feedbackElement,actors,test}.ts`、`e2e/ledger/fixtures.json`、`e2e/isolated/feedback-element.spec.ts`（新規）、`e2e/pages/feedback-detail-page.ts`
- 変更内容: 投稿者・ほかの利用者・運営の3者で同じ投稿を開く

### Step 10-2. 画像とコピー

- [ ] 完了

- 満たす criteria: `feedback.element.admin.image`、`feedback.element.admin.image-missing`、`feedback.element.admin.snapshot-notice`、`feedback.element.admin.copy-selector`
- 対象ファイル: `FeedbackElementInfo.tsx`、テスト、`.storybook/tests/feedback-element-admin.spec.ts`（新規）
- 変更内容: 「送ったものと同じ画像」は、Storybook での表示と、Step 4-4 のバイト列の一致の両方で確かめる

### Review Checkpoint: Batch 10

- [ ] 受け入れテスト、軽い検査（区切り: Batch 11）。`/review-diff` → コミット

## Batch 11: デプロイの設定と仕上げ

### Step 11-1. ビルドの環境変数

- [ ] 完了

- 満たす criteria: なし（`feedback.rule.app-version-of-sender` を本番で成り立たせる）
- 対象ファイル: `.github/workflows/deploy-cloudflare.yml`
- 変更内容: `NEXT_PUBLIC_APP_VERSION` と `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` を渡す。鍵の生成と GitHub の secret への登録はユーザーが行う。登録されるまでマージしない

### Step 11-2. 文書

- [ ] 完了

- 対象ファイル: `.claude/rules/tdd-workflow.md`（「統合テストの fixture は日程と参加申請しか無い」が古い）、`docs/testing/e2e-fixtures.md`
- 変更内容: fixture の説明を今の状態に合わせ、偽の R2 の使い方を足す

### Review Checkpoint: Batch 11（区切り3）

- [ ] 品質ゲート: PR の CI で確かめる
- [ ] `/review-diff`（必須）→ 修正 → コミット

---

## マージの前にすること（Batch の外）

PR の CI が通ったあと、次の順で進める。どれも確認を取ってから行う。

- [ ] ユーザーが `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` を GitHub の secret に登録する
- [ ] #243 の状態を確かめ、適用の方法を決める（`db push` は使わない。ファイルと同じ番号で記録が残る方法にし、ずれを増やさない）
- [ ] `screenshot_url` に重複が無いことを、読み取りの SQL で確かめる。重複があれば適用せずに相談する
- [ ] マイグレーションを適用し、生成した型を手書きの型と比べる
- [ ] マージする（main への push で自動デプロイされる）

## ほかのブランチ・Issue との関係

| 相手 | 重なり | 対応 |
|---|---|---|
| PR #237（`fix/users-image-internal-path`） | `20261223130000`、catalog の制約の件数、`integrationExpectations`、`NOTIFICATION_CASES` | 番号はそれより後にする。件数は取り込んでから数え直す |
| `feat/issue-221-common-errors`（PR なし） | `requirements-feedback.md`、台帳の道具 | 先に入ったら取り込み直す |
| PR #102 | `modal/styles.ts`、`useVisualViewportBox.ts`、`BottomNav/styles.ts` | こちらは `modal.tsx` だけを触る。スマホの表示を取り込み後に見直す |
| PR #76 | catalog の期待値 | 取り込み後に照合する |

| Issue | 扱い |
|---|---|
| #24 | `feedback.admin.context` だけ本件で満たす。統合・運営による削除・通報などは混ぜない |
| #55 | 混ぜない。運営だけが読む列に `app_version` を足すことを申し送る |
| #127 | 混ぜない。投稿者が DB を直接呼んで投稿を消すと、画像は R2 に残る（今もある穴）。本件の「画像も消えている」は、アプリの削除の操作で確かめる。削除の順序と両立させる必要を申し送る |
| #128 | 混ぜない。同じ `createFeedbackAction` を触るので順序だけ調整する |
| #129 | 混ぜない。新しく足すエラーの経路だけは、DB の生の文を出さない |
| 新しい Issue（案） | 画像を置いた直後にサーバーが落ちる・後片付けの削除も失敗すると、どの投稿にも属さない画像が R2 に残る。本件ではログに残すだけにし、定期的な掃除は Issue にする（起票は承認を得てから） |
| #132 | 本件で満たした分だけ、不足の基準から外れる |

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---|---|
| `supabase/migrations/<番号>_add_feedback_elements.sql` | テーブル・列・索引・RPC |
| `src/__tests__/helpers/integrationBucket.ts` | メモリー上の R2 |
| `src/lib/storage/feedbackElementImages.ts`・`feedbackImages.ts`・`feedbackImageRules.ts`、`src/lib/feedbackElement.ts` | 要素の画像の保存と規則 |
| `src/app/api/feedback/elements/[feedbackId]/image/route.ts` | 運営だけに画像を返す |
| `src/components/blocks/FeedbackModal/elementPicker/` | 選択の画面・読み取り・画像化 |
| `src/components/blocks/FeedbackModal/{ElementField,AttachmentRemoveButton}.tsx` | 添付欄と×ボタン |
| `src/app/(main)/feedback/[id]/_components/{FeedbackContextInfo,FeedbackElementInfo}.tsx` | 管理者設定の表示 |
| 統合テスト2本、`e2e/isolated/feedback-element.spec.ts`、`e2e/fixtures/feedbackElement.ts`、`.storybook/tests/feedback-element-*.spec.ts` | 受け入れテスト |

### 変更ファイル

| ファイル | 変更内容 |
|---|---|
| `src/components/blocks/FeedbackModal/{FeedbackModal.tsx,ScreenshotField.tsx,schema.ts,actions.ts,styles.ts}` | 選択・送信・検査 |
| `src/app/(main)/feedback/adapter.ts`、`[id]/loadDetailViewModel.ts`、`[id]/_components/AdminSection.tsx` | 削除の順序・運営だけのデータ・表示 |
| `src/components/elements/modal/modal.tsx` | 閉じたときのフォーカスの戻り先 |
| `src/db/types.ts`、`scripts/e2e/environmentCatalog*`、`e2e/fixtures/*` | スキーマの変更に伴うもの |
| `scripts/e2e/{integrationExpectations.test,testClassification.test,notificationIntegrationPolicy}.ts`、`db-test-files.json`、`e2e/ledger/` | テストの追加に伴うもの |
| `.github/workflows/deploy-cloudflare.yml` | ビルドの環境変数 |

`e2e/fixtures/legacySessionResources.ts` は対象外（`session_id` を持たない）。`src/db/enum.ts` は enum を足さないので対象外。

## 検証方法

### 自動テスト

```bash
pnpm quality:changed --base $(git merge-base origin/main HEAD) --no-shadow
```

- active な47件が、すべて受け入れテストで満たされていること

### 手動テスト（R2 のある環境）

- [ ] 要素と画像を付けて送り、運営の詳細で同じ画像が見える（自動テストでは1本につながらない）
- [ ] 投稿を消すと、R2 から2種類の画像が消える
- [ ] 実機の iOS Safari と Android Chrome、PC の Firefox で、選ぶ・スクロール・押せないボタン・見た目の画像を確かめる（画像化は Chromium でしか試していない）
- [ ] スクリーンリーダーで、案内の読み上げを確かめる
- [ ] デプロイの前から開いていた画面で送り、前のコミット ID が記録される
