# 横取りルート（intercepting routes）の廃止と、レイアウトに一覧を置く2ペイン化

## Context

シナリオ・セッション・募集の3画面は、一覧から開いた詳細を「横取りルート」で右ペインに出している（`scenarios/@detail/(.)[id]`、`sessions/@detail/(.)[id]`、`recruitments/@detail/(.)[id]`。各 `@detail` には `default.tsx`・`page.tsx`、セッションと募集には `[...catchAll]` もある）。

この仕組みには2つの問題がある。

1. **固定ページが 404 になる**: Next の横取りは `beforeFiles` の rewrite（`/sessions/:id` かつ `Next-Url` ヘッダーで判定）で、同じ階層の固定ページを除外しない（canary のソースでも同じ）。一覧から画面内遷移で `/sessions/new`・`/sessions/history`・`/scenarios/new`（`/scenarios/import` や登録ダイアログから）へ進むと、`:id=new` として横取りされて 404 になる。URL の直開きとリロードでは起きない。
2. **見た目が変わる**: アプリ内の遷移では2ペイン、リロードや直開きでは単独の詳細ページになる。

そこで横取りをやめ、ルートグループの `layout.tsx` に一覧（左ペイン）を置き、`page.tsx`（一覧を広く表示）と `[id]/page.tsx`（一覧を狭くし、右に詳細）をそのグループに入れる。レイアウトは `searchParams` を受け取れないので、一覧の検索はブラウザ側で行う。URL（nuqs）を確定した条件の唯一の置き場所にし、条件をキーにしたクエリキャッシュで重複リクエストを防ぐ。

### 現状の整理（共通にできる部分と画面固有の部分）

| 項目 | シナリオ | セッション（参加予定・履歴） | 募集 |
|---|---|---|---|
| 外枠 | `scenarios/layout.tsx`（client。`InterceptedDetailPresence` で2ペインを判定） | `SessionWorkspace`（`basePath="/sessions"`。`/sessions/history` も一覧として扱う） | 同じ `SessionWorkspace`（`basePath="/recruitments"`） |
| 外枠のスタイル | `scenarios/styles.ts`（コンテナ幅 1072px） | `SessionWorkspace/styles.ts` がシナリオのスタイルを再エクスポートし、スクロール関係を足している | 同左 |
| 詳細の表示 | `ScenarioDetailView variant="pane"`。`ScrollArea` の中に置く。h1 にフォーカスする | `recruitments/SessionDetailRoute.tsx` を共有。`SessionDetailPresence`。詳細セクション自体がスクロールし、`DetailScrollContext` を持つ | 同左 |
| 一覧の取得 | `ScenariosContent` が effect で `/api/scenarios/search` を呼ぶ。サーバーの `page.tsx` は初期結果を渡す。`useFilterDraft`/`useFilterState` は `shallow: false` | `useSessionResults`（effect で取得し、`SessionListSession` の Map に結果を置く。実行中の重複は防がない）。nuqs は `shallow: true` | 同左（`/api/sessions/search`） |
| 一覧の位置の保存 | `ScenarioListSession`（`scrollTop` と `openedScenarioId`） | `SessionListSession` の `savePosition`/`takePosition` と、`SessionWorkspace` の復元処理 | 同左 |
| 一覧へ戻る導線 | 詳細 URL に一覧の条件を載せる（`/scenarios/:id?sort=…`）。`backHref` | `?returnTo=` と `resolveSessionReturnTo`。下位ページは `detailReturnTo` | 同左 |
| 下位・固定ページ | `new`、`import` | `new`、`history`、`[id]/applications`、`[id]/schedule/{availability,confirm}` | なし |

**共通にするもの**: 2ペインの外枠スタイル、2ペインの状態（詳細を開いているか、一覧が見えているか、アプリ内の遷移で開いたか）、一覧の位置の保存と復元、クエリキャッシュの基盤。

