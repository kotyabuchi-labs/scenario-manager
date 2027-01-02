# 静的な画面（Vite + TanStack Router）と Hono の API への移行

## Context

今のアプリは、画面を描くこともデータの読み書きも Cloudflare Workers の中の Next.js（OpenNext）が行う。画面のたびに Worker が動くため CPU 時間が長く、画面の中の移動も、そのたびにサーバーの応答を待つ。

2027-01-02 にシナリオの一覧と詳細を静的な画面に置き換えたサンプル（ブランチ `claude/workers-cpu-framework-study-6p9vbo` の `prototypes/scenarios-sample`）で確かめ、ユーザーが移行を決めた。

- 画面: Vite でビルドした静的ファイル。ルーティングは TanStack Router
- データの取得と保存: TanStack Query から、`hono/client` で API を呼ぶ
- API: Worker の上の Hono。ログインの確認・回数の制限・入力の検査をして JSON を返す。今の `viewModel.ts`・`adapter.ts` を使い、DB には本人のログイン情報（RLS）でつなぐ

ユーザーの言葉（2027-01-02）: 「vite + hono構成用の大元ブランチを用意して、そこに入るようにして。で、そこに入れる時もci動くようにして」「前後でキャプチャ撮ってピクセル差分見た方がいいかもね」「機能はそのままに」「テスト対象の抽出が出来るかとかの、今の仕組みが動くかどうかも随時確認必要かもね。Playwrightのコードがどう変わるかも」

