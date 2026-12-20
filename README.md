<h1><picture><source media="(min-width: 668px) and (max-width: 767px), (min-width: 932px)" srcset="docs/readme/images/hide.svg" width="0" height="0"><source media="(prefers-color-scheme: dark)" srcset="docs/readme/images/hero-narrow-dark.svg"><img src="docs/readme/images/hero-narrow-light.svg" width="100%" alt="シナプレ管理くん　TRPGセッションをもっと快適に。シナリオ探しから日程調整、遊んだ記録まで。"></picture><picture><source media="(max-width: 667px), (min-width: 768px) and (max-width: 931px), (min-width: 1266px)" srcset="docs/readme/images/hide.svg" width="0" height="0"><source media="(prefers-color-scheme: dark)" srcset="docs/readme/images/hero-mid-dark.svg"><img src="docs/readme/images/hero-mid-light.svg" width="100%" alt=""></picture><picture><source media="(max-width: 1265px)" srcset="docs/readme/images/hide.svg" width="0" height="0"><source media="(prefers-color-scheme: dark)" srcset="docs/readme/images/hero-dark.svg"><img src="docs/readme/images/hero-light.svg" alt=""></picture></h1>

シナプレ管理くんは、TRPG（テーブルトークRPG）の**シナリオ検索とセッション管理をまとめる Web アプリ**です。

遊びたいシナリオを探す、一緒に遊ぶ人を募る、全員の予定が合う日を決める、遊んだあとに記録を残す。この流れを1か所で進められます。シナリオの検索と閲覧はログインなしで使えます。セッションを立てるときやお気に入りに入れるときは、Discord のアカウントでログインします。

## 目次

