# 静的な画面（Vite + TanStack Router）と Hono の API への移行

## Context

今のアプリは、画面を描くこともデータの読み書きも Cloudflare Workers の中の Next.js（OpenNext）が行う。画面のたびに Worker が動くため CPU 時間が長く、画面の中の移動も、そのたびにサーバーの応答を待つ。

2027-01-02 にシナリオの一覧と詳細を静的な画面に置き換えたサンプル（ブランチ `claude/workers-cpu-framework-study-6p9vbo` の `prototypes/scenarios-sample`）で確かめ、ユーザーが移行を決めた。

- 画面: Vite でビルドした静的ファイル。ルーティングは TanStack Router
- データの取得と保存: TanStack Query から、`hono/client` で API を呼ぶ
- API: Worker の上の Hono。ログインの確認・回数の制限・入力の検査をして JSON を返す。今の `viewModel.ts`・`adapter.ts` を使い、DB には本人のログイン情報（RLS）でつなぐ

ユーザーの言葉（2027-01-02）: 「機能はそのままに」「テスト対象の抽出が出来るかとかの、今の仕組みが動くかどうかも随時確認必要かもね。Playwrightのコードがどう変わるかも」

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| 進め方 | 画面のまとまりごとに移し、新旧を1つの Worker に並べる。1つの Batch を1つの PR にする | 全部を一度に替えると、崩れたときに原因を絞れない |
| v0.5.0 との関係 | Batch 1（検査の道具だけ）は先に develop に入れてよい。Batch 2 からは、v0.5.0 が本番に出てから develop に入れる。それまでは PR のまま develop に合わせておく | v0.5.0 はログインと DB の変更を含む。不具合が出たときに、移行が原因かを分けられるようにする |
| 並行する新機能 | まだ移していない画面は今までどおり Next.js で作る。移した画面は新しい構成で作る。移している最中の画面には、同時に別の PR を出さない（始める前に開いている PR を確かめる） | 同じ画面を2つの PR が触ると、片方の変更を落としやすい |
| 画面のファイル | 移した画面は、今と同じ場所に `page.spa.tsx`・`layout.spa.tsx`・`loading.spa.tsx`・`error.spa.tsx` として置き、同じ変更で Next.js の `page.tsx` などを消す。Batch 13 で `.spa` を外す。画面の URL との対応は `src/spa/router.tsx` に書く | Next.js はこの名前を画面として扱わない。台帳の抽出器が今と同じ ID（`page:…/page.tsx`）を付けられるので、契約とテストの結び付きが切れない |
| API のファイル | `src/server/` に Hono の登録を置く。保存の処理は今の `actions.ts` の関数のまま使い、`'use server'` と `revalidatePath` を外す。読み取りは `viewModel.ts` を呼ぶ。今の Route Handler は、標準の `Request`・`Response` だけを使う形に直して Hono に載せる | 業務の処理を書き直さない。台帳の `action:` の ID も変わらない |
| 画面からの呼び出し | `hono/client` で、URL を文字列で書いた形だけを使う。API を呼ぶだけの関数を間に挟まない | 型が画面まで届き、抽出器が URL から API の処理をたどれる |
| 保存のあとの更新 | `revalidatePath` の代わりに、保存が変えるデータの取り直しを `invalidateQueries` で指定する。今の指定1つずつに、どのキーの取り直しに当たるかを PR の本文に表で書く | 漏れると古い表示が残る |
| 書き漏れを防ぐ | 失敗の扱い・ログインの確認・保存のあとの取り直しは、共通の形に入れて、書かなくても効くか、書かないと型か lint で止まるようにする。画面を移す前に Batch 2 で形を決め、後の Batch は使うだけにする（Step 2-2） | ユーザーの言葉（2027-01-02）:「共通的な書き方・繰り返し同じ形を書く場合は共通ラッパーや汎用化、リンターなどを活用してエラーハンドリングなど必要な記述漏れがないようにして。」。前からの「内部で共通関数を呼ぶだけのラッパーは無駄だからいらない」とは両立する。必要な処理を受け持つものだけを共通にし、呼び出しを渡すだけの関数は作らない |
| 画面の移動の書き方 | Batch 13 までは、移した画面も `next/link`・`next/navigation` の import を残し、Vite のビルドで TanStack Router の部品に差し替える。`@tanstack/react-router` を import してよいのは `src/spa/` だけにし、lint で止める。Batch 13 で全部をまとめて書き換え、差し替えを消す | 共通の部品は新旧の両方が使う。画面だけ先に書き換えると、台帳の抽出器・テスト・Story が2通りの `Link` を扱うことになる。抽出器は知らない `Link` の操作を黙って落とすので、混ざらないようにする |
| `next/*` を戻さない | dependency-cruiser に、`src/server/` から `next/*`・`@opennextjs/*` への import を止める規則を足す。画面の側は、`next/link`・`next/navigation`・`next/image` だけを Batch 13 まで許す。理由はエラーの文に書く | 文書で縛ると漏れる |
| 移した URL の配信 | 静的ファイルの `_redirects` の 200（書き換え）で、移したパスを画面の HTML に向ける。`wrangler.jsonc` の `run_worker_first` からは外す。知らないパスは今と同じ静的な 404 | 移した画面も知らない URL も Worker を動かさない。`wrangler dev` で、移したパス・動的なパス・知らないパス・API の4通りを確かめた |
| Worker の入口 | `src/server/worker.ts`。回数の制限をかけてから、`/api/*` の移した分は Hono へ、残りは OpenNext へ渡す | 制限を1か所にし、Next.js を外すときは「残り」を消すだけにする |
| 手元と E2E での動かし方 | Batch 13 までは Next.js のサーバーが窓口のまま。移したパスは `rewrites` で Vite の成果物に、移した API は1つの受け口から Hono に渡す | E2E の起動・ログインの準備・順番待ちの仕組みを、途中で作り替えない |
| 戻し方 | 本番で移した画面が壊れたら、`wrangler rollback` で1つ前の版に戻し、その PR を打ち消す PR を出す。移行の PR（Batch 14 を除く）には DB の変更を入れない。1回のリリースに入れる画面のまとまりは、一度に確かめられる数にする | DB が変わらなければ、画面だけを戻せる。切り戻し用の旧画面は残さない |
| 検索エンジン | 画面の題名と説明は今と同じ内容をブラウザーで入れる。サーバーで描く画面は作らない | 下の「ユーザーが決めたこと」 |