進み具合と、移し終えてから選ぶことは #532 で管理する。

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| 進め方 | 画面のまとまりごとに移す。移し終えるまでは、大元のブランチの中で Next.js の画面と並べて動かす。1つの Batch を1つの PR にする | 全部を一度に替えると、崩れたときに原因を絞れない |
| 大元のブランチ | `vite-hono` を develop から切り、移行の PR は全部ここに入れる。Batch 13 まで終えて全部の画面を見比べてから、まとめて1回で develop に入れる。入れる前にユーザーに確かめる | ユーザーの決定。移している途中の構成を、ふだんの開発と本番に出さない |
| 大元の CI | develop への PR と同じ検査を流す。`vite-hono` に入るたびに全件も流し、落ちたら専用の Issue に出す | PR では、変更に関係しないと判断したテストを流さないため |
| develop の取り込み | develop に新しい変更があれば、次の Batch を始める前に取り込む PR を `vite-hono` に入れる。移し終えた画面を develop の側が変えていたら、その変更を新しい画面に書き写し、取り込みの PR の本文に対応を書く | ためるほど、衝突と書き写し漏れが増える |
| v0.5.0 との関係 | v0.5.0 を先に本番へ出す。大元のブランチに入れるのは待たない。v0.5.0 の途中の直しは develop から取り込む | v0.5.0 はログインと DB の変更を含む。不具合が出たときに、移行が原因かを分けられるようにする |
| 並行する新機能 | 今までどおり develop に Next.js で作る。画面を移す前に、その画面を変える開いている PR が無いかを確かめ、あれば入るのを待つか、ほかの画面を先に移す | 移した画面への変更は書き写しになり、漏れやすい |
| 画面のファイル | 移した画面は、今と同じ場所に `page.spa.tsx`・`layout.spa.tsx`・`loading.spa.tsx`・`error.spa.tsx` として置き、同じ変更で Next.js の `page.tsx` などを消す。Batch 13 で `.spa` を外す。画面の URL との対応はフォルダーの並びから決まり、登録は書かない | Next.js はこの名前を画面として扱わない。台帳の抽出器が今と同じ ID（`page:…/page.tsx`）を付けられるので、契約とテストの結び付きが切れない |
| API のファイル | `src/server/` に Hono の登録を置く。保存の処理は今の `actions.ts` の関数のまま使い、`'use server'` と `revalidatePath` を外す。読み取りは `viewModel.ts` を呼ぶ。今の Route Handler は、画面を移す間は Next.js に残し、Batch 12 でまとめて標準の `Request`・`Response` だけを使う形に直して Hono に載せる | 業務の処理を書き直さない。台帳の `action:` の ID も変わらない |
| 画面からの呼び出し | `hono/client` で、URL を文字列で書いた形だけを使う。API を呼ぶだけの関数を間に挟まない | 型が画面まで届き、抽出器が URL から API の処理をたどれる |
| 保存のあとの更新 | `save` が、出ていない画面の読み取りを消し、出ている画面を `router.refresh()` で取り直す。今の `revalidatePath` 1つずつに、どの取り直しに当たるかを PR の本文に表で書く | 漏れると古い表示が残る |
| 書き漏れを防ぐ | 失敗の扱い・ログインの確認・保存のあとの取り直しは、共通の形に入れて、書かなくても効くか、書かないと型か lint で止まるようにする。画面を移す前に Batch 2 で形を決め、後の Batch は使うだけにする（Step 2-2） | ユーザーの言葉（2027-01-02）:「共通的な書き方・繰り返し同じ形を書く場合は共通ラッパーや汎用化、リンターなどを活用してエラーハンドリングなど必要な記述漏れがないようにして。」。前からの「内部で共通関数を呼ぶだけのラッパーは無駄だからいらない」とは両立する。必要な処理を受け持つものだけを共通にし、呼び出しを渡すだけの関数は作らない |
| 画面の移動の書き方 | Batch 13 までは、移した画面も `next/link`・`next/navigation` の import を残し、Vite のビルドで TanStack Router の部品に差し替える。`@tanstack/react-router` を import してよいのは `src/spa/` だけにし、lint で止める。Batch 13 で全部をまとめて書き換え、差し替えを消す | 共通の部品は新旧の両方が使う。画面だけ先に書き換えると、台帳の抽出器・テスト・Story が2通りの `Link` を扱うことになる。抽出器は知らない `Link` の操作を黙って落とすので、混ざらないようにする |
| `next/*` を戻さない | dependency-cruiser に、`src/server/` から `next/*`・`@opennextjs/*` への import を止める規則を足す。画面の側は、`next/link`・`next/navigation`・`next/image` だけを Batch 13 まで許す。理由はエラーの文に書く | 文書で縛ると漏れる |
| 途中の動かし方 | Batch 13 までは、手元も E2E も Next.js のサーバーが窓口。移したパスは `next.config.ts` の `rewrites` で Vite の成果物に、移した API は1つの受け口から Hono に渡す | 途中の構成は本番に出さないので、OpenNext の Worker と静的な配信を並べる仕組みは作らない。E2E の起動・ログインの準備・順番待ちの仕組みも途中で変えない |
| Vite の版 | Vite 8（Rolldown）で進める。Vitest・Storybook も同じ版を使う。`vite-tsconfig-paths` は、Vite が持つ `resolve.tsconfigPaths` に替えて外した | ユーザーの決定（2027-01-02）:「8で進めるようにして」 |
| 本番の配り方（Batch 13 で入れる） | 静的ファイルの `_redirects` の 200（書き換え）で、画面のパスを HTML に向ける。Worker が受けるのは `/api/*` など決まったパスだけにする。知らないパスは今と同じ静的な 404。Worker の入口は `src/server/worker.ts` で、回数の制限をかけてから Hono に渡す | 画面も知らない URL も Worker を動かさない。`wrangler dev` で、画面のパス・動的なパス・知らないパス・API の4通りが動くことは確かめてある |
| 見た目の確認 | 画面を移す PR ごとに、動いているアプリの移す前と後を撮り、ピクセルで比べる（下の「移す前と後のピクセルの比較」） | Storybook の見比べ（Visual Diff）は部品を直接描くので、外枠・画面の移動・フォントと CSS の順番・データの読み込みの違いが出ない |
| 戻し方 | 本番で壊れたら、`wrangler rollback` で移行前の版に戻す。移行の PR（Batch 14 を除く）には DB の変更を入れず、移行を出すリリースにはほかの機能を混ぜない | 全部の画面が一度に替わるので、戻すのも一度でできるようにしておく。DB が変わらなければ画面だけを戻せる。切り戻し用の旧画面は残さない |
| 検索エンジン | 画面の題名と説明は今と同じ内容をブラウザーで入れる。サーバーで描く画面は作らない | 下の「ユーザーが決めたこと」 |

