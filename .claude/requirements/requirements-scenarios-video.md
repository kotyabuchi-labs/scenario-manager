# シナリオのプレイ動画 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 （「プレイ動画の節」「プレイ動画のダイアログ」「プレイ動画のダイアログの状態」ボード）
- 関連する計画: scenario-video-register（b984e343）

## 1. 目的

シナリオを遊ぶかどうか迷っている利用者や、遊び終えて振り返りたい利用者に、そのシナリオを実際に遊んだセッションの録画（プレイ動画）を見せる。動画のサムネイルはネタバレになりうるので、登録した人が「ネタバレあり」にした動画は、見る人が自分で開くまで隠す。

シナリオ詳細の画面全体の約束は [requirements-scenarios-detail.md](requirements-scenarios-detail.md) に書く。

## 2. 利用者と権限

表は概要で、約束の正本は下の criteria。動画を読める範囲は、動画が紐づいたセッションを読める範囲に合わせる（セッションの閲覧の権限は [requirements-sessions.md](requirements-sessions.md) の `sessions.access.*`）。

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 未ログイン | 公開のセッションの動画を見る | 動画を登録する |
| ログイン済み（MEMBER） | 読めるセッションの動画を見る。完了したセッションの関係者（主催者・GM・参加が確定した PL と観戦者）なら、そのセッションの動画を登録する。自分が登録した動画を削除する | 関係者でないセッションの動画を登録する、ほかの人が登録した動画を削除する、登録した動画の内容を書き換える |
| 運営（MODERATOR） | MEMBER と同じ | MEMBER と同じ |

```criteria
- id: scenarios.video.access.follows-session
  kind: behavior
  status: active
  statement: シナリオ詳細のプレイ動画には、紐づいたセッションを閲覧者が読める動画だけが表示される。読めないセッションの動画は表示されない
- id: scenarios.video.access.read-follows-session
  kind: authorization
  status: active
  statement: 紐づいたセッションを読めない利用者は、DB を直接呼んでもその動画を読めない
- id: scenarios.video.access.register-entry
  kind: behavior
  status: active
  statement: このシナリオの完了したセッションの関係者（主催者・GM・参加が確定した PL と観戦者）にだけ、プレイ動画の節に「動画を登録」が表示される
- id: scenarios.video.access.register-participant-only
  kind: authorization
  status: active
  statement: 完了したセッションの関係者（主催者・GM・参加が確定した PL と観戦者）でない利用者が、そのセッションの動画を登録しようとすると、DB を直接呼んだ場合も拒否され、動画は保存されない
- id: scenarios.video.access.register-as-self
  kind: authorization
  status: active
  statement: ほかの利用者を登録した人とする動画、完了していないセッションの動画、紐づけるセッションと違うシナリオの動画を登録しようとすると、DB を直接呼んだ場合も拒否され、動画は保存されない
- id: scenarios.video.access.delete-entry
  kind: behavior
  status: active
  statement: 動画の「削除」は、その動画を登録した本人が見たときだけ表示される
- id: scenarios.video.access.delete-own-only
  kind: authorization
  status: active
  statement: ほかの利用者が登録した動画を削除しようとすると、DB を直接呼んだ場合も拒否され、動画は残る
- id: scenarios.video.access.no-edit
  kind: authorization
  status: active
  statement: 登録した本人を含むどの利用者も、登録した動画の内容を DB を直接呼んで書き換えることはできない
```

## 3. 範囲

### 対象

- シナリオ詳細のプレイ動画の節: 一覧・ネタバレの隠し方・空のときの表示
- プレイ動画の登録と、登録した本人による削除（Issue #20）

### 範囲外

- セッションの閲覧の権限（[requirements-sessions.md](requirements-sessions.md)）
- 動画の登録を知らせる通知の届け先と文言（[requirements-notifications.md](requirements-notifications.md) の `notifications.create.video-registered`・`notifications.display.video-registered`）
- 登録した動画の内容の編集。間違えたときは、削除して登録し直す
- YouTube とニコニコ動画のほかのサイトの動画の登録
- 終わったセッションの画面からの登録の導線（セッションの履歴の文書）

## 4. 利用者の流れ

見る人:

1. シナリオ詳細のプレイ動画の節で、新しい順に並んだ動画を見る
2. ネタバレありの動画は、サムネイルの代わりに「ネタバレ表示」が出ているので、見てよければ押して開く
   - 見出しの横の「ネタバレ表示」のスイッチで、全部のネタバレありの動画をまとめて開く・隠す
3. 動画のサムネイルかタイトルを押し、動画を別タブで開く

登録する人:

1. 完了したセッションの関係者が、シナリオ詳細の「動画を登録」を押す
2. 動画の URL とタイトルを入れ、紐づけるセッションを選び、サムネイルがネタバレになるなら「ネタバレあり」にして登録する
   - 登録済みの動画や、対応していない URL なら、URL の欄の下に理由が出る
3. 同じセッションのほかの関係者に通知が届く
4. 間違えたときは、自分が登録した動画を「削除」で消す

## 5. 機能要件

### 5.1 動画の一覧

```criteria
- id: scenarios.video.list.order
  kind: behavior
  status: active
  statement: プレイ動画は、登録が新しい順に最大20件表示される
- id: scenarios.video.list.row
  kind: behavior
  status: active
  statement: 各動画の行に、サムネイル（YouTube の動画はその動画のサムネイル、それ以外は再生の印）と、登録した利用者のニックネーム（その利用者の詳細へのリンク）が表示される
- id: scenarios.video.list.open
  kind: behavior
  status: active
  statement: 動画の行のサムネイルかタイトルを押すと、その動画が別タブで開く
- id: scenarios.video.list.title
  kind: behavior
  status: retired
  statement: 各動画の行に、その動画の配信先でのタイトルが表示される
- id: scenarios.video.list.entered-title
  kind: behavior
  status: active
  statement: 各動画の行に、登録した人が入力したタイトルが表示される。ネタバレありの動画でも、タイトルは開く前から表示される
- id: scenarios.video.list.empty
  kind: behavior
  status: active
  statement: 表示できる動画が無いシナリオでは「まだプレイ動画がありません」が表示される
- id: scenarios.video.list.load-failed
  kind: behavior
  status: retired
  statement: プレイ動画の読み込みに失敗すると、プレイ動画の節に「読み込めませんでした」と表示され、0件のときの表示は出さない
- id: scenarios.video.list.load-failed-named
  kind: behavior
  status: active
  statement: プレイ動画の読み込みに失敗すると、プレイ動画の節に「プレイ動画を読み込めませんでした」と表示され、0件のときの表示は出さない
- id: scenarios.video.list.platform
  kind: behavior
  status: active
  statement: YouTube とニコニコ動画の動画の行には、配信元の名前（「YouTube」「ニコニコ動画」）が表示される
```

### 5.2 ネタバレ

```criteria
- id: scenarios.video.spoiler.covered
  kind: behavior
  status: active
  statement: 登録した人がネタバレありにした動画は、サムネイルの代わりに「ネタバレ表示」のボタンが表示され、サムネイルの部分は動画へのリンクにならない。ネタバレなしの動画は最初からサムネイルが表示される
- id: scenarios.video.spoiler.reveal-one
  kind: behavior
  status: active
  statement: ネタバレありの動画の「ネタバレ表示」を押すと、その動画のサムネイルが表示されて動画へのリンクになる。ほかのネタバレありの動画は隠れたまま
- id: scenarios.video.spoiler.switch
  kind: behavior
  status: active
  statement: ネタバレありの動画が1件以上あるとき、見出しの横に「ネタバレ表示」のスイッチが表示される。全部のネタバレありの動画が開いていればオン、そうでなければオフで、オンにすると全部を開き、オフにすると全部を隠す。ネタバレありの動画が無いときはスイッチを表示しない
- id: scenarios.video.spoiler.not-persisted
  kind: behavior
  status: active
  statement: ネタバレありの動画を開いたあとにページを再読み込みすると、その動画はまた隠れた状態で表示される
```

### 5.3 登録