**画面ごとに残すもの**: 外枠のコンポーネント（シナリオは詳細を `ScrollArea` に入れる。セッションは詳細セクションがスクロールし、TOC 用の ref を渡す。この違いがあるので1つにまとめない）、各一覧のクエリ定義、詳細コンポーネント。

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| ルート構成 | `scenarios/(browse)/{layout,page,[id]/page}.tsx`、`sessions/(browse)/{layout,page,[id]/page,[id]/loading}.tsx`、`sessions/history/{layout,page,[id]/page}.tsx`、`recruitments/{layout,page,[id]/page}.tsx`。`scenarios/new`・`scenarios/import`・`sessions/new`・`sessions/[id]/applications`・`sessions/[id]/schedule/*` は2ペインの外に置く | 固定ページは静的セグメントなので `(browse)/[id]` より優先され、404 が根本から解消する。下位ページは作業用の全幅画面なので、2ペインの外に置く。募集には固定ページが無いので、ルートグループは不要 |
| 詳細の部品の置き場所 | `[id]/page.tsx` だけを `(browse)/[id]/` へ移す。`scenarios/[id]/_components`・`adapter.ts` などと `sessions/[id]/`（下位ページを含む）は今の場所に残す | セッションの下位ページはグループの外に必要なので、`[id]` フォルダは2つになる。シナリオも同じ形にそろえ、相対 import の大量の書き換えを避ける。slug 名はどちらも `id` にする（Batch 4 で `next build` を通して確かめる） |
| 履歴の詳細 URL | `/sessions/history/:id` を新しく作る。履歴の一覧から開くとここへ遷移し、左に履歴の一覧を出す | レイアウトは1種類の一覧しか描けない。`/sessions/:id` のままだと左に参加予定の一覧が出てしまう。同じセッションを別の URL で出す前例として `/recruitments/:id` がある |
| 一覧の条件の持ち方 | 詳細 URL にも一覧の条件を載せる（`/sessions/:id?upcomingSort=…`、`/recruitments/:id?q=…`）。`?returnTo=` は廃止する | URL を条件の唯一の置き場所にすれば、リロードしても同じ一覧が出る。「一覧に戻る」は今の URL の条件から作れる |
| 詳細 URL を外から開いたとき | どこから開いても（広い画面では）2ペインで表示する。左の一覧は URL の条件、無ければ既定の条件で出す | 合意した方針「リロードしても同じ2ペイン」をそのまま当てる |
| 検索の通り道 | 既存の Route Handler（`/api/scenarios/search`、`/api/sessions/{upcoming,search,history,calendar}`）を GET で使う。中で `adapter.ts` の検索関数を呼ぶ構成は変えない | 既にあって動いている。Server Action は POST で、1つずつ順に実行されるので、並行取得と中断（`signal`）に向かない |
| キャッシュの実装 | **TanStack Query v5（`@tanstack/react-query`）を導入する**。`SessionListSession` を共通化する案は採らない | 下の「キャッシュ実装の比較」を参照。実装前に Context7 で `infiniteQueryOptions`・`prefetchInfiniteQuery`・`keepPreviousData`・`isServer` の v5 の書き方を確かめる |
| クエリキー | `['scenarios','list', viewerId, 正規化した検索文字列]`、`['sessions','upcoming', viewerId, sort, group]`、`['sessions','public', viewerId, query]`、`['sessions','history', viewerId, query]`、`['sessions','calendar', viewerId, year, month]` | `viewerId` を含め、ログイン・ログアウトで別のキャッシュに切り替える。検索文字列は `serializeSearchParams` など既存のシリアライザで作る |
| 確定時（submit） | キーワードの確定、絞り込みパネルの「適用」、条件チップを外す、リセット、並び替えでは、その場の条件で `queryClient.prefetchInfiniteQuery(options(next))` を直接呼んでから、URL に `shallow: true` で書く | 合意どおり effect を経由しない。URL 側のクエリも同じキーで実行中のリクエストに相乗りするので、リクエストは1回で済む |
| URL 側の経路 | 戻る・進む、リンク（タグ `/scenarios?tags=…`、サイドメニュー）、初回表示、リロードは、nuqs の値をキーにした `useInfiniteQuery` で受ける | URL が変わればキーが変わり、キャッシュに無ければ取得し、あれば取得しない |
| 即時適用の絞り込み（シナリオ一覧の常設パネル） | URL 側の経路で受ける（`useFilterState` は関数での更新を残し、`shallow: true` にする） | 確定ボタンが無い操作で、関数で条件を合成するため、その場では確定値を持たない。nuqs の状態は即座に変わり、同じ描画でキーが変わるので遅れは無い |
| 入力中の下書き | `useFilterDraft` の draft は内部状態のまま。`useTransition` と `isPending` は削除し、読み込み中の表示はクエリの状態（`isFetching`・`isPlaceholderData`）から渡す | `shallow: true` ではサーバーで描き直さないので、トランジションは意味を持たない |
| 鮮度 | 既定 `staleTime: 60_000`、`refetchOnWindowFocus: false`、`placeholderData: keepPreviousData`。変更操作の後は明示的に無効化する（セッションは `markSessionListsDirty`、シナリオはお気に入り・プレイ済みの切り替え） | 詳細から詳細へ移っても、一覧のオブザーバーはレイアウトに残り、キーも変わらないので再検索しない。検索中も前の結果を出しておく今の挙動を保つ |
| 狭い画面での一覧の取得 | 詳細ルートでシェルの幅が 1072px 未満（一覧を CSS で隠す幅）のときは `enabled: false` にする。幅は `ResizeObserver` で測る（`useTwoPaneWidth`） | 共有リンクやリロードで詳細を直接開くたびに、表示しない重い RPC（`search_scenarios`）が走るのを防ぐ。一覧ルートでは常に有効にする |
| 初回のデータ | サーバーからの初期データは渡さない。レイアウトでマスターデータ（システム・タグ）・見出し・絞り込みパネル・スケルトンをサーバーで描き、一覧ページの `page.tsx` で `ReactDOM.preload(検索API URL, { as: 'fetch', crossOrigin: 'anonymous' })` を出して、HTML を読んでいる間に取得を始める。`[id]` では出さない | レイアウトより後ろの `page.tsx` からは、一覧の最初の取得より前にキャッシュへ値を入れられない。取れる最善の策は、取得の開始を早めること。API の URL は queryFn と同じ関数で作り、確実に一致させる |
| 2ペインの外枠 | `src/components/blocks/TwoPaneLayout/` に、スタイル（`scenarios/styles.ts` から移す。コンテナ名を `two-pane-shell` に改名）、`TwoPaneStateContext`、`useTwoPaneWidth`、`useListReturnPosition` を置く。外枠コンポーネントは画面ごと（`ScenarioBrowseShell`、`SessionBrowseShell`） | 2つ以上の使い手がいる部分だけをまとめる。詳細のスクロールの持ち方が違うので、外枠そのものは分けておく |
| スライドインとフォーカス | アプリ内の遷移で一覧から詳細を開いたときだけ、スライドインと（シナリオの）h1 へのフォーカスを行う。リロードや直開きでは行わない。判定は外枠で「前の pathname」を state に持つ React 公式のパターン（描画中に setState）で行う | 今の挙動（直開きはアニメーションもフォーカス移動も無し）を保つ。ページを読み込んだ直後にフォーカスを奪わない |
| 見出しの階層 | 詳細ルートでは、詳細のタイトルを h1 にし、一覧の見出しを h2 にする（セッションは `SessionPagePanel` の見出しを外枠のコンテキストで切り替え、`isStandalone` を削除する） | 狭い画面で一覧を隠したときも、ページに h1 が1つあるようにする |
| 一覧の位置の保存 | `useListReturnPosition`（jotai の atom に1件だけ保存）。一覧ルートでのクリックでは、スクロール位置とフォーカス先を保存する。詳細ルートでミニ一覧をクリックしたときは、フォーカス先だけを更新する。一覧ルートに戻ったら対象のリンクを待ち、スクロールを戻してフォーカスし、画面の外なら `scrollIntoView({ block: 'nearest' })` する | シナリオとセッションで同じ処理が必要になる。jotai は既存の依存 |

### キャッシュ実装の比較（engineering-principles 6）

| 観点 | `SessionListSession` を共通化 | TanStack Query v5 |
|---|---|---|
| 実行中のリクエストの共有（submit と URL の2つの経路を1回にする） | 無い。自分で作る必要がある | `prefetchInfiniteQuery` と `useInfiniteQuery` が同じキーで自動的に共有する |
| 「もっと見る」 | `pages` を自前で管理している | `useInfiniteQuery` と `getNextPageParam` |
| 変更後の再取得 | `version` と `markDirty` | `invalidateQueries` |
| 中断・失敗・再試行 | `request.current` の世代管理と `failedOperation` を自前で持つ | `signal`、`isError`、`refetch` |
| 狭い画面で止める | 自前の分岐 | `enabled` |
| 依存 | 追加なし | 1パッケージ追加（gzip で約13KB） |

