# TDD Development（テスト駆動開発）

このプロジェクトはTDD（テスト駆動開発）手法を採用している。

## 開発フロー

```
/requirements → 画面モック → [Plan] → /gen-test → /implement-tests → /refactor
    ↓              ↓           ↓          ↓              ↓               ↓
 要件定義       UIデザイン    実装計画      Red           Green          Refactor
 (仕様策定)   (Claude Artifact) (docs/plans/) (失敗テスト)   (最小実装)     (品質改善)
```

**Note**: `[Plan]`は複雑な機能（3ファイル以上、100行以上）の場合のみ。詳細は`plan-mode.md`を参照。

## UI開発フロー（Design First）

**UIを含む機能開発では、Claude で作った画面モック（Artifact）を元に計画を立て、Storybook で照合しながら実装する。**

1. **要件定義** (`/requirements`) - ユーザーと対話しながら詳細仕様を策定
2. **画面モック** (`/mock-design`) - Claude の Artifact で画面モックを作り、ユーザーに確認・承認してもらう
3. **計画** - モックの URL を計画書（`docs/plans/`）の Context に記載し、モックとの差分を Batch / Step に分解する
4. **実装** - Storybook でモックと見比べながら1ユニットずつ実装する（TDD: `/gen-test` → `/implement-tests` → `/refactor`）

## デザインの管理

- 正本は **Claude の Artifact で作った画面モック**（現行はフロストトーン: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92）。作る・直す・点検するときは `/mock-design` スキルを使う。
- モックの URL は、それを使う計画書の Context に書く。
- 実装の見た目の確認は Storybook（ページ全体の Story を含む。`react-rules.md`）で行い、モックと照合する。
- 静的なモックの HTML をリポジトリに置く場合は `docs/designs/mocks/` 配下に置く。

## TDDスキル・エージェント一覧

| 名前 | 種別 | フェーズ | 説明 |
|------|------|---------|------|
| `/requirements` | スキル | 要件定義 | ユーザーと対話しながら詳細仕様を策定 |
| `/mock-design` | スキル | 画面モック | Artifact の画面モックをトーンと統一ルールに沿って作る・直す・点検する |
| `Plan` | エージェント | 計画 | 複雑な機能の実装計画を設計（3ファイル以上、100行以上の変更） |
| `/gen-test` | スキル | Red | 要件定義書から失敗するテストを生成 |
| `tdd-implementer` | エージェント | Green | テストを通過させる最小限の実装（自律実行） |
| `tdd-refactorer` | エージェント | Refactor | テストを維持しながらコード品質を改善（自律実行） |
| `/fix-bug` | スキル | バグ修正 | テストケース見直し → 再現テスト → 修正 |
| `/exec-plan` | スキル | 実装 | 計画をTodoList化してサブエージェントで順次実装 |

**スキル vs エージェントの使い分け**:
- スキル: ユーザーとの対話が必要（確認・選択）
- エージェント: 自律実行可能（明確なゴールがある）

## 適用場面

| 場面 | Design First | 直接実装 |
|------|:------------:|:--------:|
| 新規画面の開発 | ○ | - |
| 複雑なコンポーネント | ○ | - |
| UIリニューアル | ○ | - |
| 軽微なスタイル修正 | ○ | - |
| ロジックのみの変更 | - | ○ |
| 既存パターンの再利用 | - | ○ |

## 進捗追跡

未実装の機能・技術的な課題は GitHub Issue（`gh issue list`）で管理する。進行中の実装は `docs/plans/` の計画書のチェックボックスで追跡し、完了した計画は `docs/plans/done/` に移す。

## バグ修正フロー

`/fix-bug` スキルを使用:

1. **テストケース見直し**: バグはテスト不足の証拠
2. **再現テスト作成（Red）**: バグを再現するテストを書く
3. **修正（Green）**: 最小限の修正でテストをパス
4. **リファクタ（任意）**: 必要に応じてコード改善

## リファクタリング時のルール

- 既存テストは必ず実行し、パスを維持
- 仕様変更がある場合はテストケースも更新
- 動作を変えずに品質のみを改善

## 要件定義書の配置

```
.claude/requirements/
├── requirements-v1.md          # プロジェクト全体の基本要件
├── requirements-feedback.md    # フィードバック機能
├── requirements-session-flow.md # セッションフロー
├── requirements-review-ui.md   # レビューUI
└── components/                 # 共通コンポーネントの仕様
```

新しく書く・書き直す要件定義書は `.claude/templates/requirements-template.md` の形にする（受け入れ条件を ```criteria ブロックに書き、ID でテストと結ぶ）。書き方と調査の手順は `/requirements` スキルにある。

## スキル使い分けガイド

| 状況 | 使用するスキル | 理由 |
|------|---------------|------|
| 新機能の開発 | `/requirements` → `/gen-test` → `/implement-tests` → `/refactor` | TDDフローで品質を担保 |
| バグ修正 | `/fix-bug` | 再現テスト作成 → 修正でバグ再発を防止 |
| コーディング規約チェック | `/review-fix` | `coding-standards.md`準拠の確認・自動修正 |
| アドホックな問題解決 | `/serena` | TDDに乗らない調査・設計・実装 |
