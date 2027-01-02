# チャンネル構成テンプレート 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 （ChannelTemplates・ChannelTemplatesMobile・DialogsChannelTemplates、入口は Profile）
- 関連する計画: resend-in-background（dafbdf5a）

## 1. 目的

Discord Bot がセッション用に作るチャンネルの構成は、いま3種類で固定されていて、共通情報を GM だけが書ける場所にしたり、特定の PC だけの密談部屋を作ったりするには、作ったあとに Discord で権限を直すしかない。GM が自分の卓に合わせた構成をテンプレートとして保存し、次からそのまま使えるようにする。

## 2. 利用者と権限

表は概要で、約束の正本は下の criteria。チャンネルを作る操作の権限と、作られるチャンネルの中身は [requirements-discord-channels.md](requirements-discord-channels.md) が持つ。

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 未ログイン | — | チャンネル構成の画面を使う |
| ログイン済み | 自分のテンプレートを作る・直す・消す、既定のテンプレートを見て複製する | 他人のテンプレートを見る・使う・直す・消す（共有中のものは、ID かリンクを受け取れば[内容を見て取り込める](requirements-profile-channel-templates-share.md)。セッションに選ばれたものは、そのセッションの主催者に名前が見え、そのセッションのチャンネルの作成に使える）、既定のテンプレートを直す・消す |

```criteria
- id: profile.channel-templates.access.guest-login-required
  kind: behavior
  status: active
  statement: 未ログインの利用者がチャンネル構成の画面（/settings/channel-templates）を開くと、テンプレートの一覧の代わりに、ログインの案内が表示される
- id: profile.channel-templates.access.write-requires-login
  kind: authorization
  status: active
  statement: ログインしていない呼び出しでテンプレートを変える操作を実行すると拒否され、どのテンプレートも変わらない
  conditions:
    - id: save
      expectation: 新しいテンプレートの作成と保存済みのテンプレートの更新は拒否され、テンプレートは増えず中身も変わらない
    - id: delete
      expectation: テンプレートの削除は拒否され、テンプレートは残る
- id: profile.channel-templates.access.own-only-read
  kind: authorization
  status: retired
  statement: 利用者のテンプレートは、本人のほかの利用者と未ログインの利用者が、どの経路で読み出しても1件も返らない
- id: profile.channel-templates.access.read-scope
  kind: authorization
  status: retired
  statement: テンプレートは本人にだけ返り、セッションに選ばれている間は、そのセッションの主催者にも名前と作った人の名前だけが返る
- id: profile.channel-templates.access.read-audience
  kind: authorization
  status: active
  statement: 共有中のテンプレートを ID で読み出す場合（profile.channel-templates-share.access.shared-only）を除き、テンプレートは本人にだけ返り、セッションに選ばれている間は、そのセッションの主催者にも名前と作った人の名前だけが返る
  conditions:
    - id: private
      expectation: 選ばれても共有されてもいないテンプレートは、本人のほかの利用者と未ログインの利用者が、どの経路で読み出しても1件も返らない
    - id: selected
      expectation: 共有せずにセッションに選ばれているテンプレートの名前と作った人の名前は、そのセッションの主催者にだけ返り、チャンネルの中身は本人のほかの誰にも返らない
- id: profile.channel-templates.access.own-only-write
  kind: authorization
  status: active
  statement: 利用者が、DB を直接呼んだ場合も含めて他人のテンプレートを変えようとすると拒否され、そのテンプレートは変わらない
  conditions:
    - id: create
      expectation: 他人の名義のテンプレートは作られない
    - id: update
      expectation: 他人のテンプレートの名前とチャンネルは変わらない
    - id: delete
      expectation: 他人のテンプレートは消えない
```

## 3. 範囲

### 対象

- チャンネル構成の画面（`/settings/channel-templates`）での、テンプレートの一覧・作成・複製・編集・削除
- テンプレートに入れられる内容の規則（名前・数・権限・対象の PL）

### 範囲外

- テンプレートからチャンネルを作る操作、作ったチャンネルの権限の付け方（[requirements-discord-channels.md](requirements-discord-channels.md)）
- PL の PC 番号の割り当て（[requirements-sessions-pc-numbers.md](requirements-sessions-pc-numbers.md)）
- アプリからチャンネルを作ること（[requirements-sessions-channel-create.md](requirements-sessions-channel-create.md)）
- テンプレートをほかの利用者と共有すること、作成済みのチャンネルにテンプレートを当て直すこと

