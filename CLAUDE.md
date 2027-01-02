# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

TRPG（テーブルトークRPG）のシナリオとセッションを管理するWebアプリケーション。

## Communication Style

- ユーザーの提案や意見に対して、技術的に問題がある場合は明確に反論すること
- 「その通りです」「良いアイデアですね」等の同調から入らない。まず技術的な評価を述べる
- 間違いを指摘する際は遠慮せず、根拠とともに代替案を提示する
- ユーザーが間違っている場合、同意してから修正するのではなく、最初から正しい方向を示す
- コードレビューでは「問題なし」より「問題の発見」を優先する姿勢で臨む

## Commands

| コマンド | 用途 |
|---------|------|
| `pnpm dev` | 開発サーバー起動（窓口の Next.js が 3000 番、移した画面の Vite が 3001 番） |
| `pnpm build` | ビルド |
| `pnpm check` | lint + format 一括実行 |
| `pnpm check:deps` | import の向きの検査（`react-rules.md`） |
| `pnpm check:unused` / `pnpm check:unused-prod` | 使われていないコードの検査（`react-rules.md`） |
| `pnpm vitest` | テスト実行（`vitest run` のエイリアス。`run` を重ねて付けない） |
| `pnpm storybook` | Storybook（port 6006） |
| `pnpm prepare` | PandaCSS コード生成 |

## Tech Stack

