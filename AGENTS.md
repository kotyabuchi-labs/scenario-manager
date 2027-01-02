<!--
  ⚠️ このファイルは自動生成です。直接編集しないこと。
  生成元: .claude/harness/agents-preamble.md + .claude/rules/<whitelist> の目次
  再生成: pnpm gen:agents （scripts/gen-agents-md.mjs）
  規約を変えるときは .claude/rules/*.md または上記プリアンブルを編集し、再生成すること。
  同期は lefthook pre-commit が自動で行う（--check でドリフト検出）。
-->

# AGENTS.md

This file provides guidance to Codex agents working with code in this repository.

## Project Overview

TRPG（テーブルトークRPG）のシナリオとセッションを管理するWebアプリケーション。

## UIデザイン

見た目の改修は、Claude で作った画面モック（Artifact）を元にした `docs/plans/` の計画に従い、Storybook で照合しながら実装する。

## Communication Style

- ユーザーの提案や意見に対して、技術的に問題がある場合は明確に反論すること
- 「その通りです」「良いアイデアですね」等の同調から入らない。まず技術的な評価を述べる
- 間違いを指摘する際は遠慮せず、根拠とともに代替案を提示する
- ユーザーが間違っている場合、同意してから修正するのではなく、最初から正しい方向を示す
- コードレビューでは「問題なし」より「問題の発見」を優先する姿勢で臨む

## Skills

プロジェクトのスキルは `.agents/skills/` にある。これは skillshare が `.skillshare/skills/`（正本）から書き出した生成物なので、直接編集しない。スキルを直すときは `.skillshare/skills/` を編集し、`pnpm skills:sync` で配る。

## Commands

| コマンド | 用途 |
|---------|------|
| `pnpm dev` | 開発サーバー起動（窓口の Next.js が 3000 番、移した画面の Vite が 3001 番。どちらも固定） |
| `pnpm build` | ビルド |
| `pnpm check` | Biome lint + format（編集用） |
| `pnpm typecheck` | 型検査 |
| `pnpm quality:changed --base <ref>` | 全体の品質ゲート。手元では流さず、PR の CI に任せる（`plan-mode.md`） |
| `pnpm check:ci` | Biome readonly検査 |
| `pnpm check:deps` | import の向きの検査 |
| `pnpm check:unused` / `pnpm check:unused-prod` | 使われていないコードの検査（prod は Story とテストだけが使うものも出す） |
| `pnpm e2e:ledger:staged` | index上の台帳schema・ID・参照検査 |
| `pnpm vitest` | Vitest ユニットテスト（`vitest run` のエイリアス） |
| `pnpm storybook` | Storybook（port 6006） |
| `pnpm prepare` | PandaCSS コード生成（トークン変更後は必須） |

## Tech Stack

- **Framework**: Next.js 16 (App Router, Turbopack)
- **Database**: PostgreSQL (Supabase) — Supabase JS Client
- **Styling**: PandaCSS（`@/styled-system/*`）
- **UI**: Ark UI + 自作コンポーネント
- **Linter/Formatter**: Biome（インデント2スペース、シングルクォート、セミコロンあり）
- **Testing**: Vitest + Storybook + Playwright
- **Hosting**: Cloudflare Workers (via OpenNext)

## Directory Structure

```
src/
├── app/                    # Next.js App Router
│   ├── (auth)/            # 認証グループ
│   └── (main)/            # メイングループ
│       └── [feature]/
│           ├── page.tsx        # ページ（Server Component）
│           ├── interface.ts    # 型定義
│           ├── adapter.ts      # DB操作
│           ├── styles.ts       # スタイル定義
│           └── _components/    # ページ固有コンポーネント
├── components/
│   ├── elements/          # 基本コンポーネント
│   └── blocks/            # 複合コンポーネント
├── db/                    # Supabase型・ヘルパー（types.ts は生成物）
├── hooks/                 # カスタムフック
├── lib/                   # ユーティリティ
├── types/                 # 共通型定義（result.ts 等）
└── styles/                # PandaCSSトークン・レシピ（tokens/, semanticTokens.ts）
```

## Key Patterns

| パターン | 概要 | 詳細（`.claude/rules/`） |
|---------|------|---------|
| DBアクセス | `createClient()` + Supabase生成型（`src/db/types.ts`） | - |
| 型安全ルーティング | `typedRoutes: true` | - |
| パスエイリアス | `@/*` → `src/*` | - |
| Result型 | `ok`, `err` でエラーハンドリング | `error-handling.md` |
| Null/Undefinedチェック | `ramda` の `isNil` を使用 | `error-handling.md` |
| スタイル分離 | 同階層の `styles.ts` に定義 | `styling-rules.md` |
| デザイントークン | colors(base=OKLCH)/semanticTokens(意味)の2層。生値直書き禁止 | `styling-rules.md` |
| 楽観的更新 | `useOptimistic` + `useTransition` | `react-rules.md` |
| フォーム | React Hook Form + Zod。useState でフォーム管理しない | `form-rules.md` |
| アイコン | `@phosphor-icons/react/ssr` を使用（`/ssr` 必須・絵文字禁止） | `icons.md` |
| ログ出力 | LogTape を使用（console 禁止） | `logging.md` |

## Database Schema

主要テーブル: `users`, `scenarios`, `scenario_systems`, `scenario_tags`, `tags`,
`game_sessions`, `session_participants`, `session_availability_time_blocks`,
`game_schedule_time_blocks`, `session_links`, `video_links`, `user_reviews`,
`user_scenario_preferences`, `feedbacks`, `feedback_comments`, `feedback_votes`,
`notifications`

- ID生成: ULID（26文字）
- タイムスタンプ: `created_at`, `updated_at` は自動設定。Supabase REST は `string`(ISO) を返す（`Date` ではない）

## Deployment

- **本番環境**: Cloudflare Workers
- **ビルド**: `pnpm build:cloudflare`
- **デプロイ**: main に入ると自動（`/release`）。手元から `pnpm deploy` を流さない
- **本番URL**: https://scenario-manager.kotyabuchi.workers.dev

---

# コーディング規約（目次）

規約の本文は `.claude/rules/` の各ファイルにある。**作業を始める前に、下の「読むとき」に当てはまるファイルを必ず開いて全文を読み、従うこと。** 目次の要約だけで判断しない。
迷ったら `engineering-principles.md` と `coding-standards.md` を読む。

## 開発の原則

- ファイル: `.claude/rules/engineering-principles.md`
- 読むとき: 常に。実装・設計・リファクタリングのすべてで、他のルールより優先する原則
- 節: 1. 後方互換性は維持しない ／ 2. 今の要件を満たす、いちばん単純な実装を選ぶ ／ 3. 段階的に育て、動いているものは壊さない ／ 4. 長期的に正しい構造を選ぶ（暫定案は認めない） ／ 5. モジュール化し、関心事を分離する ／ 6. 作る前に、既にあるものと検証済みの解き方を調べる

## コーディング規約

- ファイル: `.claude/rules/coding-standards.md`
- 読むとき: 常に。命名・Import 順序・コメント・ディレクトリ構成・禁止事項
- 節: ルールファイル一覧 ／ 1. 基本設定 ／ 2. 命名規則 ／ 3. Import順序 ／ 4. コメント ／ 5. Gitコミット ／ 6. テスト ／ 7. ディレクトリ構造 ／ 8. セマンティックHTML ／ 9. 禁止事項

## TypeScript ルール

- ファイル: `.claude/rules/typescript-rules.md`
- 読むとき: 型を書くとき。型はライブラリ・Supabase 生成型・Zod から導出する
- 節: 厳格さ ／ 型定義 ／ 型の導出原則（Single Source of Truth） ／ Supabase 生成型からの型導出 ／ Zod スキーマからの型導出 ／ React Hook Form との連携 ／ z.input と z.infer の使い分け ／ 禁止パターン ／ まとめ

## React コンポーネントルール

- ファイル: `.claude/rules/react-rules.md`
- 読むとき: コンポーネントを作る・直すとき。定義・分離・責務・Storybook（必須）・楽観的更新
- 節: 定義スタイル ／ ディレクトリ構造 ／ エクスポート形式 ／ コンポーネントの分離 ／ コンポーネントの責務 ／ Storybook（必須） ／ Server Components / Client Components ／ Propsの受け取り ／ 楽観的更新（Optimistic Updates）

## スタイリング (PandaCSS)

- ファイル: `.claude/rules/styling-rules.md`
- 読むとき: スタイルやトークンを扱うとき。styles.ts 分離・トークン2層・生の色値禁止・UI 指針
- 節: スタイル定義ファイル ／ CSS関数の命名規則 ／ レシピの使用 ／ 別ファイルの値を `css()`・`cva()` に渡さない（必須） ／ フォーカスの枠（必須） ／ トークンの活用 ／ トークンの2層構造と追加ルール（乱立防止・厳守） ／ UI Design Guidelines

## フォームルール

- ファイル: `.claude/rules/form-rules.md`
- 読むとき: フォームや URL 状態（検索条件など）を扱うとき。React Hook Form + Zod、nuqs
- 節: フォームライブラリ ／ バリデーション ／ ファイル構成 ／ 実装例 ／ 注意事項 ／ 概要 ／ 使用場面 ／ ファイル構成 ／ パーサー定義 ／ 使用例 ／ Zodとの連携時の注意 ／ パーサーの種類

## エラーハンドリング

- ファイル: `.claude/rules/error-handling.md`
- 読むとき: エラーや null/undefined を扱うとき、DB の件数を取るとき。Result 型、ramda の isNil
- 節: Result型パターン ／ 使用例 ／ 保存の処理での失敗 ／ 件数の取得 ／ Null/Undefinedチェック

## API（Hono）

- ファイル: `.claude/rules/api-rules.md`
- 読むとき: 画面から呼ぶ保存・読み取り（Hono の API）を足す・直すとき。登録、save・readResult、書き忘れを止めるもの
- 節: 保存 ／ 読み取り ／ 書き忘れたときに止めるもの ／ テストと Storybook

## Logging（ログ出力）

- ファイル: `.claude/rules/logging.md`
- 読むとき: ログを出すとき。LogTape を使う（console 禁止）
- 節: 使用ライブラリ ／ 初期化 ／ カテゴリ設計 ／ ログレベルの使い分け ／ 使用例 ／ 例外

## Icons（アイコン）

- ファイル: `.claude/rules/icons.md`
- 読むとき: アイコンを使うとき。@phosphor-icons/react/ssr（絵文字禁止）
- 節: プロジェクト方針 ／ Weight バリアント ／ サイズ ／ Import パス（重要） ／ 使用例 ／ よく使うアイコン

## Accessibility Guidelines (WCAG 2.1 AA準拠、コントラストを除く)

- ファイル: `.claude/rules/accessibility.md`
- 読むとき: UI を作るとき。フォーカス・キーボード操作・セマンティック HTML・ARIA（コントラストは目標値）
- 節: コントラスト比の目安（厳守しない・目標値） ／ 色の使用ガイドライン ／ フォーカス管理 ／ セマンティックHTML ／ Ark UIの活用

## テスト安定化パターン（プロジェクト固有のノウハウ）

- ファイル: `.claude/rules/testing-patterns.md`
- 読むとき: テスト（特に E2E）を書く・直すとき。ポート運用・セレクタの鉄則・専用 DB と fixture
- 節: 1. 共通品質ゲートと実行範囲 ／ 2. E2E セレクタの鉄則 ／ 3. 専用DB・fixtureと検証の責務 ／ 4. 外部ネットワーク依存テスト ／ 5. a11y / コンポーネントの落とし穴（実バグ由来） ／ 6. 進め方の原則

## UI用語ルール

- ファイル: `.claude/rules/terminology.md`
- 読むとき: 画面の文言を書くとき。「スケジュール」と「日程」の使い分け
- 節: 「スケジュール」と「日程」の使い分け