## ユーザーが決めたこと（2027-01-02）

次の3つを示し、「3つともそれで進めて」と返事をもらった。develop に入れる前には、PR ごとに確かめる。

1. v0.5.0 を先に本番へ出し、そのあとで移行（Batch 2 から）を develop に入れる
2. 検索からの集客のための作り込み（サーバーで描く画面）はしない
3. PR ごとにブランチを分ける

## 今の仕組みが移した画面でも働くか（2027-01-02 に試した結果）

シナリオの一覧・詳細を、サンプルの形のまま `src/spa/`・`src/server/` に移した作業ツリーで流した。

| 仕組み | 今の見つけ方 | 移すとどうなるか | 対応 |
|------|------|------|------|
| 操作の台帳（画面の操作） | `src/app` の `page.tsx`・`layout.tsx` などから描画をたどる | 一覧と詳細の操作 164件が 0件になる。今ある契約の宛先が無くなるので検査は落ちる。**新しく足した画面は、保存ボタンがあっても指摘0件で通る** | Batch 1 |
| 操作の台帳（保存の処理） | `'use server'` | シナリオの Action が 9件から 2件になる。Hono の登録は「追えない呼び出し」として止まる | Batch 1 |
| ボタンから保存までのつながり | 関数の呼び出しと Action の import | TanStack Router の `Link` は操作ごと消え、`useMutation` の `mutate()` の先は追えない | Batch 1 |
| PR で流すテストの選択 | import の逆向きの追跡と `e2e/ledger/impact-rules.json` | `src/spa/`・`src/server/` を触っても機能に結び付かず、決まった smoke だけになる（記録は残るが PR は通る） | Batch 1（登録から保存の処理・画面までたどれるようになり、機能に結び付く）。ビルドの設定は Batch 2 で `impact-rules.json` に足す |
| criteria とテストの結び付き | テストに書いた criteria の ID | そのまま働く。画面のファイル名には依らない | なし |
| Worker に届けるパスのテスト | `src/app` の `page.tsx`・`route.ts` の一覧 | 消えたパスは余りとして落ちる。静的に配るパスは見ない | Batch 2 |
| Visual Diff・Storybook | Story のファイルと import | Story は部品を直接描くので働く。`next/*` の代わりは Storybook の別名が入れている | Batch 3 で TanStack Router の代わりを足す |
| lint（Biome のプラグイン） | `src/**` | そのまま働く | なし |
| 依存の向き・未使用の検査 | `src` 全体、Next.js の入口 | `src/spa/`・`src/server/` を全部「未使用」と数える。`next/*` を止める規則は無い | Batch 2 |
| CI の起動条件 | develop への PR すべて | パスで絞っていないので、そのまま働く | なし |

