# セッションのチャンネルの削除と作り直し 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 （SessionChannelDelete・SessionChannelDeleteCommand）
- 関連する計画: session-channel-delete（5daa513）

## 1. 目的

Discord に作ったセッション用のチャンネルを、主催者が終了を待たずに自分で消し、構成を選び直して作り直せるようにする。Discord で手で消してしまったあとも、作り直せなくならないようにする。

## 2. 利用者と権限

「主催者」の定義は [requirements-sessions-participation.md](requirements-sessions-participation.md) の ## 2。「Discordのチャンネル」の節を誰に見せるかと、構成の選択は [requirements-sessions-channel-template.md](requirements-sessions-channel-template.md)、チャンネルの作成と、終了・中止のあとの自動の削除は [requirements-discord-channels.md](requirements-discord-channels.md) が持つ。

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 主催者 | セッションのチャンネルを消す | — |
| 主催者でない参加者・部外者・未ログイン | — | チャンネルを消す |

```criteria
- id: sessions.channel-delete.access.manager-only
  kind: authorization
  status: active
  statement: 主催者でない利用者と未ログインの利用者が、DB を直接呼んだ場合も含めてセッションのチャンネルの削除を頼むと拒否され、チャンネルは削除の対象にならない
- id: sessions.channel-delete.access.command
  kind: authorization
  status: active
  statement: 主催者でない利用者が、候補に無いセッションを直接指定して「/channels-delete」を実行しても、主催者だけが削除できることが返り、確認は開かず、チャンネルは消えない
- id: sessions.channel-delete.access.command-submit
  kind: authorization
  status: active
  statement: 確認を開いたあとに主催者でなくなった利用者が「削除する」を押しても、チャンネルは消えない
```

## 3. 範囲

### 対象

- セッション詳細と、Discord の `/channels-delete` からの、作成済みのチャンネルの削除
- 削除したあとと、Discord で手で消したあとの作り直し

### 範囲外

- チャンネルを1つずつ選んで消すこと
- 消したチャンネルの書き込みの保存と復元
- アプリからチャンネルを作ること（[requirements-sessions-channel-create.md](requirements-sessions-channel-create.md)）

## 4. 利用者の流れ

1. 主催者が、セッション詳細の「Discordのチャンネル」で「チャンネルを削除」を押す
2. 確認に「削除する」と入力して実行する
3. Bot が Discord のチャンネルを消すあいだ「削除中」と出る
4. 消し終わると、構成を選ぶ欄に戻る。必要なら選び直し、Discord で `/channels` を実行する

Discord からは、`/channels-delete` でセッションを選び、返信に出る「キャンセル」と「削除する」のボタンのうち「削除する」を押す。押すまでは何も消えない。

Discord で手で全部消したときは、1〜3 をせずに `/channels` を実行できる。

## 5. 機能要件