## 4. 利用者の流れ

1. GM が、アプリ設定の「チャンネル構成」からチャンネル構成の画面を開く
2. 既定のテンプレートの「複製」か「新しいテンプレートを作る」を押すと、編集の画面に内容が出る
3. チャンネルを足す・消す・並べ替え、選んだチャンネルの名前・種類・権限・対象の PL を決める
   - 「作られるチャンネルの見本」で PL の人数を変え、実際にできるチャンネルと見られる人を確かめる
4. 「保存する」を押す
5. 次に Discord で `/channels` を使うとき、そのテンプレートを選ぶ

## 5. 機能要件

### 5.1 入口と一覧

```criteria
- id: profile.channel-templates.list.entry
  kind: behavior
  status: active
  statement: アプリ設定に「チャンネル構成」の入口があり、押すとチャンネル構成の画面へ移る
- id: profile.channel-templates.list.entry-count
  kind: behavior
  status: active
  statement: アプリ設定の「チャンネル構成」の見出しの横に、自分のテンプレートの件数が表示される。件数を取得できなければ、件数を出さずに入口だけを表示する
- id: profile.channel-templates.list.back
  kind: behavior
  status: active
  statement: チャンネル構成の画面の「アプリ設定に戻る」を押すと、アプリ設定へ移る
- id: profile.channel-templates.list.own
  kind: behavior
  status: active
  statement: 「自分のテンプレート」に、自分のテンプレートが更新の新しい順に、名前・チャンネルの種類の数・PL別のチャンネルの有無とともに並び、見出しの横に件数が表示される
- id: profile.channel-templates.list.presets
  kind: behavior
  status: active
  statement: 「既定のテンプレート」に、標準・シンプル・テキストのみの3つが、含まれるチャンネルの説明と「複製」とともに並び、編集と削除の操作は表示されない
- id: profile.channel-templates.list.empty
  kind: behavior
  status: retired
  statement: 自分のテンプレートが無い利用者が画面を開くと、「自分のテンプレートはまだありません」と、既定のテンプレートを複製するか新しく作れることが表示される
- id: profile.channel-templates.list.none-yet
  kind: behavior
  status: active
  statement: 自分のテンプレートが無い利用者が画面を開くと、「自分のテンプレートはまだありません」と表示され、既定のテンプレートの「複製」と「新しいテンプレートを作る」を使える
- id: profile.channel-templates.list.select
  kind: behavior
  status: active
  statement: 自分のテンプレートを押すと、そのテンプレートの内容が編集の欄に表示され、URL がそのテンプレートを指すものに変わる
- id: profile.channel-templates.list.not-found
  kind: behavior
  status: active
  statement: 消したテンプレートや他人のテンプレートを指す URL を開くと、どちらも同じ「テンプレートが見つかりません」が表示され、一覧は使える
```

### 5.2 作成と複製

```criteria
- id: profile.channel-templates.create.new
  kind: behavior
  status: active
  statement: 「新しいテンプレートを作る」を押すと、名前が空で、PL全員が「編集」で観戦者が「非表示」のテキストチャンネル「一般」だけが入った、まだ保存していないテンプレートの編集が始まる
- id: profile.channel-templates.create.duplicate
  kind: behavior
  status: active
  statement: 既定のテンプレートの「複製」を押すと、同じチャンネルが入った「（元の名前）のコピー」という名前の、まだ保存していないテンプレートの編集が始まる
- id: profile.channel-templates.create.save
  kind: behavior
  status: active
  statement: まだ保存していないテンプレートは、何も変えていなくても保存でき、保存すると「自分のテンプレート」に加わる
  conditions:
    - id: shown-at-once
      expectation: 編集の欄はそのまま残って保存したことが表示され、URL が保存したテンプレートを指すものに変わる
    - id: persists
      expectation: 再読み込みしても、「自分のテンプレート」の先頭に、保存した名前とチャンネルで残っている
```

### 5.3 チャンネルの編集

