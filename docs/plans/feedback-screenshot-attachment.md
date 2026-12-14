# フィードバックのスクリーンショット添付

## Context

要件 `requirements-feedback.md` の US-F02「バグ報告時にスクリーンショットを添付できる」と 10.1 を実装する。10.1 の条件は、`feedback-screenshots/{timestamp}-{uuid}.{ext}` に置くこと、PNG / JPEG / WebP で 5MB まで、閲覧はログイン済みのユーザーだけ、の3つ。

ダイアログをモックに合わせる計画（`dialogs-mock-redesign.md`）の Batch D9 で調べた結果、添付は別の計画に分けた。そちらの計画では添付のボタンを置かない。押しても何も起きないボタンを作らないためで、`ffc0f044` と同じ判断。

今の状態:

| 要るもの | 今の状態 |
|---|---|
| DB | `feedbacks.screenshot_url text` は `0001` からある。`0028` で authenticated に INSERT の列として許可済み。型 `FeedbackWithUser.screenshotUrl` にも出ている。**マイグレーションは要らない** |
| アップロードの口 | `src/app/api/upload/route.ts`。認証は足した（このブランチのコミット）。保存先は公開バケット `scenario-images` の `scenarios/` に固定 |
| 保存先と閲覧 | `scenario-images` は r2.dev（`R2_PUBLIC_URL`）で公開されており、key を知っていれば誰でも見られる。しかも `feedbacks` の SELECT は anon にも開いている（`0028` の `feedbacks_select TO anon, authenticated`）ので、ここに置くと key が未ログインの人にも見える |
| 保存 | `feedbackFormSchema`・`createFeedbackAction` に添付の項目が無い |
| 表示 | フィードバック詳細（`[id]/_components/FeedbackDetail.tsx`）に画像の表示が無い。詳細画面の画像のモックは無い（モックは送るダイアログの「スクリーンショットを添付」だけ） |
| 後始末 | 送らずに閉じたとき・失敗したとき・削除したときに残るファイルの扱いが無い |
| 入力 | `FileUpload`（elements）はあるが、ドロップゾーン型のみ。モックはボタン型 |
| 縮小 | `resizeImage`（`src/lib/image.ts`）は正方形にセンタークロップする。シナリオの表紙向けで、スクリーンショットに使うと端が切れる |
| 開発環境 | `next dev` には R2 のバインディングが無い（`initOpenNextCloudflareForDev` を呼んでいない）。`/api/upload` は開発時にダミーの URL を返している |

## 決定事項

☑ は 2026-12-03 にユーザーが選んで確定した項目（末尾「確定した判断」）。

