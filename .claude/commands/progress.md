---
allowed-tools: Read, Glob, Grep, Bash(gh issue list:*), Bash(gh issue view:*), Bash(git status:*), Bash(git log:*)
description: GitHub Issue と docs/plans/ の進行中の計画から現在の進捗を確認し、次の作業内容の候補を表示する。「進捗確認」「次のタスク」「何をやるべき」「progress」で起動。
---

# /progress — プロジェクト進捗確認 & 次タスク提案

## 制約（必須）

1. **読み取り専用**: ファイル・Issue の変更は一切行わない
2. **事実ベース**: GitHub Issue と計画書に記載のないタスクを提案しない
3. **簡潔さ**: 出力はコンパクトにまとめる

## 使用方法

```bash
/progress              # 全体の進捗サマリー + 次タスク候補
/progress summary      # サマリーのみ（簡潔版）
/progress <ラベル|計画名>  # 特定のラベル・計画の詳細（例: /progress priority:mid, /progress sessions-mock-redesign）
```

## 進捗の情報源

| 情報源 | 内容 |
|--------|------|
| GitHub Issue（`gh issue list`） | 未実装の機能・技術的な課題（正本） |
| `docs/plans/*.md` | 進行中の実装計画（Batch / Step のチェックボックス） |
| `docs/plans/done/` | 完了した計画（集計対象外。経緯の確認にだけ使う） |

## 実行手順

### Step 1: 情報の取得

1. `gh issue list --state open --limit 100 --json number,title,labels,updatedAt` で未完了の Issue を取得する
2. `docs/plans/*.md`（`done/` を除く）を読み、各計画の Batch / Step のチェックボックス（`[x]` / `[ ]`）を数える
3. `git status` と `git log --oneline -10` で、今のブランチと直近の作業を確かめる

### Step 2: 集計 → サマリー生成 → タスク候補抽出

**集計対象**:
- **進行中の計画**: 計画ごとの完了 Step 数 / 全 Step 数と、次に着手する Step
- **Issue**: ラベル（`priority:high` / `priority:mid` / `priority:low`、`enhancement` / `refactoring` 等）別の件数

**タスク候補の抽出**:
- 進行中の計画の次の未完了 Step を最優先で挙げる
- 続いて Issue を優先度ラベル順に挙げる

### Step 3: 出力

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  プロジェクト進捗レポート
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## 進行中の計画

| 計画 | 完了 Step | 次の Step |
|------|-----------|-----------|
| sessions-mock-redesign.md | 8 / 11 | S9. ... |

## Issue（open）

| 優先度 | 件数 | 主なもの |
|--------|------|---------|
| priority:mid | 3 | #17, #18, #19 |
| ... | ... | ... |

## 次のアクション候補

### 優先度A（推奨）
1. [タスク名] — [根拠: 計画名 / Issue 番号]
2. ...

### 優先度B
1. ...

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

### 引数による出力切り替え

| 引数 | 出力内容 |
|------|---------|
| なし | 全体サマリー + 次タスク候補 |
| `summary` | サマリーのみ（タスク候補は省略） |
| ラベル / 計画名 | 該当ラベルの Issue 一覧、または該当計画の未完了 Step |

## 優先度分類の基準

| 優先度 | 基準 |
|--------|------|
| A | 進行中の計画の次の未完了 Step、`priority:high` の Issue |
| B | `priority:mid` の Issue |
| C | `priority:low` の機能追加（`enhancement`） |
| D | `priority:low` のリファクタリング・品質改善・テスト補完 |

## タスク候補の表示ルール

1. 各候補には**根拠**（計画名と Step、または Issue 番号）を併記する
2. 候補数は優先度ごとに最大5件まで
3. 会話の`gitStatus`にブランチ情報がある場合、そのブランチに関連する計画・Issue を優先表示する