既存の依存（nuqs、jotai）にはクエリキャッシュの機能が無い。成熟していて保守されている TanStack Query が要件（重複防止、ページ送り、無効化、条件ごとのキャッシュ）を全部満たすので、自分では書かない。`useSessionResults`・`SessionListSession`・`ScenarioListSession` の結果キャッシュは、これに置き換えて削除する。

### 初回表示と検索エンジン（調査結果）

- **レイアウト**: Next の仕様で `searchParams` を受け取れない。
- **一覧ページ `page.tsx` で `HydrationBoundary` を使う案**: `page.tsx` の描画結果は `children`、つまり一覧より後ろの詳細ペインに入る。一覧が先に描かれて取得を始めた後でキャッシュに値が入るので、二重に取得してしまう。採らない。
- **ミドルウェアで検索文字列を独自ヘッダーに載せ、レイアウトで `headers()` から読む案**: SSR で一覧を描くことはできる。ただし、レイアウトが検索条件を見ないという Next の設計に反し、`updateSession` の応答作りにも手が入る。必要かどうかはユーザー確認事項。
- **`[id]`**: 狭い画面では一覧を出さないので、初期データも preload も不要。
- **検索エンジン**: 一覧の HTML にはカードが入らない（JavaScript を実行するクローラーには表示される）。詳細ページは今までどおりサーバーで全部描く。

## 前提条件

- 環境: `.env*` を読まない。DB に接続しない。E2E は `pnpm test:e2e`（本番ビルド、ポート 3100）で、共有のクラウド DB に向けて実行するので、`testing-patterns.md` に従う。
- 依存: `pnpm add @tanstack/react-query`（v5）。
- 事前調査: Batch 1 の前に、Context7 で TanStack Query v5 の Next.js App Router 向けの設定（`isServer`、ブラウザでは同じ QueryClient を使い回す `getQueryClient`）と `infiniteQueryOptions` を確かめる。

---

## Batch 1: クエリキャッシュの基盤

TanStack Query を入れ、アプリ・Storybook・Vitest で使えるようにする。画面の挙動は変えない。

### Step 1-1. 依存と QueryClient

- 対象ファイル: `package.json`、`pnpm-lock.yaml`、`src/lib/queryClient.ts`（新規）
- 変更内容: `makeQueryClient()`（`staleTime: 60_000`、`refetchOnWindowFocus: false`、`retry: 1`）と、`getQueryClient()`（サーバーでは毎回新しく作り、ブラウザでは同じものを返す）。

### Step 1-2. Provider を置く

- 対象ファイル: `src/components/providers/QueryProvider.tsx`（新規、`'use client'`）、`src/app/layout.tsx`
- 変更内容: `JotaiProvider` の内側に `QueryProvider` を置く。

### Step 1-3. Storybook とテストの補助

- 対象ファイル: `.storybook/preview.ts`、`src/__tests__/helpers/queryClient.tsx`（新規）
- 変更内容: Story ごとに新しい QueryClient（`retry: false`）を渡すデコレーター。テスト用の `createTestQueryClient()` と、`QueryClientProvider` と `NuqsTestingAdapter`（`hasMemory`、`onUrlUpdate` を渡せる）でくるむ wrapper。

### Review Checkpoint: Batch 1

- [ ] `pnpm check` 通過
- [ ] `pnpm vitest` 関連テスト通過
- [ ] `/review-diff` 実行（ファイル数 > 5 の場合）
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 2: シナリオ一覧の検索をクエリキャッシュへ移す

横取りの構成はそのまま残し、データの取り方だけを新しい方式に変える。

### Step 2-1. 一覧のクエリ定義

- 対象ファイル: `src/app/(main)/scenarios/listQuery.ts`（新規）、`src/app/(main)/scenarios/__tests__/listQuery.test.ts`（新規）
- 変更内容:
  - `scenarioListKeys`。
  - `buildScenarioSearchUrl(filter, sort, offset)`: `serializeSearchParams` に `limit=20&offset=` を付けて URL を作る。Batch 4 の preload もこの関数を使う。
  - `scenarioListQueryOptions(viewerId, filter, sort)`: `infiniteQueryOptions`。`queryFn` は `signal` を付けた fetch。`getNextPageParam` は、読み込んだ件数が `totalCount` に届いていなければ `pages.length * 20` を返す。
- テスト: キーの正規化（同じ条件なら同じキー）、URL の組み立て、次のページの判定。

### Step 2-2. 絞り込みの hook を shallow にする

- 対象ファイル: `src/components/blocks/FilterPanel/useFilterDraft.ts`、`useFilterState.ts`、`interface.ts`
- 変更内容:
  - `shallow: true` にし、`useTransition` と `isPending` を削除する（`FilterStateBase` からも外す）。
  - `useFilterDraft({ onCommit })`: `commit` と `commitWith` は、確定する条件 `next` で `onCommit?.(next)` を呼んでから URL に書く。

### Step 2-3. `ScenariosContent` を `useInfiniteQuery` にする

- 対象ファイル: `src/app/(main)/scenarios/_components/ScenariosContent.tsx`、`src/app/(main)/scenarios/_components/ScenarioListSession.ts`、`src/app/(main)/scenarios/page.tsx`
- 変更内容:
  - 検索の effect、`resultState`、`restoredQuery`、`handleLoadMore`、`categoryCounts` を同期する effect を削除する。
  - `useInfiniteQuery(scenarioListQueryOptions(viewerId, committed, sort))` に置き換え、`placeholderData: keepPreviousData` を付ける。`viewerId` は `useAuth()` から取る。
  - submit の経路: `onCommit` と並び替えの処理で `queryClient.prefetchInfiniteQuery` を呼んでから URL に書く。
  - `page.tsx` の初期結果は、初期のキーと一致するときだけ `initialData` として渡す（この Batch の間だけ。Batch 4 で取り除く）。
  - `ScenarioListSession` から `snapshot` を削除する。
  - 取得に失敗したら、一覧に再試行の導線を出す（セッションの一覧と同じ形にそろえる）。

### Step 2-4. お気に入り・プレイ済みを切り替えた後の無効化

