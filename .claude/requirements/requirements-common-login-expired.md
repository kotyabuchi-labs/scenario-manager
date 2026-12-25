# ログインが切れていたときの入力 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92#artboard-FailureNotices
- 関連する計画: なし

## 1. 目的

画面を開いている間にログインが切れても、利用者が送信した入力を失わず、ログインし直して続けられるようにする。ボタンだけの操作でも、次にすることが分かるようにする。失敗の知らせ方は [requirements-common-notice.md](requirements-common-notice.md)、ログインの流れは [requirements-auth.md](requirements-auth.md) に置く。

## 2. 利用者と権限

残した入力は、送信した本人にだけ戻す（5章の criteria）。

## 3. 範囲

### 対象

入力を残すフォームは次のとおり。

| フォーム | 案内に添える文 | 戻すもの |
|---------|--------------|---------|
| セッションの作成 | セッションを作成できませんでした | すべての入力、選んだシナリオ、招待した人 |
| シナリオの登録 | シナリオを登録できませんでした | 画像を除くすべての入力 |
| シナリオの編集 | シナリオを更新できませんでした | 新しく選んだ画像を除くすべての入力 |
| 募集の詳細とセッションの詳細の参加申請 | 参加を申請できませんでした | 選んだ枠と一言メッセージ |
| 参加の辞退 | 辞退できませんでした | 理由 |
| セッションの基本情報の編集 | 基本情報を保存できませんでした | すべての入力と選んだシナリオ |
| セッションのGMメモの編集 | GMメモを保存できませんでした | GMメモ |
| セッションのリンクの追加と編集 | リンクを保存できませんでした | すべての入力 |
| キャラシの URL の編集 | キャラシを保存できませんでした | URL |
| セッションの取り消し | セッションを取り消せませんでした | 理由 |
| セッションの完了 | セッションを完了にできませんでした | すべての入力 |
| 参加申請の一括拒否 | 承認待ちの申請を拒否できませんでした | 理由 |
| スケジュールの提出 | スケジュールを保存できませんでした | 「あなたのスケジュール」の時間帯 |
| 日程の確定 | 日程を確定できませんでした | 「選択中の日程」の時間帯 |
| プロフィールの編集 | プロフィールを更新できませんでした | すべての入力 |
| フィードバックの投稿と編集 | フィードバックを送れませんでした・フィードバックを更新できませんでした | 画像と選んだ要素を除くすべての入力 |
| フィードバックのコメント | コメントを送れませんでした | コメント |
| フィードバックの管理者設定 | 管理者設定を保存できませんでした | すべての入力 |

入力の無いボタンの操作は次のとおり。残すものは無いので、ログインの案内だけを開く。

| 操作 | 案内に添える文 |
|------|--------------|
| シナリオのお気に入り | お気に入りを保存できませんでした |
| シナリオのプレイ済み | プレイ済みを保存できませんでした |
| フィードバックへの投票 | 投票できませんでした |
| 通知を既読にする（通知の画面とベルのパネル） | 通知を既読にできませんでした |
| キャラシの登録を促す | キャラシの登録を促せませんでした |

### 範囲外

- 送信する前の入力の保存（下書き）
- ログインが切れる以外の失敗。入力は画面に残るので、ブラウザーには残さない
- 初回の登録。登録を終えるまで利用者を見分ける情報が無く、本人にだけ戻すことを保証できない
- 確認のダイアログや一覧の中で失敗を知らせる、入力の無い操作（フェーズの変更、リンクの削除、申請の取り消し・承認・1件ずつの拒否、フィードバックの削除、Discord DM通知の設定）。その場に「ログインが必要です」と表示する

## 4. 利用者の流れ

1. ログインが切れた画面でフォームを送信すると、ログインの案内が開く。
2. 案内からログインすると、入力していたフォームに戻る。
3. フォームには、送信したときの入力が戻っている。もう一度送信する。

## 5. 機能要件