```criteria
- id: scenarios.video.register.form
  kind: behavior
  status: active
  statement: 「動画を登録」を押すと、動画の URL、タイトル、紐づけるセッション、ネタバレありかどうかを入力するフォームが開く
- id: scenarios.video.register.session-choices
  kind: behavior
  status: active
  statement: 紐づけるセッションの選択肢には、自分が関係者である、このシナリオの完了したセッションだけが開催日の新しい順に並び、フォームを開いたときはいちばん新しいセッションが選ばれている
- id: scenarios.video.register.title-count
  kind: behavior
  status: active
  statement: 登録のフォームのタイトルの欄の下に、入力した文字数と上限が「{文字数} / 100」の形で表示され、入力に合わせて変わる
- id: scenarios.video.register.shows
  kind: behavior
  status: active
  statement: 動画を登録すると、サーバーの応答を待たずにフォームが閉じ、プレイ動画の一覧の先頭にその動画が表示される
- id: scenarios.video.register.persists
  kind: behavior
  status: active
  statement: 動画を登録したあとにページを再読み込みしても、登録した動画がプレイ動画の一覧に表示される
```

### 5.4 削除

```criteria
- id: scenarios.video.delete.confirm
  kind: behavior
  status: active
  statement: 自分が登録した動画の「削除」を押すと確認のダイアログが開き、確定するまで動画は削除されない。キャンセルすると動画はそのまま残る
- id: scenarios.video.delete.removes
  kind: behavior
  status: active
  statement: 確認のダイアログで削除を確定すると、サーバーの応答を待たずに、その動画が一覧から消える
- id: scenarios.video.delete.persists
  kind: behavior
  status: active
  statement: 動画を削除したあとにページを再読み込みすると、その動画は一覧に表示されない
```

## 6. 業務ルールと不変条件

```criteria
- id: scenarios.video.resend-single
  kind: invariant
  status: active
  statement: 同じ ID の登録を何度送っても、動画は1件だけで、成功が返る。同じ ID の行がほかの利用者のものなら、その行は変わらず、ID の重なりとして拒否される
- id: scenarios.video.unique-url
  kind: invariant
  status: retired
  statement: 同じ URL の動画は、シナリオ・セッションをまたいで1件まで。どの経路から2件目を保存しようとしても保存されない
- id: scenarios.video.unique-video
  kind: invariant
  status: active
  statement: 同じ動画（配信サイトと動画の ID が同じもの）は、シナリオ・セッションをまたいで1件まで。URL の書き方（短縮 URL、スマホ用の URL、再生位置などの追加の指定）が違っても、どの経路から2件目を保存しようとしても保存されない
- id: scenarios.video.supported-sites
  kind: invariant
  status: active
  statement: 保存できるのは YouTube とニコニコ動画の、動画を1件指す URL だけ。どの経路からも、それ以外の URL は保存されない
- id: scenarios.video.cascade.scenario-deleted
  kind: invariant
  status: active
  statement: シナリオを削除すると、そのシナリオの動画もすべて削除される
- id: scenarios.video.cascade.session-deleted
  kind: invariant
  status: active
  statement: 動画が紐づいたセッションを削除すると、その動画も削除される
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

表は概要で、約束の正本は下の criteria と、6 の `scenarios.video.unique-video`・`scenarios.video.supported-sites`。

| 入力項目 | 条件 | 違反したときの扱い |
|---------|------|-------------------|
| 動画の URL | 必須。YouTube かニコニコ動画の、登録されていない動画の URL | 欄の下に理由を出し、登録しない |
| タイトル | 必須。100文字まで | 欄の下に理由を出し、登録しない |
| セッション | 必須。自分が関係者である完了したセッション | 登録しない |

```criteria
- id: scenarios.video.validation.title-length
  kind: constraint
  status: active
  statement: 動画のタイトルは1文字以上100文字まで。空（空白だけを含む）か101文字以上のタイトルの動画は、サーバーが受け付けず保存されない
- id: scenarios.video.validation.title-message
  kind: behavior
  status: active
  statement: タイトルが空のまま登録しようとすると「タイトルを入力してください」、101文字以上なら「タイトルは100文字以内で入力してください」とタイトルの欄の下に表示され、送信されない
- id: scenarios.video.validation.url-message
  kind: behavior
  status: active
  statement: URL が空か、YouTube かニコニコ動画の動画の URL でないまま登録しようとすると「YouTube かニコニコ動画の、動画の URL を入力してください」と URL の欄の下に表示され、送信されない
- id: scenarios.video.register.duplicate-message
  kind: behavior
  status: active
  statement: 既に登録されている動画を登録しようとすると、一覧が送信の前に戻り、入力を保ったフォームの URL の欄の下に「この動画は既に登録されています」と表示される