## ユーザーが決めたこと（2027-01-02）

1. v0.5.0 を先に本番へ出す
2. 検索からの集客のための作り込み（サーバーで描く画面）はしない
3. PR ごとにブランチを分ける
4. 移行の PR は大元のブランチに集め、そこへの PR でも CI を動かす。CI が通った PR は、そのまま大元に入れてよい（「通ったら入れていい」）。develop と本番に出すのは、そのときに確かめる
5. 移す前と後の画面を撮り、ピクセルの差で確かめる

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
| CI の起動条件 | develop への PR すべて | 大元のブランチへの PR では何も動かない | Batch 1（Step 1-4） |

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

## 移す前と後のピクセルの比較

1つのスクリプト（`scripts/spa-parity/`）を全部の画面の Batch で使う。画面を最初に移す前（Batch 2）に入れる。移す前の版と後の版を、それぞれ本番と同じビルドで起動して撮る。

- 準備と撮影: `bash scripts/spa-parity/up.sh`（専用の DB とデータ、移す前のアプリ）→ `bash scripts/spa-parity/up.sh after`（いまの作業ツリー。直すたびに流す）→ `pnpm exec tsx scripts/spa-parity/run.ts --only <画面>`。撮る画面は `scripts/spa-parity/screens/<まとまり>.ts` に書く
- そろえる条件: 同じ手元のデータとログイン、止めた時計、止めたアニメーション、読み込み終えたフォントと画像。幅は PC とスマホ
- 撮る状態: 一覧・詳細・空・読み込み中・失敗（読み込み中と失敗は、データの応答を止めるか失敗にして作る）
- 先に、移す前の版どうしを2回撮って比べ、差が0になるまで条件をそろえる。0にならない場所は、場所と理由を記録する
- 小さくわざと壊した版（余白を1px ずらすなど）を撮り、差として出ることを確かめる
- 目標は差0ピクセル。残った差は、直すか、理由を PR の本文に書く。差の画像は手元のデータで撮ったものだけを使う
- 比べる処理と撮影の準備は、Visual Diff（`scripts/e2e/pr-artifacts/visual-diff/`）と Playwright の今の仕組みから使えるものを使う
- 比べる相手の Next.js の画面が無くなったら役目を終えるので、develop に入れる PR で消す

## 画面を1つ移す手順

初めて読む人が、この順に進められるようにしてある。書き方の正本は `.claude/rules/api-rules.md`。

1. `origin/vite-hono` からブランチを切り、共有メモと、その画面を変える開いている PR が無いかを見る。移す前の件数（操作・API・選ばれるテスト）を控える。
2. 読み取りを移す。`viewModel.ts` の関数を呼ぶ GET を `src/server/routes/<機能>.ts` に登録し、`src/server/api.ts` に1行足す。ログインの要る登録は、処理の中で登録済みの利用者かを確かめる。
3. 保存を移す。`actions.ts` から `'use server'` と `revalidatePath` を外して登録し、呼ぶ側を `save(api.…, { refetch: … })` にする。失敗したときにも `revalidatePath` していた Action は、呼ぶ側で失敗を出したあとに `router.refresh()` を呼ぶ（`useOwnReview.ts`）。
4. 画面を移す。`page.tsx` を `git mv` で `page.spa.tsx` にし、`queries`・`Metadata`・中身を書く。`InitialFetchPreload` で一覧の API を先読みしていた画面は、`initialUrls` に書き換える。`layout`・`loading`・`error` も同じ。まだ移していない画面が下に残るなら、そのファイルだけは Next.js の側も残す（足りない・余ると台帳の検査が止める）。中の部品の JSX は変えない（操作の ID が変わる）。
5. `pnpm e2e:ledger:update` → `pnpm e2e:ledger:check --base $(git merge-base origin/vite-hono HEAD)`。足した読み取りの契約と共通要件を書く。
6. `scripts/spa-parity/screens/<まとまり>.ts` に撮る画面を書き、比べる。
7. 手元の検査（`plan-mode.md`）・その画面の共有 seed の E2E・わざと壊す確認のあと、PR を出す。