```criteria
- id: sessions.channel-delete.request.confirm
  kind: behavior
  status: active
  statement: 主催者が「チャンネルを削除」を押すと、セッションの名前と消えるチャンネルの数を示す確認が開き、「削除する」と入力するまで実行のボタンは押せない
- id: sessions.channel-delete.request.shown-at-once
  kind: behavior
  status: active
  statement: 確認で削除を実行すると、確認が閉じ、作成済みの札が「削除中」に変わり、「チャンネルを削除」のボタンが消える
- id: sessions.channel-delete.request.persists
  kind: behavior
  status: active
  statement: 削除が終わる前にセッション詳細を再読み込みしても、「削除中」と表示される
- id: sessions.channel-delete.done.create-again
  kind: behavior
  status: active
  statement: セッション詳細を開いたまま削除が終わると、再読み込みしなくても、削除したことだけが表示され、前に選んでいた構成のまま、構成を選ぶ欄と「チャンネルを作成」に戻る
- id: sessions.channel-delete.done.reselect
  kind: behavior
  status: retired
  statement: セッション詳細を開いたまま削除が終わると、再読み込みしなくても、削除したことと作り直し方が表示され、前に選んでいた構成のまま、選ぶ欄に戻る
- id: sessions.channel-delete.done.closed
  kind: behavior
  status: active
  statement: 終了・中止したセッションの詳細を開いたまま削除が終わると、削除したことだけが表示され、構成を選ぶ欄は出ない
- id: sessions.channel-delete.recreate.after-manual
  kind: behavior
  status: active
  statement: Bot が作ったカテゴリとチャンネルを Discord で手ですべて消したあとに「/channels」を実行すると、新しいチャンネルが作られる
- id: sessions.channel-delete.recreate.remaining
  kind: behavior
  status: active
  statement: Bot が作ったチャンネルかカテゴリが1つでも残っているときに「/channels」を実行すると、チャンネルは作られず、先に「/channels-delete」かセッション詳細（別のサーバーに残っているときはセッション詳細だけ）で削除することを促す返信と、そのセッションへのリンクが届く
- id: sessions.channel-delete.recreate.deleting
  kind: behavior
  status: active
  statement: 削除中に「/channels」を実行すると、チャンネルは作られず、削除が終わってからもう一度実行することを促す返信が届く
- id: sessions.channel-delete.command.choices
  kind: behavior
  status: active
  statement: 「/channels-delete」のセッションの欄には、実行した人が主催し、そのサーバーに作成済みのチャンネルがあるセッションだけが、終了・中止したものも含めて候補に出て、名前で絞り込める
- id: sessions.channel-delete.command.schedule
  kind: behavior
  status: active
  statement: 「/channels-delete」の候補と確認には、セッションの名前に続けて日本時間の日程（未定なら日程未定、今年以外なら年も）が出て、名前が長くても日程は省かれない
- id: sessions.channel-delete.command.confirm
  kind: behavior
  status: active
  statement: 「/channels-delete」を実行すると、セッションの名前と消えるチャンネルの数、「キャンセル」と「削除する」のボタンが実行した人にだけ返信され、「削除する」を押すと初めて削除が始まる
- id: sessions.channel-delete.command.cancel
  kind: behavior
  status: active
  statement: 確認の「キャンセル」を押すと、チャンネルは消えず、返信が削除しなかったことに書き換わり、ボタンが消える
- id: sessions.channel-delete.command.stale
  kind: behavior
  status: active
  statement: 確認が出たあとに作り直されたチャンネルは、古い確認の「削除する」を押しても消えない
- id: sessions.channel-delete.command.result
  kind: behavior
  status: active
  statement: 確認の「削除する」を押すと、返信が削除していることとセッション詳細へのリンクに書き換わって確認のボタンが消え、1回の処理で削除が終わるか権限が足りずに止まると、結果に書き換わる
- id: sessions.channel-delete.command.remaining
  kind: behavior
  status: active
  statement: 削除が止まったときの返信の「残りを削除」を押すと、残っているチャンネルの数を示す確認が出て、「削除する」を押すと残りが消える
- id: sessions.channel-delete.command.unconfirmed
  kind: behavior
  status: active
  statement: 確認の「削除する」を押したあと、削除の依頼の返事が届かなければ、Bot が1回だけ頼み直し、受け付けられれば削除が進む
```

## 6. 業務ルールと不変条件

