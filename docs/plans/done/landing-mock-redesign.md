# ランディング・サービスについてをモックにそろえる

## Context

全画面をフロストトーンの画面モックに合わせて刷新している。ランディング（`/`、`src/app/page.tsx`）とサービスについて（`/about`、`src/app/(main)/about/`）は未刷新で、ランディングは白地の旧デザイン、サービスについては見出しと権利表記だけの簡素な画面のまま。

- モック: Claude の Design Artifact「画面モック（フロストトーン）」（slug `ce50a52b-7edc-44cc-ad93-eca2a8433f5d`）の `project/Landing.dc.html`・`project/About.dc.html`
- サービスについては 5ef238c8 でサイドメニューから外れたため、導線はランディングの上部ナビ・フッター（とスマホの SpeedDial）になる。

### モックと今の実装の差

| 場所 | 今の実装 | モック | 対応 |
|---|---|---|---|
| ランディング 地 | 白（`bg: white`） | アプリと同じ淡い緑の地（`bg.page`）、面はパネル・カード | 地と面をアプリのトークンにそろえる |
| ランディング 上部ナビ | 無し（ヒーロー内にロゴ） | 浮いたガラスのバー: ロゴ／シナリオを探す・募集を見る・できること・サービスについて／Discordでログイン | 新設。スマホではリンク列を隠し、ロゴとログインだけ |
| ヒーロー | 中央寄せ、ロゴ＋見出し＋2ボタン | 左に小見出しのピル・h1（2行）・説明・「Discordでログイン」「まずは見てみる」・注記、右に画面のイメージ | 左右2段に。スマホは縦1段 |
| ヒーロー右の画面のイメージ | 無し | 次のセッション・シナリオカード・予定・ミニカレンダー・提出の通知を重ねた飾り | 見本データで部品を組み、`aria-hidden`。スマホでは隠す |
| 主な機能 | 4枚のカード（横スクロール） | 左に4つの切り替えボタン（`aria-pressed`）、右に選んだ機能の画面（ラベル・見出し・4件・補足） | クライアント部品で切り替え |
| かんたんな使い方 | 3枚のカード | 3枚のパネル（番号の丸・見出し・本文）、`<ol>` | 形と文言をモックに |
| 対応システム | 色付きバッジ、補足「人気の〜」 | 見出し横に補足「ここにないシステムも〜」、色の四角＋名前の面、`<ul>` | 形と文言をモックに |
| 最後の誘導 | 白地の中央寄せ、ボタン＋サービスについてのリンク | 濃い面に見出し・補足・白いログインボタン | モックに。サービスについてのリンクはフッターへ |
| フッター | 無し | サービス名・サービスについて・権利表記・フィードバック・権利の注記 | 付ける（ユーザー決定） |
| ログイン中の表示 | ログイン中でも「Discordではじめる」 | （モックは未ログインのみ） | ログインの操作を「ホームへ」のリンクに替える（ユーザー決定） |
| サービスについて 本文 | h1「サービスについて」・説明・権利表記・シナリオを探すリンク | 本文の幅 920、ロゴのタイル・h1「シナプレ管理くん」・説明／できること（リンクのカード4枚）／ご意見・不具合の報告（フィードバックへ）／権利表記（年＋注記）／「シナリオを探す」ボタン、右に目次 | モックに。目次は `SectionToc` |
| サービスについて 外枠 | アプリの外枠（`(main)` レイアウト） | 同じ（ヘッダーに区分名とログイン） | 変えない |

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| フッター | ランディングにだけモックどおりのフッターを置く。E2E の「footer が無い」確認はランディングの分を外す | ユーザー決定。サービスについての導線と権利の注記を下に置くため |
| ログイン中の `/` | リダイレクトせず、ヘッダー・ヒーロー・最後の誘導のログインを「ホームへ」（`/home`）のリンクに替える | ユーザー決定。ミドルウェアは変えない |
| ログイン状態の受け渡し | `page.tsx`（Server）で `supabase.auth.getUser()` を見て `isAuthenticated` を表示部品へ props で渡す | 表示部品はデータ取得をしない（react-rules）。Story ではそのまま args で切り替えられる |
| ヒーローの画面のイメージ | 固定の見本データ＋既存部品（`DateBlock` など）で組み、`aria-hidden`。スマホ（md 未満）は隠す | ユーザー決定。画像の素材は使わない |
| 主な機能の切り替え | `button[aria-pressed]` の群（`role="group"`）＋右の表示。状態は `useState`（フォームでも URL 同期でもない表示状態） | モックの操作をそのまま。URL に残す必要はない |
| 「日程を合わせる」のリンク先 | `/sessions` | ユーザー決定。日程の提出はセッションごとの画面のため |
| ほかの「できること」のリンク先 | シナリオを探す→`/scenarios`、セッションを募集する→`/recruitments`、遊んだ記録を残す→`/sessions/history` | モックの行き先に当たる実ルート |
| ログインボタンの文言 | 「Discordでログイン」＋ `DiscordIcon` | モックの文言。既存の「Discordではじめる」と `SignIn` アイコンを置き換える |
| 色・大きさ | 既存の semantic トークンとボタンのレシピ（主な操作 md、ヒーローと誘導は lg）を使う。モックの数値にトークンが無いときは近いトークンに寄せ、無理なら役割名でトークンを足す | styling-rules。画面名のトークンを増やさない |
| 部品の置き場所 | ランディングの部品は `src/app/_components/landing/`、サービスについては `src/app/(main)/about/_components/` | その画面だけで使う部品（react-rules） |
| 権利表記の年 | 今の「2026 / 2026-今年」の出し方を残す | 既存の挙動 |