並行して移すときは、次を守る。

| ファイル | 決まり |
|------|------|
| `src/spa/`・`src/lib/api/`・`src/components/`・`src/hooks/`・`scripts/spa-parity/` の共通のファイル・lint と依存の規則 | 土台の担当だけが変える。足りないものは共有メモに書いて知らせる |
| `src/server/api.ts` | 自分の機能の `.route()` を1行足すだけ |
| 台帳の生成物・`migrations.json`・`AGENTS.md` | 衝突したら手で混ぜず、`vite-hono` を取り込んでから `pnpm e2e:ledger:update`・`pnpm gen:agents` で作り直す |
| ほかのまとまりの画面の部品 | import はしてよい。変えるときは、その担当に知らせる |

移している間だけ起きること（全部移し終えると無くなるので、直さない）。

- 新旧の画面をまたぐ移動はページ全体の読み込みになるので、移る前に出したお知らせ（「シナリオを登録しました」など）が消える

## 画面を1つ移すときの「終わり」

- [ ] Next.js の `page.tsx`・`layout.tsx`・`loading.tsx`・`error.tsx` と、その画面だけが使っていた Next.js 用のコードが消えている
- [ ] 表示・操作・権限の差・空の状態・失敗・ログイン切れ・応答が届かないときが、移す前と同じ（既存の E2E・Storybook・部品のテストの確かめている内容を変えずに通る）
- [ ] PC とスマホの、移す前と後のピクセルの比較が差0（残った差は理由を書いた）。並べた画像をユーザーに見せた（一覧・詳細・空・読み込み中・失敗）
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
- 変更内容: `page.spa.tsx` などを `page.tsx` と同じ ID の入口にする。同じ場所に両方があれば失敗にする。`layout`・`loading`・`error` は、新旧の画面が下に並ぶ間だけ両方を置く（足りない・余っているときも失敗にする）。操作は Next.js の側で数える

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

### Step 1-4. 大元のブランチへの PR でも CI を動かす

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `.github/workflows/`（`test.yml`・`pr-visual-diff.yml`・`duplicates.yml`・`full-test-kick.yml`）・`.github/scripts/full-test/`・`scripts/e2e/githubEventSchema.ts`・`scripts/pre-push-check.mjs`
- 変更内容: `vite-hono` への PR で develop と同じ検査を流す。`vite-hono` に入るたびに全件を流し、落ちたら develop とは別の Issue に出す。develop の全件と、本番に出す前の証拠の照合（`release-gate.yml`）は変えない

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
- [ ] `pnpm e2e:ledger:check --base $(git merge-base origin/vite-hono HEAD)` が、今の台帳を変えずに通過
- [ ] サンプルの形で、操作の件数が移す前と同じになり、わざと壊すと落ちる
- [ ] `/review-diff` 実行・指摘修正・コミット・push（区切り）

## Batch 2: 土台と、サービス紹介・利用規約・プライバシーポリシー

書き込みの無い3画面で、画面の出し方・外枠・ログインの状態・CI を通す。

この Batch は PR を2本に分ける。2a は API の側（Step 2-1・2-2）、2b は画面の側（Step 2-3 から 2-6）。2b の前でも、共通の外枠から呼ぶ保存が新しい形で動くことを確かめられる。

### Step 2-1. Hono の API（2a）