- 対象ファイル: `src/app/(main)/scenarios/[id]/_components/ScenarioDetailPanel/ScenarioDetailActions.tsx`
- 変更内容: 切り替えが成功したら `invalidateQueries({ queryKey: scenarioListKeys.all })` を呼ぶ（`is:fav` などの絞り込みと分類件数を最新にする）。

### Step 2-5. 単体テスト

- 対象ファイル: `src/app/(main)/scenarios/_components/__tests__/ScenariosContent.test.tsx`（新規）
- 確認すること:
  - (a) キーワードを確定すると fetch が1回だけ呼ばれ、`onUrlUpdate` の `options.shallow` が `true` になる。
  - (b) 確定で先に始めた取得の途中で URL 側のクエリが同じキーになっても、追加の fetch が起きない。
  - (c) URL の条件を差し替える（戻る・進むを再現）と1回だけ取得し、取得済みの条件に戻すと取得しない。
  - (d) 並び替えも (a) と同じ。

### Review Checkpoint: Batch 2

- [ ] `pnpm check` 通過
- [ ] `pnpm vitest` 関連テスト通過（`ScenarioListPanel.test`・`ScenarioCompactPane.test`・`ScenarioFilters.test` が `isPending` を削除した後も通ること）
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 3: 2ペインの共通部品

### Step 3-1. 外枠のスタイルを移す

- 対象ファイル: `src/components/blocks/TwoPaneLayout/styles.ts`（`scenarios/styles.ts` から `git mv`）、`src/app/(main)/scenarios/layout.tsx`、`src/app/(main)/sessions/_components/SessionWorkspace/styles.ts`
- 変更内容: コンテナ名を `two-pane-shell` に改名する。スライドインは `detailPaneSlideIn` に分け、表示の切り替え（`detailPaneVisible`）とは別にする。

### Step 3-2. 2ペインの状態

- 対象ファイル: `TwoPaneLayout/TwoPaneStateContext.tsx`、`TwoPaneLayout/useTwoPaneWidth.ts`、`TwoPaneLayout/index.ts`（すべて新規）
- 変更内容:
  - `TwoPaneStateProvider({ isDetailRoute, shellRef })` が `{ isDetailOpen, isListVisible, openedInApp }` を渡す。
  - `openedInApp`: 前の pathname を state に持ち、変わったら描画中に `true` にする。
  - `isListVisible`: `!isDetailRoute || 幅 >= 1072`。
  - `useTwoPaneWidth(ref, 1072)`: `ResizeObserver` で測り、測るまでは `null` を返す。
  - 1072 は styles のリテラルと対応させ、両方にコメントを書く。

### Step 3-3. 一覧の位置の保存と復元

- 対象ファイル: `TwoPaneLayout/useListReturnPosition.ts`（新規）、`src/app/(main)/sessions/_components/SessionWorkspace/SessionWorkspace.tsx`、`src/app/(main)/sessions/_components/SessionListSession.tsx`
- 変更内容:
  - `SessionWorkspace` の `handleListClick` と復元の effect を hook に移す。引数は `{ listRef, isListRoute, isDetailHref(path), getScroller() }`、保存先は jotai の atom。
  - `SessionWorkspace` をこの hook で書き直し、`SessionListSession` から `savePosition`/`takePosition` を削除する。
  - 詳細ルートでのクリックではフォーカス先だけを更新し、復元時に対象が画面の外なら `scrollIntoView({ block: 'nearest' })` する。

### Step 3-4. 単体テスト

- 対象ファイル: `TwoPaneLayout/__tests__/useTwoPaneWidth.test.tsx`、`useListReturnPosition.test.tsx`、`TwoPaneStateContext.test.tsx`（新規）
- 確認すること: 幅の境界。直開きのときは `openedInApp` が `false` で、pathname が変わると `true` になる。保存した位置とフォーカス先の復元。修飾キーを押したクリックでは保存しない。

### Review Checkpoint: Batch 3

- [ ] `pnpm check` 通過
- [ ] `pnpm vitest` 関連テスト通過（既存の `SessionWorkspace.test.tsx` を含む）
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 4: シナリオのルート再構成

### Step 4-1. ルートグループを作る

- 対象ファイル: `scenarios/(browse)/layout.tsx`（新規、サーバー）、`scenarios/(browse)/page.tsx`（`scenarios/page.tsx` から `git mv`）、`scenarios/(browse)/[id]/page.tsx`（`scenarios/[id]/page.tsx` から `git mv`）
- 変更内容:
  - `layout.tsx`: `getAllSystems` と `getAllTags` を取得し、`<ScenarioBrowseShell list={<Suspense fallback={スケルトン}><ScenariosContent systems tags /></Suspense>}>{children}</ScenarioBrowseShell>` を返す。マスターデータの取得に失敗したときの表示は、今の `page.tsx` から移す。
  - `page.tsx`: metadata と `preload(buildScenarioSearchUrl(...))` だけを持ち、`null` を返す。
  - `[id]/page.tsx`: metadata と `<ScenarioDetailView id />`。
- 確認: `next build` が、`scenarios/[id]/`（部品）と `(browse)/[id]/page.tsx` が両方ある状態で通ること。

### Step 4-2. `ScenarioBrowseShell` を作る

- 対象ファイル: `scenarios/_components/ScenarioBrowseShell.tsx`（新規、client。`scenarios/layout.tsx` の中身を作り直す）
- 変更内容:
  - `isDetailRoute` は今の正規表現で判定する。`data-pane-open` 属性と `aria-label`（「シナリオ一覧」「シナリオ詳細」）は残す。
  - 詳細は `ScrollArea` に入れる。`openedInApp` のときだけ `detailPaneSlideIn` を付ける。
  - `TwoPaneStateProvider` でくるむ。

### Step 4-3. 一覧を状態に合わせる

- 対象ファイル: `scenarios/_components/ScenariosContent.tsx`、`scenarios/[id]/_components/ScenarioDetailView.tsx`
- 変更内容:
  - クエリに `enabled: isListVisible` を付ける。`initialData` を削除する。
  - 一覧の位置の保存と復元を `useListReturnPosition` に置き換える（`getScroller` はカード一覧の `ScrollArea`）。`onScenarioOpen` とセッションの参照を削除する。
  - `ScenarioDetailView` は常に `variant="pane"` で描く。

### Step 4-4. 横取り一式を削除する