## 前提条件

- 環境: この worktree で `pnpm install` と `pnpm prepare` 済み。Storybook はこの worktree では 6306 番で起動する
- データ: なし（表示はすべて静的。DB の変更なし）
- 事前実装: なし

---

## Batch 1: ランディング

### Step 1-1. 部品の切り出しと上部ナビ・フッター

- 対象: `src/app/page.tsx`、`src/app/styles.ts`（ランディングの旧スタイルを削除し、`bodyStyle` だけ残す）、`src/app/_components/landing/`
- `LandingPage`（表示のまとめ。`isAuthenticated` を受け取る）、`LandingHeader`、`LandingFooter`、`AuthAction`（未ログイン=Discordでログインのボタン／ログイン中=ホームへのリンク）
- 上部ナビは `<header>` 内の `<nav aria-label="サイト内">`。「できること」は `#features` へのページ内リンク
- 既存の `src/app/_components/DiscordLoginButton.tsx` は `AuthAction` に置き換え、使われなくなれば削除する

### Step 1-2. ヒーローと画面のイメージ

- `LandingHero`、`HeroIllustration`（`aria-hidden`、md 未満は非表示）
- 小見出しのピル・h1「TRPGセッションを／もっと快適に」・説明・2つの操作・注記「シナリオの検索と閲覧はログインなしで使えます」（ログイン中は注記を出さない）

### Step 1-3. 主な機能・使い方・対応システム・最後の誘導

- `FeatureShowcase`（`'use client'`、4機能の切り替え。データは同階層の定数ファイル）、`HowToSteps`、`SupportedSystems`、`ClosingCta`
- 文言はモックどおり

### Step 1-4. テストと Story

- `LandingPage.test.tsx`: ログイン前後で操作が替わる、機能の切り替えで `aria-pressed` と右の見出しが替わる、フッターのリンク先
- `LandingPage.stories.tsx`（`Pages/Landing/トップ`）: `Guest`・`LoggedIn`、PC とスマホのビューポート
- `e2e/smoke.spec.ts`: ランディングの「footer が無い」を外し、サービスについてへのリンクを `.first()` などで一意にする（実行はマージ後）

### Review Checkpoint: Batch 1

- [ ] `pnpm check` 通過
- [ ] `pnpm exec tsc --noEmit -p .` 通過
- [ ] `pnpm vitest --maxWorkers=2 "src/app" src/components` 通過
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成（ユーザー承認）

## Batch 2: サービスについて

### Step 2-1. 本文と目次

- 対象: `src/app/(main)/about/page.tsx`・`styles.ts`、`src/app/(main)/about/_components/`
- `AboutContent`（表示のまとめ）: ロゴのタイル・h1「シナプレ管理くん」・説明、`#sec-what` できること（リンクのカード4枚、2列・スマホ1列）、`#sec-contact` ご意見・不具合の報告（`/feedback` へ）、`#sec-copyright` 権利表記（年＋注記）、「シナリオを探す」ボタン
- 右に `SectionToc`（PC のみ。スマホは隠す）

### Step 2-2. テストと Story

- `AboutContent.test.tsx`: 見出し・各リンク先・年の出し方
- `AboutPage.stories.tsx`（`Pages/About/サービスについて`）: `PageStoryFrame` で未ログイン・ログイン中、PC とスマホ
- `e2e/smoke.spec.ts` のサービスについての確認（見出し「権利表記」・©）が新しい表示で通ることを読み合わせる

### Review Checkpoint: Batch 2

- [ ] `pnpm check` 通過
- [ ] `pnpm exec tsc --noEmit -p .` 通過
- [ ] `pnpm vitest --maxWorkers=2 "src/app" src/components` 通過
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成（ユーザー承認）

---

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---------|------|
| `src/app/_components/landing/*` | ランディングの部品・スタイル・テスト・Story |
| `src/app/(main)/about/_components/*` | サービスについての本文の部品・スタイル・テスト・Story |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `src/app/page.tsx` | ログイン状態を取り、`LandingPage` を描く |
| `src/app/styles.ts` | ランディングの旧スタイルを削除 |
| `src/app/_components/DiscordLoginButton.tsx` | 削除（`AuthAction` に置き換え） |
| `src/app/(main)/about/page.tsx`・`styles.ts` | 本文を `AboutContent` に |
| `e2e/smoke.spec.ts` | フッターの確認とリンクの一意化 |

## 検証方法

### 自動テスト

```bash
pnpm vitest --maxWorkers=2 "src/app" src/components
```

E2E（`pnpm test:e2e`）はマージ後に元のセッションが流す。

### 手動テスト

- [ ] Storybook（6306）で `Pages/Landing/トップ` を PC（1920）とスマホ（390）、ログイン前後で見てモックと照合
- [ ] `Pages/About/サービスについて` を PC とスマホ、ログイン前後で見てモックと照合
- [ ] キーボードで上部ナビ・機能の切り替え・目次を操作できる