| 項目 | 方針 | 理由 |
|------|------|------|
| ☑保存先 | 新しい**非公開**の R2 バケット `feedback-screenshots`（バインディング `FEEDBACK_SCREENSHOTS`）を作る。r2.dev の公開アクセスもカスタムドメインも付けない。key は要件どおり `feedback-screenshots/{timestamp}-{uuid}.{ext}` | 公開バケットに置くと「ログイン済みのみ」を守れない。key は anon も読める `feedbacks` に入るため、推測できない key だけでは守れない |
| 閲覧の口 | `GET /api/feedback/screenshots/[...key]` が認証を確かめて R2 の中身を返す。返す条件は ①ログイン済み ②key が `feedback-screenshots/` で始まり形式に合う ③その key を `screenshot_url` に持つフィードバックがある、の3つ。返すときのヘッダーは `Cache-Control: private, max-age=3600` と `X-Content-Type-Options: nosniff`。`Content-Type` は保存時の値（PNG / JPEG / WebP のどれか）を使う | ③があるので、送られなかったファイルや、フィードバックに使われていない key は誰にも見えない。`private` は共有キャッシュに載せないため |
| DB に入れる値 | `screenshot_url` には URL ではなく **key** を入れる（列名は変えない）。表示用の URL `/api/feedback/screenshots/{key}` は `adapter.ts` の `toFeedbackDetail` で組み立てる | 口のパスやドメインが変わっても DB を直さずに済む。マイグレーションも要らない |
| ☑アップロードの経路 | 画像を **`createFeedbackAction` に FormData で渡し、Action の中で R2 に保存してから insert** する。insert に失敗したら、同じ Action の中で R2 から消す。別のアップロードの口は作らない | key をクライアントから受け取らないので「自分が上げたものか」を確かめる必要がそもそも無い。送らずに閉じたときは何もアップロードされていないので、後始末も要らない。代わりに Server Action の本文の上限（既定 1MB）を `experimental.serverActions.bodySizeLimit: '6mb'` に上げる |
| 縮小 | クライアントで、縦横比を保ったまま長辺 1920px 以下に縮め、WebP（品質 0.85）にする。`src/lib/image.ts` に `resizeImageKeepAspect` を足す。既存の `resizeImage`（正方形）は変えない | 文字が読める大きさを保ちつつ、多くの場合 1MB 未満に収まる。サーバー側でも 5MB と形式を検査する |
| 入力の UI | モックの「スクリーンショットを添付」（カメラのアイコン、ghost ボタン）。種類が**不具合（BUG）・画面・操作性（UI_UX）のときだけ**出す。選んだあとは小さなプレビュー・ファイル名・「外す」ボタンを出す。`FileUpload`（elements）に `variant="button"` を足して使う（Ark の FileUpload の Trigger と HiddenInput を使い、キーボード操作と a11y を保つ） | 汎用部品に寄せ、FeedbackModal の中で Ark を直接組み立てない |
| ☑種類を切り替えたとき | BUG / UI_UX 以外に切り替えたら、選んでいた画像を**外す**（プレビューの Object URL も解放） | 見えていない画像が送られる状態を作らない。Zod でも「BUG / UI_UX 以外で添付あり」は拒否する |
| 編集 | 編集のダイアログには添付を出さない（モックの「案内と自動送信の注意は出さない」と `feedback-deferred-items.md` の方針どおり）。`updateFeedback` は `screenshot_url` に触れない | 添付の差し替えは今回の範囲外 |
| 削除したとき | `deleteFeedback` で DB から消せたあとに、R2 からも消す。R2 の削除に失敗しても削除の操作は成功として返し、`logger.warn` を残す | 利用者から見た結果は DB の削除で決まる。R2 の消し残しは閲覧の口の③で誰にも見えない |
| 送信失敗の後始末 | Action の中で「R2 に保存 → insert」。insert が失敗、または例外のときは `bucket.delete(key)` を試す。レート制限・認証・検証は**保存より前**に済ませる | 失敗が決まっている送信で R2 に書かない |
| 消し残しの掃除 | 今回は作らない。万一の消し残し（Action が保存と削除のあいだで落ちた、など）は③で見えないので実害は無い。件数が問題になったら定期の掃除を別の計画で足す | 今回の範囲を小さく保つ |
| 直接の UPDATE | 投稿者は PostgREST から自分の行の `screenshot_url` を書き換えられる（`0028` は UPDATE を列で絞っていない）。書き換えられるのは「ログイン済みなら誰でも見られる、既にあるスクリーンショットの key」だけなので、見られる範囲は広がらない。今回は列の権限を絞らない | マイグレーションを増やさない。絞るなら `GRANT UPDATE (category, title, description, updated_at, ...)` の形で別途 |
| ☑開発環境 | `next.config.ts` で `initOpenNextCloudflareForDev()` を呼び、`next dev` でも wrangler のローカル R2 を使えるようにする | 開発時にダミーでは、添付の保存と表示を手元で確かめられない。`/api/upload` の開発時のダミー分岐はこの計画では触らない |
| E2E | 品質ゲートの E2E（`next start`）には R2 のバインディングが無い。E2E では「ボタンが種類によって出る・選ぶ・外す」までを見て、保存と表示は単体テスト（R2 をモック）と Storybook で見る | E2E に R2 のエミュレーターを持ち込まない |
| #33 への備え | 1件に画像が複数つく前提で、保存・後始末・参照の確かめを「key の一覧」で扱う。詳しくは下の「#33（要素を選んで添付）を後から足すための形」 | #33 で要素の範囲の画像を足すときに、口・保存先・後始末を作り直さずに済む |

