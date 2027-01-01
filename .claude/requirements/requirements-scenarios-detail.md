# シナリオ詳細 要件定義書

- 状態: 検討中
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92
- 関連する計画: remove-intercepting-routes（6a40b053）、sessions-mock-redesign（9f8dc1de）、mock-consistency（5ef238c8）

## 1. 目的

シナリオを探している利用者が、1つのシナリオについて「遊ぶかどうか」「GM として回すかどうか」を、1つの画面で判断できるようにする。概要・人数・時間・評判（レビュー）・実際に遊ばれた様子（関連セッション・プレイ動画）を並べて見せ、気になったらお気に入りに入れ、遊んだらプレイ済みにし、回したくなったらそのまま募集を始められるようにする。

レビューは [requirements-scenarios-review.md](requirements-scenarios-review.md)、プレイ動画は [requirements-scenarios-video.md](requirements-scenarios-video.md) に分ける。一覧・検索、一覧と詳細の2ペインの切り替え・「一覧に戻る」・URL は [requirements-scenarios-browse.md](requirements-scenarios-browse.md) に書く。

## 2. 利用者と権限

表は概要で、約束の正本は下の criteria。レビューとプレイ動画、シナリオの編集の権限は、それぞれの文書の 2 に従う。

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 未ログイン | 詳細を見る（関連セッションは公開のものだけ） | お気に入り・プレイ済みにする、募集を始める（押すとログインを案内する） |
| ログイン済み（MEMBER） | 詳細を見る（関連セッションは公開のものと自分が参加しているもの）、自分のお気に入り・プレイ済みを切り替える、このシナリオで募集を始める | 他の利用者のお気に入り・プレイ済みを変える |
| 運営（MODERATOR） | MEMBER と同じ | MEMBER と同じ |

```criteria
- id: scenarios.detail.access.guest-can-view
  kind: behavior
  status: active
  statement: 未ログインの利用者が存在するシナリオの詳細を開くと、シナリオ名・基本情報・レビュー・関連セッション・プレイ動画の見出しが表示される
- id: scenarios.detail.access.guest-favorite-prompts-login
  kind: behavior
  status: active
  statement: 未ログインの利用者がお気に入りのボタンを押すと、「お気に入りに追加するにはログインが必要です。」とログインの案内が開き、ボタンの選択状態は変わらない
- id: scenarios.detail.access.guest-played-prompts-login
  kind: behavior
  status: active
  statement: 未ログインの利用者がプレイ済みのボタンを押すと、「プレイ済みにするにはログインが必要です。」とログインの案内が開き、ボタンの選択状態は変わらない
- id: scenarios.detail.access.guest-recruit-prompts-login
  kind: behavior
  status: active
  statement: 未ログインの利用者が「このシナリオで募集する」を押すと、募集の作成画面へは移動せず、「セッションを作成するにはログインが必要です。」とログインの案内が開き、ログインしたあとの戻り先がこのシナリオを指定した募集の作成画面になる
- id: scenarios.detail.access.preference-requires-login
  kind: authorization
  status: active
  statement: ログインしていない呼び出しでお気に入りまたはプレイ済みの保存を実行すると「ログインが必要です」のエラーを返し、記録は作られない
- id: scenarios.detail.access.own-preference-only
  kind: authorization
  status: active
  statement: ログイン済みの利用者が、他の利用者のお気に入り・プレイ済みの記録を作る・変える・消そうとすると、DB を直接呼んだ場合も拒否され、記録は変わらない
- id: scenarios.detail.access.guest-cannot-read-preferences
  kind: authorization
  status: active
  statement: ログインしていない呼び出しでは、誰がどのシナリオをお気に入り・プレイ済みにしたかを読めない。読めるのはシナリオごとのプレイ済みの人数だけ
- id: scenarios.detail.access.others-preference-hidden
  kind: behavior
  status: active
  statement: 詳細の画面には、閲覧者本人のお気に入り・プレイ済みの状態だけが表示され、他の利用者がこのシナリオをお気に入り・プレイ済みにしているかどうかは表示されない（人数を除く）
```