```criteria
- id: common.login-expired.prompt
  kind: behavior
  status: active
  statement: 3章の表のフォームを送信したときにログインが切れていると、画面の上部の失敗の知らせの代わりに、できなかったことと入力が残っていることを添えたログインの案内が開き、案内を閉じても入力は画面に残っている
- id: common.login-expired.action-prompt
  kind: behavior
  status: active
  statement: 3章の表のボタンの操作をしたときにログインが切れていると、画面の上部の失敗の知らせの代わりに、できなかったことを添えたログインの案内が開き、ボタンや一覧は押す前の表示に戻る
- id: common.login-expired.restore
  kind: behavior
  status: active
  statement: 3章の表のフォームをログインが切れていて送信できなかった利用者が、ログインし直して同じフォームを開くと、送信したときの入力が戻り、戻したことが表示される
- id: common.login-expired.return-to-form
  kind: behavior
  status: active
  statement: ログインの手続きが、始めたのとは別のタブで終わったとき、残した入力があれば、ホームではなくその入力のフォームに戻る
- id: common.login-expired.image-note
  kind: behavior
  status: active
  statement: 残した入力で画像やフィードバックの対象の要素を選んでいた場合、入力が戻ったときに、もう一度選ぶよう案内される
- id: common.login-expired.changed-note
  kind: behavior
  status: active
  statement: 入力を残してから戻すまでの間に、セッションの基本情報・確定日程・提出したスケジュールがほかの操作で変わっていた場合、入力が戻ったときに、変わっていることと、確かめてから保存することが案内される
- id: common.login-expired.leave
  kind: behavior
  status: active
  statement: スケジュールの提出と日程の確定の画面で入力が残ったあと、時間帯を変えずに画面から離れるときは、保存していない変更の確認が出ない
- id: common.login-expired.focus
  kind: behavior
  status: active
  statement: 3章の表のフォームで開いたログインの案内を閉じると、フォーカスは、そのフォームをもう一度送信するボタンか、フォームを開くボタンに移る
- id: common.login-expired.owner-only
  kind: behavior
  status: active
  statement: 残した入力がある状態で、送信したのとは別の利用者がログインしてフォームを開くと、入力は戻らず、残した入力はブラウザーから消える
- id: common.login-expired.expires
  kind: behavior
  status: active
  statement: 残した入力は、送信から24時間が過ぎると戻らない
- id: common.login-expired.discard
  kind: behavior
  status: active
  statement: 送信し直して成功するかログアウトすると、残した入力はブラウザーから消え、次にフォームを開いても戻らない
```

## 6. 業務ルールと不変条件

なし。

## 7. 入力の検証とエラー時の振る舞い

なし。

## 8. 非機能要件

なし。

## 9. 決定事項

```decisions
- id: common.decision.login-expired-browser-storage
  status: accepted
  decision: 残す入力はブラウザーの保存領域（localStorage）に置き、サーバーには送らない
  reason: ログインが切れているので本人の情報として保存できず、Cookie は容量が小さく毎回の通信に付くため。スマホではログインが別のタブで終わることがあり、タブごとの保存では戻せない（2026-12-25 のユーザーの判断）
- id: common.decision.login-expired-save-on-failure
  status: accepted
  decision: 入力は、ログインが切れていて送信できなかったときにだけ残す
  reason: 入力のたびに残すと、共用の端末に残る量と期間が増えるため
- id: common.decision.login-expired-restore-once
  status: accepted
  decision: 残した入力は、ログインし直したあとの画面でフォームに戻した時点でブラウザーから消す。戻したあとの入力は、ふつうの入力と同じ扱いにする。ログインし直さないまま同じフォームに戻ってきたときは、まだ戻さず、ブラウザーに残しておく
  reason: 残したままにすると、送信をやめたあとも、フォームを開くたびに古い入力が現れるため。ログインし直す前に消すと、そのあとログインしても戻せない
- id: common.decision.login-expired-keep-screen
  status: accepted
  decision: 開いている画面での操作でログインが切れたと分かったときは、その応答でブラウザーの Cookie を消さず、次に画面を開いたときに消す
  reason: 操作の応答で Cookie を変えると Next.js が画面を描き直し、入力中のフォームがログインの案内に替わって消えるため
- id: common.decision.login-expired-prompt-over-notice
  status: accepted
  decision: ログインが切れていたときは、画面の上部に「ログインが必要です」と知らせるのではなく、ログインの案内を開く
  reason: 上部の知らせではログインする場所が分からず、画面はログイン中の見た目のままなので、同じ操作を繰り返すことになるため
- id: common.decision.login-expired-changed-note
  status: accepted
  decision: 戻す前に基本情報・確定日程・提出したスケジュールが変わっていても、入力は戻し、変わっていることを知らせる
  reason: 戻さないと書いた内容を失い、何も知らせずに戻すと、ほかの人や別の端末での新しい変更を気づかずに上書きするため
- id: common.decision.login-expired-deleted-link
  status: accepted
  decision: 編集していたリンクが戻す前に削除されていたら、入力はリンクの追加として戻す
  reason: 書いた内容を残し、削除されたリンクへの保存で必ず失敗することを避けるため
- id: common.decision.login-expired-image
  status: accepted
  decision: 選んだ画像は残さず、選び直してもらう
  reason: 画像は大きく、保存領域の上限を超えてほかの入力まで残せなくなるため
```

## 10. 未決定事項

なし。