## #33（要素を選んで添付）を後から足すための形

#33 は「画面の要素をクリックで選び、その情報（セレクタ・見えている文言・位置など）と、必要なら要素の範囲の画像を添付する」。今回は実装しないが、次の形にしておけば後から足せる。

| 部分 | 今回の作り | #33 で足すもの |
|---|---|---|
| 保存先 | 非公開バケット `feedback-screenshots` と `feedback-screenshots/` の prefix。保存部品 `putScreenshot(file)` は File を受け取るだけで、何の画像かを知らない | 要素の範囲の画像も同じバケット・同じ prefix・同じ部品で保存する（`modern-screenshot` などが返す Blob を File にして渡す）。形式（PNG / WebP）とサイズの検査もそのまま使える |
| アップロードの経路 | Action に FormData で渡し、Action の中で保存する。Action の中では、保存した key を**配列**（`uploadedKeys`）に集め、insert の失敗・例外ではその配列をすべて消す | FormData に `elementScreenshot`（File）と `elementInfo`（JSON の文字列）を足す。画像が増えても後始末は配列のまま動く。key をクライアントから受け取らない形も変わらない |
| 閲覧の口の③（参照の確かめ） | 「その key を参照するフィードバックがあるか」を `adapter.ts` の1つの関数 `isScreenshotKeyReferenced(key)` にまとめ、route からはそれだけを呼ぶ | 要素の画像の key を持つ列（例: `element_screenshot_url`）を足したら、この関数の条件に加えるだけでよい。口は変えない |
| 削除の後始末 | 行から key を集める関数 `collectScreenshotKeys(row)` を通して、集めた key をすべて消す | 新しい列をこの関数に加えるだけでよい |
| DB | 列は増やさない（`screenshot_url` に key を1つ） | 要素の情報（`element_info jsonb`）と要素の画像の key の列を、#33 のマイグレーションで足す。添付が3つ以上に増える見込みが出たら、列を足すより `feedback_attachments` の表に分ける |
| 縮小 | `resizeImageKeepAspect` は長辺だけで縮め、切り抜かない | 要素の範囲の画像にもそのまま使える |

この計画で #33 のために先回りして作るものは無い。上の3つ（`uploadedKeys`・`isScreenshotKeyReferenced`・`collectScreenshotKeys`）は、今回の画像1つでも自然な形なので、そのまま作る。

## 前提条件

- 土台は `feature/ui-redesign-scenarios`（93bae4d6 以降）。ダイアログの計画の D3（`93bae4d6` FeedbackModal・削除の ConfirmDialog）と Modal の作り直し（`1f531dcb`）の上で作業する。
- **ダイアログの共通部品は変えない。** 土台のブランチではダイアログの刷新の D4 が進行中のため、`Modal`・`ModalDismissButton`・`ConfirmDialog` などには手を入れない。必要になったら、変える前に実装ハーネスのセッションへ知らせる。`FileUpload`（elements）はダイアログの部品ではないので変えてよい。
- 済み: R2 バケット `feedback-screenshots` はユーザーが作成した（2026-12-03）。r2.dev の公開アクセスは有効にしない。
- 土台のブランチには、main 側の E2E 台帳と `pnpm quality:changed` がまだ無い。各 Batch の確認は `pnpm check`・`npx tsc --noEmit`・`pnpm vitest <対象> --maxWorkers=2` と、関係する E2E の個別実行で行う。台帳の更新は main への取り込みのときに行う。
- 新しい worktree では、型チェックの前に `npx next typegen` でルートの型（`typedRoutes`）を生成する。生成していないと `Link<T>` などで型のエラーが出て、コミットのフックも止まる。
- `0028_enable_rls_on_public_tables.sql` が入っていること（`screenshot_url` の INSERT 権限）。DB の変更は無い。
- `/api/upload` の認証（`fix(api): 画像アップロードの口に認証を足す`）が入っていること。

---

## Batch 1: 保存先と閲覧の口

R2 の非公開バケットを読み書きする部品と、認証付きで画像を返す口を作る。UI はまだ触らない。

### Step 1-1. バケットのバインディングと開発環境