- 対象ファイル: `scenarios/layout.tsx`、`scenarios/@detail/(.)[id]/page.tsx`、`scenarios/@detail/default.tsx`、`scenarios/@detail/page.tsx`、`scenarios/_components/InterceptedDetailPresence.tsx`、`scenarios/_components/ScenarioListSession.ts`（すべて削除）

### Step 4-5. Story を直す

- 対象ファイル: `scenarios/ScenariosPage.stories.tsx`、`scenarios/_components/ScenarioTwoPane.stories.tsx`
- 変更内容: 削除した `layout` と `InterceptedDetailPresence` の代わりに、`<ScenarioBrowseShell list={<ScenarioListPanel …fixtures />}>` で組む。2ペインの Story は `nextjs.navigation.pathname` を `/scenarios/01…` にする。

### Review Checkpoint: Batch 4

- [ ] `pnpm check` 通過
- [ ] `pnpm vitest` 関連テスト通過（`isListVisible=false` のときは取得しないテストを `ScenariosContent.test` に追加する）
- [ ] `pnpm build` 通過（ルートの衝突が無いこと）
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 5: シナリオの片付けとテスト

### Step 5-1. 詳細の variant を廃止する

- 対象ファイル: `ScenarioDetailPanel.tsx`、`ScenarioDetailView.tsx`、`scenarios/[id]/styles.ts`、`ScenarioDetailPanel.stories.tsx`、`ScenarioDetailPanel.test.tsx`、`scenarios/[id]/ScenarioDetailPage.stories.tsx`
- 変更内容:
  - `variant` を削除する。h1 へのフォーカスは `useTwoPaneState().openedInApp` が `true` のときだけ行う。
  - 使われなくなった `pageContainer` と `pageLayout` を削除する。
  - Story では外枠のコンテキストを与えてフォーカスの有無を切り替える。

### Step 5-2. 一覧の URL の props を整理する（returnTo 系の残り）

- 対象ファイル: `ScenarioListPanel.tsx`、`ScenarioList.tsx`、`ScenarioCard.tsx`、`ScenarioCompactPane.tsx`、`ScenarioListRow.tsx`、`scenarios/interface.ts`
- 変更内容: `returnTo` と `backHref` を `listHref`（`/scenarios?…`）1つにまとめる。用途は、詳細リンクのクエリ、「一覧に戻る」、ログイン案内の戻り先。

### Step 5-3. E2E

- 対象ファイル: `e2e/scenarios/routing.spec.ts`、`e2e/auth/fixed-routes.spec.ts`（新規）
- 変更内容:
  - 「直URLとリロードでは単独ページ」のテストを書き直す。直開きでもリロードでも2ペインで、一覧の `aria-current` が1件あり、スライドが起きず、h1 にフォーカスしないことを確かめる。
  - 新しいテスト（認証が必要）: 一覧から登録ダイアログの「手動で入力」リンクを押すと `/scenarios/new` の見出しが出る。`/scenarios/import` の「手動で入力する場合はこちら」を押すと `/scenarios/new` が出る。どちらも 404 にならない。リンクをクリックして移動するテストにすること。
  - 詳細から詳細へ移ったとき、`/api/scenarios/search` へのリクエストが増えないこと（`page.on('request')` で数える）。
  - 幅 900px で詳細を直接開いたとき、検索 API を呼ばないこと。

### Review Checkpoint: Batch 5

- [ ] `pnpm check` 通過
- [ ] `pnpm vitest` 関連テスト通過
- [ ] `pnpm test:e2e e2e/scenarios e2e/auth/fixed-routes.spec.ts e2e/auth/scenario-detail-actions.spec.ts e2e/auth/import.spec.ts` 通過
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 6: セッション・募集の一覧をクエリキャッシュへ移す

横取りの構成はそのまま残す。

### Step 6-1. クエリ定義

- 対象ファイル: `src/app/(main)/sessions/listQueries.ts`（新規）、`sessions/__tests__/listQueries.test.ts`（新規）
- 変更内容: `sessionListKeys`、各一覧の URL を作る関数（`PublicTab` の `buildApiQueryString` をここへ移す）、`upcoming`・`public`・`history` の `infiniteQueryOptions`、`calendar` の `queryOptions`。テストの差し替え用に `fetcher` を引数で受け取れるようにする。

### Step 6-2. タブとカレンダー

- 対象ファイル: `UpcomingTab.tsx`、`PublicTab.tsx`、`HistoryTab.tsx`、`CalendarView.tsx`
- 変更内容:
  - `useSessionResults` と、カレンダーの fetch の effect をクエリに置き換える。
  - 確定時（`SearchPanel` の `onSearch`、リセット、並び替え、`FilterPanel` の変更）は prefetch してから URL に書く。
  - 表示（エラー、再試行、読み込み中、もっと見る）は今のままにする。

### Step 6-3. 古いキャッシュを削除する

- 対象ファイル: `useSessionResults.ts`、`__tests__/useSessionResults.test.tsx`（削除）、`SessionListSession.tsx`
- 変更内容: `SessionListSession.tsx` には `markSessionListsDirty` だけを残し、中身を `getQueryClient().invalidateQueries({ queryKey: sessionListKeys.all })` にする。

### Step 6-4. 単体テスト

- 対象ファイル: `sessions/_components/__tests__/PublicTab.test.tsx`（新規）
- 確認すること: 検索を確定すると取得が1回だけ起き、`shallow` で URL に書かれる。戻ると再取得しない。`markSessionListsDirty` を呼ぶと再取得する。

### Review Checkpoint: Batch 6

- [ ] `pnpm check` 通過
- [ ] `pnpm vitest` 関連テスト通過（`CalendarView.test`・`SessionList.test` を含む）
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 7: 無効化関数の置き場所を移す

機械的な変更だけの Batch。

### Step 7-1. `markSessionListsDirty` を移す

- 対象ファイル: `sessions/listQueries.ts`、`SessionListSession.tsx`（削除）、`MainLayoutContent.tsx`（`SessionListSessionProvider` を外す）
- 呼び出し側の import を書き換えるファイル（13件）: `SessionFormContainer.tsx`、`ApplicationCard.tsx`、`ConfirmAvailabilityWorkspace.tsx`、`SubmitAvailabilityWorkspace.tsx`、`BasicInfoEditForm.tsx`、`CancelApplicationDialog.tsx`、`CancelSessionDialog.tsx`、`CompleteSessionDialog.tsx`、`GMNotesSection.tsx`、`CharacterSheetEdit.tsx`、`ParticipationRequestDialog.tsx`、`SessionActions.tsx`、`ToolsSection.tsx`
- `SessionWorkspace.stories.tsx` と `SessionWorkspace.test.tsx` からは Provider を外す。ファイル数が上限を超える場合は、Story とテストの2件を Batch 8 に回す。

