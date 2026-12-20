# Custom Agents

プロジェクト専用のサブエージェント群。

## エージェント一覧

### UI系

| エージェント | 用途 | 呼び出し方 |
|-------------|------|-----------|
| **ui-expert** | 総合的なUI改善（分析→実装→検証） | `/agents` → ui-expert |
| **ui-reviewer** | 既存UIのレビュー・問題発見 | `/agents` → ui-reviewer |
| **ui-implementer** | 新規UIの設計・実装 | `/agents` → ui-implementer |
| **serena-expert** | トークン効率的な開発 | `/agents` → serena-expert |

### レビュー系（並列レビュー）

| エージェント | 用途 | 呼び出し方 |
|-------------|------|-----------|
| **security-bug-reviewer** | セキュリティ + バグ検出（観点3, 6） | /review-diff から自動起動 |
| **design-standards-reviewer** | 設計・保守性 + 規約準拠（観点1, 2） | /review-diff から自動起動 |
| **ux-performance-reviewer** | UX・a11y + パフォーマンス（観点4, 5） | /review-diff から自動起動 |

**並列レビューフロー**:
```
/review-diff（パラレルモード: 10ファイル以上 or 200行以上）
    ├── security-bug-reviewer     → 観点3 + 6
    ├── design-standards-reviewer → 観点1 + 2
    └── ux-performance-reviewer   → 観点4 + 5
    ↓
  結果集約 → 統合レポート（docs/reviews/diff-review-*.md）
```

### TDD

TDD の実装はサブエージェントに任せず、メインのセッションで回す（`.claude/rules/tdd-workflow.md`）。

## 使い方

### 方法1: /agentsコマンドから選択
```
/agents
→ ui-expert を選択
→ タスクを入力
```

### 方法2: Taskツールで直接呼び出し（Claude内部用）
Claudeが自動的に適切なエージェントを選択して委譲します。

## 各エージェントの役割

### ui-expert（総合）
- 既存ページの問題分析
- 改善提案の作成
- 実装と検証を一貫して実施

### ui-reviewer（レビュー専門）
- agent-browserでページを巡回
- アクセシビリティ・ユーザビリティ観点で評価
- 優先度付きレポートを作成

### ui-implementer（実装専門）
- 要件に基づいたコンポーネント設計
- frontend-design skillで高品質なUI実装
- agent-browserで実装結果を検証

## 前提条件

### 1. 開発サーバーの起動
```bash
pnpm dev        # Next.js (localhost:3000)
pnpm storybook  # Storybook (localhost:6006)
```

### 2. agent-browser MCPの設定
`.mcp.json` にagent-browserサーバーが設定されていること。

### 3. frontend-design skillのインストール
```bash
/install-plugin frontend-design
```

## ワークフロー例

### 既存ページの改善
```
1. ui-reviewer で現状をレビュー
2. レポートの問題点を確認
3. ui-implementer で修正を実装
4. ui-reviewer で再レビュー
```

### 新規ページの作成

`.claude/rules/tdd-workflow.md` の流れ（`/build-feature` が入口）で、メインのセッションが実装する。ui-implementer は使わない。完成後の見た目の点検に ui-reviewer を使ってよい。

## 出力ディレクトリ

| ディレクトリ | 内容 |
|-------------|------|
| `screenshots/` | agent-browserスクリーンショット |
| `src/components/elements/` | 基本UIコンポーネント |
| `src/components/blocks/` | 複合UIコンポーネント |

## 関連ドキュメント

- 要件定義: `.claude/requirements/`（書き方は `.claude/templates/requirements-template.md`）
- プロジェクト概要: `CLAUDE.md`
- デザイントークン: `src/styles/tokens/`
- レシピ: `src/styles/recipes/`