- `wrangler.jsonc`: `r2_buckets` に `{ "binding": "FEEDBACK_SCREENSHOTS", "bucket_name": "feedback-screenshots" }` を足す。
- バインディングの型は、`/api/upload` と同じく使う側のファイルにローカルの型（`{ FEEDBACK_SCREENSHOTS?: R2Bucket }`）で置く（`cloudflare-env.d.ts` は無い）。
- `next.config.ts`: `initOpenNextCloudflareForDev()` を呼ぶ（確定した判断 4）。`experimental.serverActions.bodySizeLimit: '6mb'` を足す。

### Step 1-2. スクリーンショットの保存部品

- 新規 `src/lib/storage/feedbackScreenshots.ts`（サーバー専用）:
  - 定数 `FEEDBACK_SCREENSHOT_PREFIX = 'feedback-screenshots/'`、`ALLOWED_TYPES`（png / jpeg / webp）、`MAX_SIZE = 5 * 1024 * 1024`。
  - `validateScreenshotFile(file): Result<File>`: 形式とサイズを検査する。
  - `buildScreenshotKey(file): string`: `feedback-screenshots/{Date.now()}-{crypto.randomUUID()}.{ext}`。拡張子は MIME から決め、ファイル名から取らない。
  - `isScreenshotKey(key): boolean`: 正規表現で形式を確かめる（`..` や別のフォルダを弾く）。
  - `putScreenshot(file): Promise<Result<string>>`・`deleteScreenshot(key): Promise<Result<void>>`・`getScreenshot(key): Promise<Result<R2ObjectBody | null>>`: `getCloudflareContext()` から `FEEDBACK_SCREENSHOTS` を取る。無ければ `err`。
  - ログは `getAppLogger(['app', 'feedback'])`。
- テスト `src/lib/storage/__tests__/feedbackScreenshots.test.ts`: 形式・サイズ・key の形・`isScreenshotKey` の反例（`scenarios/...`、`feedback-screenshots/../x`、拡張子違い）。

### Step 1-3. 閲覧の口

- 新規 `src/app/api/feedback/screenshots/[...key]/route.ts`（GET、`dynamic = 'force-dynamic'`）:
  1. `createClient()` → `auth.getUser()`。未ログインは 401。
  2. `key = segments.join('/')`。`isScreenshotKey` で弾いたら 404。
  3. `isScreenshotKeyReferenced(key)`（`feedback/adapter.ts` に新設。今は `screenshot_url = key` の行があるか）が false なら 404。
  4. `getScreenshot(key)`。無ければ 404。
  5. 本文をストリームで返す。ヘッダーは `Content-Type`（保存時の値）、`Cache-Control: private, max-age=3600`、`X-Content-Type-Options: nosniff`。
- テスト `src/app/api/feedback/screenshots/__tests__/route.test.ts`（`@/lib/supabase/server` と `@opennextjs/cloudflare` を `vi.mock`）: 未ログインで 401 かつ R2 を読まない、prefix 外で 404、未参照の key で 404、参照ありで 200 とヘッダー。

### Step 1-4. 削除したときの後始末

- `src/app/(main)/feedback/adapter.ts` の `deleteFeedback`: 先の select に `screenshot_url` を足す。DB の削除に成功したら、`collectScreenshotKeys(row)`（新設。今は `screenshot_url` だけ）で集めた key をすべて `deleteScreenshot` する。失敗は `logger.warn` だけにして、`ok` を返す。
- `src/app/(main)/feedback/__tests__/adapter.test.ts` に追加: 添付ありの削除で R2 を消す、R2 の失敗でも成功、添付なしでは R2 に触れない、DB の削除が失敗したら R2 を消さない。

### Review Checkpoint: Batch 1

- [x] `pnpm check` 通過
- [x] `pnpm vitest src/lib/storage "src/app/api/feedback" "src/app/(main)/feedback" --maxWorkers=2` 通過
- [x] `npx tsc --noEmit` 通過
- [x] `/review-diff` 実行（約 7 ファイル・約 250 行の見込み）
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 2: 送信

ダイアログでの選択から、Action での保存までをつなぐ。