### 黙って抜けないための決まり

- 画面を移す PR で、契約の無い操作か保存の処理が台帳から消えたら、台帳の検査を失敗にする（`MOVED_SCREEN_LOST_TARGET`）。契約のあるものは、もとから宛先切れ（`MISSING_TARGET`）で止まる。2つを合わせると、移す前にあった操作は1件も黙って消えない。
- 登録の無い URL を呼ぶ画面・どこにも載せていない Hono のアプリ・URL か処理を読み取れない登録は、失敗か新しい不足として出す。
- `src/spa/` には、操作のある部品を直接書かない（台帳に載らないため）。lint で止める（Batch 2）。使われていないファイルは Knip が止める。
- 移す PR ごとに、次を本文に書く。
  - 画面ごとの操作の件数・API の件数・選ばれるテストの件数の、移す前と後。減ったものは1件ずつ理由を書く
  - わざと壊した確認: 保存のボタンの処理を外す・API の権限の確認を外す・画面の登録を1つ消す、の3つで、それぞれ落ちた検査かテストの名前

## Playwright のコードの変わり方

今のテストを1行も変えずに、今のアプリとサンプルの両方で、シナリオの spec（`e2e/scenarios/` と `e2e/auth/scenario-detail-actions.spec.ts`、PC とスマホ）82件を流した。両方で10件が、手元のデータに専用の印と件数が無いため落ちた。サンプルだけで落ちたのは1件で、Next.js が持つ英語の「見つからない」画面の文言を待つところ。

| 対象 | 変わるか |
|------|------|
| role と名前で探す操作・確認、page object、URL の確認 | 変わらない |
| ログインの準備（SDK の Cookie を `storageState` にする） | 変わらない。API も同じ Cookie を読む |
| `/api/scenarios/search` などの待ち受けと差し替え | 変わらない。URL と JSON の形を保つ |
| Server Action の応答を待つところ（2か所: プロフィールの保存、セッション詳細の保存） | 画面の URL への POST ではなく、API の URL を待つ |
| hydration を待つ・押し直すところ（日程の提出・確定、シナリオの登録） | 画面が出た時点で操作できるので、消す |
| 「見つからない」画面の文言 | 自前の画面を作り、日本語の文言に直す |
| テストが起動するサーバー | Batch 13 まで変わらない |

プロフィールの保存の例:

```typescript
// 前: Server Action は、開いている画面の URL に POST する
page.waitForResponse(
  (response) =>
    response.request().method() === 'POST' &&
    new URL(response.url()).pathname === '/profile',
);

// 後: 何を保存する要求かが URL で分かる
page.waitForResponse(
  (response) =>
    response.request().method() === 'PUT' &&
    new URL(response.url()).pathname === '/api/profile',
);
```

シナリオの登録の例（選択肢が開くまで押し直していた）:

```typescript
// 前
await expect(async () => {
  if ((await system.getAttribute('aria-expanded')) !== 'true')
    await system.click();
  await expect(option).toBeVisible({ timeout: SELECT_OPEN_TIMEOUT_MS });
}).toPass();

// 後
await system.click();
await expect(option).toBeVisible();
```

