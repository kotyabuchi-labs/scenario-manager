# プッシュ通知 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92（ボード「アプリ設定」「プロフィール設定とアプリ設定（スマホ）」「プッシュ通知の状態と届く通知」の PC・スマホ）
- 関連する計画: push-notifications（8950e10e）

## 1. 目的

アプリの通知は、サイトを開いてヘッダーのベルを見るまで気づけない。PC で別の作業をしている利用者や、スマホを持って外にいる利用者にも、サイトを開いていないときを含めて、参加申請・日程の確定・セッションの開始などを OS の通知で知らせる。

## 2. 利用者と権限

表は概要で、約束の正本は下の criteria。

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 未ログイン | なし | プッシュ通知をオンにする |
| ログイン済み（本人） | 使っているブラウザで受け取るかを切り替える、受け取る種類を選ぶ | 他人の届け先や種類の設定を見る・変える |

```criteria
- id: settings.push.own-only
  kind: authorization
  status: active
  statement: 未ログインの人や他人が、画面を通さずに利用者の届け先や種類の設定を読む・足す・消す操作を呼び出しても、読めず、変わらない
```

## 3. 範囲

### 対象

- アプリ設定の「プッシュ通知」の欄（ブラウザごとの切り替えと、種類ごとの切り替え）
- OS の通知の中身と、押したときの動き
- ヘッダーの通知と同じ出来事と、Discord DM通知と同じ4種類のリマインダーを、OS の通知として届けること

### 範囲外

- iPhone の、ホーム画面に追加していないブラウザでの受け取り（iOS の制限で受け取れない）
- ヘッダーの通知を作る出来事と受け取る人（[requirements-notifications.md](requirements-notifications.md)）
- リマインダーを送る条件と時刻（[requirements-sessions-schedule.md](requirements-sessions-schedule.md)）
- Discord DM通知の設定（[requirements-settings.md](requirements-settings.md) の 5.3）

## 4. 利用者の流れ

1. アプリ設定の「プッシュ通知」をオンにすると、ブラウザが通知の許可を求める。
   - iPhone では、先にサイトをホーム画面に追加し、そこから開いてログインし、オンにする（ホーム画面のアプリは Safari とログインを共有しない）。
2. 許可すると、そのブラウザで受け取れるようになり、種類ごとのスイッチが並ぶ。要らない種類をオフにする。
   - ブロックすると、オフのままになり、ブラウザや端末の設定で許可し直す方法が出る。
3. 出来事が起きると、OS の通知が出る。押すと、その対象の画面が開く。

## 5. 機能要件

### 5.1 切り替え

種類のまとまりと、含まれる出来事は次のとおり。

| 立場 | 種類 | 含まれる出来事 |
|---|---|---|
| 参加するセッション | 参加・招待 | 申請の承認、参加者への追加、募集への招待、申請の見送り、参加者から外された |
| 参加するセッション | スケジュール・キャラシの依頼 | スケジュールの提出の依頼（承認と同時・再調整）、キャラシの登録の依頼 |
| 参加するセッション | 日程の確定・中止 | 日程の確定、セッションの中止 |
| 参加するセッション | シナリオ・GMの変更 | シナリオの決定・変更、GM の交代 |
| 参加するセッション | プレイ動画の登録 | プレイ動画の登録 |
| 参加するセッション | セッションの開始（前日）・（1時間前）、スケジュールの未提出（毎日 20:00） | Discord DM通知と同じリマインダー |
| 主催するセッション | 参加申請・辞退 | 参加申請が届いた、参加者の辞退 |
| 主催するセッション | 日程の確定待ち（毎日 20:00） | Discord DM通知と同じリマインダー |
| フィードバック | 運営の対応・コメント | 状態の変更、運営のコメント、ほかの投稿への統合 |