```criteria
- id: profile.channel-templates.edit.add
  kind: behavior
  status: active
  statement: 「テキストチャンネルを足す」「ボイスチャンネルを足す」を押すと、PL全員が「編集」で観戦者が「非表示」のその種類のチャンネルが並びの最後に加わり、その設定が開く
- id: profile.channel-templates.edit.remove
  kind: behavior
  status: active
  statement: チャンネルの削除のボタンを押すと、そのチャンネルが並びから消え、隣のチャンネルが選ばれる
- id: profile.channel-templates.edit.remove-last
  kind: behavior
  status: active
  statement: チャンネルが1つだけのとき、その削除のボタンは押しても何も起きない（aria-disabled）
- id: profile.channel-templates.edit.reorder-buttons
  kind: behavior
  status: active
  statement: 選んだチャンネルの「上へ」「下へ」を押すと、並びの1つ上・1つ下と入れ替わり、端では押しても何も起きない（aria-disabled）
- id: profile.channel-templates.edit.reorder-drag
  kind: behavior
  status: active
  statement: チャンネルのつまみをドラッグして離すと、離した位置に並びが変わる
- id: profile.channel-templates.edit.settings
  kind: behavior
  status: active
  statement: 並びのチャンネルを押すと、設定が開いてその名前・種類・PLの数だけ作るか・権限・対象の PL が表示され、変えた内容が並びと見本に反映される
- id: profile.channel-templates.edit.settings-switch
  kind: behavior
  status: active
  statement: PC で設定を開いている間は、並びのその行に印が付き、設定を閉じずにほかのチャンネルを押して切り替えられる
- id: profile.channel-templates.edit.settings-close
  kind: behavior
  status: active
  statement: PC で開いた設定は、閉じるボタンか Escape で閉じてその行にフォーカスが戻り、見本や保存の段など、並びのほかを押すか、そこへフォーカスを移しても閉じる。変えた内容は残り、状態に「未保存」が表示される
- id: profile.channel-templates.edit.discord-name
  kind: behavior
  status: active
  statement: チャンネルの名前の欄の下に、Discord で表示される名前（テキストは英字を小文字、空白を「-」にした形。PLの数だけ作るものは1つ目の番号を付けた形）と、入力している文字数・上限が表示され、入力するたびに変わる
- id: profile.channel-templates.edit.access-options
  kind: behavior
  status: retired
  statement: PLの数だけ作らないチャンネルでは、権限として「全員が閲覧・投稿できる」「特定のPLだけ閲覧できる（投稿はできない）」「特定のPLだけ閲覧・投稿できる」を選べ、後ろの2つでは対象として「PL全員」「特定のPC」を選べる
- id: profile.channel-templates.edit.access-choices
  kind: behavior
  status: retired
  statement: PLの数だけ作らないチャンネルでは、権限として「全員が投稿」「特定のPLが閲覧」「特定のPLが投稿」を選べ、後ろの2つでは対象として「PL全員」「特定のPC」を選べる
- id: profile.channel-templates.edit.access-table
  kind: behavior
  status: retired
  statement: 権限の選択肢の横に、GM・対象のPL・観戦者がそれぞれ「投稿可」「閲覧のみ」「非表示」のどれになるかが表示され、選んでいる権限はチェックマークで示される
- id: profile.channel-templates.edit.access-by-role
  kind: behavior
  status: active
  statement: 権限の欄に「PL」と「観戦者」の行が縦に並び、それぞれ「編集」「閲覧」「非表示」から1つを、もう一方の行によらず選べる
- id: profile.channel-templates.edit.access-pills
  kind: behavior
  status: active
  statement: 並びの行には、チャンネルを見られる PL（PL全員・選んだ PC・担当のPL）と観戦者だけが、「編集」か「閲覧」とともに札で表示される
- id: profile.channel-templates.edit.keeper-only
  kind: behavior
  status: active
  statement: PL と観戦者の両方を「非表示」にすると、権限の欄と並びの行に「GMのみ」と表示される
- id: profile.channel-templates.edit.target
  kind: behavior
  status: active
  statement: PL が「編集」か「閲覧」の間は、PL の行の下で対象として「PL全員」「特定のPC」を選べる。「非表示」にすると対象の欄が消え、「編集」か「閲覧」に戻すと、先に選んでいた対象で表示される
- id: profile.channel-templates.edit.pick-pcs
  kind: behavior
  status: active
  statement: 対象で「特定のPC」を選ぶと PC1 から PC8 のボタンが表示され、複数を選べる
- id: profile.channel-templates.edit.per-player
  kind: behavior
  status: retired
  statement: 「PLの数だけ作る」をオンにすると、対象は番号ごとの担当の PL に決まり、権限は「特定のPLだけ閲覧できる（投稿はできない）」と「特定のPLだけ閲覧・投稿できる」だけから選べる
- id: profile.channel-templates.edit.per-player-access
  kind: behavior
  status: retired
  statement: 「PLの数だけ作る」をオンにすると、対象は番号ごとの担当の PL に決まり、権限は「特定のPLが閲覧」と「特定のPLが投稿」だけから選べる
- id: profile.channel-templates.edit.per-player-roles
  kind: behavior
  status: active
  statement: 「PLの数だけ作る」をオンにすると、PL の行の名前が「担当のPL」に変わって対象の欄が消え、「担当のPL」と「観戦者」のそれぞれに「編集」「閲覧」「非表示」を選べる。オフに戻すと、先に選んでいた対象で表示される
- id: profile.channel-templates.edit.preview
  kind: behavior
  status: active
  statement: 「作られるチャンネルの見本」の PL の人数の欄（最初は2。1〜8の数）に入力すると、その人数で作られるチャンネルの名前（テキストは英字を小文字、空白を「-」にした形）と、見られる人とできること（編集・閲覧）が、作られる順に並ぶ。欄が空か範囲の外の間は、直前の人数の見本のまま変わらない
- id: profile.channel-templates.edit.count
  kind: behavior
  status: active
  statement: チャンネルの並びの下に、PL が8人のときに作られるチャンネルの数と上限25が表示され、チャンネルを変えるたびに数が変わる
```