## 前提条件

- 要件定義書: 約束は変えない（振る舞いを変えない移行）。画面の移動中に出す内容のように利用者に見える違いが出るところは、その Batch で該当する要件定義書の decisions に書く
- 台帳と fixture: 画面と操作の ID は変えない。新しい入口は読み取りの API だけで、移す Batch で契約を書く
- リモートの DB への適用: Batch 14 だけ。この計画では適用せず、リリースのときに行う
- 依存の追加: `hono`・`@tanstack/react-router`・`@vitejs/plugin-react`（Vite は入っている）
- CI の区切り: すべての Batch が区切り（1 Batch = 1 PR）

## 画面を1つ移すときの「終わり」

- [ ] Next.js の `page.tsx`・`layout.tsx`・`loading.tsx`・`error.tsx` と、その画面だけが使っていた Next.js 用のコードが消えている
- [ ] 表示・操作・権限の差・空の状態・失敗・ログイン切れ・応答が届かないときが、移す前と同じ（既存の E2E・Storybook・部品のテストの確かめている内容を変えずに通る）
- [ ] PC とスマホの、移す前と後の画像を並べたものをユーザーに見せた（一覧・詳細・空・読み込み中・失敗）
- [ ] 上の「黙って抜けないための決まり」の件数の比較と、わざと壊した確認が PR の本文にある
- [ ] 共有 seed の E2E（PR の CI では流れない）のうち、その画面の spec を流した
- [ ] `revalidatePath` の指定の対応表が PR の本文にある
- [ ] 最初に読み込む JavaScript の量と、URL で直接開いたときの表示までの時間を、移す前と比べた

---

## Batch 1: 検査の道具を新しい形に対応させる

アプリの動きは変えない。

### Step 1-1. 移した画面を、今と同じ入口として見つける

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/extractors/routes.ts`・`scripts/e2e/sourceIndex.ts`
- 変更内容: `page.spa.tsx` などを `page.tsx` と同じ ID の入口にする。同じ場所に両方があれば失敗にする。外枠（`src/app/(main)/layout.tsx`）だけは Batch 13 まで新旧が並ぶので、操作は Next.js の側で数える

### Step 1-2. Hono の登録と、画面からの呼び出しをたどる

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/extractors/honoRoutes.ts`・`actions.ts`・`callbacks.ts`・`dependencies.ts`・`trustedCalls.ts`
- 変更内容: `.get`・`.put` などの登録から URL と処理を読む。処理が呼ぶ `actions.ts` の関数は今と同じ `action:` の入口、それ以外は `api:GET /api/scenarios/:id` の形の入口にする。`hono/client` の呼び出しを URL で登録に結ぶ

