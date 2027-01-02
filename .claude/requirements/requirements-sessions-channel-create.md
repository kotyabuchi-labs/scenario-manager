# アプリからのセッションのチャンネルの作成 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 （SessionChannelCreate・SessionChannelCreateStates・SessionChannelCreateMobile・SessionChannelCreateBot）
- 関連する計画: session-channel-create（777ca9ff）

## 1. 目的

主催者が、Discord でコマンドを覚えて打たなくても、チャンネル構成を選んだその場で、セッション用のチャンネルを作れるようにする。

## 2. 利用者と権限

「主催者」の定義は [requirements-sessions-participation.md](requirements-sessions-participation.md) の ## 2。「Discordのチャンネル」の節を誰に見せるかと構成の選択は [requirements-sessions-channel-template.md](requirements-sessions-channel-template.md)、作られるチャンネルと権限は [requirements-discord-channels.md](requirements-discord-channels.md)、削除と作り直しは [requirements-sessions-channel-delete.md](requirements-sessions-channel-delete.md) が持つ。

```criteria
- id: sessions.channel-create.access.manager-only
  kind: authorization
  status: active
  statement: 主催者でない利用者と未ログインの利用者が、画面を通さずにチャンネルの作成を頼むと拒否され、チャンネルは作られない
- id: sessions.channel-create.access.guild-permission
  kind: authorization
  status: active
  statement: 主催者が、自分が「チャンネルの管理」の権限を持たないサーバーを画面を通さずに指定して作成を頼むと拒否され、チャンネルは作られない
- id: sessions.channel-create.access.own-guilds
  kind: authorization
  status: active
  statement: 作成先の一覧を問い合わせても、自分が参加していないサーバーと、参加しているかを確かめられなかったサーバーは、名前も ID も返らない
- id: sessions.channel-create.access.guild-not-joined
  kind: authorization
  status: active
  statement: 自分が参加していないサーバーを画面を通さずに指定して、Bot の権限の確認か、チャンネルの作成を頼むと拒否され、サーバーの名前も足りない権限も返らない
```

## 3. 範囲

### 対象

- セッション詳細からの、作成先のサーバーの選択とチャンネルの作成
- 作成中と作成後の表示、Discord で開くリンク

### 範囲外

- Bot の初期設定（`/setup`）をアプリで行うこと
- セッション作成と同時にチャンネルを作ること

## 4. 利用者の流れ

1. 主催者が、セッション詳細の「Discordのチャンネル」で構成を選び、「チャンネルを作成」を押す
2. 作成先のサーバーを選ぶ。Bot の権限が足りなければ、ここで足りない権限を見て追加する
3. 「作成」を押す
4. 入れない人がいれば、名前を見て、そのまま作るか戻るかを選ぶ
5. チャンネルができ、「Discordで開く」から移れる

## 5. 機能要件