### 5.4 保存と取り消し

```criteria
- id: profile.channel-templates.save.no-change
  kind: behavior
  status: retired
  statement: 保存済みのテンプレートを開いてから何も変えていない間は、状態に「変更はありません」と表示され、「保存する」と「変更を取り消す」は押しても何も起きない（aria-disabled）
- id: profile.channel-templates.save.unchanged
  kind: behavior
  status: active
  statement: 保存済みのテンプレートを開いてから何も変えていない間は、状態には何も表示されず、「保存する」と「変更を取り消す」は押しても何も起きない（aria-disabled）
- id: profile.channel-templates.save.dirty
  kind: behavior
  status: retired
  statement: 内容を変えると、状態に「未保存の変更があります。保存しても、作成済みのチャンネルは変わりません」と表示され、「保存する」と「変更を取り消す」が押せるようになる
- id: profile.channel-templates.save.unsaved
  kind: behavior
  status: active
  statement: 内容を変えると、状態に「未保存」と表示され、「保存する」と「変更を取り消す」が押せるようになる。まだ保存していないテンプレートも「未保存」と表示される
- id: profile.channel-templates.save.reset
  kind: behavior
  status: active
  statement: 「変更を取り消す」を押すと、名前とチャンネルが最後に保存した内容に戻る
- id: profile.channel-templates.save.success
  kind: behavior
  status: active
  statement: 「保存する」を押して成功すると、保存した内容がテンプレートに残る
  conditions:
    - id: shown-at-once
      expectation: 状態に「保存しました。次に作るチャンネルから使われます」と表示され、「変更を取り消す」は押せなくなる
    - id: persists
      expectation: 再読み込みしても保存した内容が表示される
- id: profile.channel-templates.save.leave-confirm
  kind: behavior
  status: active
  statement: 未保存の変更があるまま、別のテンプレートを選ぶ・新しく作る・複製する・画面を離れる操作をすると、変更を捨てるかの確認が出て、やめると編集の内容が残る
```

### 5.5 削除

```criteria
- id: profile.channel-templates.delete.confirm
  kind: behavior
  status: active
  statement: 「このテンプレートを削除」を押すと、テンプレートの名前と「作成済みのチャンネルは変わりません」を示す確認が開き、「キャンセル」を押すとテンプレートは残る
- id: profile.channel-templates.delete.done
  kind: behavior
  status: active
  statement: 確認で「削除する」を押すと、テンプレートが一覧から消える
  conditions:
    - id: shown-at-once
      expectation: 一覧の画面に移り、フォーカスが一覧の見出しに移る
    - id: persists
      expectation: 再読み込みしても戻らない
- id: profile.channel-templates.delete.already-gone
  kind: behavior
  status: active
  statement: 別の画面で既に消えているテンプレートを削除すると、失敗ではなく、消したときと同じ結果になる
```

## 6. 業務ルールと不変条件