### Review Checkpoint: Batch 7

- [ ] `pnpm check` 通過
- [ ] `pnpm vitest` 関連テスト通過
- [ ] `/review-diff` 実行（機械的な変更なので、確認は軽くてよい）
- [ ] レビュー通過後にコミット作成

## Batch 8: 詳細 URL に一覧の条件を載せる（returnTo の廃止）

横取りは `pathname` だけで判定するので、この Batch の後もそのまま動く。

### Step 8-1. `routeState` を書き直す

- 対象ファイル: `sessions/routeState.ts`、`sessions/__tests__/routeState.test.ts`
- 変更内容:
  - 追加: `buildSessionListHref(listPath, search)`（`PARAMS` にあるキーだけを残す）、`toListQuery(listPath, search)`。
  - `resolveSessionDetailReturnTo`: 許可する詳細を `/sessions/:id`、`/recruitments/:id`、`/sessions/history/:id` にし、許可するクエリはそれぞれの一覧のキーにする（`returnTo` は許可しない）。
  - `resolveSessionReturnTo`: 使い手が残らなければ削除する。

### Step 8-2. 一覧から詳細へのリンク

- 対象ファイル: `UpcomingTab.tsx`、`CalendarView.tsx`、`PublicTab.tsx`、`HistoryTab.tsx`、`SessionList.tsx`
- 変更内容:
  - リンクは `${basePath}/${id}${toListQuery(...)}`。履歴は `/sessions/history/${id}…`。
  - `isSelected` は `getHref` の pathname と比べる。

### Step 8-3. 詳細の「一覧に戻る」をブラウザ側で作る

- 対象ファイル: `sessions/[id]/_components/SessionDetailBackLink.tsx`（新規、client）、`SessionDetailContent.tsx`、`SessionDetailPageContent.tsx`、`recruitments/SessionDetailRoute.tsx`
- 変更内容: `usePathname` から一覧のパス（`/sessions`、`/sessions/history`、`/recruitments`）を求め、`useSearchParams` と `buildSessionListHref` でリンク先を作る。`backHref` props を削除する。2ペインのまま一覧の条件を `shallow` で変えても、戻り先が古くならない。

### Step 8-4. 詳細のページ

- 対象ファイル: `sessions/[id]/page.tsx`、`recruitments/[id]/page.tsx`、`sessions/@detail/(.)[id]/page.tsx`、`recruitments/@detail/(.)[id]/page.tsx`、`sessions/history/[id]/page.tsx`（新規）
- 変更内容: `returnTo` の解析を削除する。
- 注意: 履歴の詳細は、Batch 10 までは単独表示になる。Batch 8〜10 は続けて進める。

### Step 8-5. ログイン案内の戻り先

- 対象ファイル: `LoginPrompt.tsx`
- 変更内容: `returnTo` を props で受け取らず、今の pathname とクエリから作る（Batch 10 でレイアウトから描くため）。

### Review Checkpoint: Batch 8

- [ ] `pnpm check` 通過
- [ ] `pnpm vitest` 関連テスト通過
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 9: 募集を2ペインのレイアウトへ移す

### Step 9-1. `SessionBrowseShell` を作る

- 対象ファイル: `sessions/_components/SessionBrowseShell/SessionBrowseShell.tsx`（新規）、`SessionBrowseShell/styles.ts`（`SessionWorkspace/styles.ts` から `git mv`）、`SessionBrowseShell/SessionBrowseShell.test.tsx`（新規）
- 変更内容:
  - props は `{ basePath, list, children }`。`TwoPaneStateProvider`、`DetailScrollContext`、`useListReturnPosition` を使う。`openedInApp` のときだけスライドする。
  - 詳細ルートでは、一覧の見出しを h2 にするためのコンテキストを渡す。
  - テスト: 詳細ルートでの表示の切り替え、`aria-label`、位置の保存。

### Step 9-2. 募集のルート

- 対象ファイル: `recruitments/layout.tsx`、`recruitments/page.tsx`、`recruitments/[id]/page.tsx`、`recruitments/loading.tsx`（削除）
- 変更内容:
  - `layout.tsx`（サーバー）: `getAllSystems` と `getCurrentUserId` を取得し、`list={<SessionPagePanel title="募集" …><PublicTab …/></SessionPagePanel>}` を渡す。
  - `page.tsx`: metadata と preload だけ。
  - `[id]/page.tsx`: `<SessionDetailRoute id />`。
  - 詳細の読み込み中の表示には、`sessions/[id]/loading.tsx` と同じスケルトンを部品として切り出して共有する。

### Step 9-3. 削除と Story

- 対象ファイル: `recruitments/@detail/*`（4件削除）、`RecruitmentsPage.stories.tsx`、`RecruitmentDetailPage.stories.tsx`

### Review Checkpoint: Batch 9

- [ ] `pnpm check` 通過
- [ ] `pnpm vitest` 関連テスト通過
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 10: セッションと履歴を2ペインのレイアウトへ移す

### Step 10-1. 参加予定

- 対象ファイル: `sessions/(browse)/layout.tsx`（新規）、`sessions/(browse)/page.tsx`（`git mv`）、`sessions/(browse)/[id]/page.tsx`（`git mv`）、`sessions/(browse)/[id]/loading.tsx`（`git mv`）
- 変更内容:
  - `layout.tsx`: 未ログインなら `list={<LoginPrompt …/>}`、ログイン済みなら `SessionPagePanel` と `UpcomingTab`。
  - `page.tsx`: 古いタブ URL のリダイレクト（`resolveLegacySessionUrl`）、metadata、ログイン時の preload（2グループ分）。

### Step 10-2. 履歴

- 対象ファイル: `sessions/history/layout.tsx`（新規）、`sessions/history/page.tsx`、`sessions/history/[id]/page.tsx`
- 変更内容: `basePath="/sessions/history"` の `SessionBrowseShell` で包み、一覧は `HistoryTab`。

### Step 10-3. 削除と Story

- 対象ファイル: `sessions/layout.tsx`、`sessions/@detail/*`（4件）を削除。`SessionsPage.stories.tsx`、`SessionHistoryPage.stories.tsx` を新しい外枠で組み直す。