### Step 2-1. スキーマ

- `src/components/blocks/FeedbackModal/schema.ts`: `screenshot: z.instanceof(File).nullable().optional()` を足す。`superRefine` で「category が BUG / UI_UX 以外で screenshot あり」を拒否し、形式とサイズも検査する（メッセージは日本語）。サイズと形式の定数は `feedbackScreenshots.ts` と共有するため、定数だけをクライアントからも読める `src/lib/storage/feedbackScreenshotRules.ts` に分ける。
- 種類の値の集合 `SCREENSHOT_CATEGORIES = [BUG, UI_UX]` を同じファイルに置き、UI とスキーマの両方で使う。
- `__tests__/schema.test.ts` に追加。

### Step 2-2. Action

- `src/components/blocks/FeedbackModal/actions.ts` の `createFeedbackAction`: 引数を `FormData` にする。項目は `category`・`title`・`description`・`pageUrl`・`browserInfo`・`screenshot`（任意）。
  - 順番: 認証 → Zod → ユーザー取得 → レート制限 → （添付があれば）`putScreenshot` して key を `uploadedKeys` に積む → insert（`screenshot_url: key`）→ insert 失敗・例外なら `uploadedKeys` をすべて `deleteScreenshot`。
- `updateFeedbackAction` は今のまま（添付に触れない）。
- `__tests__/actions.test.ts` に追加: 添付ありで put してから key を insert、insert 失敗で delete、レート制限のときは put しない、BUG 以外で添付ありは put せず拒否、添付なしでは R2 に触れない。
- `.storybook` の `sb.mock` の既定の振る舞い（一定時間待って成功）が FormData の引数でも動くことを確かめる。

### Step 2-3. 縮小

- `src/lib/image.ts` に `resizeImageKeepAspect(file, { maxSide: 1920, quality: 0.85, format: 'image/webp' })` を足す。長辺が `maxSide` 以下なら大きさは変えず、形式だけ変える。
- 今は `src/lib/image.ts` のテストが無い。縦横比と長辺の計算を純粋な関数（`fitWithin(width, height, maxSide)`）に分け、そこだけ単体テストする。

### Step 2-4. FileUpload のボタン型

- `src/components/elements/file-upload/file-upload.tsx`・`styles.ts`: `variant?: 'dropzone' | 'button'` を足す。`button` のときはドロップゾーンを出さず、`ArkFileUpload.Trigger` を ghost ボタンとして出す。アイコンとラベルは props で受け取る。
- `file-upload.stories.tsx` に Button 型を足す。`file-upload.test.tsx` に「ボタンから選べる」「accept が HiddenInput に付く」を足す。

### Step 2-5. ダイアログ

- `src/components/blocks/FeedbackModal/FeedbackModal.tsx`・`styles.ts`:
  - 種類が `SCREENSHOT_CATEGORIES` のときだけ、「詳細」の `FormField` のすぐ下、公開の注記（`publicationNoticeId`）の上に `FileUpload variant="button"`（`Camera` アイコン、「スクリーンショットを添付」）を出す。モックの順（詳細 → 添付 → 似た声の案内 → 自動送信の注記）に合わせる。公開の注記は今の位置のまま（ダイアログの計画の判断 3）。
  - 既定の種類は機能要望（`DEFAULT_VALUES.category = FEATURE`）なので、開いた直後はボタンが出ない。
  - 選んだら `resizeImageKeepAspect` → `setValue('screenshot', file)`。プレビュー（サムネイル・ファイル名・「外す」）を出す。Object URL は `useImageUpload` と同じ要領で解放する（必要なら `useImageUpload` にリサイズ関数を渡せるようにして使い回す）。
  - 種類を切り替えて対象外になったら外す。
  - 送信は FormData を組んで `createFeedbackAction` に渡す（`pageUrl`・`browserInfo` も FormData に入れる）。
  - 編集のとき（`isEditMode`）と、送信済み・上限の表示（`showStatus`）のときは出さない。
  - `handleExitComplete` で、`reset()` と一緒にプレビューの Object URL を解放する（閉じてから開き直したときに前の画像が残らないように）。
  - Modal には props を足さない（`initialFocus`・`alert` などは今のまま使う）。