## 3. 範囲

### 対象

- シナリオ詳細（`/scenarios/{シナリオの ID}`）の本文: 見出し・操作欄・数値・概要・基本情報・タグ・目次・関連セッション・次回の開催
- お気に入りとプレイ済みの保存（一覧のカードのボタンと共通の約束）
- 「このシナリオで募集する」の導線
- 一覧から詳細を開いたときの見出しへのフォーカス

### 範囲外

- レビュー（[requirements-scenarios-review.md](requirements-scenarios-review.md)）
- プレイ動画（[requirements-scenarios-video.md](requirements-scenarios-video.md)）
- 一覧・検索、2ペインの切り替え・「一覧に戻る」・URL、一覧のカードのお気に入りボタンの見え方（[requirements-scenarios-browse.md](requirements-scenarios-browse.md)）
- シナリオの編集と、操作欄の「編集」ボタン（[requirements-scenarios-edit.md](requirements-scenarios-edit.md)）
- 募集の作成画面の中身（セッション作成の文書）
- 自分の経験シナリオの一覧（旧 v1 の US-504）。ユーザーページ・プロフィールの文書で扱う
- 「GMできる」「観戦済み」「所持」の経験の登録。DB に列はあるが、使う機能（招待候補など）を作るときに決める
- セッションの公開範囲そのもの（誰がどのセッションを読めるか）。セッションの文書で決める

## 4. 利用者の流れ

検索から来た利用者（遊ぶかどうかを決めたい）:

1. 一覧でシナリオを選び、詳細を開く
2. 見出しの下の数値（プレイ人数・想定時間・平均評価・プレイ済みの人数）と概要を見る
3. レビューで評判を確かめ、関連セッションとプレイ動画で遊ばれた様子を見る
4. 気になったらお気に入りに入れる
   - 未ログインならログインを案内される

GM をやりたい利用者:

1. 詳細の基本情報で、ハンドアウトの形式と配布元を確かめる
   - 配布元のリンクから配布ページを別タブで開く
2. 「このシナリオで募集する」を押し、このシナリオを指定した募集の作成画面へ移る

遊び終えた利用者:

1. 詳細を開き、プレイ済みにする
2. 関連セッションから当時のセッションを開いて振り返る

## 5. 機能要件

### 5.1 見出しと基本の表示

