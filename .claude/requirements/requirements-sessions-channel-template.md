# セッションのチャンネル構成 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 （SessionChannelTemplate）
- 関連する計画: session-channel-template（41a14a7）

## 1. 目的

どのチャンネル構成で卓を立てるかを、セッションを準備する画面で決めておき、Discord の `/channels` ではセッションを選ぶだけで、その構成のチャンネルができるようにする。

## 2. 利用者と権限

「主催者」の定義は [requirements-sessions-participation.md](requirements-sessions-participation.md) の ## 2。テンプレートの中身と、本人だけが直せることは [requirements-profile-channel-templates.md](requirements-profile-channel-templates.md)、作られるチャンネルの権限は [requirements-discord-channels.md](requirements-discord-channels.md)、作ったチャンネルを消して作り直すことは [requirements-sessions-channel-delete.md](requirements-sessions-channel-delete.md) が持つ。

```criteria
- id: sessions.channel-template.access.section-hidden
  kind: behavior
  status: active
  statement: 主催者でない利用者のセッション詳細には、「Discordのチャンネル」の節も、目次のその項目も表示されない
- id: sessions.channel-template.access.closed-hidden
  kind: behavior
  status: active
  statement: 終了・中止したセッションでは、作成済みのチャンネルがあるか、作成済みかどうかを取得できなかったときだけ「Discordのチャンネル」の節が表示される
- id: sessions.channel-template.access.manager-only-write
  kind: authorization
  status: active
  statement: 主催者でない利用者と未ログインの利用者が、DB を直接呼んだ場合も含めてセッションのチャンネル構成を変えようとすると拒否され、構成は変わらない
- id: sessions.channel-template.access.manager-only-read
  kind: authorization
  status: active
  statement: セッションに選ばれているチャンネル構成は、どの経路で読み出しても主催者にだけ返り、主催者でない利用者と未ログインの利用者には返らない
- id: sessions.channel-template.access.own-template-only
  kind: authorization
  status: active
  statement: 主催者が、ほかの人のテンプレートを新しく選ぼうとすると拒否され、セッションの構成は変わらない
```

## 3. 範囲

### 対象

- セッション作成とセッション詳細での、チャンネル構成の選択
- `/channels` でテンプレートを省いたときに使う構成

### 範囲外

- アプリからチャンネルを作ること（[requirements-sessions-channel-create.md](requirements-sessions-channel-create.md)）
- 作成済みのチャンネルに構成を当て直すこと
- テンプレートをほかの利用者に渡すこと（[requirements-profile-channel-templates-share.md](requirements-profile-channel-templates-share.md)）

## 4. 利用者の流れ

1. 主催者が、セッション作成の「日程と募集の設定」か、セッション詳細の「Discordのチャンネル」で構成を選ぶ
2. 主催者の誰かが Discord で `/channels` を実行し、セッションだけを選ぶ
3. 選んでおいた構成でチャンネルができ、使ったテンプレートの名前が返信に出る

## 5. 機能要件

```criteria
- id: sessions.channel-template.select.choices
  kind: behavior
  status: active
  statement: チャンネル構成の欄には、自分のテンプレートが更新の新しい順に、続けて標準・シンプル・テキストのみが、名前と中身の要約とともに並ぶ
- id: sessions.channel-template.select.default
  kind: behavior
  status: active
  statement: 構成を選んだことのないセッションの詳細と、開いたばかりの作成画面では、チャンネル構成の欄に「標準」が選ばれている
  conditions:
    - id: detail
      expectation: 構成を選んだことのないセッションの詳細で、「標準」が選ばれている
    - id: create
      expectation: 開いたばかりの作成画面で、「標準」が選ばれている
- id: sessions.channel-template.select.save
  kind: behavior
  status: active
  statement: 主催者がセッション詳細でチャンネル構成を選ぶと、保存のボタンを押さなくても、その構成がセッションに残る
  conditions:
    - id: shown-at-once
      expectation: 選んだ直後に、欄の表示が選んだ構成に変わる
    - id: persists
      expectation: 再読み込みしても、選んだ構成が表示される
- id: sessions.channel-template.select.create
  kind: behavior
  status: active
  statement: セッション作成でチャンネル構成を選んで作成すると、作られたセッションの詳細にその構成が表示される
- id: sessions.channel-template.select.other-owner
  kind: behavior
  status: active
  statement: ほかの主催者のテンプレートが選ばれているとき、テンプレートの名前と、そのテンプレートを作った人の名前が表示される
- id: sessions.channel-template.select.created
  kind: behavior
  status: active
  statement: チャンネルを作成済みのセッションの詳細では、選ぶ欄の代わりに、作成に使ったテンプレートの名前と「作成済み」の札が表示される
- id: sessions.channel-template.delete.used-count
  kind: behavior
  status: active
  statement: 終了・中止しておらず、チャンネルをまだ作っていないセッションで選ばれているテンプレートを削除しようとすると、確認に、そのセッションの件数と「標準」に変わることが表示される
- id: sessions.channel-template.discord.reply-name
  kind: behavior
  status: active
  statement: 「/channels」でチャンネルができると、返信に、使ったテンプレートの名前が表示される
```