- [できること](#できること)
- [セッションの流れ](#セッションの流れ)
- [技術スタック](#技術スタック)
- [システム構成](#システム構成)
- [開発の始め方](#開発の始め方)
- [よく使うコマンド](#よく使うコマンド)
- [テストと品質検査](#テストと品質検査)
- [CI とマージ](#ci-とマージ)
- [issue 自動対応パイプライン](#issue-自動対応パイプライン)
- [ディレクトリ構成](#ディレクトリ構成)
- [ドキュメント](#ドキュメント)
- [権利表記](#権利表記)

## できること

<picture><source media="(min-width: 668px) and (max-width: 767px), (min-width: 932px)" srcset="docs/readme/images/hide.svg" width="0" height="0"><source media="(prefers-color-scheme: dark)" srcset="docs/readme/images/features-narrow-dark.svg"><img src="docs/readme/images/features-narrow-light.svg" width="100%" alt="できること。シナリオを探す：システム・人数・時間・タグで絞り込み、レビューを読んで選べる。BOOTH・TALTOの配布ページのURLから登録、お気に入り・プレイ済みで手元を整理。 セッションを立てる：募集を出して参加申請を受け付け、全員がそろう日程を決められる。スケジュールを重ねておすすめ候補を表示、Discordで提出や開催をリマインド。 遊んだ記録を残す：遊んだセッションを履歴にまとめ、いつでも振り返れる。遊んだセッションと一緒に遊んだ人を一覧、シナリオにプレイ動画とレビューを残せる。 ネタバレから守る：未プレイの人が、うっかり内容を知ってしまわないようにする。ネタバレありの感想は押すまで隠す、ネタバレを含むプレイ動画も隠して表示。"></picture><picture><source media="(max-width: 667px), (min-width: 768px) and (max-width: 931px), (min-width: 1266px)" srcset="docs/readme/images/hide.svg" width="0" height="0"><source media="(prefers-color-scheme: dark)" srcset="docs/readme/images/features-mid-dark.svg"><img src="docs/readme/images/features-mid-light.svg" width="100%" alt=""></picture><picture><source media="(max-width: 1265px)" srcset="docs/readme/images/hide.svg" width="0" height="0"><source media="(prefers-color-scheme: dark)" srcset="docs/readme/images/features-dark.svg"><img src="docs/readme/images/features-light.svg" alt=""></picture>

| 機能 | 内容 |
|---|---|
| シナリオ | ゲームシステム・人数・プレイ時間・タグで絞り込んで探す。詳細ではレビュー・関連セッション・プレイ動画を見て、お気に入りやプレイ済みにする |
| シナリオの登録 | 入力フォームで登録するほか、BOOTH・TALTO の配布ページの URL を貼ると、シナリオ名・作者・人数・時間を読み込んで登録できる |
| 募集と参加 | セッションを作って参加者を募る。届いた申請を主催者が承認・拒否する |
| 日程調整 | 参加者が空いている時間を出すと、全員がそろう時間をおすすめ候補として出す。主催者が候補から日程を確定する |
| 記録 | 遊んだセッションを履歴で振り返る。シナリオには評価と感想のレビューを残せる |
| ネタバレ保護 | ネタバレを含む感想やプレイ動画は、押すまで隠す |
| 通知 | アプリ内の通知に加え、Discord Bot がサーバーへの新着シナリオの投稿や、DM でのリマインドを送る |
| フィードバック | 要望や不具合を「みんなのフィードバック」から送る。同じ要望には投票でき、対応の状況も確かめられる |

### Discord Bot

| コマンド・通知 | 内容 |
|---|---|
| `/setup` | 新着シナリオを投稿するチャンネルを、サーバーに設定する（サーバーの管理権限が必要） |
| `/channels` | セッション用のカテゴリとチャンネルを、サーバーに作る（GM・作成者のみ） |
| 新着シナリオ | 登録されたシナリオを、設定したチャンネルに投稿する |
| 日程調整のリマインド | 日程調整中のセッションについて、毎日20時台に、未提出の人へ提出を、全員が出したら GM へ確定を DM で促す |
| 開催前の通知 | 確定した日程の開始が24時間以内、1時間以内に近づいたとき、参加メンバーへ DM で1回ずつ知らせる |

DM は、DM 通知に同意している人（`users.discord_dm_enabled` がオンの人）にだけ送ります。

## セッションの流れ

<picture><source media="(min-width: 668px) and (max-width: 767px), (min-width: 932px)" srcset="docs/readme/images/hide.svg" width="0" height="0"><source media="(prefers-color-scheme: dark)" srcset="docs/readme/images/flow-narrow-dark.svg"><img src="docs/readme/images/flow-narrow-light.svg" width="100%" alt="セッションの流れ。1 募集する（セッションを作って参加者を募る）→2 参加を決める（届いた申請を承認・拒否する）→3 予定を集める（参加者がスケジュールを出す）→4 日程を確定（全員がそろう候補から選ぶ）→5 記録を残す（遊んだらメモやレビューを書く）"></picture><picture><source media="(max-width: 667px), (min-width: 768px) and (max-width: 931px), (min-width: 1266px)" srcset="docs/readme/images/hide.svg" width="0" height="0"><source media="(prefers-color-scheme: dark)" srcset="docs/readme/images/flow-mid-dark.svg"><img src="docs/readme/images/flow-mid-light.svg" width="100%" alt=""></picture><picture><source media="(max-width: 1265px)" srcset="docs/readme/images/hide.svg" width="0" height="0"><source media="(prefers-color-scheme: dark)" srcset="docs/readme/images/flow-dark.svg"><img src="docs/readme/images/flow-light.svg" alt=""></picture>

1. 主催者がセッションを作り、参加者を募集する
2. 届いた参加申請を承認する。承認した人が参加メンバーになる
3. 参加メンバーが、遊べる時間をスケジュールとして出す
4. 全員がそろう時間がおすすめ候補に出るので、主催者が日程を確定する。参加者には通知が届く
5. 遊んだら、履歴から振り返り、シナリオにレビューを書く

## 技術スタック

| 分類 | 使っているもの |
|---|---|
| フレームワーク | [Next.js](https://nextjs.org) 16（App Router・Turbopack）、React 19 |
| 言語 | TypeScript（`@tsconfig/strictest`、型検査は TypeScript 7 の `tsc`） |
| スタイル・UI | [PandaCSS](https://panda-css.com)、[Ark UI](https://ark-ui.com) と自作コンポーネント、[Phosphor Icons](https://phosphoricons.com) |
| フォーム・状態 | React Hook Form + Zod、TanStack Query、Jotai、nuqs |
| データベース・認証 | [Supabase](https://supabase.com)（PostgreSQL・Auth）。アプリは Supabase JS クライアントで読み書きする |
| ホスティング | [Cloudflare Workers](https://workers.cloudflare.com)（[OpenNext](https://opennext.js.org/cloudflare) で Next.js を動かす）、画像は Cloudflare R2 |
| Discord Bot | Cloudflare Workers（定期実行とスラッシュコマンド） |
| Lint・整形 | [Biome](https://biomejs.dev) |
| テスト | Vitest、Testing Library、Playwright、Storybook |
| ログ | LogTape |

## システム構成

<picture><source media="(min-width: 668px) and (max-width: 767px), (min-width: 932px)" srcset="docs/readme/images/hide.svg" width="0" height="0"><source media="(prefers-color-scheme: dark)" srcset="docs/readme/images/architecture-narrow-dark.svg"><img src="docs/readme/images/architecture-narrow-light.svg" width="100%" alt="システム構成。利用者のブラウザは Cloudflare Workers 上の Web アプリ（Next.js 16 を OpenNext で動かす）につながる。Web アプリは Supabase（PostgreSQL と Discord ログインの Auth）にデータを読み書きし、シナリオやフィードバックの画像を Cloudflare R2 に保存する。別の Worker の Discord Bot は、10分ごとに Supabase を読んで Discord のサーバーと DM に通知を送り、スラッシュコマンドも受け付ける。"></picture><picture><source media="(max-width: 667px), (min-width: 768px) and (max-width: 931px), (min-width: 1266px)" srcset="docs/readme/images/hide.svg" width="0" height="0"><source media="(prefers-color-scheme: dark)" srcset="docs/readme/images/architecture-mid-dark.svg"><img src="docs/readme/images/architecture-mid-light.svg" width="100%" alt=""></picture><picture><source media="(max-width: 1265px)" srcset="docs/readme/images/hide.svg" width="0" height="0"><source media="(prefers-color-scheme: dark)" srcset="docs/readme/images/architecture-dark.svg"><img src="docs/readme/images/architecture-light.svg" alt=""></picture>

- **Web アプリ**（Worker 名 `scenario-manager`）: Next.js を OpenNext で Cloudflare Workers に載せている。設定は [`wrangler.jsonc`](wrangler.jsonc)。
- **Supabase**: データ（PostgreSQL）と認証（Discord でのログイン）。スキーマは [`supabase/migrations/`](supabase/migrations) で管理する。
- **Cloudflare R2**: シナリオの画像（`scenario-images`）とフィードバックに添える画像（`feedback-screenshots`）を置く。
- **Discord Bot**（Worker 名 `scenario-manager-discord-bot`）: Web アプリとは別の Worker。10分ごとの定期実行で Supabase を読み、通知を送る。設定は [`src/workers/discord-bot/wrangler.jsonc`](src/workers/discord-bot/wrangler.jsonc)。

## 開発の始め方

### 必要なもの

| ツール | 版 |
|---|---|
| Node.js | 24.12.0（CI と同じ版） |
| pnpm | 10.33.0 |
| Supabase CLI・Docker | ローカルの Supabase や integration テストを動かすとき |

### セットアップ

```sh
pnpm install --frozen-lockfile
pnpm prepare        # PandaCSS のコードを生成する（styled-system/）
```

`.env.local` に接続先の Supabase を書きます（値はリポジトリに含めていません）。

| 変数 | 用途 |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase の URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase の anon キー |
| `R2_PUBLIC_URL` | R2 の画像を配信する URL（任意） |

### 起動

```sh
pnpm dev            # http://localhost:3000
pnpm storybook      # http://localhost:6006
```

## よく使うコマンド

| コマンド | 用途 |
|---|---|
| `pnpm dev` | 開発サーバー（Turbopack、port 3000 固定） |
| `pnpm build` | ビルド |
| `pnpm check` | Biome の lint と整形（ファイルを書き換える） |
| `pnpm check:ci` | Biome の検査（書き換えない） |
| `pnpm typecheck` | 型検査 |
| `pnpm test:unit` | DB を使わない unit・DOM・component テスト |
| `pnpm test:e2e-tools` | 台帳や自動抽出など、検査ツール自身のテスト |
| `pnpm test:integration:local` | 専用のローカル Supabase で integration テストを流す |
| `pnpm quality:changed --base <ref>` | 変更に合わせて lint・型・テスト・台帳の検査をまとめて流す |
| `pnpm requirements:check` | 要件定義書の criteria の書式を検査する |
| `pnpm storybook` | Storybook（port 6006） |
| `pnpm build:cloudflare` / `pnpm preview` | OpenNext でビルドし、Workers の環境で確かめる |
| `pnpm bot:dev` | Discord Bot をローカルで動かす |

## テストと品質検査

変更を `pnpm check` で整形してから、`check:ci` → `typecheck` → `test:unit` → `test:e2e-tools` の順に確かめます。`pnpm quality:changed --base <ref>` は、この4つに加えて、変更に関係するテストと台帳の検査をまとめて流します。

- **unit テスト**（`pnpm test:unit`）: DB を使わない。`pnpm vitest` も同じ設定を使う。DB に依存するテストは [`scripts/e2e/db-test-files.json`](scripts/e2e/db-test-files.json) に登録して integration に分ける。通常の検査から実際の DB クライアントを使うと、テストは明示的に失敗する。
- **integration テスト**: 専用のローカル Supabase（Docker と Supabase CLI）で流す。既存のクラウドや開発用の DB は使わない。手順は [専用E2E環境](docs/testing/e2e-environment.md) にある。
- **E2E 台帳**（[`e2e/ledger/`](e2e/ledger)）: コードから入口（ページ・API・Server Actions・画面の操作）を抽出し、どの観点をどのテストで確かめるかを台帳で管理する。テストが足りない入口が増えると CI で止まる。書き換え方は [台帳の作業手順](docs/testing/e2e-ledger-howto.md)。
- **要件定義書**（[`.claude/requirements/`](.claude/requirements)）: 画面ごとの約束を `criteria` として ID 付きで書き、台帳を通してテストと結ぶ。新しい形式のひな形は [`.claude/templates/requirements-template.md`](.claude/templates/requirements-template.md)、移行の状況は [要件定義書の新形式化](docs/requirements-migration.md)。
- **Storybook**: コンポーネントと画面の見た目を確かめる。PR では、見た目が変わりうる Story を main と撮り比べた結果が出る。

## CI とマージ

main には**マージキュー**を通ったコミットだけが入ります。main へのマージ後、Cloudflare へ自動でデプロイします。

| ワークフロー | いつ動くか | すること |
|---|---|---|
| [Test](.github/workflows/test.yml) | PR・マージキュー | Biome・型検査・unit・検査ツールのテスト、台帳の検査と E2E の計画、必要な E2E |
| [Visual Diff](.github/workflows/pr-visual-diff.yml) | PR | 見た目が変わりうる Story を main と撮り比べ、PR の Artifacts に出す（マージの条件にはしない） |
| [Code Duplication Check](.github/workflows/duplicates.yml) | PR | 似たコードを検出して PR にコメントする（失敗にはしない） |
| [Deploy to Cloudflare Pages](.github/workflows/deploy-cloudflare.yml) | main への push | OpenNext でビルドして Cloudflare にデプロイする |
| [Claude](.github/workflows/claude.yml) | issue・PR の会話欄の `@claude` | 書き込み権限のある人のコメントに Claude が応える |

## issue 自動対応パイプライン

issue に付けたラベルを合図に、GitHub Actions 上の Claude Code が**調査 → 人の承認 → 実装 → PR 作成**を1件ずつ進めます。

```
起票 ─▶ 調査中 ─▶ 調査済み ─(人が承認)─▶ 承認済み ─▶ 作業中 ─▶ レビュー中 ─(マージ)─▶ 完了
```

1. issue を書いて `起票` を付けると、Claude が調査して結果をコメントする
2. 方針でよければ `承認済み` を付けると、Claude が実装して PR を作る
3. PR の CI が落ちたら Claude が直しにいく。直してほしい点は PR の会話欄に `@claude` で書く
4. PR をマージすると issue が閉じる

ラベルの意味や前提（先に片付けておく issue）の指定方法は [issue 自動対応パイプライン](docs/issue-pipeline.md) にあります。

## ディレクトリ構成

```
.
├── src/
│   ├── app/                # Next.js App Router
│   │   ├── (auth)/         # ログイン・ログアウト
│   │   ├── (main)/         # 各画面（scenarios・sessions・recruitments など）
│   │   └── api/            # API ルート
│   ├── components/         # 共通コンポーネント（elements: 基本、blocks: 複合）
│   ├── db/                 # Supabase の生成型・ヘルパー
│   ├── hooks/              # カスタムフック
│   ├── lib/                # ユーティリティ
│   ├── styles/             # PandaCSS のトークン・レシピ
│   └── workers/
│       └── discord-bot/    # Discord Bot の Worker
├── supabase/               # マイグレーションと seed
├── e2e/                    # Playwright のテストと E2E 台帳（ledger/）
├── scripts/                # 品質ゲート・台帳・CI 用のスクリプト
├── docs/                   # 設計・計画・テストの資料
└── .claude/                # 開発ルール・要件定義書・スキル（AI エージェントと共有）
```

画面ごとのフォルダは `page.tsx`（Server Component）・`interface.ts`（型）・`adapter.ts`（DB 操作）・`_components/` に分けます。

## ドキュメント

| 資料 | 内容 |
|---|---|
| [CLAUDE.md](CLAUDE.md) / [AGENTS.md](AGENTS.md) | 開発のルールとコマンド（AI エージェント向けだが、人が読んでもよい） |
| [`.claude/rules/`](.claude/rules) | コーディング規約・テスト・スタイルなどのルール |
| [docs/testing/](docs/testing) | E2E 台帳・品質ゲート・テスト環境 |
| [docs/issue-pipeline.md](docs/issue-pipeline.md) | issue 自動対応パイプライン |
| [docs/requirements-migration.md](docs/requirements-migration.md) | 要件定義書の新形式化の進め方 |
| [docs/readme/](docs/readme) | この README の図の作り方 |

## 権利表記

各シナリオの著作権は、それぞれの作者に帰属します。ゲームシステム名は各権利者の商標または登録商標です。