```criteria
- id: scenarios.detail.display.hero
  kind: behavior
  status: active
  statement: "詳細を開くと、シナリオ名が見出し（h1）に、システム名と、作者・登録した年月が「作者: {作者} ・ {年}年{月}月 登録」の形で表示される。作者が無いシナリオでは「{年}年{月}月 登録」だけを表示する"
- id: scenarios.detail.display.image
  kind: behavior
  status: active
  statement: シナリオに画像があれば見出しの上にその画像が表示され、無ければシステムの色の面に画像の代わりの印が表示される
- id: scenarios.detail.display.stats
  kind: behavior
  status: active
  statement: 見出しの下に、プレイ人数・想定時間・平均評価・プレイ済みの人数が並ぶ。プレイ人数・想定時間が上限と下限の両方とも未設定のとき、平均評価が無いときは、その値を「—」と表示する
- id: scenarios.detail.display.played-count
  kind: behavior
  status: active
  statement: プレイ済みの人数には、そのシナリオをプレイ済みにしている利用者の人数が、閲覧者がログインしているかにかかわらず「{人数}人」と表示される
- id: scenarios.detail.display.overview
  kind: behavior
  status: active
  statement: 説明文のあるシナリオでは「概要」の節に説明文が全文表示される。説明文が無い・空白だけのシナリオでは、概要の節も目次の項目も表示されない
- id: scenarios.detail.display.basic-info
  kind: behavior
  status: active
  statement: 「基本情報」の節に、システム・ハンドアウト（HOなし／公開HO／秘匿HO）・登録日が表示される。作者が空白でなければ作者も表示される
- id: scenarios.detail.display.distribution
  kind: behavior
  status: active
  statement: 配布 URL が http か https のシナリオでは、基本情報に「配布」の項目が表示され、配布元の名前（booth.pm とそのサブドメインは「BOOTH」、talto.cc は「TALTO」、それ以外は「外部サイト」）が配布ページを別タブで開くリンクになる。配布 URL が無い・http と https 以外のときは「配布」の項目を出さない
- id: scenarios.detail.display.distribution-action
  kind: behavior
  status: active
  statement: 配布 URL が http か https のシナリオでは、操作欄に配布ページを別タブで開くボタンが表示される。配布の項目が出ないシナリオでは表示されない
- id: scenarios.detail.display.tags
  kind: behavior
  status: active
  statement: タグの付いたシナリオでは「タグ」の節にタグが並ぶ。タグが無いシナリオでは、タグの節も目次の項目も表示されない
- id: scenarios.detail.display.toc
  kind: behavior
  status: active
  statement: 目次には、表示している節だけが「概要・基本情報・タグ・レビュー・関連セッション・プレイ動画」の順に並ぶ
- id: scenarios.detail.display.not-found
  kind: behavior
  status: active
  statement: 存在しないシナリオの ID で詳細を開くと、ページが見つからないことを示す画面が表示される
- id: scenarios.detail.display.focus-title-in-app
  kind: behavior
  status: active
  statement: 一覧からシナリオを選んで詳細を開くと、キーボードのフォーカスが詳細のシナリオ名の見出しに移る。URL を直接開いたとき・再読み込みしたときは、フォーカスを移さない
```

### 5.2 お気に入り

```criteria
- id: scenarios.detail.favorite.add
  kind: behavior
  status: active
  statement: ログイン済みの利用者が、お気に入りにしていないシナリオのお気に入りのボタンを押すと、ボタンが選択済みになる
- id: scenarios.detail.favorite.add-persists
  kind: behavior
  status: active
  statement: お気に入りにしたあとにページを再読み込みしても、お気に入りのボタンは選択済みのまま表示される
- id: scenarios.detail.favorite.remove
  kind: behavior
  status: active
  statement: ログイン済みの利用者が、お気に入りにしているシナリオのお気に入りのボタンを押すと、ボタンが未選択になる
- id: scenarios.detail.favorite.remove-persists
  kind: behavior
  status: active
  statement: お気に入りを外したあとにページを再読み込みしても、お気に入りのボタンは未選択のまま表示される
- id: scenarios.detail.favorite.immediate
  kind: behavior
  status: active
  statement: お気に入りのボタンを押すと、サーバーの応答を待たずに選択状態が変わる
- id: scenarios.detail.favorite.no-double-submit
  kind: behavior
  status: active
  statement: お気に入りのボタンを押してからサーバーの応答が返るまでに、もう一度押しても保存の操作は送られない
- id: scenarios.detail.favorite.list-follows
  kind: behavior
  status: active
  statement: 詳細でお気に入りを切り替えると、ページを移動しなくても、一覧の同じシナリオのカードのお気に入りの選択状態が同じ値になる
```

### 5.3 プレイ済み

```criteria
- id: scenarios.detail.played.toggle
  kind: behavior
  status: active
  statement: ログイン済みの利用者がプレイ済みのボタンを押すと、未選択なら選択済みに、選択済みなら未選択に変わる
- id: scenarios.detail.played.persists
  kind: behavior
  status: active
  statement: プレイ済みを切り替えたあとにページを再読み込みしても、プレイ済みのボタンは切り替えた後の状態で表示される
- id: scenarios.detail.played.count-follows
  kind: behavior
  status: active
  statement: プレイ済みにしたあとにページを再読み込みすると、プレイ済みの人数が1人増えて表示される。外したあとは1人減って表示される
- id: scenarios.detail.played.immediate
  kind: behavior
  status: active
  statement: プレイ済みのボタンを押すと、サーバーの応答を待たずに選択状態が変わる
- id: scenarios.detail.played.no-double-submit
  kind: behavior
  status: active
  statement: プレイ済みのボタンを押してからサーバーの応答が返るまでに、もう一度押しても保存の操作は送られない
```