```criteria
- id: sessions.channel-delete.rule.removes-created
  kind: invariant
  status: active
  statement: 削除を頼まれると、時間帯や直前の投稿に関係なく、定期処理を待たずに削除が始まり、Bot が作ったチャンネルとカテゴリがすべて消える
- id: sessions.channel-delete.rule.keeps-added
  kind: invariant
  status: active
  statement: 利用者が Discord で自分で足したチャンネルは、同じカテゴリの中にあっても、削除を頼んだときに消えない
- id: sessions.channel-delete.rule.converges
  kind: invariant
  status: active
  statement: 1回の処理に収まらなかった分と、Discord の一時的な失敗で残った分は、次の処理が続きから消す
  conditions:
    - id: budget
      expectation: 1回の処理に収まらなかった分は、次の処理が続きから消す
    - id: failure
      expectation: Discord の一時的な失敗で残った分は、次の処理が続きから消す
- id: sessions.channel-delete.rule.starts-without-call
  kind: invariant
  status: active
  statement: 削除を頼んだ直後に Bot を呼び出せなかったときも依頼は残り、1分ごとの処理がチャンネルとカテゴリを消す
- id: sessions.channel-delete.rule.no-sync
  kind: invariant
  status: active
  statement: 削除中のチャンネルには、参加者や日程の変化に合わせた権限の付け替えと名前の変更を行わない
- id: sessions.channel-delete.rule.closed-after-manual
  kind: invariant
  status: active
  statement: 手ですべて消したあとにセッションを終了・中止すると、定期の処理のあと、そのセッションは作成済みの扱いでなくなる
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

```criteria
- id: sessions.channel-delete.error.request-failed
  kind: behavior
  status: active
  statement: 削除を頼む操作に失敗すると、確認を開いたまま、削除できなかったことが表示され、もう一度実行できる
- id: sessions.channel-delete.error.already-gone
  kind: behavior
  status: active
  statement: ほかの主催者が先に消し終えていたときに削除を実行すると、確認が閉じ、構成を選ぶ欄に変わる
- id: sessions.channel-delete.error.unconfirmed
  kind: behavior
  status: active
  statement: 削除を頼んだ返事が途切れると、画面が1回だけ頼み直し、それでも返事が無ければ、確認を開いたまま、削除できたか確認できなかったことが表示され、もう一度実行できる
- id: sessions.channel-delete.error.remaining
  kind: behavior
  status: active
  statement: Bot の権限が足りないか、10分たっても消し終わらなかったとき、札が残ったチャンネルの数（カテゴリだけならそのこと）に変わり、Bot の権限を確かめることが表示され、「残りを削除」からもう一度頼める
- id: sessions.channel-delete.error.stopped
  kind: behavior
  status: retired
  statement: Bot の権限が足りないか、10分たっても消し終わらなかったとき、作成済みの表示に戻り、残ったチャンネルの数と Bot の権限を確かめることが表示され、もう一度削除を頼める
```

```criteria
- id: sessions.channel-delete.error.command-none
  kind: behavior
  status: active
  statement: そのサーバーにチャンネルが無いセッションか、削除中のセッションで「/channels-delete」を実行すると、確認は開かず、チャンネルが無いことか削除中であることが返信に表示される
- id: sessions.channel-delete.error.command-unavailable
  kind: behavior
  status: active
  statement: 削除を始める前に DB を読めなければ、何も消えず、通信できなかったことと削除が始まっていないことが返信に表示される
```

## 8. 非機能要件

```criteria
- id: sessions.channel-delete.a11y.dialog
  kind: constraint
  status: active
  statement: 削除の確認はキーボードだけで操作でき、開くと入力欄に、キャンセルすると開いたボタンに、実行すると節の見出しにフォーカスが移り、削除の完了と失敗は支援技術に読み上げられる
- id: sessions.channel-delete.limit.requests
  kind: constraint
  status: active
  statement: 25個のチャンネルの削除の1回の処理（コマンドから頼んだときの返信を含む）と、手で消したあとの25個のチャンネルの作り直しは、どちらも外部への呼び出しの上限（50回）に収まる
  conditions:
    - id: delete
      expectation: 25個のチャンネルの削除の1回の処理が、外部への呼び出しの上限に収まる
    - id: command
      expectation: コマンドから頼んだ25個のチャンネルの削除が、返信を含めて外部への呼び出しの上限に収まる
    - id: recreate
      expectation: 手で消したあとの25個のチャンネルの作り直しが、外部への呼び出しの上限に収まる
```

## 9. 決定事項

```decisions
- id: sessions.decision.channel-delete-manager
  status: accepted
  decision: Discord の「チャンネルの管理」の権限を持っていなくても、主催者なら消せる
  reason: 主催者の権限をそろえる方針（2026-12-26）に合わせる。消せるのは Bot がそのセッションのために作ったものだけに限る
