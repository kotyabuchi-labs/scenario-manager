# 操作の失敗の知らせ方 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92#artboard-FailureNotices
- 関連する計画: なし

## 1. 目的

操作に失敗したときの知らせを、いまの失敗だけが分かる形で出し、利用者が次に何をすればよいかを迷わないようにする。失敗の判別や入力の保持など、全機能の共通要件は [requirements-common.md](requirements-common.md)、ログインが切れていたときの入力の扱いは [requirements-common-login-expired.md](requirements-common-login-expired.md) に置く。

## 2. 利用者と権限

なし。

## 3. 範囲

### 対象

- 画面の上部に出るメッセージ
- 画面を開けなかったときの知らせと再試行
- ホームの区画や利用者情報、フィードバックの詳細の一部、ヘッダーの通知を取得できなかったときの再試行

### 範囲外

- 入力欄やダイアログの中に出す失敗の文
- 機能ごとの文言

## 4. 利用者の流れ

1. 利用者が操作に失敗すると、画面の上部に失敗の知らせが出る。
2. 同じ操作をやり直すと、前の失敗の知らせが消える。
3. また失敗すると、新しい失敗の知らせが出る。

## 5. 機能要件

```criteria
- id: common.notice.retry-replaces
  kind: behavior
  status: active
  statement: 失敗を画面の上部に知らせた操作を同じ対象にやり直すと、その操作の前の失敗の知らせが消え、また失敗しても知らせは1つだけ表示される。ほかの操作の失敗の知らせは残る
  conditions:
    - id: button
      expectation: お気に入り・プレイ済み、フォロー、投票、ログアウト、通知の既読、キャラシの登録を促すボタンをやり直すと、前の失敗の知らせが消え、また失敗しても1つだけ表示される
    - id: share
      expectation: シェアをやり直すと、前の失敗の知らせが消え、また失敗しても1つだけ表示される
    - id: scenario-create
      expectation: シナリオの登録をやり直すと、前の失敗の知らせが消え、また失敗しても1つだけ表示される
    - id: session-create
      expectation: セッションの作成をやり直すと、前の失敗の知らせが消え、また失敗しても1つだけ表示される
    - id: review-delete
      expectation: レビューの削除をやり直すと、前の失敗の知らせが消え、また失敗しても1つだけ表示される
    - id: login
      expectation: ログインを始め直すと、前の失敗の知らせが消え、また失敗しても1つだけ表示される
    - id: other-notices
      expectation: 失敗した操作をやり直しても、ほかの操作の失敗の知らせと、同じ種類の操作の別の対象の失敗の知らせは残る
- id: common.notice.retry-pending
  kind: behavior
  status: active
  statement: 画面を開けなかった知らせの「再試行」を押すと、取り直している間はボタンが処理中の表示になってもう一度押せず、また失敗すると押せる表示に戻る
- id: common.notice.retry-label
  kind: behavior
  status: active
  statement: 「再試行」で取り直している間は、ボタンに「再取得中...」と表示される
  conditions:
    - id: page
      expectation: 画面を開けなかった知らせの「再試行」で取り直している間は、ボタンに「再取得中...」と表示される
    - id: home-section
      expectation: ホームの区画や利用者情報を取得できなかった知らせの「再試行」で取り直している間は、ボタンに「再取得中...」と表示される
    - id: feedback-detail
      expectation: フィードバックの詳細で、投票の状態・統合された投稿・コメントを取得できなかった知らせの「再試行」で取り直している間は、ボタンに「再取得中...」と表示される
    - id: notification-bell
      expectation: ヘッダーの通知のパネルで、通知を確認できなかった知らせの「再試行」で取り直している間は、ボタンに「再取得中...」と表示される
```

## 6. 業務ルールと不変条件

なし。

## 7. 入力の検証とエラー時の振る舞い

なし。

## 8. 非機能要件

```criteria
- id: common.notice.single-live-region
  kind: constraint
  status: active
  statement: 画面の上部のメッセージを支援技術に伝える領域は、メッセージが出る前から画面に1つだけあり、メッセージが増えても増えない
- id: common.notice.japanese-names
  kind: constraint
  status: active
  statement: 画面の上部のメッセージの種類の印と閉じるボタンの読み上げの名前は、日本語である
```

## 9. 決定事項

```decisions
- id: common.decision.notice-retry-replaces
  status: accepted
  decision: 前の失敗の知らせは、同じ操作を同じ対象にやり直したときに消す。別の操作の失敗は残す
  reason: 成功したあとも古い失敗が残ると、いまも失敗しているように見えるため。別の操作の失敗まで消すと、気づかないまま見落とすため
- id: common.decision.notice-polite
  status: accepted
  decision: 画面の上部のメッセージは、読み上げの途中に割り込まずに伝える
  reason: 成功やお知らせも同じ場所に出るので、作業中の読み上げを毎回止めないため
```

## 10. 未決定事項

なし。
