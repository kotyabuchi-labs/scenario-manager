---
name: exec-plan
description: docs/plans/配下の実装計画を実行に移す。プランのStepをTodoListに変換し、Batch ごとに criteria を1件ずつ「/gen-test で受け入れテスト → 内側の TDD」で実装し、Batch の締めで品質ゲート・/review-diff・コミットを行う。「プランを実行して」「計画を実装して」「exec-plan」で起動。
argument-hint: "[plan-file-name]"
---

# Exec Plan - 実装計画の実行

`docs/plans/` 配下のプランファイルを読み込み、各Step/Batchを TodoList に変換して順次実装する。実装の進め方の正本は `.claude/rules/tdd-workflow.md`（criteria の1件のループと内側の TDD の決まり）。

## When to Use

- `/review-plan` でレビュー済みの計画を実装に移したい
- 実装計画の各Stepを、criteria ごとの TDD で順番に実装したい
- 大きな計画を管理しながら段階的に進めたい

## Instructions

### Step 1: 対象プランの特定

引数 `$ARGUMENTS` が指定されている場合:
- `docs/plans/` 内で一致するファイルを探す（拡張子 `.md` は省略可能）

引数がない場合:
- `docs/plans/` 直下の `.md` ファイル（完了した計画を置く `done/` は除く）を更新日時の降順で取得
- **最新4件をユーザーに提示し、AskUserQuestion で選択させる**

```
選択肢の表示形式:
1. {ファイル名} — {計画タイトル（# 見出し）}
2. ...
3. ...
4. ...
```

対象ファイルが見つからない場合はエラーメッセージを出して終了。

### Step 2: プランの解析

プランファイルを全文読み込み、実装単位を抽出する。

プランは `.claude/templates/plan-template.md` に従った統一フォーマットで記述されている。

**抽出ルール**:
1. `## Batch N:` 見出しを「Batch（大単位）」として抽出
2. Batch 内の `### Step N-M.` を「Step（小単位）」として抽出
3. `## Batch` で始まらない `##` 見出しはすべてスキップ（Context, 決定事項, 前提条件, ファイル一覧, 検証方法, その他補足セクション）

### Step 3: TodoList の作成

抽出した実装単位を TaskCreate で TodoList に登録する。

各タスクの形式:
- **subject**: `[Plan] {見出しテキスト}`（例: `[Plan] Batch 1: 公開ページ（認証不要）`）
- **description**: プランから抽出した該当セクションの全内容（テストケース表、コード例、ファイルパス等を含む）
- **activeForm**: `{見出しテキスト}を実装中`

Batch と Step の登録:
- **Batch**: 親タスクとして登録（概要のみ、実装内容は含めない）
- **Step**: Batch 配下の個別タスクとして登録
- Step 間は `addBlockedBy` で順序関係を設定（Step 1-1 → Step 1-2 → ...）
- Batch 間も順序関係を設定（Batch 1 の全 Step 完了 → Batch 2 開始）

**前提条件に事前実装がある場合**:
- 最初のタスクとして `[Plan] 前提実装: {内容}` を登録
- Batch 1 の最初の Step がこのタスクに依存するよう設定

### Step 4: 実装の実行

TodoList の各タスクを上から順番に実行する。

**各タスクの実行フロー**:

1. **TaskUpdate** でステータスを `in_progress` に変更
2. Step の「満たす criteria」で進め方を分ける:

| Step の種類 | 進め方 |
|---|---|
| 満たす criteria がある | criteria を書かれた順に1件ずつ、`/gen-test <ID>` で受け入れテストを書き（Red）、メインのセッションで内側の TDD を回して通す（`tdd-workflow.md` の「criteria の1件のループ」）。サブエージェントや Codex に実装させない |
| 準備（criteria なし: マイグレーション・トークン・設定・台帳の契約・fixture など） | 直接実装する。ロジックを含むなら内側の TDD で書く。DB のマイグレーションはファイルを書くところまで。一緒に直すファイルと、catalog の期待値・型の取り方は `tdd-workflow.md` の「DB のスキーマを変えるとき」に従う。`/supabase-migrate` はリモートの DB に `db push` するので、フローの中では呼ばない。リモートへの適用は計画の最後に1回まとめ、ユーザーに確認してから行う（`plan-mode.md`） |
| 計画の前提条件が「要件定義書: なし」 | Batch ごとに Codex ハーネス（`codex-harness.md`）で実装する |