- id: sessions.decision.channel-delete-typed-confirm
  status: accepted
  decision: 「削除する」と入力する確認にする
  reason: 参加者の書き込みと画像も消え、元に戻せない。Discord のコマンドからの削除は、返信の「キャンセル」と「削除する」のボタンで確認する（2026-12-31 のユーザーの判断）
- id: sessions.decision.channel-delete-command
  status: accepted
  decision: Discord からの削除は「/channels」とは別の「/channels-delete」にし、「チャンネルの管理」の権限が無い人にも表示する
  reason: 「/channels」と並んで候補に出て見つけやすく、作成の使い方が変わらない。主催者なら権限が無くても消せる決定に合わせる
  rejected:
    - 「/channels create」と「/channels delete」に分ける: Discord の仕様で「/channels」だけでは実行できなくなり、作成の手順まで変わる
- id: sessions.decision.channel-delete-no-delay
  status: accepted
  decision: 自動の削除と違い、早朝を待たず、直前の投稿やボイスチャンネルの参加者による延期もしない
  reason: 主催者が確認して頼んだ操作で、待つと作り直せない
- id: sessions.decision.channel-delete-poll
  status: accepted
  decision: アプリは削除の依頼を残してすぐに Bot を呼び、呼び出しの失敗や途中で残った分は、Bot が1分ごとに見て続きを消す（2026-12-31 のユーザーの判断）
  reason: 押した瞬間に消え始め、途中で止まっても続きから消せる
  rejected:
    - 1分ごとの確認だけに任せる: 仕組みは1つで済むが、押してから始まるまで最長1分待たせる
    - 依頼を残さずに Bot を呼ぶ: 途中で止まると、続きを消すきっかけが無くなる
- id: sessions.decision.channel-delete-manual-check
  status: accepted
  decision: 手で消したかは「/channels」を実行したときに Discord に問い合わせて確かめる
  reason: 作り直したいその場で分かればよく、定期の問い合わせを増やさずに済む
- id: sessions.decision.channel-delete-stale-page
  status: accepted
  decision: セッション詳細で削除を頼むとき、画面を開いたあとにチャンネルが作り直されていたかは確かめず、いま作成済みのものを消す。コマンドの確認は、作り直されていたら消さない
  reason: 画面の確認は開いてすぐに語を入力して実行するので、ずれが起きにくい。コマンドの返信はあとからでもボタンを押せるので、確認した対象と違うものを消しうる
- id: sessions.decision.channel-delete-remaining
  status: accepted
  decision: 一部が残ったときは「作成済み」と見せず、残った数の札と「残りを削除」を出す（error.stopped をやめて error.remaining にした）。Discord の「残りを削除」も、押すと確認を出し直してから消す
  reason: 「作成済み」のままだと、削除が失敗したことが札から分からない。コマンドからの削除はボタンで承認して初めて消す決まり（2026-12-31 のユーザーの判断）に、残りの削除もそろえる
- id: sessions.decision.channel-delete-unconfirmed
  status: accepted
  decision: 削除を頼んだ返事が届かないときは、利用者に確かめさせず、アプリと Bot が同じ依頼をもう一度送って確かめる
  reason: 依頼は重ねて送っても最初のまま変わらないので、頼み直せば「始まっているか」を確かめるのと、始まっていなければ始めるのが1回で済む
  rejected:
    - 状態を読んでから決める: 読んだあとに頼み直すことになり、手順が増えるだけで結果は同じ
- id: sessions.decision.channel-delete-create-again
  status: accepted
  decision: 画面では、削除したあとに作り直し方を書かない（done.reselect をやめて done.create-again にした）。Discord の返信は変えない
  reason: アプリから作れるようになり、同じ場所に「チャンネルを作成」が出るので、説明が要らない。Discord の返信には作るボタンが無いので、「/channels」を案内する
- id: sessions.decision.channel-delete-schedule
  status: accepted
  decision: 「/channels-delete」の候補と確認に日程を付ける
  reason: 同じ名前のセッションが並ぶと、消す対象を取り違えうる
```

## 10. 未決定事項

なし。