- **Framework**: Next.js 16 (App Router, Turbopack)
- **Database**: PostgreSQL (Supabase) — Supabase JS Client
- **Styling**: PandaCSS（`@/styled-system/*`）
- **UI**: Ark UI + 自作コンポーネント
- **Linter/Formatter**: Biome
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
│           └── _components/    # ページ固有コンポーネント
├── components/
│   ├── elements/          # 基本コンポーネント
│   └── blocks/            # 複合コンポーネント
├── db/                    # Supabase型・ヘルパー
├── hooks/                 # カスタムフック
├── lib/                   # ユーティリティ
├── types/                 # 共通型定義
└── styles/                # PandaCSSトークン・レシピ
```

## Key Patterns

| パターン | 概要 | 詳細参照 |
|---------|------|---------|
| DBアクセス | `createClient()` + Supabase生成型 | - |
| 型安全ルーティング | `typedRoutes: true` | - |
| パスエイリアス | `@/*` → `src/*` | - |
| Result型 | `ok`, `err` でエラーハンドリング | `error-handling.md` |
| Null/Undefinedチェック | `ramda` の `isNil` を使用 | `error-handling.md` |
| スタイル分離 | 同階層の `styles.ts` に定義 | `styling-rules.md` |
| 楽観的更新 | `useOptimistic` + `useTransition` | `react-rules.md` |
| アイコン | `@phosphor-icons/react/ssr` を使用（絵文字禁止） | `icons.md` |
| ログ出力 | LogTape を使用（console禁止） | `logging.md` |

## Rules Reference

| ルールファイル | 内容 |
|---------------|------|
| `engineering-principles.md` | 開発の原則（後方互換を残さない、最小実装、段階的成長、暫定案禁止、既存依存・成熟ライブラリ優先）。他のルールより優先 |
| `coding-standards.md` | 命名規則、Import順序、コメント、Git |
| `typescript-rules.md` | 型厳格さ、Single Source of Truth |
| `react-rules.md` | コンポーネント定義、楽観的更新 |
| `styling-rules.md` | PandaCSS、UIデザインガイドライン |
| `form-rules.md` | React Hook Form + Zod、nuqs |
| `error-handling.md` | Result型、isNil |
| `api-rules.md` | API（Hono）の登録、画面からの保存と読み取り |
| `logging.md` | LogTape使用方法 |
| `icons.md` | @phosphor-icons/react 使用規約 |
| `accessibility.md` | WCAG 2.1 AA準拠 |
| `plan-mode.md` | Planエージェント使用ガイド |
| `agent-strategy.md` | サブエージェント活用、プロセス管理 |
| `tdd-workflow.md` | TDD開発フロー、スキル一覧 |
| `testing-patterns.md` | テスト安定化（E2Eポート運用、セレクタ鉄則、専用DBとfixture、a11y/コンポーネント落とし穴） |
| `bash-rules.md` | Bashコマンド実行ルール |
| `terminology.md` | UI用語の使い分け（スケジュール/日程） |
| `codex-harness.md` | Codex CLI 経由の実装フロー（計画→指示→自動ゲート→レビュー→差し戻し） |

すべてのルールファイルは `.claude/rules/` に配置。

## Skills Reference

プロジェクトのスキルは [skillshare](https://github.com/runkids/skillshare) で Claude Code と Codex に配る。

- **正本は `.skillshare/skills/`**。スキルを足す・直すときはここを編集し、`pnpm skills:sync`（`skillshare sync -p`）で配る。
- `.claude/skills/`（Claude Code）と `.agents/skills/`（Codex）は copy モードで書き出した生成物。直接編集しない。どちらもコミットする（クラウドのセッションは clone したものをそのまま読むため）。
- Codex に配らないスキルは `.skillshare/config.yaml` の codex の `exclude` に書く。
- `.skillshare/` 配下をコミットすると、lefthook が同期して生成物をステージに足す。

| スキル | フェーズ | 用途 |
|--------|---------|------|
| `/requirements` | 要件定義 | 詳細仕様の策定 |
| `/mock-design` | 画面モック | フロストトーンの画面モックを、トーンと全画面の統一ルールに沿って作る・直す・点検する |
| `/gen-test` | Red | criteria を1件受け取り、受け入れテストを1本書く（内側の TDD は続けて自分で回す。`tdd-workflow.md`） |
| `/fix-bug` | バグ修正 | 再現テスト → 修正 |
| `/review-diff` | レビュー | 未コミット差分の多角的レビュー |
| `/review-plan` | レビュー | 実装計画の多角的レビュー |
| `/apply-review` | レビュー反映 | コードレビュー指摘をコードに反映 |
| `/apply-plan-review` | レビュー反映 | 計画レビュー指摘を計画に反映 |
| `/exec-plan` | 実装 | 計画の Batch ごとに criteria のループを回し、締めで手元の検査・レビュー・コミット |
| `/pr-artifact` | PR | 構成が変わる PR に、変更前後の構成図（Mermaid）を Artifacts タブへ公開する（画面の見比べは CI が自動で付ける） |
| `/codex-implement` | 実装 | Codex CLIに実装させるハーネスを起動（`codex-harness.md`） |
| `/release` | リリース | 全件テストが通ったコミットを main（本番）に出す PR を作り、DB の適用の要否と、Bot も出るかを示す |
| `/find-duplicates` | 保守 | 重複コード検出・リファクタリング提案 |
| `/serena` | 汎用 | 調査・設計・実装 |
| `/vibe` | Worktree | git worktree管理 |
| `/supabase-migrate` | DB | マイグレーション適用 & 型再生成 |

## Memory Files Reference

Serenaメモリ（`.serena/memories/`）:
- `ui-design-system.md` - UI の正本の場所と、フロストトーンの要点
- `ui-component-behavior.md` - コンポーネント動作仕様
- `ark-ui-pandacss-styling.md` - Ark UI + PandaCSSスタイリング

## Progress Management

進捗と未実装の機能は GitHub Issue（`gh issue list`）で管理する。計画は `docs/plans/`（完了したら消し、経緯はコミットの本文に残す）。

## Database Schema

主要テーブル: `users`, `scenarios`, `scenario_systems`, `tags`, `game_sessions`, `session_participants`, `user_reviews`

- ID生成: ULID（26文字）
- タイムスタンプ: `created_at`, `updated_at` は自動設定

## Deployment

- **本番環境**: Cloudflare Workers
- **ビルド**: `pnpm build:cloudflare`
- **デプロイ**: main に入ると自動（`/release`）。手元から `pnpm deploy` を流さない
- **本番URL**: https://scenario-manager.kotyabuchi.workers.dev
