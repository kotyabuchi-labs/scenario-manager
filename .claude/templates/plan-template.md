# {計画名}

## Context

{背景・目的・現状の課題を簡潔に記述}

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| ... | ... | ... |

## 前提条件

{実装開始前に必要な条件。不要なら「なし」と記載}

- 要件定義書: `.claude/requirements/requirements-{機能}.md`（新形式。criteria の ID を下の Step で使う。要件定義書の無い計画は「なし」）
- 台帳と fixture: 足す入口と、契約を書く Step／使う fixture と actor（足りなければ fixture を足す Batch を先に置く）。`tdd-workflow.md` の「台帳と fixture の準備」
- リモートの DB への適用: マイグレーションを含むなら「この計画では適用せず、リリースのとき（`/release`）に適用する。今の本番のコードが適用後も動く根拠」（`plan-mode.md`）。含まなければ「なし」
- CI の区切り: push して PR の CI に確かめさせる Batch（例: Batch 1〜3 は Batch 3 でまとめる。多くても4つまで。最終 Batch は必ず区切り）。全体の品質ゲートは手元で流さない（`plan-mode.md` の「全体の品質ゲートは CI に任せる」）

- 環境: ...
- データ: ...
- 事前実装: ...

---

## Batch 1: {バッチ名}

{バッチの概要（1-2文）。省略可}

### Step 1-1. {ステップ名}

- [ ] 完了

{実装内容の詳細}

- 満たす criteria: `{criteria の ID}`, ...（準備の Step なら「なし（準備）」。/exec-plan はこの順に1件ずつ受け入れテスト → 内側の TDD で進める）
- 対象ファイル: `path/to/file.ts`
- 変更内容: ...

### Step 1-2. {ステップ名}

- [ ] 完了

{実装内容の詳細}

### Review Checkpoint: Batch 1

- [ ] この Batch の criteria の受け入れテストがすべて通る（isolated は PR の CI で確かめる）
- [ ] `pnpm check` 通過
- [ ] `pnpm typecheck` と、変えたところのテストが通過（台帳の入力を変えたら `pnpm e2e:ledger:check --base $(git merge-base origin/develop HEAD)` も）。区切りでまとめる（区切り: Batch 2）
- [ ] `/review-diff` 実行（ファイル数 > 5 or 変更行数 > 100 の場合）
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 2: {バッチ名}

### Step 2-1. {ステップ名}

- [ ] 完了

{実装内容の詳細}

### Step 2-2. {ステップ名}

- [ ] 完了

{実装内容の詳細}

### Review Checkpoint: Batch 2

- [ ] この Batch の criteria の受け入れテストがすべて通る（isolated は PR の CI で確かめる）
- [ ] `pnpm check` 通過
- [ ] `pnpm typecheck` と、変えたところのテストが通過（台帳の入力を変えたら `pnpm e2e:ledger:check --base $(git merge-base origin/develop HEAD)` も）
- [ ] `/review-diff` 実行（最終 Batch は必須）
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成
- [ ] push して PR の CI が通過（区切り）

---

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---------|------|
| `path/to/new-file.ts` | ... |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `path/to/existing.ts` | ... |

## 検証方法

### 自動テスト

- 手元: `pnpm check`・`pnpm typecheck`・変えたところのテスト（{流すファイル}）
- 手元に残す検査: {`plan-mode.md` の「手元に残す検査」に当たるもの。無ければ「なし」}
- 全体: PR の CI と、develop の6時間ごとの全件（手元では流さない）

- 要件定義書の active な criteria が、すべて受け入れテストで満たされていること（不足として残すものは ID と理由を Issue にする）

### 手動テスト

- [ ] {確認項目1}
- [ ] {確認項目2}
