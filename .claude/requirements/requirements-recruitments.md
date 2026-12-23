# 募集（取得に失敗したとき） 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92
- 関連する計画: issue-221-current-user-reasons（ee5653eb）

## 1. 目的

公開されている募集を探す人が、検索の失敗を募集なしと取り違えたり、見ている人を確認できないだけの障害で募集を見られなくなったりすることを防ぐ。

## 2. 利用者と権限

募集を見られる範囲は [requirements-sessions.md](requirements-sessions.md) の 2 が持つ。

## 3. 範囲

### 対象

- 募集の検索結果の取得に失敗したときの表示
- 見ている人を確認できないときの、募集の一覧の表示

### 範囲外

- 募集の一覧の通常の表示と検索: [requirements-v1.md](requirements-v1.md)
- 募集の詳細: [requirements-sessions.md](requirements-sessions.md) の 7、参加申請は [requirements-sessions-participation.md](requirements-sessions-participation.md)

## 4. 利用者の流れ

募集の一覧を開き、検索条件を指定して募集を探す。失敗した検索は同じ条件で再試行する。

## 5. 機能要件

失敗したときの振る舞いは ## 7 が正本。

## 6. 業務ルールと不変条件

なし。

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

```criteria
- id: recruitments.error.search
  kind: behavior
  status: active
  statement: 募集の検索に失敗すると、検索条件を保ったまま募集の取得に失敗したことと再試行が表示され、募集なしの表示は出ない
- id: recruitments.list.viewer-check-keeps
  kind: behavior
  status: active
  statement: 募集の一覧を開いたとき、見ている人の認証または利用者情報の取得に失敗しても、公開されている募集の一覧が表示される
```

## 8. 非機能要件

なし。

## 9. 決定事項

判断は [requirements-auth-viewer.md](requirements-auth-viewer.md) の `auth.decision.viewer-public-page-error` にある。

## 10. 未決定事項

なし。