```criteria
- id: profile.channel-templates.rule.created-unaffected
  kind: invariant
  status: active
  statement: テンプレートを直しても消しても、そのテンプレートで作成済みのチャンネルの構成・権限・自動の同期と削除は変わらない
- id: profile.channel-templates.rule.user-deleted
  kind: invariant
  status: active
  statement: 利用者が削除されると、その利用者のテンプレートも残らない
- id: profile.channel-templates.rule.concurrent-save
  kind: invariant
  status: active
  statement: 同じテンプレートを2つの画面で開き、片方で保存したあとにもう片方の古い内容を保存しようとすると、後の保存は受け付けられず、先に保存した内容が残る
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

表は概要で、約束の正本は下の criteria。

| 入力項目 | 条件 | 違反したときの扱い |
|---------|------|-------------------|
| テンプレートの名前 | 必須、1〜50文字 | 欄の下にエラー、保存できない |
| チャンネルの名前 | 必須。番号を付けるものは番号を含めて100文字まで | 欄の下にエラー、保存できない |
| 対象の「特定のPC」 | PL に見せるときは1つ以上 | 欄の下にエラー、保存できない |
| チャンネルの数 | 1〜20種類、PL が8人のときに25まで | 数の表示をエラーにし、保存できない |
| テキストチャンネル | 1つ以上 | 状態にエラー、保存できない |

```criteria
- id: profile.channel-templates.input.valid-content
  kind: constraint
  status: active
  statement: 規則に合わないテンプレートは、画面を通さずに保存の操作を呼んでも保存されない
  conditions:
    - id: template-name
      expectation: 名前が空（空白だけを含む）か51文字以上のテンプレートは保存されない
    - id: channel-name
      expectation: 名前が空か、番号を含めて101文字以上になるチャンネルを含むテンプレートは保存されない
    - id: pcs-required
      expectation: PL が「編集」か「閲覧」で、対象が「特定のPC」なのに PC を1つも選んでいないチャンネルを含むテンプレートは保存されない
    - id: channel-count
      expectation: チャンネルが0種類か21種類以上、または PL が8人のときに26以上になるテンプレートは保存されない
    - id: text-required
      expectation: テキストチャンネルが1つも無いテンプレートは保存されない
- id: profile.channel-templates.input.per-user-limit
  kind: constraint
  status: active
  statement: 1人が保存できるテンプレートは20件まで。21件目は、同時に送った場合や DB を直接呼んだ場合も保存されない
- id: profile.channel-templates.input.error-display
  kind: behavior
  status: active
  statement: 規則に合わない内容があると、直す欄の下に理由が、状態に「入力内容を直すと保存できます」が表示され、「保存する」は押しても何も起きない。別のチャンネルの設定に誤りがあるときは、並びのそのチャンネルにも誤りの印が付く
- id: profile.channel-templates.error.save-failed
  kind: behavior
  status: active
  statement: 保存に失敗すると、編集の内容を保ったまま失敗したことが表示され、もう一度保存できる
- id: profile.channel-templates.error.save-conflict
  kind: behavior
  status: active
  statement: 別の画面で先に変更または削除されたテンプレートを保存しようとすると、編集の内容を保ったまま、別の画面で変わったことと、最新の内容を読み込む操作が表示される
- id: profile.channel-templates.error.limit-reached
  kind: behavior
  status: active
  statement: テンプレートが20件ある利用者には、「新しいテンプレートを作る」と「複製」の代わりに、上限に達していて、消すと作れることが表示される
- id: profile.channel-templates.error.delete-failed
  kind: behavior
  status: active
  statement: 削除に失敗すると、テンプレートは一覧に残り、失敗したことが表示され、もう一度削除できる
- id: profile.channel-templates.error.answer-lost
  kind: behavior
  status: active
  statement: 操作を送ったあとに通信が途切れて応答を受け取れないと、待っている間の表示のまま同じ操作を裏で送り直し、済んでいればいつもの成功の表示になる
  conditions:
    - id: save
      expectation: テンプレートの保存が済んでいるのに応答だけが途切れたとき、裏で送り直し、成功の表示になる
    - id: delete
      expectation: テンプレートの削除が済んでいるのに応答だけが途切れたとき、裏で送り直し、成功の表示になる
