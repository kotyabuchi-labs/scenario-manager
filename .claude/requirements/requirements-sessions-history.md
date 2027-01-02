# セッション履歴（取得失敗時の振る舞い・完了日・シナリオのレビュー） 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92
- 関連する計画: scenario-review-post（fa4e55bf）

## 1. 目的

過去のセッションを一覧と集計で振り返るとき、読み込めないデータを実績なしと取り違えないようにする。遊び終わった人が、その流れでシナリオの感想を残せるようにする。

## 2. 利用者と権限

操作・閲覧の権限は各機能の公開範囲と [共通要件](requirements-common.md) に従う。

## 3. 範囲

### 対象

過去のセッションの一覧・履歴の集計・詳細の取得失敗と、詳細の完了日の年の表示、詳細から書くシナリオのレビュー。

### 範囲外

そのほかの通常の履歴表示は [旧 v1 要件](requirements-v1.md) を参照する。セッションの閲覧権限は [セッションの共通要件](requirements-sessions.md) が持つ。

## 4. 利用者の流れ

ログイン済みの利用者が履歴画面を開き、一覧と集計を確認する。取得できなかった区画は再試行する。完了したセッションの詳細では、遊んだシナリオのレビューを書き、あとから編集・削除できる。

## 5. 機能要件

失敗時の振る舞いは ## 7 が正本。レビューの入力の制限・プレイ済みにするかの確認・1人1件の決まりは [シナリオのレビュー](requirements-scenarios-review.md) に従う。

```criteria
- id: sessions.history.detail.completed-date-year
  kind: behavior
  status: active
  statement: 完了したセッションの詳細で、完了した日が日本時間で今年でないときは、年も付けて「2025年11月22日に完了」の形で表示する
- id: sessions.history.detail.review-form
  kind: behavior
  status: active
  statement: 「シナリオのレビュー」の節には、そのシナリオのレビューをまだ投稿していない利用者には、評価・公開コメント・ネタバレを含む感想の入力欄と「投稿する」が表示される
- id: sessions.history.detail.review-viewers
  kind: behavior
  status: active
  statement: シナリオの決まっている、完了したセッションの詳細には、主催者・GM・確定した参加者（PL・観戦）のどの立場で開いても、「シナリオのレビュー」の節が表示される
- id: sessions.history.detail.review-own
  kind: behavior
  status: active
  statement: 「シナリオのレビュー」の節には、そのシナリオのレビューを投稿済みの利用者には、入力欄の代わりに自分のレビューと、シナリオの詳細に公開していること、編集と削除のボタンが表示される
- id: sessions.history.detail.review-audience
  kind: behavior
  status: active
  statement: 中止したセッション、シナリオの決まっていないセッション、主催者・確定した参加者のどれでもない利用者が開いたセッションの詳細には、「シナリオのレビュー」の節が表示されない
- id: sessions.history.detail.review-post
  kind: behavior
  status: active
  statement: 「シナリオのレビュー」の節で投稿すると、サーバーの応答を待たずに、入力欄が投稿した内容の自分のレビューに置き換わり、フォーカスがそのレビューに移る
- id: sessions.history.detail.review-edit
  kind: behavior
  status: active
  statement: 自分のレビューの編集を押すと、同じ節に今の内容の入った入力欄と「保存する」「キャンセル」が表示される。保存すると新しい内容の、キャンセルすると元の内容の自分のレビューに戻る
- id: sessions.history.detail.review-delete
  kind: behavior
  status: active
  statement: 自分のレビューの削除を確認のダイアログで確定すると、サーバーの応答を待たずに、自分のレビューが空の入力欄に置き換わる
- id: sessions.history.detail.toc
  kind: behavior
  status: retired
  statement: 「シナリオのレビュー」の節がある詳細には、「いっしょに遊んだ人」と「シナリオのレビュー」へ移動する目次が表示される
- id: sessions.history.detail.toc-sections
  kind: behavior
  status: active
  statement: 「振り返り」か「シナリオのレビュー」の節がある詳細には、表示されている節（「振り返り」・「いっしょに遊んだ人」・「シナリオのレビュー」）だけへ移動する目次が表示される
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
- id: sessions.history.error.review-load
  kind: behavior
  status: retired
  statement: 自分のレビューの取得に失敗すると、「シナリオのレビュー」の節に「読み込めませんでした」と表示され、入力欄は表示されない。詳細のほかの内容は表示される
- id: sessions.history.error.review-load-failed
  kind: behavior
  status: active
  statement: 自分のレビューの取得に失敗すると、「シナリオのレビュー」の節に「レビューを読み込めませんでした」と表示され、入力欄は表示されない。詳細のほかの内容は表示される
- id: sessions.history.error.review-save
  kind: behavior
  status: active
  statement: 「シナリオのレビュー」の節からの投稿または編集の保存に失敗すると、送信の前の内容を保った入力欄に戻り、送信のボタンの近くに保存できなかった理由が表示され、もう一度送信できる
- id: sessions.history.error.review-delete
  kind: behavior
  status: active
  statement: 「シナリオのレビュー」の節からの削除に失敗すると、元の内容の自分のレビューに戻り、画面上部のシステムメッセージで「レビューを削除できませんでした」と表示される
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
- id: sessions.decision.history-review-in-place
  status: accepted
  decision: 履歴の詳細では、レビューの入力欄をダイアログにせず、本文の中に開いたまま出す。右の列に「レビューを書く」は置かない
  reason: 遊び終わった人がそのまま書き始められるようにするため（Issue 17 の決定と、承認済みのモック）
  rejected:
    - シナリオ詳細と同じくボタンからダイアログを開く: 書く前の一手間が増える
- id: sessions.decision.history-toc-sections
  status: accepted
  decision: 目次は、レビューの節があるときだけの固定の2項目（`sessions.history.detail.toc`）をやめ、表示されている節だけを並べる
  reason: 「振り返り」の節が加わり、節の有無の組み合わせが増えた
```

## 10. 未決定事項

なし。