- `__mocks__/actions.ts`（Storybook の `sb.mock`）: `createFeedbackAction` の型を FormData の引数に合わせる。振る舞い（一定時間待って成功）は変えない。
- `FeedbackModal.stories.tsx`: 不具合で添付を選んだ状態、機能要望（ボタンが無い）、添付ありで送信中。
- `FeedbackModal.test.tsx`: 種類でボタンが出る・消える、選ぶとプレビュー、外す、切り替えで外れる、編集では出ない。今ある「公開の注記を表示し、どの種類にもスクリーンショット添付操作がない」（`FeedbackModal.test.tsx` 123行目）は、「不具合・画面操作性のときだけ添付操作がある」に書き換える。

### Review Checkpoint: Batch 2

- [x] `pnpm check` 通過
- [x] `pnpm vitest src/components/blocks/FeedbackModal src/components/elements/file-upload src/lib --maxWorkers=2` 通過
- [x] `npx tsc --noEmit` 通過
- [x] `/review-diff` 実行（約 10 ファイル・約 350 行の見込み）
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 3: 詳細での表示

### Step 3-1. 型と変換

- `src/app/(main)/feedback/adapter.ts`（`toFeedbackDetail`）・`interface.ts`: `screenshotUrl` を「key があれば `/api/feedback/screenshots/{key}`、無ければ null」に変える。key の各部分は `encodeURIComponent` する。
- `_components/_mocks.ts` に添付ありのモックを足す。

### Step 3-2. 表示

- `src/app/(main)/feedback/[id]/_components/FeedbackDetail.tsx`・`styles.ts`: 本文（`styles.detail_description`）の下、`MergedFeedbacks` の上に、添付があれば画像を出す。画像の部分は `_components/FeedbackScreenshot.tsx`（新規）に分ける。`<a href={url} target="_blank" rel="noopener">` で囲んだ `<img>`（`alt="添付されたスクリーンショット"`、`loading="lazy"`、幅は本文幅まで、角丸と影は既存のトークン）。`next/image` は使わない（認証付きの口を最適化サーバーから取りに行けないため）。Biome が `<img>` を指摘する場合は、その理由を書いて該当行だけ抑止する。
- 読み込みに失敗したら「スクリーンショットを表示できませんでした」に置き換える（`onError`）。
- `FeedbackScreenshot.stories.tsx`（新規）と `FeedbackDetailPage.stories.tsx` に添付ありの Story を足す（画像は Storybook の静的ファイル）。`FeedbackDetail.test.tsx` に「添付があれば画像とリンクが出る・無ければ出ない」を足す。

### Step 3-3. E2E

- `e2e/auth/feedback.spec.ts`: 種類が不具合・画面操作性のときだけ「スクリーンショットを添付」が出る。ファイルを選ぶとプレビューが出て、「外す」で消える。送信はしない（R2 が無いため）。
- 実行は `pnpm test:e2e e2e/auth/feedback.spec.ts e2e/auth/feedback-detail.spec.ts` に絞る（全体はマージ後に1回）。

### Review Checkpoint: Batch 3

- [x] `pnpm check` 通過
- [x] `pnpm vitest "src/app/(main)/feedback" --maxWorkers=2` 通過
- [x] `npx tsc --noEmit` 通過
- [x] `/review-diff` 実行（最終 Batch のため必須）
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