- id: scenarios.video.error.register-failed
  kind: behavior
  status: retired
  statement: 動画の登録に失敗すると、一覧が送信の前に戻り、入力を保ったフォームに「動画を登録できませんでした。時間をおいてもう一度お試しください。」と表示され、もう一度送信できる
- id: scenarios.video.error.register-failed-plain
  kind: behavior
  status: active
  statement: 動画の登録に失敗すると、一覧が送信の前に戻り、入力を保ったフォームに「動画を登録できませんでした」と表示され、もう一度送信できる
- id: scenarios.video.error.register-unknown
  kind: behavior
  status: retired
  statement: 動画の登録で、通信が途切れてサーバーの応答を受け取れないと、一覧が送信の前に戻り、入力を保ったフォームに「動画を登録できたか確認できませんでした。もう一度試しても直らないときは、ページを再読み込みして確かめてください。」と表示される
- id: scenarios.video.error.register-unconfirmed
  kind: behavior
  status: retired
  statement: 動画の登録で、通信が途切れてサーバーの応答を受け取れないと、一覧が送信の前に戻り、入力を保ったフォームに「動画を登録できたか確認できませんでした」と「一覧を確かめる」のボタンが表示され、もう一度送信もできる
- id: scenarios.video.error.register-check-list
  kind: behavior
  status: retired
  statement: 登録できたか確認できなかったフォームの「一覧を確かめる」を押すと、フォームが閉じて一覧がサーバーから読み直される。そのあと「動画を登録」を押すと、一覧にその動画が無ければ入力した内容が残ったフォームが開き、あれば空のフォームが開く
- id: scenarios.video.error.answer-lost
  kind: behavior
  status: active
  statement: 通信が途切れてサーバーの応答を受け取れないと、画面は送信中の表示のまま同じ操作を裏で送り直し、届いた応答のとおりに成功か失敗を表示する
  conditions:
    - id: register
      expectation: 登録の応答が途切れても、送り直しの応答が成功なら失敗を知らせず、失敗なら「動画を登録できませんでした」と入力を保ったフォームに表示する
    - id: delete
      expectation: 削除の応答が途切れると、送り直しであることを伝えて送る。成功の応答が届けば、動画は消えたままで失敗を知らせない
- id: scenarios.video.error.register-no-answer
  kind: behavior
  status: active
  statement: 動画の登録で、送り直しても応答を受け取れないと、一覧が送信の前に戻り、入力を保ったフォームに「サーバーに接続できず、動画を登録できたか確認できませんでした」と表示され、もう一度送信できる
- id: scenarios.video.error.delete-failed
  kind: behavior
  status: active
  statement: 動画の削除に失敗すると、動画が一覧の元の位置に戻り、画面上部のシステムメッセージで「動画を削除できませんでした」と表示される
- id: scenarios.video.error.delete-unknown
  kind: behavior
  status: retired
  statement: 動画の削除で、通信が途切れてサーバーの応答を受け取れないと、動画が一覧の元の位置に戻り、画面上部のシステムメッセージで「動画を削除できたか確認できませんでした。ページを再読み込みして確かめてください」と表示される
- id: scenarios.video.error.delete-unconfirmed
  kind: behavior
  status: retired
  statement: 動画の削除で、通信が途切れてサーバーの応答を受け取れないと、動画が一覧の元の位置に戻り、画面上部のシステムメッセージで「動画を削除できたか確認できませんでした」と「一覧を確かめる」のボタンが表示される
- id: scenarios.video.error.delete-check-list
  kind: behavior
  status: retired
  statement: 削除できたか確認できなかった知らせの「一覧を確かめる」を押すと、知らせが消えて一覧がサーバーから読み直され、フォーカスがプレイ動画の節の見出しに移る
- id: scenarios.video.error.delete-no-answer
  kind: behavior
  status: active
  statement: 動画の削除で、送り直しても応答を受け取れないと、動画が一覧の元の位置に戻り、画面上部のシステムメッセージで「サーバーに接続できず、動画を削除できたか確認できませんでした」と表示される