```criteria
- id: sessions.channel-create.open.button
  kind: behavior
  status: active
  statement: チャンネルをまだ作っていない、終了・中止していないセッションの詳細を主催者が開くと、チャンネル構成の欄の隣に「チャンネルを作成」が表示される
- id: sessions.channel-create.guild.choices
  kind: behavior
  status: active
  statement: 「チャンネルを作成」を押すと、Bot の初期設定が済んでいて自分が参加しているサーバーだけが並び（参加していないサーバーは表示されない）、「チャンネルの管理」の権限が無いサーバーは、権限が無いことが示されて選べない
- id: sessions.channel-create.guild.preselected
  kind: behavior
  status: active
  statement: 作成できるサーバーが1つだけなら、開いたときにそのサーバーが選ばれている
- id: sessions.channel-create.guild.none
  kind: behavior
  status: active
  statement: 並べるサーバーが1つも無いと、Bot をサーバーに追加するリンクと「/setup」の実行を示す手順が表示され、「再読み込み」を押すかほかの画面から戻ると、サーバーを取得し直す
- id: sessions.channel-create.guild.other
  kind: behavior
  status: active
  statement: サーバーが並んでいるときに「ほかのサーバー」を押すと、サーバーが無いときと同じ、Bot を追加する手順が表示される
- id: sessions.channel-create.guild.unlinked
  kind: behavior
  status: active
  statement: Discord を連携していない主催者が「チャンネルを作成」を押すと、サーバーの代わりに、連携していないことと、アプリ設定の「Discord連携」へ移る操作が表示される
- id: sessions.channel-create.bot-permissions.missing
  kind: behavior
  status: active
  statement: サーバーを選ぶと（最初から選ばれているときも）、「作成」を押す前に、そのサーバーの Bot の権限が確かめられ、足りなければ、足りない権限の名前と、そのサーバーの Bot に権限を追加する Discord の画面へのリンク「Botの権限を追加」が表示され、「作成」は押せない
- id: sessions.channel-create.bot-permissions.checking
  kind: behavior
  status: active
  statement: Bot の権限を確かめている間は「Botの権限を確認中」と表示されて作成を頼めず、その間もほかのサーバーに選び直せて、選び直したサーバーの結果だけが表示される
- id: sessions.channel-create.bot-permissions.recheck
  kind: behavior
  status: active
  statement: Bot の権限が足りないと表示されているときにほかの画面から戻ると、選んだサーバーのまま権限が確かめ直され、そろっていれば足りない権限の表示が消えて「作成」を押せ、まだ足りなければ「Botの権限がまだ足りません」と、残っている足りない権限だけが表示される
- id: sessions.channel-create.bot-permissions.unknown
  kind: behavior
  status: active
  statement: Bot の権限を確かめられなかったときは「作成」を押せる
- id: sessions.channel-create.submit.created
  kind: behavior
  status: active
  statement: 参加者と主催者の全員が入れるサーバーを選んで「作成」を押すと、セッションに選ばれている構成でチャンネルが作られ、ダイアログが閉じ、「作成済み」の札と「Discordで開く」が表示される
- id: sessions.channel-create.submit.missing
  kind: behavior
  status: active
  statement: 選んだサーバーに参加していない人か Discord を連携していない人が、確定した参加者と主催者の中にいると、「作成」を押してもチャンネルは作られず、選んだサーバーの名前を入れた「〇〇に未参加」と「Discord未連携」に分けて、その人たちの名前が表示される
- id: sessions.channel-create.submit.proceed
  kind: behavior
  status: active
  statement: 入れない人の名前が出ているときに「このまま作成」を押すと、選んだサーバーにチャンネルが作られる
- id: sessions.channel-create.submit.back
  kind: behavior
  status: active
  statement: 入れない人の名前が出ているときに「戻る」を押すと、チャンネルは作られず、選んだサーバーのまま作成先の選択に戻る
- id: sessions.channel-create.progress.shown
  kind: behavior
  status: active
  statement: 「作成」を押すと、入れない人がいないかを確かめる間は「参加者を確認中」、チャンネルを作っている間は「作成中」と表示され、もう一度押しても重ねて頼まれない
- id: sessions.channel-create.progress.close
  kind: behavior
  status: active
  statement: 作成中にダイアログを閉じると、作成は続き、構成を選ぶ欄の代わりに「作成中」の札が表示される
- id: sessions.channel-create.progress.other-screen
  kind: behavior
  status: active
  statement: 作成中にセッション詳細を開くと、構成を選ぶ欄の代わりに「作成中」の札が表示され、作成が終わると再読み込みしなくても「作成済み」に変わる
- id: sessions.channel-create.done.open-discord
  kind: behavior
  status: active
  statement: 作成済みのチャンネルがあるセッションの詳細で主催者が「Discordで開く」を押すと、最初のテキストチャンネルが Discord で開く。削除中と、削除が途中で止まったときは「Discordで開く」が表示されない
```

## 6. 業務ルールと不変条件

```criteria
- id: sessions.channel-create.rule.once
  kind: invariant
  status: active
  statement: 同じセッションの作成が、アプリと「/channels」から、または2人の主催者から同時に頼まれても、チャンネルは1組だけ作られる
- id: sessions.channel-create.rule.survives-close
  kind: invariant
  status: active
  statement: 作成中に画面を閉じても、作成は最後まで進むか、作りかけのチャンネルが片付けられる
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

```criteria
- id: sessions.channel-create.error.guilds
  kind: behavior
  status: active
  statement: サーバーの一覧を取得できないと、サーバーが無いときとは別の、取得できなかったことと「再試行」が表示される
- id: sessions.channel-create.error.failed
  kind: behavior
  status: active
  statement: 作成に失敗すると、ダイアログを開いたまま、選んだサーバーを残して「チャンネルを作成できませんでした」と表示され、もう一度「作成」を押せる
- id: sessions.channel-create.error.failed-after-close
  kind: behavior
  status: active
  statement: ダイアログを閉じたあとに作成に失敗すると、構成を選ぶ欄に戻り、その下に、ダイアログに出すのと同じ失敗の内容が、次に「チャンネルを作成」を押すまで表示される
- id: sessions.channel-create.error.bot-permissions
  kind: behavior
  status: active
  statement: 事前の確認のあとに Bot の権限が外されるなどして、権限が足りずに作成に失敗すると、そのことと、足りない権限の名前と、そのサーバーの Bot に権限を追加する Discord の画面へのリンクが表示され、もう一度「作成」を押せる
- id: sessions.channel-create.error.already-created
  kind: behavior
  status: active
  statement: ほかの主催者が先に作り終えていたときに「作成」を押すと、チャンネルは増えず、ダイアログが閉じて「作成済み」の表示に変わる
- id: sessions.channel-create.error.answer-lost
  kind: behavior
  status: active
  statement: 作成を頼んだ返事が届かないと、作成中の表示のままアプリが裏で作成の結果を読み、できていれば「作成済み」に変わり、できていなければ作成できなかったことが表示される
- id: sessions.channel-create.error.no-answer
  kind: behavior
  status: active
  statement: 作成の結果も読めないと、「サーバーに接続できず、チャンネルを作成できたか確認できませんでした」と表示される