### Step 1-3. 移すときに操作が消えたら失敗させる

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/movedScreens.ts`・`scripts/e2e/staticGate.ts`
- 変更内容: 上の「黙って抜けないための決まり」の1つ目

### 試した結果

本物の Hono（5.0.8）で、シナリオの一覧と詳細をこの計画の形に仮に移した作業ツリーで確かめた（仮の移行はコミットしない）。

- 操作 164件の ID と、操作から保存の処理までの結び付きが、1件も変わらない。シナリオの保存の処理 9件も同じ ID で見つかる
- わざと壊すと落ちる: 登録を1つ消す（保存の処理の宛先切れ）・お気に入りのボタンの処理を外す（操作の宛先切れ）・一覧の部品を外す（94件の宛先切れ）
- 移すときに効くこと
  - 画面の JSX の入れ子を変えない。条件の枝が1段増えるだけで、その下の操作の ID が全部変わる。読み込みは `useSuspenseQuery` などで済ませ、部品を出す条件の形を今と同じにする
  - 保存の登録には `hono/validator` の `validator('json', …)` を付ける。無いと、画面の側で送る内容の型が付かない
  - 読み取りの API を1本足すごとに、契約と共通要件の判定が要る。1つの画面を開くときの読み取りは、できるだけ1本にまとめる

### Review Checkpoint: Batch 1

- [ ] 道具のテストが通過
- [ ] `pnpm e2e:ledger:check --base $(git merge-base origin/develop HEAD)` が、今の台帳を変えずに通過
- [ ] サンプルの形で、操作の件数が移す前と同じになり、わざと壊すと落ちる
- [ ] `/review-diff` 実行・指摘修正・コミット・push（区切り）

## Batch 2: 土台と、サービス紹介・利用規約・プライバシーポリシー

書き込みの無い3画面で、配り方・外枠・ログインの状態・CI を通す。

### Step 2-1. Hono の API と Worker の入口

- [ ] 完了

- 満たす criteria: なし（準備）
- 変更内容: `src/server/`（入口、回数の制限、ログインの Cookie の読み書き、`/api/me`、応答を使い回させないヘッダー）。`createDbClient` などを、Hono と Next.js のどちらから呼んでも動くようにする。Cloudflare の bindings（R2・Bot・回数の制限）の受け取りを1か所にする

### Step 2-2. 書き漏れを防ぐ共通の形

- [ ] 完了

- 満たす criteria: なし（準備）
- 変更内容: 下の表。今ある `confirmSave`・`settleSave`・`saveFailureMessage`・`toActionFailure`・`usePreferenceToggle` を使い、同じ働きのものを作り直さない。画面ごとの文言と振る舞いは今のまま変えない

| 漏れやすいこと | 共通にするところ | 漏れたときに止めるもの |
|------|------|------|
| 応答の失敗の確認（`hono/client` は 404・500 でも例外にしない） | `src/spa/api.ts` の `hc` に渡す `fetch`。失敗の応答と、応答が届かないときを、401・404・429・それ以外に分けた1種類の例外にする。画面の失敗の表示・再試行・ログインの案内は、その種類だけを見て決める | `/api` への直接の `fetch` と、`src/spa/api.ts` の外の `hc` を lint で止める |
| API の側のログインの確認 | 既定をログイン必須にし、ログインの要らない登録だけが、そう宣言する。利用者の ID は、確認を通った処理だけが型で受け取れる | 宣言の無い登録は 401 になる（忘れると閉じる側に倒れる）。全部の登録を「ログインなしで呼ぶ」テストで、公開の一覧と突き合わせる |
| 送られてきた内容の検査 | 1つの検査の関数（Zod のスキーマを渡す）。合わなければ、どの API も同じ形の 400 を返す | 検査を通さずに本文を読む書き方を lint で止める |
| 処理の中の例外 | `app.onError` で記録し、内部の事情を含まない同じ形の JSON にする | なし（1か所で必ず通る） |
| 保存のあとの取り直し | 保存を送る1つの関数。呼び出し（`api.….$put(…)`）と、取り直すキーの一覧を引数に取る。キーは省けず、要らないときは「無い」と書く | 型。この関数を通さない保存（`useMutation` と、GET 以外の呼び出しの直書き）は lint で止める |
| 取得したデータの写し | 無し（書き方の決まり） | 取得したデータを `useState` の初期値や `useEffect` で写す書き方を lint で止める |

- lint のエラーの文には、止める理由と正しい書き方を書く
- 表の1行ずつ、わざと壊して落ちることを確かめ、結果を PR の本文に書く
- 共通の関数を通しても、台帳が操作から保存の処理までたどれることは、Batch 1 のテストで確かめてある

### Step 2-3. Vite の画面の土台

- [ ] 完了

- 満たす criteria: なし（準備）
- 変更内容: `vite.config.ts`・`src/spa/`（外枠、ログインの状態、「見つからない」画面、失敗の画面、配色の先読み、フォントと CSS）。まだ移していない画面への移動は、ページ全体の読み込みにする

### Step 2-4. 配り方・開発・CI

- [ ] 完了

- 満たす criteria: なし（準備）
- 変更内容: `_redirects`・`wrangler.jsonc`・`next.config.ts` の `rewrites`・E2E のビルド（`verificationAppBuild.ts`）・デプロイの後の確認・`workerRoutes.test.ts`（画面と API の登録の一覧を正本にする）・knip・`e2e/ledger/impact-rules.json`（`vite.config.ts`・`src/spa/` の共通のファイルをテスト環境の規則に入れる）・lint（`next/*` を戻さない、`@tanstack/react-router` を `src/spa/` の外で使わない、`src/spa/` に操作のある部品を直接書かない）

### Step 2-5. 3画面を移す

- [ ] 完了

- 満たす criteria: 既存の criteria のまま（テストの確かめている内容を変えない）

## Batch 3: シナリオの一覧と詳細

- サンプルの「一覧で分かっている分を先に出し、残りを埋める」形を入れる
- 詳細を URL で開いたときの表示を速くする（画面ごとに JavaScript を分け、最初の API を HTML から先に呼ぶ）。移す前の時間と比べ、届かなければ PR の前に直す
- お気に入り・プレイ済み・レビュー・動画の保存（Action 7件）
- 画像の縮小（`next/image`）の代わり: 表示の大きさに合わせた画像を出す方法を、R2 の画像と YouTube の画像で決める

## Batch 4 から 14

| Batch | 内容 | 気を付けること |
|------|------|------|
| 4 | シナリオの登録・編集 | 画像のアップロード（R2）、書きかけの保存、ログイン切れのときの入力の保持 |
| 5 | ホーム・トップ・お知らせ | 未ログインのホームからトップへの移動、ベルの件数、通知から開くときの既読 |
| 6 | フィードバック（一覧・詳細・削除の記録） | 要素の画像、運営だけの画面 |
| 7 | 募集 | 未ログインの人が見る画面、申請 |
| 8 | セッションの一覧・履歴 | カレンダー、検索 |
| 9 | セッションの詳細 | 操作が 217件と最も多い。URL を知る人だけのセッションは検索に載せない指定をそのまま付ける。Discord のチャンネルの作成・削除（Bot への依頼） |
| 10 | セッションの作成・申請の確認・日程 | 候補の検索（今は Server Action の読み取り）を API の読み取りにする |
| 11 | 利用者・プロフィール・アプリ設定・チャンネル構成 | プッシュ通知の登録（`sw.js` は今のまま）、ログイン方法の連携、退会 |
| 12 | ログインの受け口・ログアウト・アイコンと画像の配信・`robots.txt`・マニフェスト | Discord と Google のログインの戻り先の URL を変えない。Cookie の更新。安全のためのヘッダー |
| 13 | Next.js と OpenNext を外す | 共通の部品の `next/*` を書き換え、差し替えを消す。Storybook を `react-vite` に、E2E のサーバーを Vite と Worker に替える。`.spa` を外す。下のナビとクイック操作の重複もここでまとめる |
| 14 | DB の読み書きを API だけに限る | マイグレーションを含む。API と Bot が出たあとに適用する順番を守る |

Server Action の読み取り7件（利用者・招待の候補・シナリオの検索、回数の確認、チャンネルの削除中の確認、ユーザー ID の空き、共有テンプレートの確認）は、使う画面の Batch で API の読み取り（GET）に替える。

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---------|------|
| `src/server/` | Hono の API と Worker の入口 |
| `src/spa/` | 画面の登録・外枠・起動 |
| `src/app/**/*.spa.tsx` | 移した画面 |
| `vite.config.ts` | 画面と API のビルド |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `scripts/e2e/extractors/` ほか | 新しい形の抽出（Batch 1） |
| `wrangler.jsonc`・`next.config.ts`・`.github/workflows/` | 配り方と CI |
| `src/lib/supabase/server.ts`・`src/lib/requestRateLimit.ts`・`src/middleware.ts` | Hono と共用できる形 |
| `.dependency-cruiser.mjs`・`knip.jsonc` | `next/*` を止める規則と入口 |

## 検証方法

### 自動テスト

- 手元: `pnpm check`・`pnpm typecheck`・変えたところのテスト
- 手元に残す検査: その画面の共有 seed の E2E
- 全体: PR の CI と、develop の6時間ごとの全件

### 手動テスト

- [ ] 各 Batch: PC とスマホで、新旧をまたぐ移動・戻る・再読み込み
- [ ] Batch 11・12: 本物の Discord と Google のログイン、プッシュ通知（リリースのあと）