### 5.4 このシナリオで募集する

```criteria
- id: scenarios.detail.recruit.link
  kind: behavior
  status: active
  statement: ログイン済みの利用者が「このシナリオで募集する」を押すと、このシナリオを指定した募集の作成画面へ移動する
```

### 5.5 関連セッションと次回の開催

```criteria
- id: scenarios.detail.sessions.visible-set
  kind: behavior
  status: active
  statement: 関連セッションには、このシナリオのセッションのうちキャンセルされていないものが表示される。未ログインの利用者には公開のセッションだけが、ログイン済みの利用者には公開のセッションと、自分が GM か参加者（参加をやめていない）のセッションが表示される
- id: scenarios.detail.sessions.order
  kind: behavior
  status: active
  statement: 関連セッションは、今後の日程のもの（開始が近い順）、日程が決まっていない未完了のもの、過去の日程のもの（新しい順）の順に並び、最大10件が表示される
- id: scenarios.detail.sessions.upcoming-boundary
  kind: behavior
  status: active
  statement: 開始時刻の決まったセッションは開始時刻ちょうどまでを、日付だけ決まったセッションはその日（日本時間）の終わりまでを、今後の日程として扱う。完了・キャンセルのセッションは今後の日程にしない
- id: scenarios.detail.sessions.row
  kind: behavior
  status: active
  statement: 関連セッションの各行は、日付・セッション名・GM のニックネーム・フェーズを表示し、押すとそのセッションの詳細へ移動する。今後の日程の行は開始時刻を「{時刻}〜」で、それ以外の行は「{人数}人参加」を表示する
- id: scenarios.detail.sessions.empty
  kind: behavior
  status: retired
  statement: 表示できる関連セッションが無いときは「このシナリオで初めてのセッションを開催してみませんか？」と、このシナリオを指定した募集の作成画面への導線が表示される
- id: scenarios.detail.sessions.none
  kind: behavior
  status: active
  statement: 表示できる関連セッションが無いときは「関連セッションはまだありません」と、このシナリオを指定した募集の作成画面への導線が表示される
- id: scenarios.detail.sessions.next
  kind: behavior
  status: active
  statement: 今後の日程の関連セッションがあるとき、「次回の開催」に、そのうち開始がいちばん近いセッションの開始時刻・日付・セッション名・参加者の人数（定員があれば「{人数} / {定員}人」）が表示され、セッション名からそのセッションの詳細へ移動できる。無いときは「次回の開催」を表示しない
```

## 6. 業務ルールと不変条件

```criteria
- id: scenarios.detail.preference.one-per-user
  kind: invariant
  status: active
  statement: 同じ利用者が同じシナリオに持つお気に入り・プレイ済みの記録は1件まで。どの経路から2件目を作ろうとしても作られない
- id: scenarios.detail.preference.independent
  kind: invariant
  status: active
  statement: お気に入りを切り替えてもプレイ済みの状態は変わらず、プレイ済みを切り替えてもお気に入りの状態は変わらない
- id: scenarios.detail.preference.cascade-scenario-deleted
  kind: invariant
  status: active
  statement: シナリオを削除すると、そのシナリオのお気に入り・プレイ済みの記録もすべて削除される
- id: scenarios.detail.preference.cascade-user-deleted
  kind: invariant
  status: active
  statement: 利用者を削除すると、その利用者のお気に入り・プレイ済みの記録もすべて削除される
- id: scenarios.detail.preference.scenario-must-exist
  kind: invariant
  status: active
  statement: 存在しないシナリオへのお気に入り・プレイ済みの記録は、どの経路からも作られない
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

表は概要で、約束の正本は下の criteria。

| 入力項目 | 条件 | 違反したときの扱い |
|---------|------|-------------------|
| シナリオの ID（お気に入り・プレイ済みの保存） | 存在するシナリオ | 記録は作らない（正本は 6 の `scenarios.detail.preference.scenario-must-exist`） |

```criteria
- id: scenarios.detail.error.favorite-reverts
  kind: behavior
  status: retired
  statement: お気に入りの保存に失敗すると、ボタンの選択状態が押す前に戻り、画面上部のメッセージで「お気に入りを保存できませんでした」と表示され、もう一度押せる