## 6. 業務ルールと不変条件

```criteria
- id: sessions.channel-template.rule.used-by-default
  kind: invariant
  status: active
  statement: テンプレートを選ばずに「/channels」を実行すると、セッションに選ばれている構成で作られ、選んだことがなければ標準の構成で作られる
- id: sessions.channel-template.rule.explicit-wins
  kind: invariant
  status: active
  statement: 「/channels」でテンプレートを選んで実行すると、セッションに選ばれている構成ではなく、そのとき選んだテンプレートで作られる
- id: sessions.channel-template.rule.any-manager
  kind: invariant
  status: active
  statement: セッションに選ばれている構成は、そのテンプレートを作った人でない主催者が「/channels」を実行しても使われる
- id: sessions.channel-template.rule.latest-content
  kind: invariant
  status: active
  statement: 選んだあとにテンプレートを直すと、チャンネルは直したあとの内容で作られる
- id: sessions.channel-template.rule.template-deleted
  kind: invariant
  status: active
  statement: 選ばれているテンプレートが削除されると、そのセッションの構成は標準になる
- id: sessions.channel-template.rule.locked-after-create
  kind: invariant
  status: active
  statement: チャンネルを作成済みのセッションでは、構成を変えようとしても受け付けられず、変わらない
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

```criteria
- id: sessions.channel-template.error.save-failed
  kind: behavior
  status: active
  statement: セッション詳細で構成の変更に失敗すると、欄の表示が元の構成に戻り、変更できなかったことが表示される
- id: sessions.channel-template.error.answer-lost
  kind: behavior
  status: active
  statement: セッション詳細で構成の変更を送ったあとに通信が途切れてサーバーの応答を受け取れないと、選んだ構成の表示のまま同じ変更を裏で送り直し、届いた応答のとおりに成功か失敗を表示する
- id: sessions.channel-template.error.no-answer
  kind: behavior
  status: active
  statement: 構成の変更を送り直しても応答を受け取れないと、欄の表示が元の構成に戻り、「サーバーに接続できず、チャンネル構成を変更できたか確認できませんでした」と表示される
- id: sessions.channel-template.error.load-failed
  kind: behavior
  status: active
  statement: 選べるテンプレートを取得できなかったとき、欄の代わりに取得に失敗したことと再試行が表示され、画面のほかの部分は使える
- id: sessions.channel-template.error.no-fallback
  kind: behavior
  status: retired
  statement: セッションに選ばれている構成を読み込めないまま「/channels」を実行すると、標準の構成で代わりに作らず、時間をおいて試すことを促す返信が届く
- id: sessions.channel-template.error.no-fallback-reply
  kind: behavior
  status: active
  statement: セッションに選ばれている構成を読み込めないまま「/channels」を実行すると、標準の構成で代わりに作らず、チャンネルを作成できなかったことを知らせる返信が届く
```

## 8. 非機能要件

```criteria
- id: sessions.channel-template.a11y.select
  kind: constraint
  status: active
  statement: 構成の選択はキーボードだけででき、変更の失敗は支援技術に読み上げられる
```

## 9. 決定事項

```decisions
- id: sessions.decision.channel-template-reference
  status: accepted
  decision: セッションはテンプレートの写しではなく、テンプレートそのものを指す
  reason: 卓を立てたあとにテンプレートを直したら、まだ作っていないチャンネルには直した内容を使いたい
  rejected:
    - 選んだときの中身を写す: 直しても反映されず、選び直しが要る
- id: sessions.decision.channel-template-any-manager
  status: accepted
  decision: セッションに選ばれている構成は、テンプレートを作った人でない主催者も使える
  reason: 主催者の権限をそろえる方針（2026-12-26）に合わせる。選んだ時点で、そのセッションの主催者に使わせると決めたことになる
- id: sessions.decision.channel-template-discord-override
  status: accepted
  decision: "`/channels` のテンプレートの欄は残し、選んだときはそちらを優先する"
  reason: その場で構成を変えたいときに、アプリへ戻らなくてよい
- id: sessions.decision.channel-template-restored-missing
  status: accepted
  decision: ログインし直して作成画面の入力を戻したとき、選んでいたテンプレートが消えていれば、知らせずに「標準」を選ぶ
  reason: 欄に「標準」と出ていて、作成したあとも詳細で選び直せる
```

## 10. 未決定事項

なし。