- [x] 完了

- 満たす criteria: なし（準備）
- 変更内容: `src/server/`（登録、内容の検査、失敗の返し方、別のサイトからの保存を断る確認、応答を使い回させないヘッダー）と、Next.js から Hono へ渡す受け口（`src/app/api/[...path]/route.ts`）。どの画面にもある保存（フィードバック・通知の既読・ユーザー登録・ログアウト・Discord の DM の確認）を移す
- ログインの Cookie と Cloudflare の bindings は、どちらの側でも今の `src/lib` の関数で動くので、ここでは変えない。`next/headers` の置き換えは、受け口が Next.js から `src/server/worker.ts` に替わる Batch 13 で、`src/lib` の中だけを直す。`/api/viewer` の読み取りは、使う外枠と一緒に 2b で足す

### Step 2-2. 書き漏れを防ぐ共通の形（2a）

- [x] 完了

- 満たす criteria: なし（準備）
- 変更内容: 書き方と、書き忘れたときに止めるものの一覧は `.claude/rules/api-rules.md`。今ある `confirmSave`・`saveFailureMessage`・`toActionFailure` などはそのまま使い、画面ごとの文言と振る舞いは変えない
- 取得したデータを `useState` の初期値や `useEffect` で写す書き方を止める lint は、読み取りの最初の画面を移す Batch 3 で足す（今の画面は props で受けているので、先に足すと直す先が無い）
- 保存の行き先を台帳が最後までたどれるようにし、保存の書き方を変えても「新しい不足」にならないようにする（追えない操作が 330件から 260件に減り、手での承認が要る変更は 0件）

### Step 2-3. Vite の画面の土台（2b）

- [x] 完了

- 満たす criteria: なし（準備）
- 変更内容: `src/spa/`（ビルドの設定 `vite.config.ts`、画面の移動、ログインの状態、失敗の画面、配色の先読み、フォントと CSS）。まだ移していない画面への移動は、ページ全体の読み込みにする
- 画面ごとの登録は作らない。`src/app` に `page.spa.tsx` などを置くと、画面の移動（`src/spa/screens.tsx` の `import.meta.glob`）・Next.js の書き換え（`next.config.ts`）・台帳が、同じファイルの並びから読む。並行して移しても、同じファイルを直さずに済む
- 画面と共通の部品は `next/link`・`next/navigation` を import したまま使う。Vite のビルドでは `src/spa/next/` が代わりをする。`router.refresh()` は、画面に出ている読み取りをすべて取り直す
- 画面の移動と読み直しは Next.js と同じにする。読み込み中の表示がある画面へはすぐ移り、無ければ次の画面がそろうまで前の画面を残す。リンクで開くと読み直し、「戻る」では前の内容を出す。失敗の表示はほかの画面へ移ると消え、「再試行」で読み直す（`src/spa/screens.test.tsx`）
- どの画面の失敗の表示も受けなかったときは `src/app/error.spa.tsx` を出す。Next.js の英語の失敗の画面に当たる
- 「見つからない」画面・`redirect`・絞り込みの URL（nuqs）・画像（`next/image`）は、並行して移す前に Step 3-1 で足す

### Step 2-4. 開発・CI（2b）

- [x] 完了

- 満たす criteria: なし（準備）
- 変更内容: `next.config.ts` の `rewrites`・E2E のビルド（`verificationAppBuild.ts`）・`workerRoutes.test.ts`・knip・`e2e/ledger/impact-rules.json`（`src/spa/` の共通のファイルをテスト環境の規則に入れる）・検査（移した画面で Next.js のサーバーの機能と DB を使わない、`@tanstack/react-router` と `src/spa/` を `src/spa/` の外で使わない、`src/spa/` に操作のある部品を直接書かない。わざと書いて、4つとも止まることを確かめた）

### Step 2-5. 移す前と後のピクセルの比較（2b）

- [x] 完了

