# アプリ設定の退会 要件定義書

- 状態: 検討中
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92（ボード「アプリ設定」「退会のダイアログ」「退会（スマホ・途中の状態・退会したあと）」）
- 関連する計画: なし

## 1. 目的

利用者が、問い合わせをしなくても、自分でアカウントを消せるようにする。ほかの人と遊んでいるセッションや、ほかの人の役に立つレビューは、退会した人がいても壊れないようにする。

## 2. 利用者と権限

「主催者」はセッションの作成者と GM を指す（[requirements-sessions-participation.md](requirements-sessions-participation.md) の ## 2）。表は概要で、約束の正本は下の criteria。

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 未ログイン | なし | 退会の操作 |
| ログイン済み（本人） | 自分のアカウントを消す | 他人のアカウントを消す |
| 終わっていないセッションを1人で主催し、ほかに参加者か申請中の人がいる | セッションを引き継ぐか終えてから退会する | そのまま退会する |

```criteria
- id: settings.withdrawal.access.self-only
  kind: authorization
  status: active
  statement: 退会の操作で消えるのは操作した本人のアカウントだけで、未ログインの呼び出しと、他人のアカウントを指定した呼び出しは拒否され、どのアカウントも変わらない
```

## 3. 範囲

### 対象

- アプリ設定からの退会と、その確認
- 退会した人が関わっていたセッション・レビュー・フィードバックなどの扱い
- 退会した人の、ほかの利用者からの見え方

### 範囲外

- 運営がほかの人のアカウントを止める・消す操作
- ログイン方法の連携の解除（[requirements-auth-providers.md](requirements-auth-providers.md)）
- 退会の取り消し（`settings.decision.withdrawal-no-grace-period`）

## 4. 利用者の流れ

1. アプリ設定の「アカウント」で「退会する」を押す。
2. ほかに主催者がいないセッションに参加者か申請中の人が残っていれば、そのセッションの一覧が出る。セッションを開き、ほかの人を GM にするか、取り消すか完了にしてから、もう一度「退会する」を押す。
3. 消えるもの、名前を外して残るもの、外れるセッションを確かめ、「退会する」と入力して退会する。
4. トップへ移り、「退会しました」と表示される。

## 5. 機能要件

### 5.1 入口と確認

```criteria
- id: settings.withdrawal.entry
  kind: behavior
  status: active
  statement: アプリ設定のアカウントの欄に「退会する」が表示され、押すと退会の確認のダイアログが開く
- id: settings.withdrawal.confirm.contents
  kind: behavior
  status: active
  statement: 退会の確認には、取り消せないこと、消えるもの、名前を外して残るものが表示される
- id: settings.withdrawal.confirm.sessions
  kind: behavior
  status: active
  statement: 終わっていないセッションに参加・申請・主催している利用者の退会の確認には、「退会後のセッション」としてそのセッションが開催日の早い順（未定は最後）に並び、それぞれに、本人が外れるだけなら「外れる」、中止になるなら「中止」と表示される
- id: settings.withdrawal.confirm.typed
  kind: behavior
  status: active
  statement: 退会の確認の「退会する」は、入力欄に「退会する」と入力するまで押せない
- id: settings.withdrawal.blocked.list
  kind: behavior
  status: active
  statement: 本人のほかに主催者がおらず、ほかに確定した参加者か申請中の人がいる、終わっていないセッションがある利用者が「退会する」を押すと、確認の代わりに、まだ退会できないことと、そのセッションの一覧が、状態と、ほかの参加者・申請中の人数とともに表示される
- id: settings.withdrawal.blocked.open-session
  kind: behavior
  status: active
  statement: まだ退会できないときの一覧のセッションを押すと、そのセッションの詳細へ移る
```

### 5.2 退会したあと