### Review Checkpoint: Batch 10

- [ ] `pnpm check` 通過
- [ ] `pnpm vitest` 関連テスト通過
- [ ] `pnpm build` 通過
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 11: セッションの片付け

### Step 11-1. 古い外枠を削除する

- 対象ファイル: `SessionWorkspace/SessionWorkspace.tsx`・`SessionWorkspace.test.tsx`・`SessionWorkspace.stories.tsx`（削除。必要な Story は `SessionBrowseShell.stories.tsx` へ移す）、`SessionWorkspaceContext.tsx`（`SessionDetailPresence` を削除し、`DetailScrollContext` を `SessionBrowseShell/` へ移す）、`SessionDetailContent.tsx`（import の更新）

### Step 11-2. 見出しと standalone を整理する

- 対象ファイル: `SessionDetailContent.tsx`、`SessionDetailRoute.tsx`、`SessionPagePanel.tsx`（見出し部分だけを client の `SessionListTitle` にする）、`sessions/[id]/_components/styles.ts`
- 変更内容: `isStandalone` と `detailContent({ standalone })` を削除する。詳細のタイトルは常に h1 にし、詳細ルートでは一覧の見出しを h2 にする。

### Step 11-3. 外枠から外れたページの見た目

- 対象ページ: `sessions/new`、`[id]/applications`、`[id]/schedule/*`、`scenarios/new`、`scenarios/import`
- 変更内容: これまで外枠の `shell`/`grid` の中にあったページの見た目が変わっていないか確かめる。差があれば、各ページの `pageContainer` 側で直す（外枠は2ペイン専用のままにする）。

### Review Checkpoint: Batch 11

- [ ] `pnpm check` 通過
- [ ] `pnpm vitest` 関連テスト通過
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 12: セッションの E2E と全体の最終確認

### Step 12-1. 固定ページの E2E

- 対象ファイル: `e2e/auth/fixed-routes.spec.ts`
- 追加するテスト: `/sessions` で「セッションを作成」を押すと `/sessions/new` のフォームが出る。「過去のセッション」を押すと `/sessions/history` の見出しが出る（404 にならない）。`/recruitments` で「セッションを募集」を押すと `/sessions/new` が出る。

### Step 12-2. セッションの2ペインの E2E

- 対象ファイル: `e2e/auth/sessions.spec.ts`、`e2e/auth/session-subpages.spec.ts`、`e2e/sessions/public.spec.ts`、`e2e/pages/sessions-page.ts`
- 確認すること:
  - 一覧から詳細を開くと2ペインになり、`aria-current` が付き、スライドが起きる。リロードしても同じ2ペインになる。
  - 履歴から開くと `/sessions/history/:id` になり、左に履歴の一覧が出る。
  - 申請管理を経由して戻ったとき、条件とフォーカスが戻る（既存のテストのまま）。
  - 詳細から詳細へ移っても、`/api/sessions/*` へのリクエストが増えない。
- 共有 DB なので、作ったデータは `cleanupE2ESession` で消し、全体の件数は厳密に比べない。

### Step 12-3. 最終レビュー

- 全体に `/review-diff` をかけ、`pnpm test:e2e` を全部実行する。

### Review Checkpoint: Batch 12

- [ ] `pnpm check` 通過
- [ ] `pnpm vitest` 全体通過
- [ ] `pnpm test:e2e` 全体通過
- [ ] `/review-diff`（最終）実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

---

## 最終的なルート構成

```
scenarios/
  (browse)/layout.tsx        一覧（左）＋ children（右の詳細）
  (browse)/page.tsx          /scenarios（一覧を広く。preload）
  (browse)/[id]/page.tsx     /scenarios/:id
  [id]/_components, adapter.ts …（詳細の部品。ルートではない）
  new/, import/              2ペインの外
sessions/
  (browse)/layout.tsx        参加予定の一覧
  (browse)/page.tsx          /sessions
  (browse)/[id]/{page,loading}.tsx
  history/layout.tsx         履歴の一覧
  history/page.tsx, history/[id]/page.tsx
  new/                       2ペインの外
  [id]/applications, [id]/schedule/*   2ペインの外（詳細の部品も [id]/ に残す）
recruitments/
  layout.tsx, page.tsx, [id]/page.tsx
```

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---------|------|
| `src/lib/queryClient.ts` | QueryClient の作成と取得 |
| `src/components/providers/QueryProvider.tsx` | QueryClientProvider |
| `src/__tests__/helpers/queryClient.tsx` | テスト用の QueryClient と wrapper |
| `src/components/blocks/TwoPaneLayout/{styles.ts(mv),TwoPaneStateContext.tsx,useTwoPaneWidth.ts,useListReturnPosition.ts,index.ts}` | 2ペインの共通部品 |
| `src/components/blocks/TwoPaneLayout/__tests__/*.test.tsx` | 共通部品のテスト |
| `src/app/(main)/scenarios/listQuery.ts`・`__tests__/listQuery.test.ts` | シナリオ一覧のクエリ |
| `src/app/(main)/scenarios/_components/__tests__/ScenariosContent.test.tsx` | submit と URL の経路、重複防止 |
| `src/app/(main)/scenarios/(browse)/layout.tsx`・`_components/ScenarioBrowseShell.tsx` | シナリオの2ペイン |
| `src/app/(main)/sessions/listQueries.ts`・`__tests__/listQueries.test.ts` | セッション一覧のクエリと無効化 |
| `src/app/(main)/sessions/_components/__tests__/PublicTab.test.tsx` | 募集の検索の重複防止 |
| `src/app/(main)/sessions/_components/SessionBrowseShell/{SessionBrowseShell.tsx,SessionBrowseShell.test.tsx,SessionBrowseShell.stories.tsx,styles.ts(mv)}` | セッション・募集の2ペイン |
| `src/app/(main)/sessions/[id]/_components/SessionDetailBackLink.tsx` | 「一覧に戻る」 |
| `src/app/(main)/sessions/(browse)/layout.tsx`・`sessions/history/layout.tsx`・`sessions/history/[id]/page.tsx` | セッションと履歴のルート |
| `e2e/auth/fixed-routes.spec.ts` | 一覧から固定ページへリンクで移動するテスト |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `package.json` | `@tanstack/react-query` を追加 |
| `src/app/layout.tsx`・`.storybook/preview.ts` | QueryProvider とデコレーター |
| `src/components/blocks/FilterPanel/{useFilterDraft,useFilterState,interface}.ts` | `shallow: true`、`onCommit`、`isPending` の削除 |
| `scenarios/_components/ScenariosContent.tsx` | `useInfiniteQuery`、`enabled`、位置の hook |
| `scenarios/(browse)/page.tsx`・`(browse)/[id]/page.tsx`（mv） | metadata と preload だけにする |
| `scenarios/[id]/_components/{ScenarioDetailView,ScenarioDetailPanel/ScenarioDetailPanel,ScenarioDetailPanel/ScenarioDetailActions}.tsx`・`[id]/styles.ts` | variant の廃止、フォーカスの条件、無効化 |
| `ScenarioListPanel`・`ScenarioList`・`ScenarioCard`・`ScenarioCompactPane`・`ScenarioListRow`・`scenarios/interface.ts` | `listHref` にまとめる |
| `sessions/_components/{UpcomingTab,PublicTab,HistoryTab,CalendarView,SessionList,SessionPagePanel,LoginPrompt}` | クエリ化、リンク、見出し、戻り先 |
| `sessions/routeState.ts`・`__tests__/routeState.test.ts` | `returnTo` の廃止、一覧の条件で作るリンク |
| `sessions/[id]/_components/{SessionDetailContent,SessionDetailPageContent}.tsx`・`recruitments/SessionDetailRoute.tsx` | `backHref`・`isStandalone` の削除、h1 |
| `markSessionListsDirty` の呼び出し側13件・`MainLayoutContent.tsx` | import の書き換え、Provider の削除 |
| `recruitments/{layout,page,[id]/page}.tsx`・`sessions/history/page.tsx` | 2ペインのレイアウト |
| Story（`ScenariosPage`・`ScenarioTwoPane`・`ScenarioDetailPage`・`ScenarioDetailPanel`・`SessionsPage`・`SessionHistoryPage`・`RecruitmentsPage`・`RecruitmentDetailPage`） | 新しい外枠で組み直す |
| `e2e/scenarios/routing.spec.ts`・`e2e/auth/{sessions,session-subpages}.spec.ts`・`e2e/sessions/public.spec.ts`・`e2e/pages/sessions-page.ts` | リロードでも2ペイン、履歴の URL、リクエスト数 |