- id: profile.channel-templates.error.no-answer
  kind: behavior
  status: active
  statement: 送り直しても応答を受け取れないと、「サーバーに接続できず、（操作）できたか確認できませんでした」と表示され、もう一度実行できる
  conditions:
    - id: save
      expectation: 編集の内容を保ったまま「サーバーに接続できず、テンプレートを保存できたか確認できませんでした」と表示され、もう一度保存できる
    - id: delete
      expectation: 確認のダイアログに「サーバーに接続できず、テンプレートを削除できたか確認できませんでした」と表示され、もう一度削除できる
- id: profile.channel-templates.error.resend-edited
  kind: behavior
  status: active
  statement: 保存の応答を受け取れないまま内容を直してもう一度保存すると、前の保存が済んでいても、別の画面の変更との食い違いにはならず、直した内容が保存される
```

## 8. 非機能要件

```criteria
- id: profile.channel-templates.a11y.keyboard
  kind: constraint
  status: active
  statement: チャンネルを選ぶ・足す・消す・並べ替える・設定を変える・保存する操作は、すべてキーボードだけでできる
- id: profile.channel-templates.a11y.reorder-announced
  kind: constraint
  status: active
  statement: 並べ替えると、動かしたチャンネルの名前と新しい位置が支援技術に読み上げられる
- id: profile.channel-templates.a11y.status-announced
  kind: constraint
  status: active
  statement: 保存の状態（未保存・保存中・成功・失敗・入力エラー）の文言は、変わるたびに支援技術に読み上げられる
- id: profile.channel-templates.layout.pc
  kind: constraint
  status: retired
  statement: PC では、左にテンプレートの一覧、中央にチャンネルの並びと見本、右に選んだチャンネルの設定が並ぶ
- id: profile.channel-templates.layout.pc-overlay
  kind: constraint
  status: active
  statement: PC では、左にテンプレートの一覧、右にチャンネルの並びと見本が並ぶ。チャンネルを押すか足すと、その設定が、保存の段も含む編集の面の手前に、右側へ重なって開き、権限の名前が折り返さずに読める
- id: profile.channel-templates.layout.mobile
  kind: constraint
  status: active
  statement: スマホでは、テンプレートの一覧と編集を別々の画面として行き来し、チャンネルを押すとその設定が開く。状態と「変更を取り消す」「保存する」の段は画面の下に固定する
```

## 9. 決定事項

```decisions
- id: profile.decision.channel-templates-entry
  status: accepted
  decision: 画面は /settings/channel-templates に置き、入口はアプリ設定の中に作る
  reason: 画面モックは設定の下の画面として描かれている（Issue 40、2026-12-25 の決定）。設定をプロフィールと分けたときに一緒に移した（`settings.decision.split-from-profile`）
- id: profile.decision.channel-templates-private
  status: superseded
  supersededBy: profile.decision.channel-templates-read-audience
  decision: テンプレートは作った本人だけが見て使える
  reason: 卓の作り方は GM ごとに違い、共有の要望はまだ無い（Issue 40）
- id: profile.decision.channel-templates-read-scope
  status: superseded
  supersededBy: profile.decision.channel-templates-read-audience
  decision: 中身を見て直せるのは作った本人だけにし、セッションに選んだテンプレートは、そのセッションの主催者にも名前と作った人を見せて使わせる
  reason: 選んだ構成を主催者の全員が確かめて使えるようにする（requirements-sessions-channel-template.md）。中身まで見せる必要は無い
- id: profile.decision.channel-templates-read-audience
  status: accepted
  decision: 中身を直せるのは作った本人だけ、見られるのは本人と、本人が共有中の ID を渡した人だけにする。セッションに選んだテンプレートは、そのセッションの主催者にも名前と作った人を見せて使わせる
  reason: 共有は本人が始めて止められるので、渡したい相手にだけ見せられる（requirements-profile-channel-templates-share.md）。主催者には、選んだ構成を確かめて使えれば足りる
- id: profile.decision.channel-templates-presets-fixed
  status: accepted
  decision: 既定の3種はそのまま残し、直せないものとして複製だけできるようにする。中身も変えない
  reason: いま使っている人の構成を変えない。閲覧だけのチャンネルは自分のテンプレートで使える（Issue 40、2026-12-25 の決定）
- id: profile.decision.channel-templates-per-player-target
  status: superseded
  supersededBy: profile.decision.channel-templates-access-by-role
  decision: PLの数だけ作るチャンネルの対象は担当の PL だけにし、「全員」と「PL全員」は選べない
  reason: 番号の付いたチャンネルを全員に見せる使い方が見当たらず、選択肢が少ないほど間違えない（Issue 40、2026-12-25 の決定）
  rejected:
    - 画面モックのとおり「PL全員」も選べる: 番号ごとに分ける意味が無くなる