```criteria
- id: settings.withdrawal.done
  kind: behavior
  status: active
  statement: 退会に成功すると、ログアウトした状態でトップ（/）へ移り、画面上部のメッセージで「退会しました」と表示される
- id: settings.withdrawal.done.other-browsers
  kind: behavior
  status: active
  statement: 退会したあとに、ログインしたままだったほかのブラウザーで画面を開くと、未ログインの表示になり、初回の登録のダイアログは開かない
- id: settings.withdrawal.done.user-page
  kind: behavior
  status: active
  statement: 退会した人の利用者のページの URL を開くと、存在しない利用者と同じ「見つからない」画面が表示される
- id: settings.withdrawal.done.name
  kind: behavior
  status: active
  statement: 退会した人が残したものには、名前の代わりに「退会した利用者」と表示され、画像は出ず、利用者のページへのリンクにならない
  conditions:
    - id: review
      expectation: シナリオの詳細のレビューの投稿者が「退会した利用者」になる
    - id: feedback
      expectation: フィードバックの投稿とコメントの書いた人が「退会した利用者」になる
    - id: session
      expectation: 終わったセッションの詳細の参加者が「退会した利用者」になり、役割は残る
    - id: notification
      expectation: 退会した人が起こした出来事の通知の1行目の名前が「退会した利用者」になる
```

## 6. 業務ルールと不変条件

終わっていないセッションは、募集中・準備中・進行中のセッションを指す。

```criteria
- id: settings.withdrawal.rule.sole-manager-blocked
  kind: invariant
  status: active
  statement: 本人のほかに主催者がおらず、ほかに確定した参加者か申請中の人がいる、終わっていないセッションが1件でもある利用者の退会は、画面を通さずに呼び出しても受け付けられず、何も変わらない
- id: settings.withdrawal.rule.co-managers-race
  kind: invariant
  status: active
  statement: 主催者が2人のセッションで、2人が同時に退会しようとしても、参加者が残っていれば退会できるのは1人だけになる
- id: settings.withdrawal.rule.leaves-sessions
  kind: invariant
  status: active
  statement: 退会すると、終わっていないセッションの本人の参加は辞退と同じ扱いになり、プレイヤーの席が1つ戻り、GM だったセッションは辞退したときと同じ規則で次の GM が決まるか空になり、提出したスケジュールは消え、残った主催者に辞退の通知が1件作られる
- id: settings.withdrawal.rule.pending-removed
  kind: invariant
  status: active
  statement: 退会すると、本人の申請中の参加申請は消え、誰にも通知は作られない
- id: settings.withdrawal.rule.empty-session-cancelled
  kind: invariant
  status: active
  statement: 退会すると、本人だけが主催し、ほかに確定した参加者も申請中の人もいない、終わっていないセッションは中止になる
- id: settings.withdrawal.rule.personal-data-removed
  kind: invariant
  status: active
  statement: 退会すると、表示名・ユーザーID・自己紹介・好きなシナリオ・プロフィール画像・Discord の番号・ログインの記録・フォロー・お気に入りとプレイ済み・フィードバックへの投票・通知・通知の設定と届け先・チャンネル構成のテンプレートが消え、どの経路でも読み出せない
- id: settings.withdrawal.rule.private-session-fields-removed
  kind: invariant
  status: active
  statement: 退会すると、本人が参加したセッションに残っていた申請の一言メッセージ・辞退の理由・キャラクターシートの URL が消え、主催者も読み出せない
- id: settings.withdrawal.rule.contents-kept
  kind: invariant
  status: active
  statement: 退会しても、本人が書いたレビュー・フィードバック・コメント、登録したシナリオとプレイ動画、終わったセッションの記録は残り、シナリオの評価と、終わったセッションの参加者の人数は変わらない
- id: settings.withdrawal.rule.atomic
  kind: invariant
  status: active
  statement: 退会の処理が途中で失敗すると、アカウント・セッションの参加・残すものの名前のどれも退会の前のまま変わらない
- id: settings.withdrawal.rule.discord-stops
  kind: invariant
  status: active
  statement: 退会した人には Discord の DM とプッシュ通知が届かず、参加していたセッションの Discord のチャンネルを見る権限が外れる
- id: settings.withdrawal.rule.rejoin-as-new
  kind: invariant
  status: active
  statement: 退会した人が同じ Discord か Google でもう一度ログインすると、初めての人として登録でき、前のレビューや参加したセッションは新しいアカウントに結び付かない
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

```criteria
- id: settings.withdrawal.error.failed
  kind: behavior
  status: active
  statement: 退会に失敗すると、確認は入力を保ったまま開いていて、「退会できませんでした」と表示され、もう一度「退会する」を押せる