- id: scenarios.detail.error.favorite-failure-reverts
  kind: behavior
  status: active
  statement: お気に入りの保存に、ログインが切れていたこと以外の理由で失敗すると、ボタンの選択状態が押す前に戻り、画面上部のメッセージで「お気に入りを保存できませんでした」と表示され、もう一度押せる
- id: scenarios.detail.error.played-reverts
  kind: behavior
  status: retired
  statement: プレイ済みの保存に失敗すると、ボタンの選択状態が押す前に戻り、画面上部のメッセージで「プレイ済みを保存できませんでした」と表示され、もう一度押せる
- id: scenarios.detail.error.played-failure-reverts
  kind: behavior
  status: active
  statement: プレイ済みの保存に、ログインが切れていたこと以外の理由で失敗すると、ボタンの選択状態が押す前に戻り、画面上部のメッセージで「プレイ済みを保存できませんでした」と表示され、もう一度押せる
- id: scenarios.detail.error.preference-answer-lost
  kind: behavior
  status: active
  statement: お気に入りまたはプレイ済みの保存で、通信が途切れてサーバーの応答を受け取れないと、ボタンは押したあとの選択状態のまま同じ保存を裏で送り直し、成功が届けば何も知らせない
- id: scenarios.detail.error.preference-no-answer
  kind: behavior
  status: active
  statement: お気に入りまたはプレイ済みの保存を送り直しても応答を受け取れないと、ボタンの選択状態が押す前に戻り、画面上部のメッセージで「サーバーに接続できず、（お気に入り・プレイ済み）を保存できたか確認できませんでした」と表示される
- id: scenarios.detail.error.load-failed
  kind: behavior
  status: active
  statement: シナリオの読み込みに失敗すると、ページが見つからない画面ではなく「シナリオを読み込めませんでした」と再読み込みの導線が表示される
- id: scenarios.detail.error.sessions-load-failed
  kind: behavior
  status: retired
  statement: 関連セッションの読み込みに失敗すると、関連セッションの節に「読み込めませんでした」と表示され、0件のときの表示は出さない
- id: scenarios.detail.error.sessions-load-failed-named
  kind: behavior
  status: active
  statement: 関連セッションの読み込みに失敗すると、関連セッションの節に「関連セッションを読み込めませんでした」と表示され、0件のときの表示は出さない
- id: scenarios.detail.error.section-retry
  kind: behavior
  status: active
  statement: 関連セッション・レビュー・プレイ動画の読み込みに失敗すると、その節に「再試行」のボタンが表示され、押すとサーバーから読み直され、読み込めたらその節の見出しへフォーカスが移る
- id: scenarios.detail.error.preference-load-failed
  kind: behavior
  status: active
  statement: ログイン済みの利用者の自分のお気に入り・プレイ済みの読み込みに失敗すると、お気に入りとプレイ済みのボタンは未選択として表示されず、読み込めなかったことが表示される
- id: scenarios.detail.error.played-count-load-failed
  kind: behavior
  status: active
  statement: プレイ済みの人数の読み込みに失敗すると、プレイ済みの人数は「0人」ではなく「—」と表示される
- id: scenarios.detail.error.preference-reason
  kind: behavior
  status: retired
  statement: お気に入りまたはプレイ済みの保存が、ログインが切れていたか利用者を確認できなかったために失敗すると、画面上部のメッセージで、保存できなかったことに続けてその理由（requirements-auth-viewer.md の 7 の文言）が表示される