- id: scenarios.video.submit.no-double-submit
  kind: behavior
  status: active
  statement: 登録と削除の送信中は、確定のボタンをもう一度押しても送信されない
  conditions:
    - id: register
      expectation: 登録の確定のボタンを続けて押しても、送信は1回になる
    - id: delete
      expectation: 削除の確定のボタンを続けて押しても、送信は1回になる
```

## 8. 非機能要件

```criteria
- id: scenarios.video.a11y.spoiler-button-name
  kind: constraint
  status: retired
  statement: 「ネタバレ表示」のボタンのアクセシブル名は「ネタバレ表示（{登録した利用者のニックネーム}の投稿、{一覧での順番}件目）」
- id: scenarios.video.a11y.spoiler-button-registrant
  kind: constraint
  status: active
  statement: 「ネタバレ表示」のボタンのアクセシブル名は「ネタバレ表示（{登録した利用者のニックネーム}の登録、{一覧での順番}件目）」
- id: scenarios.video.a11y.link-name
  kind: constraint
  status: retired
  statement: 動画のサムネイルとタイトルのリンクのアクセシブル名には、登録した利用者のニックネームと一覧での順番が「（{ニックネーム}の投稿、{順番}件目）」の形で含まれる
- id: scenarios.video.a11y.link-name-registrant
  kind: constraint
  status: active
  statement: 動画のサムネイルとタイトルのリンクのアクセシブル名には、登録した利用者のニックネームと一覧での順番が「（{ニックネーム}の登録、{順番}件目）」の形で含まれる
- id: scenarios.video.a11y.delete-button-name
  kind: constraint
  status: active
  statement: 動画の「削除」のボタンのアクセシブル名は「{タイトル}を削除」
- id: scenarios.video.a11y.dialog
  kind: constraint
  status: active
  statement: 登録のフォームと削除の確認のダイアログは、開いている間はフォーカスがダイアログの中に留まり、Escape で閉じられ、閉じると開いたボタンにフォーカスが戻り、ダイアログにアクセシブル名がある
- id: scenarios.video.a11y.focus-after-delete
  kind: constraint
  status: active
  statement: 動画を削除して行が消えると、フォーカスが次の動画の行に移る。次の行が無ければプレイ動画の節の見出しに移る
- id: scenarios.video.a11y.form-errors
  kind: constraint
  status: active
  statement: 登録のフォームの検証エラーは該当する入力欄に結び付けられ（aria-describedby と aria-invalid）、登録の失敗の文はスクリーンリーダーに読み上げられる
```

## 9. 決定事項

```decisions
- id: scenarios.decision.video-follow-session-visibility
  status: accepted
  decision: 動画を読める範囲は、動画が紐づいたセッションを読める範囲に合わせる
  reason: 公開範囲を絞ったセッションの録画が、セッションを読めない人に見えてしまわないようにするため（2026-12-19 のユーザーの判断）
  rejected:
    - 誰でも見える（以前の DB の設定）: 公開範囲を絞ったセッションの動画まで見える
- id: scenarios.decision.video-register-participants
  status: accepted
  decision: 動画を登録できるのは、このシナリオの完了したセッションの関係者（主催者・GM・参加が確定した PL と観戦者）だけにし、動画は必ずセッションに紐づける
  reason: 動画はセッションの記録として扱い、ネタバレの設定も登録した人が責任を持つため。録画や配信は、主催者や観戦者が受け持つこともある
  rejected:
    - プレイ済みにした人なら誰でも: セッションと紐づかない動画が増え、公開範囲を判断できない
- id: scenarios.decision.video-register-later
  status: superseded
  supersededBy: scenarios.decision.video-register-with-notification
  decision: 動画の登録は後回しにし（planned）、登録を参加者に知らせる通知と一緒に作る
  reason: "優先度が低く（Issue #20）、通知の文書でも動画の登録と一緒に作ると決めているため"
- id: scenarios.decision.video-register-with-notification
  status: accepted
  decision: 動画の登録と、登録を同じセッションの関係者に知らせるアプリ内の通知を一緒に作る。Discord の DM は送らない
  reason: 自分が映っている動画が載ったことに気づけるようにするため。DM は、開始前の案内や未提出の催促のように、気づくのが遅れると困るものに限っている
