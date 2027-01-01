# チャンネル構成テンプレートの共有 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 （ChannelTemplateShare）
- 関連する計画: session-channel-template（41a14a7）、resend-in-background（dafbdf5a）

## 1. 目的

自分で組んだチャンネル構成を、GM 仲間にリンクか ID で渡し、受け取った人が自分のテンプレートとして使えるようにする。

## 2. 利用者と権限

テンプレートの作成・編集・削除は [requirements-profile-channel-templates.md](requirements-profile-channel-templates.md) が持つ。

```criteria
- id: profile.channel-templates-share.access.guest-login-required
  kind: behavior
  status: active
  statement: 未ログインの利用者が共有リンクを開くと、ログインの案内が表示され、ログインすると、そのテンプレートの内容が表示される
- id: profile.channel-templates-share.access.owner-only
  kind: authorization
  status: active
  statement: テンプレートを作った人でない利用者が、DB を直接呼んだ場合も含めて共有を始める・止める操作をすると拒否され、共有の状態は変わらない
- id: profile.channel-templates-share.access.shared-only
  kind: authorization
  status: active
  statement: 共有していないテンプレートの内容は、どの ID を指定しても返らず、共有中のテンプレートも、ID を指定せずに一覧として取り出すことはできない
```

## 3. 範囲

### 対象

- テンプレートごとの共有の開始と停止、リンクと ID のコピー
- リンクか ID からの、内容の確認と取り込み

### 範囲外

- フォロワーや全員への公開、共有されたテンプレートの検索
- 取り込んだあとに、元のテンプレートの変更を反映すること

## 4. 利用者の流れ

1. 作った人が、テンプレートの「共有」を開いて共有をオンにし、リンクか ID を渡す
2. 受け取った人が、リンクを開くか、「リンク・ID から取り込む」にリンクか ID を入れる
3. 内容を見て「自分のテンプレートに追加」を押す

## 5. 機能要件

```criteria
- id: profile.channel-templates-share.publish.start
  kind: behavior
  status: retired
  statement: 保存済みのテンプレートで共有をオンにすると、共有リンクと ID が表示され、それぞれをコピーできる。コピーに成功したボタンは、チェックマークの付いた「コピーしました」に変わる
- id: profile.channel-templates-share.publish.link-and-id
  kind: behavior
  status: active
  statement: 保存済みのテンプレートで共有をオンにすると、共有リンクと ID が表示され、それぞれをコピーできる。コピーに成功した印は、最後にコピーした方だけに付く
- id: profile.channel-templates-share.publish.stop-confirm
  kind: behavior
  status: active
  statement: 共有をオフにしようとすると、渡したリンクと ID が無効になることの確認が表示され、確定すると共有が止まり、取りやめると共有は続く
- id: profile.channel-templates-share.publish.unsaved-notice
  kind: behavior
  status: active
  statement: 保存していない変更があるテンプレートの共有リンクと ID を表示すると、未保存の変更は含まれないことが表示され、変更が無ければ表示されない
- id: profile.channel-templates-share.publish.badge
  kind: behavior
  status: active
  statement: 共有しているテンプレートには、自分のテンプレートの一覧と編集の画面で「共有中」の札が表示される
- id: profile.channel-templates-share.import.preview
  kind: behavior
  status: active
  statement: 共有中のテンプレートの共有リンクを開くか、リンクか ID を入力して「内容を見る」を押すと、テンプレートの名前・作った人の名前・チャンネルの一覧が表示される
- id: profile.channel-templates-share.import.add
  kind: behavior
  status: active
  statement: 内容を見て「自分のテンプレートに追加」を押すと、同じ名前とチャンネルのテンプレートが自分のテンプレートに保存され、その編集の画面が開く
- id: profile.channel-templates-share.import.id-format
  kind: behavior
  status: active
  statement: ID は、英字の大文字と小文字、区切りの「-」の有無、前後の空白が違っていても、同じ ID として扱われる
```

## 6. 業務ルールと不変条件

```criteria
- id: profile.channel-templates-share.rule.stop
  kind: invariant
  status: active
  statement: 共有をオフにすると、それまでのリンクと ID では内容を見られなくなり、もう一度オンにすると新しい ID になる
- id: profile.channel-templates-share.rule.copy-independent
  kind: invariant
  status: active
  statement: 取り込んだテンプレートは、元のテンプレートを直しても、消しても、共有を止めても変わらない
- id: profile.channel-templates-share.rule.latest-content
  kind: invariant
  status: active
  statement: 共有中のテンプレートを直して保存すると、リンクと ID は変わらず、見える内容は直したあとのものになる
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

```criteria
- id: profile.channel-templates-share.error.not-found
  kind: behavior
  status: active
  statement: 存在しない ID・共有を止めた ID・ID の形でない文字を入れると、どれも同じ「テンプレートが見つかりません。ID を確かめてください。」が表示され、入力は残る