- id: profile.decision.channel-templates-count-limit
  status: accepted
  decision: 作られるチャンネルは PL が8人のときに25まで。超えるテンプレートは保存できない
  reason: Bot が1回の処理で Discord と DB を呼べる回数は50回までで、チャンネルのほかに約24回使う。画面モックの50では途中で失敗する（Issue 40、2026-12-25 の決定）
- id: profile.decision.channel-templates-twenty
  status: accepted
  decision: テンプレートは1人20件までにする
  reason: Discord の /channels で一度に出せる候補は25件までで、既定の3種と合わせて全部を出せる数にする
- id: profile.decision.channel-templates-text-required
  status: accepted
  decision: テキストチャンネルを1つ以上必須にする
  reason: セッションが終わったあとの削除のお知らせはテキストチャンネルに書く。1つも無いと知らせられず、チャンネルがずっと消えない
- id: profile.decision.channel-templates-drag
  status: accepted
  decision: 並べ替えはドラッグでもできるようにし、ドラッグには dnd-kit を使う。「上へ」「下へ」のボタンも残す
  reason: 画面モックのとおりの操作にする。タッチとキーボードの両方で動き、保守されているライブラリを使う（ユーザー確認 2026-12-28）
  rejected:
    - ボタンだけにする: 離れた位置へ動かすときに何度も押すことになる
    - ブラウザ標準のドラッグで作る: スマホの指の操作で動かない
- id: profile.decision.channel-templates-preview-count
  status: accepted
  decision: 見本の PL の人数は、ボタンで選ぶのではなく数の入力欄にし、最初は2にする
  reason: ユーザーの指定（2026-12-28）。範囲は、番号ごとのチャンネルを作る上限に合わせて1〜8にする
- id: profile.decision.channel-templates-conflict
  status: accepted
  decision: 別の画面で先に変わっていたら、後の保存を止めて知らせる。ログインし直したあとに戻した入力も、元にした版と比べる
  reason: 1回の保存でテンプレート全体を書き換えるので、黙って上書きすると先の変更がすべて消える
  rejected:
    - 後の保存で上書きする: PC とスマホの両方で開いていたときに、気づかないまま変更が消える
- id: profile.decision.channel-templates-note-to-ui
  status: superseded
  supersededBy: profile.decision.channel-templates-access-by-role
  decision: 権限は、GM・対象のPL・観戦者ができることの表から選ぶ。選択中はチェックマークだけで示し、地の色は変えない。名前・PLの数だけ作る・保存の状態の説明文は、実際にできる名前と短い状態の表示に替える
  reason: 文章ではなく画面の部品で伝える（ユーザー指示 2026-12-30）
- id: profile.decision.channel-templates-access-by-role
  status: accepted
  decision: 権限は PL と観戦者の2行に分け、それぞれ「編集」「閲覧」「非表示」から選ぶ。GM の行は出さない。PLの数だけ作るチャンネルでは PL の対象を担当の PL に決め、対象の欄を出さない。名前・PLの数だけ作る・保存の状態は、説明文ではなく、実際にできる名前と短い状態の表示で伝える
  reason: GM は全部のチャンネルに書き込めるので、選ぶものが無い。2行に分けると全部の組み合わせを作れて、表より分かりやすい。番号ごとに作るのに特定の PL だけを対象にする使い方は無い（ユーザー指示 2027-01-01）
  rejected:
    - GM・対象のPL・観戦者の表から3つの組み合わせを選ぶ: 観戦者だけに見せる、PL と観戦者で権限を変える、などが作れない
- id: profile.decision.channel-templates-settings-overlay
  status: accepted
  decision: PC の設定は、並びの横に狭い列で並べず、押したときに、保存の段も含む編集の面の手前へ広く重ねて開く。背景は覆わず、並びは開いたまま操作できる
  reason: 狭い列では権限の名前が折り返した。重なってもよいので見やすい幅を確保する（ユーザー指示 2026-12-30）。保存の段の後ろに回ると下の操作が切れるので、手前に重ねる（ユーザー指示 2026-12-30）。どの行の設定かを見ながら編集できるように、背景は覆わない
  rejected:
    - 右の列を広げる: 並びの行が狭くなり、名前と札が折り返す
```

## 10. 未決定事項

なし。