```

## 8. 非機能要件

```criteria
- id: sessions.channel-create.a11y.dialog
  kind: constraint
  status: active
  statement: 作成先の選択から作成までキーボードだけで操作でき、キャンセルすると「チャンネルを作成」に、作成が終わると節の見出しにフォーカスが移り、作成の完了と失敗は支援技術に読み上げられる
```

## 9. 決定事項

```decisions
- id: sessions.decision.channel-create-two-steps
  status: accepted
  decision: 入れない人の確認は「/channels」と同じく「作成」を押したあとに出す。確認と作成は別々の処理で頼む
  reason: 同じ操作が Discord とアプリで違う動きにならず、サーバーを選び直すたびに全員の参加を問い合わせずに済む。処理を分ければ、人数とチャンネルが多くても1回の呼び出しの上限に収まり、利用者に余分な確認を出さなくてよい
- id: sessions.decision.channel-create-bot-permission-check
  status: accepted
  decision: Bot の権限は、サーバーを選んだときに、そのサーバーの分だけを確かめる。確かめられなかったときは作成を止めず、失敗したときに足りない権限を示す
  reason: 作成に失敗してから知らせると、権限を足してやり直すことになる（ユーザーの指摘 2027-01-02）。一覧を出すときに全サーバーの分を確かめると、サーバーの数だけ Discord への呼び出しが増え、1回の処理で50回までの上限に早く達する。選んだサーバーだけなら数回で済む
- id: sessions.decision.channel-create-guild-permission
  status: accepted
  decision: 作成には、主催者であることに加えて、作成先のサーバーの「チャンネルの管理」の権限を求める
  reason: 権限の無いサーバーに、アプリを通してチャンネルを増やせてしまう。「/channels」と同じ条件にそろえる
- id: sessions.decision.channel-create-joined-guilds-only
  status: accepted
  decision: 作成先には、自分が参加しているサーバーだけを出す。参加していないサーバーは、画面にもアプリへの応答にも名前を出さない
  reason: Bot が入っているほかの人のサーバーの名前が、関係の無い利用者に知られてしまう（ユーザーの指示 2027-01-02）
- id: sessions.decision.channel-create-disabled-guild
  status: accepted
  decision: 参加しているサーバーのうち、権限の無いサーバーは隠さず、選べない形で見せる
  reason: 隠すと、Bot が入っていないのか、自分に権限が無いのかが分からない
- id: sessions.decision.channel-create-guilds-all-or-nothing
  status: accepted
  decision: 参加や権限を確かめられなかったサーバーが1つでもあれば、分かった分だけを出さずに、一覧の取得の失敗として「再試行」を出す
  reason: 一部だけを出すと、出てこないサーバーが、参加していないのか、確かめられなかったのかが分からない
- id: sessions.decision.channel-create-lost-answer
  status: accepted
  decision: 作成の返事が届かないときは頼み直さず、作成がどこまで進んだかを読んで、作成中・作成済み・失敗のどれかを示す
  reason: 作成は終わるまで時間がかかり、頼み直しても「作成中」と断られるだけで、結果は分からない
- id: sessions.decision.channel-create-stuck
  status: accepted
  decision: 作成中と見せるのは、始めてから20分まで。過ぎたら構成を選ぶ欄に戻し、作成できなかったことを知らせる
  reason: 作成の途中で Bot が止まっても、いつまでも「作成中」のままにしない。残った記録は Bot の10分ごとの処理が片付ける
- id: sessions.decision.channel-create-stopped-by-others
  status: accepted
  decision: 作成中と見えていた画面で作成中でなくなり、チャンネルも無いときは、だれが頼んだかによらず作成できなかったと知らせる。Discord の「/channels」で入れない人を確かめただけで作らなかったときも、同じ知らせになりうる
  reason: 黙って選ぶ欄に戻ると、失敗したことに気づけない。確かめるだけの間は数秒で、その間に画面を取り直したときだけ起きる
- id: sessions.decision.channel-create-late-access
  status: accepted
  decision: 参加者が多く、作るときに一部の人の権限を付けきれなくても、画面では知らせない。残りは10分ごとの処理が付ける
  reason: 全員がサーバーに参加していることは作る前に確かめてあり、主催者がすることは無い
- id: sessions.decision.channel-create-no-stored-failure
  status: accepted
  decision: 失敗の理由は DB に残さない。作成を頼んだ画面には理由を、作成中だった画面には作成できなかったことだけを知らせる
  reason: 作れなかったときは作りかけを片付けて元に戻すので、残す記録が無い。理由が要るのは、その場でやり直す人だけ
- id: sessions.decision.channel-create-required-permissions
  status: accepted
  decision: Bot に求める権限は、チャンネルを作るのに使う11個に絞り、管理者は求めない。作ったチャンネルの権限の上書きには「ロールの管理」を入れない
  reason: 管理者はサーバー全体を任せることになる。「ロールの管理」を上書きに入れられるのは管理者だけで、入れると管理者でない Bot の作成が必ず失敗する
```

## 10. 未決定事項

なし。