- id: profile.channel-templates-share.error.limit-reached
  kind: behavior
  status: active
  statement: テンプレートが20件ある利用者が内容を見ると、追加のボタンの代わりに、上限に達していることが表示される
- id: profile.channel-templates-share.error.publish-failed
  kind: behavior
  status: active
  statement: 共有の開始か停止に失敗すると、共有の状態は元のままで、失敗したことが表示され、もう一度試せる
- id: profile.channel-templates-share.error.read-failed
  kind: behavior
  status: active
  statement: 内容の読み込みに失敗すると、入力を残したまま失敗したことが表示され、入力の誤りとしては示されず、もう一度送れる
- id: profile.channel-templates-share.error.import-failed
  kind: behavior
  status: active
  statement: 追加に失敗すると、内容の表示を保ったまま失敗したことが表示され、もう一度追加できる
- id: profile.channel-templates-share.error.answer-lost
  kind: behavior
  status: active
  statement: 操作を送ったあとに通信が途切れて応答を受け取れないと、待っている間の表示のまま同じ操作を裏で送り直し、済んでいればいつもの成功の表示になる
  conditions:
    - id: publish
      expectation: 共有の開始が済んでいるのに応答だけが途切れたとき、裏で送り直し、成功の表示になる
    - id: stop
      expectation: 共有の停止が済んでいるのに応答だけが途切れたとき、裏で送り直し、成功の表示になる
    - id: import
      expectation: テンプレートの追加が済んでいるのに応答だけが途切れたとき、裏で送り直し、成功の表示になる
- id: profile.channel-templates-share.error.no-answer
  kind: behavior
  status: active
  statement: 送り直しても応答を受け取れないと、「サーバーに接続できず、（操作）できたか確認できませんでした」と表示され、もう一度実行できる
  conditions:
    - id: publish
      expectation: スイッチがオフに戻り、「サーバーに接続できず、テンプレートを共有できたか確認できませんでした」と表示され、もう一度試せる
    - id: stop
      expectation: 確認のダイアログに「サーバーに接続できず、共有を止められたか確認できませんでした」と表示され、もう一度試せる
    - id: import
      expectation: 内容の表示を保ったまま「サーバーに接続できず、テンプレートを追加できたか確認できませんでした」と表示され、もう一度追加できる
```

## 8. 非機能要件

```criteria
- id: profile.channel-templates-share.limit.unguessable
  kind: constraint
  status: active
  statement: ID は、見分けにくい文字（I・L・O・U）を除く英数字32種から無作為に選んだ12文字で、連番や利用者の ID から作られない
```

## 9. 決定事項

```decisions
- id: profile.decision.channel-templates-share-link
  status: accepted
  decision: 共有は、リンクか ID を知っている人にだけ渡す形にする
  reason: 渡したい相手にだけ渡せ、Discord にも貼れる。ID の入力でも取り込めるようにする（ユーザー確認 2026-12-31）
  rejected:
    - フォロワーに見せる: フォローしていない相手に渡せない
    - 全員に公開する: 検索の画面と、不適切な名前への対応が要る
- id: profile.decision.channel-templates-share-copy
  status: accepted
  decision: 受け取った人のテンプレートは、元とつながらない写しにする
  reason: 元の人が直したり消したりしたときに、受け取った人の卓の構成が知らないうちに変わらない
- id: profile.decision.channel-templates-share-stop-confirm
  status: accepted
  decision: 共有をオフにするときだけ確認を出し、オンにするときは出さない
  reason: オフにすると渡したリンクと ID は二度と使えず、オンに戻しても元に戻らない（ユーザー確認 2027-01-01）
- id: profile.decision.channel-templates-share-copy-mark
  status: accepted
  decision: コピーは入力欄の右端のアイコンのボタンで行い、成功の印は最後にコピーした方だけに付ける（publish.start を publish.link-and-id に置き換える）
  reason: 2つとも成功の印が残ると、いまクリップボードに入っているのがどちらか分からない（ユーザー確認 2027-01-01）
```

## 10. 未決定事項

なし。