```criteria
- id: settings.push.ask-permission
  kind: behavior
  status: active
  statement: 通知を許可していないブラウザで「プッシュ通知」をオンにすると、ブラウザの通知の許可が求められ、許可するとスイッチがオンになって種類のスイッチが並ぶ
- id: settings.push.permission-pending
  kind: behavior
  status: active
  statement: ブラウザの許可を待っている間、「プッシュ通知」はオフのまま「許可待ち」と表示され、答えずに許可の小窓を閉じると、押せるオフに戻る
- id: settings.push.per-browser
  kind: behavior
  status: active
  statement: 「プッシュ通知」のスイッチは、いま使っているブラウザで受け取るかを示し、切り替えても、ほかのブラウザの受け取りは変わらない
- id: settings.push.persists
  kind: behavior
  status: active
  statement: オンにしたブラウザでアプリ設定を開き直すと、「プッシュ通知」はオンのまま表示される
- id: settings.push.blocked
  kind: behavior
  status: active
  statement: 通知がブラウザでブロックされているとき、「プッシュ通知」に「ブロック中」の札と、使っているブラウザか端末に合った許可し直す場所が表示され、スイッチは押せない
- id: settings.push.unblocked
  kind: behavior
  status: active
  statement: アプリ設定を開いたままブラウザの側で通知を許可し直すと、ページを読み直さなくても「ブロック中」の札が消え、スイッチを押せるようになる
- id: settings.push.unsupported
  kind: behavior
  status: active
  statement: 通知を受け取る仕組みの無いブラウザでは、「プッシュ通知」に、PC では「このブラウザは非対応」、スマホでは「非対応」と表示され、スイッチは押せない
- id: settings.push.iphone-add-first
  kind: behavior
  status: active
  statement: iPhone・iPad でホーム画面に追加せずに開いているとき、「プッシュ通知」に「未追加」の札と、ホーム画面に追加して開く手順が表示され、スイッチは押せない。ホーム画面から開くと押せる
- id: settings.push.device-label
  kind: behavior
  status: active
  statement: 「プッシュ通知」のスイッチのそばに、切り替えの対象として PC では「このブラウザ」、スマホ・タブレットでは「この端末」と表示される
- id: settings.push.kind-save
  kind: behavior
  status: active
  statement: 種類のスイッチを切り替えると、ほかのボタンを押さなくてもその種類の設定だけが保存され、「保存しました」と表示される
- id: settings.push.kind-persists
  kind: behavior
  status: active
  statement: 種類の設定は、アプリ設定を開き直しても、「プッシュ通知」をオフにしてからオンに戻しても、同じ利用者の別のブラウザで開いても、最後に保存した状態で表示される。一度も切り替えていない種類はオンになっている
```

### 5.2 届く通知

ヘッダーの通知と同じ出来事は、文と移る先を通知の画面の行にそろえる（[requirements-notifications.md](requirements-notifications.md) の 5.3）。リマインダーは通知の画面に行が無いので、次の形にする。

| 種類 | 題 | 本文 | 押すと移る先 |
|---|---|---|---|
| セッションの開始（前日） | セッションの開始 | 「セッション名」の開始が近づいています／日程の日時 | セッション詳細 |
| セッションの開始（1時間前） | セッションの開始 | まもなく「セッション名」が始まります／日程の日時 | セッション詳細 |
| スケジュールの未提出 | スケジュール | 「セッション名」のスケジュールがまだ提出されていません | スケジュールの提出の画面 |
| 日程の確定待ち | 日程 | 「セッション名」の全員のスケジュールが揃いました | 日程の確定の画面 |

```criteria
- id: settings.push.deliver-event
  kind: behavior
  status: active
  statement: プッシュ通知をオンにした利用者あての通知が作られると、サイトを開いていなくても、オンにしたすべての PC のブラウザ（動いているもの）とスマホに、2分以内に OS の通知が出る
- id: settings.push.deliver-reminder
  kind: behavior
  status: active
  statement: プッシュ通知をオンにした利用者には、Discord DM通知がオフでも、リマインダーの時刻に OS の通知が出る
- id: settings.push.content
  kind: behavior
  status: active
  statement: ヘッダーの通知と同じ出来事の OS の通知には、題に種類の言葉、本文に通知の画面の行と同じ文が表示される。通知の画面で2行目のある種類は、本文の2行目に同じ補足が表示される
- id: settings.push.open
  kind: behavior
  status: active
  statement: ヘッダーの通知と同じ出来事の OS の通知を押すと、通知の画面の行を押したときと同じ先が開き、その通知は既読になる
- id: settings.push.reminder-content
  kind: behavior
  status: active
  statement: リマインダーの OS の通知には、種類ごとに決めた題と本文（セッションの開始では日程の日時も）が表示される
- id: settings.push.reminder-open
  kind: behavior
  status: active
  statement: リマインダーの OS の通知を押すと、セッションの開始はセッション詳細、スケジュールの未提出はスケジュールの提出の画面、日程の確定待ちは日程の確定の画面が開く
- id: settings.push.icon
  kind: behavior
  status: active
  statement: OS の通知には、サイトのファビコンと同じ絵のアイコンが表示される。ホーム画面に追加したアプリのアイコンも同じ絵になる
- id: settings.push.while-viewing
  kind: behavior
  status: active
  statement: サイトの画面を見ている間に、ヘッダーの通知と同じ出来事の通知が届くと、ヘッダーの通知のバッジに増えた未読の件数が表示され、Safari と iPhone・iPad を除いて OS の通知は出ない
- id: settings.push.reminder-while-viewing
  kind: behavior
  status: active
  statement: サイトの画面を見ている間でも、リマインダーの時刻に OS の通知が出る
- id: settings.push.logout-stops
  kind: behavior
  status: active
  statement: ログアウトすると、そのブラウザには、ログアウトした利用者あての OS の通知が出なくなる
```