- 満たす criteria: なし（準備）
- 変更内容: 上の「移す前と後のピクセルの比較」のスクリプト。移す前の版どうしの差と、わざと壊した版が差として出ることを確かめ、結果を PR の本文に書く

### Step 2-6. 3画面を移す（2b）

- [x] 完了

- 満たす criteria: 既存の criteria のまま（テストの確かめている内容を変えない）

## Batch 3: シナリオの一覧と詳細

PR は1本。ほかの画面も使う部分（Step 3-1）も、データのある画面で確かめてから入れる。データのある画面の移し方をここで決めてから、ほかのまとまりを並行して始める。

### Step 3-1. ほかの画面も使う部分

- [x] 完了

- 満たす criteria: なし（準備）
- 変更内容（どれも `src/spa/`）
  - `notFound()`: ヘッダーや下のナビなど、いちばん外の外枠だけを残して、Next.js と同じ 404 の表示に替える。見た目を変えるかは移し終えてから決める（#532）
  - `redirect()`: 外枠を残したまま、履歴に残さず移る。画面を描く前に転送する必要があるもの（ログインの受け口など）は Batch 12 で Worker の側に置く
  - 絞り込みの URL: nuqs をそのまま使い、画面の移動と同じ仕組みで書く。nuqs に付いている TanStack Router 用のものは `1.0` を `1` に変えるので使わない
  - 画像: 元の画像をそのまま出す `<img>` にする。本番の OpenNext は、画像を縮める仕組み（`IMAGES`）をつないでいないので、今も元の画像を Worker が中継しているだけ。中継をやめ、ブラウザーが直接読む。見比べるときは、移す前の版も縮めない設定で作る

### Step 3-2. シナリオの一覧と詳細

- [x] 完了

- 一覧と詳細の画面、読み取り2本（`/api/scenarios/masters`・`/api/scenarios/:scenarioId`）、お気に入り・プレイ済み・レビュー・動画の保存7件
- URL を直接開いたときは、その画面のプログラムと最初の API を HTML から読み始める（`src/spa/startEarly.ts`）。画面の `queries` と `initialUrls` をビルドのときに動かして集めるので、画面ごとに書くものは無い
- 表示までの時間（手元の計測。スマホの大きさ・4G 相当・CPU を4倍遅くした5回の中央値）
  - 一覧から詳細へ移る: 808ms → 549ms
  - 詳細を URL で直接開く: 1.4秒 → 2.2〜2.7秒。通信は並行になり、残りは画面をブラウザーで組み立てる時間。CPU を遅くしなければ1秒ほど。さらに縮める方法（外枠を HTML に書いておく、最初に読むプログラムを減らす）は、全部の画面を移してから選ぶ（#532）
- 単体・部品のテストでは `useRouter` が外枠なしでも動く（`vitest.setup.ts`）。統合テストでも `api` が本物の登録をその場で呼ぶ
- やらないと決めたもの
  - 詳細を開いた瞬間に、一覧で分かっている分だけを先に出す形: 今の読み込み中の表示と見た目が変わるので、移し終えてから選ぶ（#532）
  - 取得したデータを `useState` に写す書き方の lint: 部品は今までどおり props で受け取り、移しても取り直しの範囲は変わらない
  - スクロールの位置を戻す処理: 読み込み直しても、今の仕組みだけで前と同じ位置に戻ることを確かめた

## Batch 4 から 14

Batch 3 が `vite-hono` に入ったら、次のまとまりを並行して移す。一覧と詳細は同じ外枠（`(browse)/layout.tsx`）に並んで出るので、同じ PR で移す。