- id: settings.withdrawal.error.became-blocked
  kind: behavior
  status: active
  statement: 退会の確認を開いているあいだに、引き継ぎか終了の要るセッションができていたとき、「退会する」を押すと退会せず、まだ退会できないことと、そのセッションの一覧に表示が変わる
- id: settings.withdrawal.error.load
  kind: behavior
  status: active
  statement: 「退会する」を押したときにセッションの確認に失敗すると、ダイアログに「セッションを読み込めませんでした」と「再試行」が表示され、退会の操作は表示されない
- id: settings.withdrawal.error.answer-lost
  kind: behavior
  status: active
  statement: 退会で、通信が途切れてサーバーの応答を受け取れないと、送信中の表示のまま裏で確かめ、退会が済んでいればトップへ移って「退会しました」と表示する
- id: settings.withdrawal.error.no-answer
  kind: behavior
  status: active
  statement: 退会を確かめ直しても応答を受け取れないと、確認は開いたまま、「サーバーに接続できず、退会できたか確認できませんでした」と表示される
- id: settings.withdrawal.error.double-submit
  kind: behavior
  status: active
  statement: 退会の応答を待つあいだは、確認を閉じることも、「退会する」をもう一度押すこともできない
```

## 8. 非機能要件

```criteria
- id: settings.withdrawal.a11y.initial-focus
  kind: constraint
  status: active
  statement: 退会の確認を開くと確認の入力欄に、まだ退会できない表示を開くと閉じるボタンにフォーカスが移り、閉じるとアプリ設定の「退会する」に戻る
- id: settings.withdrawal.a11y.scroll
  kind: constraint
  status: active
  statement: 退会の確認は、セッションが多くても見出し・確認の入力欄・下のボタンが見えたまま、消えるものとセッションの一覧だけがスクロールする
```

## 9. 決定事項

```decisions
- id: settings.decision.withdrawal-sole-manager
  status: accepted
  decision: 退会を止めるのは、本人が抜けると主催者がいなくなり、ほかの人が取り残されるセッションがあるときだけにする。ほかに主催者がいるセッションからは、作成者でも GM でも自動で外れる
  reason: 作成者と GM は同じ権限を持つので、どちらかが残れば続けられる。GM は今も自分で辞退でき、作成者は自分で主催をやめる手段が無い。役割だけで止めると、ほかの GM が進めている卓まで中止しないと退会できなくなる
  rejected:
    - 作成者か GM の間は必ず止める: 続けられるセッションまで中止させることになり、作成者は GM に外してもらうまで退会できない
    - 主催するセッションを自動で中止する: 参加者が準備してきたセッションが、予告なしに無くなる
- id: settings.decision.withdrawal-keep-contents
  status: accepted
  decision: レビュー・フィードバック・シナリオ・プレイ動画・終わったセッションの記録は、名前を「退会した利用者」にして残す
  reason: ほかの利用者が見たり使ったりするもので、プライバシーポリシーにもそう書いている（レビューとフィードバックは 2026-12 のユーザーの決定）
- id: settings.decision.withdrawal-one-name
  status: accepted
  decision: 退会した人の呼び方は、全画面と通知で「退会した利用者」にそろえる
  reason: 今は「退会した利用者」「退会したユーザー」「退会済みユーザー」の3つが混ざっている。同じ意味は同じ言葉で表す
- id: settings.decision.withdrawal-no-grace-period
  status: accepted
  decision: 退会はすぐに実行し、取り消しのための猶予の期間は設けない。代わりに「退会する」の入力で確かめる
  reason: 消すことを求められた情報を持ち続けないため。ほかの取り消せない操作と同じ確かめ方にそろう
- id: settings.decision.withdrawal-no-reason
  status: accepted
  decision: 退会の理由は聞かない
  reason: 退会に要らない手順を足さない
```

## 10. 未決定事項

- **終わっていないセッションがある人の退会**: `settings.decision.withdrawal-sole-manager` の案（自分が抜けると主催者がいなくなるときだけ止める）で書いてある。ほかの選択肢は、作成者か GM の間は必ず止める、主催するセッションを自動で中止する。画面モックと一緒にユーザーが決め、決まったらこの項目を消す。
