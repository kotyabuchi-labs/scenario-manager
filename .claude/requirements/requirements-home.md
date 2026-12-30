# ホーム（取得失敗時の振る舞い） 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92
- 関連する計画: なし

## 1. 目的

ホームで自分に関係するセッションやシナリオの情報を確認するとき、データの取得失敗を予定なしやゲスト状態と取り違えないようにする。

## 2. 利用者と権限

操作・閲覧の権限は各機能の公開範囲と [共通要件](requirements-common.md) に従う。

## 3. 範囲

### 対象

ホームのダッシュボードの読み取りエラー。認証・ランディングへの遷移は [認証・初回ログイン](requirements-auth.md) を参照する。

### 範囲外

ホームの通常の配置・内容・各操作の要件は [requirements-v1.md](requirements-v1.md) のダッシュボードの節を参照する。

## 4. 利用者の流れ

ログイン済みの利用者がホームを開き、利用者情報と各区画の取得結果を確認する。失敗した区画は再試行できる。

## 5. 機能要件

失敗時の振る舞いは ## 7 が正本。

## 6. 業務ルールと不変条件

なし。

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

```criteria
- id: home.error.profile-load
  kind: behavior
  status: active
  statement: ログイン済みの利用者がホームを開き、自分のダッシュボード用の利用者情報を取得できなかった場合、利用者情報を取得できなかった旨と再試行の導線が表示される
- id: home.error.upcoming-load
  kind: behavior
  status: active
  statement: ホームの次の開催日程または予定の取得に失敗した場合、その区画に日程を取得できなかったことが表示され、予定がないときの文言は表示されない
- id: home.error.calendar-load
  kind: behavior
  status: active
  statement: ホームのカレンダー用の日程の取得に失敗した場合、カレンダーに開催日程を取得できなかったことと再試行が表示され、予定がない月として表示されない
- id: home.error.todo-load
  kind: behavior
  status: active
  statement: ホームの「返事・提出待ち」の情報の取得に失敗した場合、その区画に取得できなかったことが表示され、対応するものがないときの文言は表示されない
- id: home.error.activity-load
  kind: behavior
  status: active
  statement: ホームの最近のアクティビティを取得できなかった場合、その区画に取得できなかった旨が表示され、アクティビティがないときの文言は表示されない
- id: home.error.scenarios-load
  kind: behavior
  status: active
  statement: ホームのおすすめシナリオの取得に失敗した場合、その区画に取得できなかった旨と再試行が表示される
```

## 8. 非機能要件

なし。

## 9. 決定事項

共通の判断は [共通エラーハンドリング](requirements-common.md) を参照する。

## 10. 未決定事項

なし。