3. 受け入れテストが通るたびに、関係するテストだけを流して戻りが無いかを確かめる（置き場所ごとのコマンドは `tdd-workflow.md` の内側の TDD の表。並行作業中は `--maxWorkers=2`）
4. **TaskUpdate** でステータスを `completed` に変更し、計画書の該当 Step のチェックボックスを `[x]` にする
5. **実装に失敗した場合**:
   - エラー内容をユーザーに報告
   - タスクは `in_progress` のまま維持
   - ユーザーの指示を待つ（続行 / スキップ / 中断）
   - 受け入れテストが書けない（要件の不足・統合の fixture が無い）ときも同じ。不足は `/requirements` か別の計画に回す

### Step 4.5: Batch 間レビューチェックポイント

**Batch 内の全 Step が完了したら、次の Batch に進む前にレビューチェックポイントを実行する。**

詳細は `.claude/rules/plan-mode.md` の「Batch 間レビューチェックポイント」セクションを参照。

**重要**: `/review-diff` は未コミット差分を対象とするため、**コミット前に実行する**。

**実行フロー**:

1. `pnpm check` で整形してから、`pnpm quality:changed --base <固定比較元> --no-shadow` を実行し、unique品質receiptと各runnerの結果を確認する（全件 shadow は PR の前に1回だけ流す。`tdd-workflow.md` の⑥）。計画が準備の Batch のゲートを区切りでまとめているなら、区切りの手前の Batch では `pnpm typecheck`・`pnpm test:e2e-tools`・関係するテスト・`pnpm e2e:ledger:check --base <まとめた最初の Batch の開始時の HEAD>` に替え、区切りの Batch で、まとめた最初の Batch の開始時の HEAD を比較元にして流す（`plan-mode.md` の「準備の Batch のゲートを区切りでまとめる」）。ゲートの実行中は作業ツリーを書き換えない
2. 同じ合否は `.claude/rules/testing-patterns.md` を正本にする。操作数・成功件数だけでassertionの十分性を決めず、拒否・失敗・再試行の反例をレビューする
3. **閾値チェック**: `git diff HEAD --stat -- . ":(exclude)docs/"` でファイル数・変更行数を確認
4. **閾値超え**（ファイル数 > 5 or 変更行数 > 100）の場合:
   - `/review-diff` を実行（Skill ツールで呼び出し）
   - 必須指摘があれば修正
5. この Batch で決め事・仕様が変わったなら（ユーザーの回答、計画の決定事項の変更、レビューを受けた振る舞いの変更など）、要件定義書と関連する定義書に反映したかを確かめ、反映をこのコミットに入れる（`tdd-workflow.md` の「決め事・仕様が変わったら」）
6. レビュー通過後（または閾値以下でスキップ時）に `/commit` でコミット
7. **TaskUpdate** で Batch タスクを `completed` に変更
8. 次の Batch に進む

**最終 Batch 完了後は閾値に関係なく `/review-diff` を必ず実行する。** その前に、計画全体の差分（`git diff <計画を始めたときの HEAD>`）を、ファイルをまたぐ重複（同じ定数・型・計算が2か所以上）の観点で1回見て整える。Batch ごとの `/review-diff` はその Batch の差分しか見ないので、別の Batch で足したファイルどうしの重複は拾えない（`tdd-workflow.md` の⑤）。

### Step 5: 完了報告

全タスク完了後、実装結果のサマリーをユーザーに報告する:

- 完了したタスク数 / 全タスク数
- 変更されたファイル一覧（`git status` で取得）
- 失敗またはスキップしたタスクがあればその内容
- レビュー結果のサマリー（各 Batch の評価）

## Error Handling

| 状況 | 対応 |
|------|------|
| プランファイルが見つからない | `docs/plans/` にプランがない旨を報告 |
| プランに実装Stepが見つからない | プランの構造を確認するよう案内 |
| 受け入れテストが書けない | 理由（要件の不足・fixture が無い）を報告し、ユーザーに判断を委ねる |
| lint/テストが失敗 | 修正を試みる。3回失敗したらユーザーに報告 |
| タスク間の依存で問題発生 | 前のタスクの成果物を確認し、必要なら修正 |

## Notes

- このスキルは `/review-plan` → `/apply-plan-review` の後に使う想定
- 大きなプランは複数セッションに分けて実行可能（TodoList は永続化される）
- 内側の TDD はメインのセッションで回す。サブエージェントはレビュー（`/review-diff` など）と調査にだけ使う
- 計画のレビューが未実施の場合、先に `/review-plan` を推奨する