### 削除ファイル

- `scenarios/layout.tsx`、`scenarios/@detail/*`（3件）、`scenarios/_components/InterceptedDetailPresence.tsx`、`scenarios/_components/ScenarioListSession.ts`
- `sessions/layout.tsx`、`sessions/@detail/*`（4件。`[...catchAll]` を含む）、`recruitments/@detail/*`（4件）、`recruitments/loading.tsx`
- `sessions/_components/useSessionResults.ts` とそのテスト、`sessions/_components/SessionListSession.tsx`
- `sessions/_components/SessionWorkspace/{SessionWorkspace.tsx,SessionWorkspace.test.tsx,SessionWorkspace.stories.tsx,SessionWorkspaceContext.tsx}`
- 使われなくなった `resolveSessionReturnTo`、`scenarios/[id]/styles.ts` の `pageContainer`・`pageLayout`

## 検証方法

### 自動テスト

```bash
pnpm check
pnpm vitest src/app/(main)/scenarios src/app/(main)/sessions src/components/blocks/TwoPaneLayout src/components/blocks/FilterPanel
pnpm build
pnpm test:e2e e2e/scenarios e2e/sessions e2e/auth/fixed-routes.spec.ts e2e/auth/sessions.spec.ts e2e/auth/session-subpages.spec.ts
pnpm test:e2e
```

### 手動テスト

- [ ] 一覧から `/scenarios/new`（登録ダイアログ、`/scenarios/import` 経由）、`/sessions/new`、`/sessions/history` へリンクで移動しても 404 にならない。
- [ ] 広い画面で一覧から詳細を開くとスライドインし、シナリオでは h1 にフォーカスし、ミニ一覧に `aria-current` が付く。リロードしても同じ2ペインになる（スライドとフォーカス移動は無い）。
- [ ] 詳細から詳細へ移ったとき、DevTools の Network で検索 API が呼ばれない。一覧のスクロールもそのまま残る。
- [ ] ミニ一覧の「一覧に戻る」で、条件・スクロール位置・発火元へのフォーカスが戻る。
- [ ] 戻る・進む、詳細のタグリンク `/scenarios?tags=…`、サイドメニューの `/scenarios` で、一覧が URL の条件に合う。2つの経路で、同じ条件のリクエストが2回出ない。
- [ ] container query の境界（`two-pane-shell` 1072px、`scenario-detail` 920px）で表示が切り替わる。幅 900px で詳細を直接開いたとき、検索 API が呼ばれない。
- [ ] `/scenarios` を新しく読み込んだとき、preload した検索 API のリクエストが fetch に使い回される（二重に取得しない）。使い回されない場合は preload の採用をユーザーと相談する。
- [ ] 外枠から外れたページ（new、import、applications、schedule）の見た目が変わっていない。

## ユーザー確認事項（2026-11-28 決定）

| 項目 | 決定 |
|------|------|
| 一覧の HTML をサーバーで描かない | 受け入れる。見出し・絞り込み・スケルトンをサーバーで描き、検索 API は preload で早めに取得する（ミドルウェア経由の SSR はしない） |
| 詳細 URL をどこから開いても2ペインにする | する（左の一覧は URL の条件、無ければ既定の条件） |
| TanStack Query v5 の導入 | 入れる。既存の自前キャッシュ（`SessionListSession`・`ScenarioListSession`・`useSessionResults`）は置き換えて消す |
| 履歴の詳細 URL | `/sessions/history/:id` を作る |

次の点は計画の既定どおりに進める（実装中に問題が出たら相談する）。

- リロード・直開きではスライドと h1 へのフォーカスをしない。
- 詳細ルートでは詳細のタイトルを h1、一覧の見出しを h2 にする（セッション詳細の h2 → h1 を含む）。
- 鮮度の既定値は 60 秒、ウィンドウに戻っても再取得しない。
- シナリオ一覧の常設パネル（即時適用）は URL 側の経路で検索する。
- Batch 8〜10 は続けて進める（間だけ、履歴から開いた詳細が単独表示になる）。
- シナリオ詳細の部品を `scenarios/[id]/` に残し、ページだけを `(browse)/[id]/` に置く。