- id: scenarios.detail.error.preference-unconfirmed
  kind: behavior
  status: active
  statement: お気に入りまたはプレイ済みの保存が、利用者を確認できなかったために失敗すると、画面上部のメッセージで、保存できなかったことに続けてその理由（requirements-auth-viewer.md の 7 の文言）が表示される
```

## 8. 非機能要件

```criteria
- id: scenarios.detail.a11y.toggle-pressed
  kind: constraint
  status: active
  statement: お気に入りとプレイ済みのボタンのアクセシブル名は、選択状態にかかわらずそれぞれ「お気に入り」「プレイ済み」で、選択済みかどうかは aria-pressed の true と false で伝える
- id: scenarios.detail.a11y.pending-keeps-focus
  kind: constraint
  status: active
  statement: 保存中のお気に入りとプレイ済みのボタンは aria-disabled="true" と aria-busy="true" になり、キーボードのフォーカスはボタンに残る
- id: scenarios.detail.a11y.external-links
  kind: constraint
  status: active
  statement: 配布ページを開くボタンのアクセシブル名は「配布ページを開く」、基本情報の配布元のリンクのアクセシブル名は「{配布元の名前}（別タブで開く）」
- id: scenarios.detail.a11y.loading
  kind: constraint
  status: active
  statement: 詳細を読み込んでいる間、スクリーンリーダーに「シナリオの詳細を読み込み中」が状態として1回伝えられ、読み込み中の形（骨組み）は読み上げない
- id: scenarios.detail.a11y.no-violations
  kind: constraint
  status: active
  statement: 読み込みを終えたシナリオ詳細に、色のコントラストを除く axe のアクセシビリティ違反が無い
- id: scenarios.detail.a11y.login-dialog
  kind: constraint
  status: active
  statement: 未ログインの利用者に出すログインの案内のダイアログは、開いている間はフォーカスがダイアログの中に留まり、Escape で閉じられ、閉じると開いたボタンにフォーカスが戻り、ダイアログにアクセシブル名がある
- id: scenarios.detail.a11y.error-announced
  kind: constraint
  status: active
  statement: お気に入り・プレイ済みの保存の失敗を知らせるシステムメッセージは、スクリーンリーダーに読み上げられる
```

## 9. 決定事項

```decisions
- id: scenarios.decision.detail-always-two-pane
  status: accepted
  decision: 詳細の URL は、一覧から開いても直接開いても再読み込みしても、同じ2ペインの画面で表示する。見出しへのフォーカスとスライドインは、一覧から開いたときだけ行う
  reason: 横取りのルートでは、画面内の遷移と直開きで見た目が変わり、/scenarios/new が詳細として横取りされて404になったため（計画 remove-intercepting-routes（6a40b053））
  rejected:
    - 一覧から開いたときだけ2ペイン、直開きは単独ページ: 同じ URL で見た目が変わる
- id: scenarios.decision.detail-inline-actions
  status: accepted
  decision: 詳細の操作（募集する・お気に入り・プレイ済み・配布ページ）は、見出しの下の操作欄に並べる。右下の FAB のメニューは使わない
  reason: FAB を全画面で1つに統合したとき、シナリオ詳細の操作はページ内のボタンに移すと決めたため（requirements-fab-redesign.md）
  rejected:
    - 右下の FAB に詳細の操作を並べる（旧 v1 §10.3）: FAB の統合で廃止した
- id: scenarios.decision.detail-no-share
  status: accepted
  decision: 詳細の URL をコピーする「シェア」の操作は置かない
  reason: ブラウザの URL の共有で足り、FAB の廃止のあと要望も無いため
- id: scenarios.decision.detail-overview-full
  status: accepted
  decision: 概要は3行で畳まず、全文を表示する
  reason: 概要は遊ぶかどうかを決める主な材料で、畳むと押す手間が増えるため。画面モックも全文を出している
  rejected:
    - 3行で畳み「続きを読む」で開く（旧 v1 §10.4）: 判断の材料を隠す