- id: scenarios.decision.video-entered-title
  status: accepted
  decision: 動画のタイトルは登録する人が入力する。ネタバレありの動画でもタイトルは隠さない
  reason: "配信サイトから取得すると、取得に失敗したときの扱いが増えるため（2026-12-25 のユーザーの判断、Issue #20）。タイトルは入力する人がネタバレを避けて書ける"
  rejected:
    - 配信サイトから自動で取得する: 外部への通信と、失敗・遅延・削除済みの動画の扱いが要る
- id: scenarios.decision.video-same-by-id
  status: accepted
  decision: 同じ動画かどうかは、配信サイトと動画の ID で比べる
  reason: "`youtu.be` と `youtube.com/watch` のような書き方の違いで、同じ動画が2件並ぶのを防ぐため（2026-12-25 のユーザーの判断、Issue #20）"
  rejected:
    - URL の文字列の一致で比べる: 短縮 URL や再生位置の指定が付いただけで別の動画になる
- id: scenarios.decision.video-sites
  status: accepted
  decision: 登録できるのは YouTube とニコニコ動画の動画だけにする
  reason: "動画の ID の形を確かめられるサイトに絞り、任意のサイトへのリンクを載せられないようにするため（2026-12-25 のユーザーの判断、Issue #20）"
- id: scenarios.decision.video-delete-own
  status: accepted
  decision: 動画を削除できるのは登録した本人だけにする。編集は作らない
  reason: "貼り間違いを直せるようにするため（2026-12-25 のユーザーの判断、Issue #20）。入力が4項目だけなので、編集は削除して登録し直せば足りる"
- id: scenarios.decision.video-unconfirmed-check-list
  status: superseded
  supersededBy: common.decision.error-answer-lost
  decision: 登録・削除の失敗の文は起きたことの1文だけにする。応答を受け取れず結果が分からないときは「一覧を確かめる」のボタンを出し、一覧を読み直して確かめてもらう
  reason: 「時間をおいて」は、どれだけ待つのかも、待てば直るのかも分からないため。次にすることはボタンや画面の状態で見せる（2027-01-01 のユーザーの判断）。応答が届かなくても登録や削除が済んでいることがあるので、できなかったとは言い切らない
  rejected:
    - 「時間をおいてもう一度お試しください」や「ページを再読み込みして確かめてください」を文で添える: 次にすることが画面から分からない
- id: scenarios.decision.video-registrant-label
  status: accepted
  decision: "動画の行では、登録した人を「登録: {ニックネーム}」と示し、「投稿者」とは書かない"
  reason: 動画を配信サイトに投稿した人と、このアプリに登録した人が違うことがあるため
- id: scenarios.decision.video-real-title
  status: superseded
  supersededBy: scenarios.decision.video-entered-title
  decision: 動画の行には、配信先での動画のタイトルを出す形にする。今のプラットフォーム名の表示は代わりの表示で、約束にしない
  reason: どの回・どの配信の動画かを、開く前に見分けられるようにするため。画面モックも本物のタイトルを出している
- id: scenarios.decision.video-spoiler-cover
  status: accepted
  decision: ネタバレありの動画は、サムネイルをぼかす代わりに、サムネイルの部分を「ネタバレ表示」のボタンで覆い、開くまで動画へのリンクにしない。開いた状態は保存しない
  reason: 開くまでサムネイルを一切見せず、ネタバレを避けたい人が不意に見ることを防ぐため。2026-12-19 に今の形をユーザーに示し、変えない判断になった
  rejected:
    - サムネイルを強めにぼかす（旧 v1 §10.6）: ぼかしでも色や構図が見える
- id: scenarios.decision.video-limit
  status: accepted
  decision: シナリオ詳細に出す動画は新しい順に20件までとし、続きの読み込みは作らない
  reason: 1つのシナリオで20件を超える見込みが無いため。2026-12-19 に今の形をユーザーに示し、変えない判断になった
- id: scenarios.decision.video-no-date-icon
  status: accepted
  decision: 動画の行に、動画の投稿日とプラットフォームのアイコンは出さない
  reason: 動画のタイトル（scenarios.video.list.entered-title）を出せば見分けられるため（2026-12-19 のユーザーの判断）
  rejected:
    - 投稿日とアイコンを出す（旧 v1 §9）: タイトルで見分けられるので要らない
```

## 10. 未決定事項

なし
