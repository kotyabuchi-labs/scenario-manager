# 認証（利用者を確認できないとき） 要件定義書

- 状態: 確定
- 画面モック: なし
- 関連する計画: issue-221-current-user-reasons（ee5653eb）

## 1. 目的

通信や DB の一時的な障害で利用者を確認できないときに「ログインが必要です」や初回の登録を案内すると、利用者は原因を取り違え、要らない操作をしてしまう。利用者を確認できない理由を分け、理由に合う案内を出す。GitHub Issue #221。

## 2. 利用者と権限

| 状態 | 意味 | 案内 |
|------|------|------|
| 未ログイン | ログインしていない、またはログインが切れている | ログイン |
| 未登録 | ログインしたが、初回の登録を終えていない | 初回の登録 |
| 確認できない | 認証または利用者情報の取得に失敗した | 時間をおいて再試行 |

```criteria
- id: auth.viewer.unregistered-denied
  kind: authorization
  status: active
  statement: 初回の登録を終えていない人の呼び出しで、登録済みの利用者を必要とする操作を実行すると「はじめにプロフィールの登録をお願いします。終わったら、もう一度お試しください」のエラーを返し、データは変わらない
```

未ログインの呼び出しの拒否は、機能ごとの要件定義書の ## 2 が持つ。

## 3. 範囲

### 対象

- 利用者を確認できない理由の分け方と、理由ごとの文言
- ログインを必要とするデータの取得の応答
- 障害のときの初回の登録のダイアログの扱い
- シナリオとセッションの作成ページ・シナリオの詳細で、利用者を確認できないときの表示（セッションのゲームシステムの一覧などの失敗は [requirements-sessions-new.md](requirements-sessions-new.md) の `sessions.new.error.required-data`）

### 範囲外

- 上のほかの、画面ごとの失敗の表示: 機能ごとの要件定義書の ## 7
- ログインと初回の登録の流れ: [requirements-auth.md](requirements-auth.md)、[requirements-profile.md](requirements-profile.md) の 5.4
- ログインした直後に登録済みかどうかを調べる処理の失敗と、共通のヘッダー・ホームの表示: [requirements-auth.md](requirements-auth.md) の `auth.signup.lookup-failure`・`auth.error.*`

## 4. 利用者の流れ

1. 利用者が画面を開くか、保存の操作をする。
2. 利用者を確認できなければ、理由に合う案内が出る。
3. 案内に従ってログイン・登録・再試行をすると、元の操作を続けられる。

## 5. 機能要件

失敗したときの振る舞いは ## 7 が正本。

## 6. 業務ルールと不変条件

なし。

## 7. 入力の検証とエラー時の振る舞い

操作が失敗したときの理由の文言。画面には、機能ごとの「〇〇できませんでした」に続けて出すか、エラーとしてそのまま出す。

| 状態 | 文言 |
|------|------|
| 未ログイン | ログインが必要です |
| 未登録 | はじめにプロフィールの登録をお願いします。終わったら、もう一度お試しください |
| 確認できない | 利用者を確認できませんでした。時間をおいて再度お試しください |

```criteria
- id: auth.viewer.signup-closed-on-failure
  kind: behavior
  status: active
  statement: 登録済みの利用者がログインした状態で画面を開いたとき、利用者情報の取得に失敗しても、初回の登録のダイアログは開かない
- id: auth.viewer.create-page-unavailable
  kind: behavior
  status: active
  statement: 認証または利用者情報の取得に失敗した利用者がシナリオかセッションの作成ページを開くと、ログインの案内も入力欄も出ず、利用者を確認できなかった旨と再試行が表示される
- id: auth.viewer.import-page-unavailable
  kind: behavior
  status: retired
  statement: 認証または利用者情報の取得に失敗した利用者がシナリオを配布ページから読み込むページを開くと、ログインの案内も URL の欄も出ず、利用者を確認できなかった旨と再試行が表示される
- id: auth.viewer.scenario-detail-unavailable
  kind: behavior
  status: active
  statement: 認証または利用者情報の取得に失敗した利用者がシナリオの詳細を開くと、お気に入りとプレイ済みを未登録の状態で表示せず、シナリオの取得に失敗したことと再試行が表示される
```

## 8. 非機能要件

```criteria
- id: auth.viewer.api-unregistered
  kind: constraint
  status: active
  statement: 初回の登録を終えていない人の呼び出しで、ログインを必要とするデータを HTTP で取得すると、403 が返り、データは含まれない
- id: auth.viewer.api-unavailable
  kind: constraint
  status: active
  statement: ログインを必要とするデータの HTTP での取得で、認証または利用者情報の取得に失敗すると、503 が返り、認証や DB のエラーの文面は応答に含まれない
- id: auth.viewer.upload-unconfirmed
  kind: constraint
  status: active
  statement: 画像のアップロードで、初回の登録を終えていない人には403が、認証または利用者情報の取得に失敗すると503が返り、どちらも画像は保存されず、認証や DB のエラーの文面は応答に含まれない
```

## 9. 決定事項

```decisions
- id: auth.decision.viewer-three-reasons
  status: accepted
  decision: 利用者を確認できない理由を、未ログイン・未登録・確認できない（認証や DB の障害）の3つに分ける
  reason: 利用者が次に取る行動が、ログイン・登録・時間をおいて再試行の3つに分かれるため
  rejected:
    - 認証の障害と DB の障害も分ける: 利用者の取れる行動が同じで、文言を分けても役に立たない。どちらかはログに残す
- id: auth.decision.viewer-unregistered-dialog
  status: accepted
  decision: 初回の登録を終えていない人が画面を開いたときは、画面ごとの案内を足さず、初回の登録のダイアログを案内にする
  reason: 閉じられないダイアログがどの画面でも開くので、画面の側に案内を足しても見えないため
- id: auth.decision.viewer-public-page-error
  status: accepted
  decision: 未ログインでも見られるシナリオの詳細・セッションの詳細・募集の詳細・利用者のページも、見ている人を確認できなければエラーと再試行を出す。募集の一覧は表示を続ける
  reason: 本人の状態で表示が変わる画面を確認できないまま表示すると、参加済みの人に参加申請のボタンを出すなど、誤った操作を案内するため。募集の一覧は誰が見ても内容が同じなので、隠す理由が無い
  rejected:
    - 未ログインの人と同じ表示にする: 関係者に限定公開のセッションが見つからないと伝えることにもなる
- id: auth.decision.viewer-reason-after-failure
  status: accepted
  decision: お気に入り・プレイ済み・通知の既読・プロフィール・Discord DM通知の設定の保存に失敗し、理由が利用者の確認にあるときは、「〇〇できませんでした」に続けて理由を出す。お気に入り・プレイ済み・通知の既読・プロフィールでログインが切れていたときは、理由の代わりにログインの案内を開く（[requirements-common-login-expired.md](requirements-common-login-expired.md)）
  reason: ログインが切れているときに原因が分からず、同じ操作を繰り返すことになるため。スケジュールの保存と日程の確定で利用者を確認できなかったときの表示と同じ形にそろえる
```

## 10. 未決定事項

なし。