| まとまり | Batch | 変えてよい場所 | 先に要るもの |
|------|------|------|------|
| A | 4 | `scenarios/new`・`scenarios/[id]/edit` と、登録と編集だけが使う部品 | Batch 3 |
| B | 5 | `home`・`src/app/page.tsx`・`notifications` | Batch 3（ホームがシナリオの部品を使う） |
| C | 6 | `feedback`・`(moderation)/feedback/deletions` | なし |
| D1 | 7・8 | `recruitments`・`sessions` の一覧と詳細（`(browse)`）・`history` | なし。募集は `sessions` の部品を 26か所で使うので、同じ担当が続けて移す |
| D2 | 9・10 | `sessions/new`・`sessions/[id]/applications`・`sessions/[id]/schedule` | `sessions/error.tsx`・`loading.tsx` は D1 と両方が使うので、先に入ったほうが `.spa.tsx` を足し、あとのほうが Next.js の側を消す |
| E | 11 | `users`・`profile`・`settings` | なし |

12 から 14 は、全部のまとまりが入ってから土台の担当が行う。

| Batch | 内容 | 気を付けること |
|------|------|------|
| 4 | シナリオの登録・編集 | 画像のアップロード（R2）、書きかけの保存、ログイン切れのときの入力の保持 |
| 5 | ホーム・トップ・お知らせ | 未ログインのホームからトップへの移動、ベルの件数、通知から開くときの既読 |
| 6 | フィードバック（一覧・詳細・削除の記録） | 要素の画像、運営だけの画面 |
| 7 | 募集 | 未ログインの人が見る画面、申請 |
| 8 | セッションの一覧・詳細・履歴 | カレンダー、検索。操作が 217件と最も多い。URL を知る人だけのセッションは検索に載せない指定をそのまま付ける。Discord のチャンネルの作成・削除（Bot への依頼） |
| 9 | セッションの作成 | 候補の検索（今は Server Action の読み取り）を API の読み取りにする |
| 10 | 申請の確認・日程 | 入力の途中で離れるときの確認、締め切りと確定の権限 |
| 11 | 利用者・プロフィール・アプリ設定・チャンネル構成 | プッシュ通知の登録（`sw.js` は今のまま）、ログイン方法の連携、退会 |
| 12 | 残りの Route Handler（一覧の検索・レビュー・画像のアップロードなど）・ログインの受け口・ログアウト・アイコンと画像の配信・`robots.txt`・マニフェスト | Discord と Google のログインの戻り先の URL を変えない。Cookie の更新。安全のためのヘッダー |
| 13 | Next.js と OpenNext を外す | 本番の配り方（`_redirects`・`wrangler.jsonc`・`src/server/worker.ts`・デプロイの後の確認）を入れる。共通の部品の `next/*` を書き換え、差し替えを消す。Storybook を `react-vite` に、E2E のサーバーを Vite と Worker に替える。`.spa` を外す。下のナビとクイック操作の重複もここでまとめる |
| 14 | DB の読み書きを API だけに限る | マイグレーションを含むので、移行が本番に出たあとに、develop への別の PR で出す |

Batch 13 のあと、`vite-hono` を develop に入れる PR で、大元のブランチのための指定（`test.yml`・`pr-visual-diff.yml`・`duplicates.yml`・`full-test-kick.yml`・`full-test/`・`githubEventSchema.ts`・`pre-push-check.mjs`・`coding-standards.md` の `vite-hono`）と、ピクセルの比較のスクリプト・この計画書を消す。

Server Action の読み取り7件（利用者・招待の候補・シナリオの検索、回数の確認、チャンネルの削除中の確認、ユーザー ID の空き、共有テンプレートの確認）は、使う画面の Batch で API の読み取り（GET）に替える。

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---------|------|
| `src/server/` | Hono の API と Worker の入口 |
| `src/spa/` | 画面の登録・外枠・起動 |
| `src/app/**/*.spa.tsx` | 移した画面 |
| `src/spa/vite.config.ts` | 画面のビルド |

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
- 全体: PR の CI と、`vite-hono` に入るたびの全件

### 手動テスト

- [ ] 各 Batch: PC とスマホで、新旧をまたぐ移動・戻る・再読み込み
- [ ] Batch 11・12: 本物の Discord と Google のログイン、プッシュ通知（リリースのあと）
