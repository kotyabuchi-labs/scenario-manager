# セッション履歴（取得失敗時の振る舞いと完了日） 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92
- 関連する計画: なし

## 1. 目的

過去のセッションを一覧と集計で振り返るとき、読み込めないデータを実績なしと取り違えないようにする。

## 2. 利用者と権限

操作・閲覧の権限は各機能の公開範囲と [共通要件](requirements-common.md) に従う。

## 3. 範囲

### 対象

過去のセッションの一覧・履歴の集計・詳細の取得失敗と、詳細の完了日の年の表示。

### 範囲外

そのほかの通常の履歴表示は [旧 v1 要件](requirements-v1.md) を参照する。セッションの閲覧権限は [セッションの共通要件](requirements-sessions.md) が持つ。

## 4. 利用者の流れ

ログイン済みの利用者が履歴画面を開き、一覧と集計を確認する。取得できなかった区画は再試行する。

## 5. 機能要件

失敗時の振る舞いは ## 7 が正本。

```criteria
- id: sessions.history.detail.completed-date-year
  kind: behavior
  status: active
  statement: 完了したセッションの詳細で、完了した日が日本時間で今年でないときは、年も付けて「2025年11月22日に完了」の形で表示する
```

## 6. 業務ルールと不変条件

なし。

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

```criteria
- id: sessions.history.error.list
  kind: behavior
  status: active
  statement: 履歴の一覧の取得に失敗すると、一覧に取得できなかった旨と再試行が表示され、過去のセッションが0件であるときの表示は出ない
- id: sessions.history.error.overview
  kind: behavior
  status: active
  statement: 履歴の年別集計を取得できない場合、集計の区画に取得できなかった旨と再試行が表示され、回数や時間が0として表示されない
```

## 8. 非機能要件

なし。

## 9. 決定事項

エラーの共通の判断は [共通エラーハンドリング](requirements-common.md) を参照する。

```decisions
- id: sessions.decision.history-completed-date-year
  status: accepted
  decision: 完了日は、今年でないときだけ年も出す
  reason: 月日だけだと、1年以上前のセッションが最近のものに見える（ユーザー確認 2026-12-24）
  rejected:
    - いつも年を出す: ほとんどの日付は今年なので、表示が長くなるだけになる
```

## 10. 未決定事項

なし。