- id: scenarios.decision.detail-related-sessions-all-phases
  status: accepted
  decision: 関連セッションには、完了したものに限らず、キャンセル以外のすべてのフェーズのセッションを出し、今後の日程を先に並べる。今後の日程のうち最も近いものを「次回の開催」として右の列に出す
  reason: 詳細を見た人がこれから参加できるセッションを見つけられるようにするため。振り返りに使う過去のセッションも同じ一覧の後ろに残る
  rejected:
    - 完了したセッションだけを出す（旧 v1 §10.5）: これから遊べるセッションが見つからない
- id: scenarios.decision.detail-related-sessions-exclude-creator
  status: accepted
  decision: ログイン済みの利用者に見せる関連セッションは、全体公開のものと、自分が GM か参加者（参加をやめていない）のものだけにする。自分が作成しただけ（GM でも参加者でもない）のセッションは、全体公開でなければ出さない
  reason: 関連セッションに出す範囲（scenarios.detail.sessions.visible-set）と今の画面をそのまま保つため。DB は作成者にも読ませているが（supabase/migrations/0034）、画面には出さない（2026-12-19 のユーザーの判断）
- id: scenarios.decision.detail-guest-prompt
  status: accepted
  decision: 未ログインの利用者にも、お気に入り・プレイ済み・募集の操作を表示し、押すとログインを案内する
  reason: ほかの画面と同じ形にし、ログインすれば何ができるかを見せるため
  rejected:
    - 未ログインには操作を出さない: ログインする理由が伝わらない
- id: scenarios.decision.detail-favorite-shared
  status: accepted
  decision: お気に入りの保存と失敗の表示は、詳細のボタンと一覧のカードのボタンで同じ仕組みを使う。保存の約束はこの文書に書き、カードのボタンの見え方は一覧の文書に書く
  reason: 同じ記録を2つの場所から切り替えるので、結果と失敗の表示をそろえるため
- id: scenarios.decision.detail-preference-readable-when-logged-in
  status: accepted
  decision: ログイン済みの利用者は、DB から他の利用者のお気に入り・プレイ済みの記録も読める。未ログインには読ませず、シナリオごとのプレイ済みの人数だけを返す
  reason: セッションの招待候補を出すときに、他の利用者の経験を読むため（supabase/migrations/0028_enable_rls_on_public_tables.sql の user_scenario_preferences_select）。詳細の画面は他の利用者のお気に入りを表示しない
  rejected:
    - お気に入りは本人だけに読ませる: 2026-12-19 のユーザーの判断で、今のままにした
- id: scenarios.decision.detail-load-failure-distinct
  status: accepted
  decision: シナリオ本体の読み込みに失敗したら、見つからない画面ではなく読み込めなかったことと再読み込みの導線を出す。節ごとの読み込みに失敗したら、その節に「〜を読み込めませんでした」と「再試行」を出し、0件の表示と区別する
  reason: 0件と失敗が同じに見えると、レビューや関連セッションが無いと誤解させる。自分のお気に入りの読み取りの失敗が未選択に見えると、押したときに逆の状態を保存してしまう
  rejected:
    - 失敗を0件・未選択として表示する（以前の実装）: 誤解と誤った保存を招く
- id: scenarios.decision.detail-preference-error-system-message
  status: accepted
  decision: お気に入りとプレイ済みの保存に失敗したら、押す前の状態に戻し、画面上部のシステムメッセージで知らせる。ログインが切れていたときは、代わりにログインの案内を開く（[requirements-common-login-expired.md](requirements-common-login-expired.md)）
  reason: 同じ「詳細の操作の保存に失敗した」を同じ形で見せるため。一覧のカードにはボタンの近くに文を置く余地が無い
  rejected:
    - プレイ済みだけボタンの下に文を出す: 同じ意味の失敗が2つの形になる
```

## 10. 未決定事項

なし