---

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---------|------|
| `src/lib/storage/feedbackScreenshots.ts` | 非公開バケットの読み書き・key の生成と検査（サーバー専用） |
| `src/lib/storage/feedbackScreenshotRules.ts` | 形式・サイズ・対象の種類の定数（クライアントとサーバーで共有） |
| `src/lib/storage/__tests__/feedbackScreenshots.test.ts` | 上のテスト |
| `src/app/api/feedback/screenshots/[...key]/route.ts` | 認証付きで画像を返す口 |
| `src/app/api/feedback/screenshots/__tests__/route.test.ts` | 上のテスト |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `wrangler.jsonc` | `FEEDBACK_SCREENSHOTS` バインディング |
| `next.config.ts` | `serverActions.bodySizeLimit`、`initOpenNextCloudflareForDev` |
| `src/lib/image.ts`（＋`src/lib/__tests__/image.test.ts` 新規） | `resizeImageKeepAspect`・`fitWithin` |
| `src/components/elements/file-upload/*` | `variant="button"` |
| `src/components/blocks/FeedbackModal/{schema,actions,FeedbackModal,styles}.ts(x)`（＋テスト・Story） | 添付の入力と保存 |
| `src/app/(main)/feedback/adapter.ts`（＋テスト） | 削除時に R2 も消す |
| `src/app/(main)/feedback/{adapter,interface}.ts`・`_components/_mocks.ts` | 表示用 URL の組み立て |
| `src/app/(main)/feedback/[id]/_components/FeedbackDetail.tsx`・`styles.ts`・`FeedbackScreenshot.tsx`（新規、＋Story・テスト） | 画像の表示 |
| `src/components/blocks/FeedbackModal/__mocks__/actions.ts` | Storybook のモックの引数を FormData に |
| `e2e/auth/feedback.spec.ts` | 添付の UI の E2E |

見込み: 約 20 ファイル、500〜650 行（テストと Story を含む）。

## 検証方法

### 自動テスト

```bash
pnpm vitest src/lib/storage "src/app/api/feedback" "src/app/(main)/feedback" src/components/blocks/FeedbackModal src/components/elements/file-upload --maxWorkers=2
npx tsc --noEmit
pnpm test:e2e e2e/auth/feedback.spec.ts e2e/auth/feedback-detail.spec.ts
```

### 手動テスト（`pnpm dev`、ローカル R2）

- [x] 不具合を選ぶと「スクリーンショットを添付」が出る。機能要望・その他では出ない
- [x] 縦長・横長の画像を選ぶと、切れずにプレビューが出る。「外す」で消える
- [x] 画像を選んだまま種類を機能要望に変えると、画像が外れる
- [x] 送信すると、詳細に画像が出る。クリックで新しいタブに原寸が開く
- [x] ログアウトして画像の URL を開くと 401 になる
- [x] 送らずに閉じたとき、ローカル R2（`.wrangler/state`）にファイルが増えていない
- [x] 自分のフィードバックを削除すると、ローカル R2 からも消える
- [x] 6MB の画像、GIF を選ぶとエラーが出て送れない
- [x] 編集のダイアログには添付が出ず、編集しても画像は残る
- [x] キーボードだけで添付・外す・送信ができる

> 手動テストは 2026-12-04 に、テスト用アカウントとヘッドレスの Chromium で確かめた。6MB の項目は、読めない画像は縮小できずに「5MB以下」のエラーで止まり、本物の大きな画像（25.8MB）は縮小されて添付できる。

### 本番の確認（デプロイ後）

- [x] `feedback-screenshots` バケットに r2.dev の公開 URL が無い（ダッシュボードの Public access が無効）。2026-12-04 に wrangler で確認（r2.dev は無効、独自ドメインも無し）
- [ ] 添付つきで送ったフィードバックの画像が詳細に出る

---

## 確定した判断（2026-12-03 ユーザー判断）

計画を書いた時点で「決めてほしいこと」として挙げた4つは、ユーザーがすべて推奨案を選んで確定した。

1. **保存先**: 新しい非公開バケット `feedback-screenshots` を作る。今の公開バケット `scenario-images` は使わない（key は未ログインでも読める `feedbacks` に入り、r2.dev から誰でも見られてしまうため）。
2. **アップロードの経路**: 画像ごと Server Action（`createFeedbackAction`）に送り、Action の中で保存する。Server Action の本文の上限を `experimental.serverActions.bodySizeLimit: '6mb'` に上げる。別のアップロードの口は作らない。
3. **種類を切り替えたとき**: 不具合・画面操作性以外に切り替えたら、選んでいた画像を外す。
4. **開発環境**: `next.config.ts` で `initOpenNextCloudflareForDev()` を呼び、`pnpm dev` でもローカル R2 を使う。`/api/upload` の開発時のダミー分岐はこの計画では触らない。