## 6. 業務ルールと不変条件

```criteria
- id: settings.push.kind-delivery
  kind: invariant
  status: active
  statement: オフにした種類の出来事では、本人に OS の通知が出ず、オンの種類では出る。ヘッダーの通知と Discord DM通知は変わらない
- id: settings.push.once
  kind: invariant
  status: active
  statement: 1つの出来事の OS の通知は、1つのブラウザに2回以上送られない
- id: settings.push.one-owner
  kind: invariant
  status: active
  statement: 1つのブラウザの届け先は、最後にプッシュ通知をオンにした利用者1人だけのものになる
- id: settings.push.gone-removed
  kind: invariant
  status: active
  statement: ブラウザの側で無効になった届け先は、次に送ろうとしたときに消え、それ以降は送られない
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

```criteria
- id: settings.push.save-failure
  kind: behavior
  status: active
  statement: プッシュ通知のオン・オフの保存に失敗すると、スイッチが前の状態に戻り、「プッシュ通知をオンにできませんでした」か「プッシュ通知をオフにできませんでした」と表示され、もう一度切り替えられる
- id: settings.push.kind-save-failure
  kind: behavior
  status: active
  statement: 種類の設定の保存に失敗すると、そのスイッチだけが最後に保存した設定に戻り、その行に保存の失敗が表示され、もう一度切り替えられる
```

## 8. 非機能要件

```criteria
- id: settings.push.a11y-switches
  kind: constraint
  status: active
  statement: 「プッシュ通知」と種類のスイッチは、それぞれの名前（届く時があれば時も）のアクセシブル名を持ち、オン・オフの状態が支援技術に伝わる
- id: settings.push.while-viewing-announced
  kind: constraint
  status: active
  statement: サイトの画面を見ている間にヘッダーの通知と同じ出来事のプッシュ通知が届くと、新しい通知が届いたことが支援技術に伝わる
```

## 9. 決定事項

```decisions
- id: settings.decision.push-background
  status: accepted
  decision: サイトを開いていないときにも届ける
  reason: サイトを開かないと気づけないことが今の弱点で、開いている間だけでは申請や日程の確定に気づくのが遅れるまま（ユーザー決定 2027-01-01）
  rejected:
    - サイトを開いている間だけ出す: 作りは小さいが、閉じている間の通知が出ない
- id: settings.decision.push-per-browser
  status: accepted
  decision: 受け取るかはブラウザごと、受け取る種類はアカウントごとに持つ
  reason: 通知の許可はブラウザごとに決まる。種類まで分けると、ブラウザを足すたびに選び直すことになる
- id: settings.decision.push-mobile
  status: accepted
  decision: PC に加えて、Android と、ホーム画面に追加した iPhone・iPad も対象にし、欄の名前は「プッシュ通知」にする
  reason: 外出先でも OS の通知で気づけるようにする（ユーザー決定 2027-01-01）。「デスクトップ通知」はスマホの画面で意味が合わない
  rejected:
    - PC だけにする: スマホで気づく手段が Discord DM だけになり、DM に無い参加申請や日程の確定に気づけない
- id: settings.decision.push-icon
  status: accepted
  decision: 通知のアイコンはファビコンと同じ絵にし、ホーム画面用のアイコンも同じ絵にそろえる
  reason: ユーザーの指示（2027-01-01）。iPhone の通知にはホーム画面のアプリのアイコンが使われるため、そこをそろえないと同じにならない
- id: settings.decision.push-not-while-viewing
  status: accepted
  decision: サイトを見ている間は OS の通知を出さず、ヘッダーの件数を増やす。Safari と iPhone・iPad では、見ている間も出す。リマインダーは、どのブラウザでも見ている間も出す
  reason: 見ている画面の中で気づけるので、二重に知らせない。Safari と iOS は、届いたのに通知を出さないことが続くと受け取りの登録を取り消すため、出さざるをえない。リマインダーはヘッダーの通知に行が無く、件数が増えないので、出さないと気づけない
```

## 10. 未決定事項

なし
