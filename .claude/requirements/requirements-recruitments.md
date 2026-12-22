# 募集（取得失敗時の振る舞い） 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92
- 関連する計画: なし

## 1. 目的

公開されている募集を探す利用者が、検索や認証の失敗を募集なしと取り違えないようにする。

## 2. 利用者と権限

操作・閲覧の権限は各機能の公開範囲と [共通要件](requirements-common.md) に従う。

## 3. 範囲

### 対象

募集の検索結果の取得失敗。募集詳細の閲覧権限・操作は [セッション](requirements-sessions.md) と [参加申請](requirements-sessions-participation.md) が持つ。

### 範囲外

通常の募集の表示・検索条件・詳細は旧要件と画面モックに従う。

## 4. 利用者の流れ

募集一覧を開き、検索条件を指定する。失敗した操作は同じ条件で再試行する。

## 5. 機能要件

失敗時の振る舞いは ## 7 が正本。

## 6. 業務ルールと不変条件

なし。

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

```criteria
- id: recruitments.error.search
  kind: behavior
  status: active
  statement: 募集の検索に失敗すると、検索条件を保ったまま募集の取得に失敗したことと再試行が表示され、募集なしの表示は出ない
```

## 8. 非機能要件

なし。

## 9. 決定事項

共通の判断は [共通エラーハンドリング](requirements-common.md) を参照する。

## 10. 未決定事項

なし。
