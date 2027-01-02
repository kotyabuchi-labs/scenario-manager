# シナリオのレビュー 要件定義書

- 状態: 検討中
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92
- 関連する計画: profile-mock-redesign（9934d3bf）、session-history-mock-redesign（2cea1c3b）、scenario-review-post（fa4e55bf）

## 1. 目的

シナリオを遊ぶかどうか迷っている利用者に、実際に遊んだ人の評判を見せる。遊んだ人は、ネタバレの無い感想と、ネタバレを含む感想を分けて書け、まだ遊んでいない読み手はネタバレを避けて読める。不快なレビューは、読み手が自分の画面から隠せる。

シナリオ詳細の画面全体の約束は [requirements-scenarios-detail.md](requirements-scenarios-detail.md)、ユーザー詳細に並ぶ自分のレビューの見え方はプロフィールの文書に書く。

## 2. 利用者と権限

表は概要で、約束の正本は下の criteria。

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 未ログイン | レビューを読む、ネタバレを開く、他の人のレビューを非表示にする（このブラウザだけ） | 投稿する（押すとログインを案内する） |
| ログイン済み（MEMBER） | 上に加えて、1つのシナリオに1件レビューを投稿する、自分のレビューを編集・削除する | 他の人のレビューを編集・削除する、他の人として投稿する |
| 運営（MODERATOR） | MEMBER と同じ | MEMBER と同じ |

```criteria
- id: scenarios.review.access.guest-can-read
  kind: behavior
  status: active
  statement: 未ログインの利用者がシナリオ詳細を開くと、そのシナリオのレビューの件数と、各レビューの投稿者名・評価・公開コメントが表示される
- id: scenarios.review.access.guest-write-prompts-login
  kind: behavior
  status: active
  statement: 未ログインの利用者が「レビューを書く」を押すと、投稿のフォームは開かず、ログインの案内が開く
- id: scenarios.review.access.post-requires-login
  kind: authorization
  status: active
  statement: ログインしていない呼び出しでレビューの投稿を実行すると拒否され、レビューは保存されない
- id: scenarios.review.access.own-post-only
  kind: authorization
  status: active
  statement: ログイン済みの利用者が、他の利用者を投稿者としてレビューを保存しようとすると、DB を直接呼んだ場合も拒否され、レビューは保存されない
- id: scenarios.review.access.others-not-editable
  kind: authorization
  status: active
  statement: ログイン済みの利用者が、他の利用者のレビューを編集または削除しようとすると、DB を直接呼んだ場合も拒否され、そのレビューは変わらない
- id: scenarios.review.access.session-link
  kind: authorization
  status: active
  statement: レビューに結び付けられるセッションは、投稿者が GM か、PL として参加が確定している、そのシナリオの完了したセッションだけ。それ以外のセッションに結び付けた投稿や、あとからの結び付けの変更は、DB を直接呼んだ場合も拒否され、保存されない
- id: scenarios.review.access.edit-entry-own-only
  kind: behavior
  status: active
  statement: レビューの編集と削除の入口は、投稿者本人が自分のレビューを見たときだけ表示される
```

## 3. 範囲

### 対象

- シナリオ詳細のレビューの節: 件数・並び替え・カード・ネタバレの表示・非表示の機能・続きの読み込み
- レビューの投稿・編集・削除
- シナリオ詳細の平均評価の計算

### 範囲外

- ユーザー詳細の「レビュー」の節（プロフィールの文書）。カードの部品は共通で、見出しだけが違う
- 終わったセッションの画面からレビューへの導線（セッションの完了ダイアログ・履歴の文書）
- セッションの完了後にレビューの投稿を促す通知。作らない（セッション詳細の文書の決定 `sessions.detail.decision.detail-no-complete-notification`）。導線は上の完了ダイアログと履歴で持つ
- 利用者が退会する操作（[requirements-settings-withdrawal.md](requirements-settings-withdrawal.md)）。退会したあとのレビューの見せ方は 5 の `scenarios.review.list.withdrawn-user`

## 4. 利用者の流れ

読み手:

1. シナリオ詳細のレビューの節で、件数と新着順のレビューを読む
2. 並び替えを「高評価順」「低評価順」に変えて読む
3. ネタバレを含む感想は「表示する」を押して開く
4. 不快なレビューは「非表示」で隠す
   - 隠したものは「非表示コメントを表示」をオンにすると、隠したことが分かる形で並び、「再表示」で戻せる
5. 10件より多いときは「もっと見る」で続きを読む

書き手（ログイン済み）:

1. 「レビューを書く」を押し、評価（任意）・公開コメント・ネタバレを含む感想を書いて投稿する
   - そのシナリオを未プレイなら、プレイ済みにするかを確かめるダイアログが出る
2. 投稿したレビューは自分の画面で編集・削除できる
   - 削除は確認のダイアログのあとで行う

## 5. 機能要件

### 5.1 レビューの一覧

```criteria
- id: scenarios.review.list.count
  kind: behavior
  status: active
  statement: レビューの節の見出しの横に、そのシナリオのレビューの総件数が表示される
- id: scenarios.review.list.card
  kind: behavior
  status: active
  statement: 各レビューのカードに、投稿者のアイコンとニックネーム（その利用者の詳細へのリンク）、評価があれば星の数、投稿した日付、公開コメントがあれば公開コメントが表示される
- id: scenarios.review.list.role
  kind: behavior
  status: active
  statement: セッションに紐づいたレビューのカードには、そのセッションでの投稿者の役割（`scenarios.review.role-by-session`）が「GM」か「PL」で表示される。セッションに紐づいていないレビューには役割を表示しない
- id: scenarios.review.list.line-breaks
  kind: behavior
  status: active
  statement: 公開コメントとネタバレを含む感想は、投稿したときの改行を保ったまま表示される
- id: scenarios.review.list.comment-fold
  kind: behavior
  status: planned
  statement: 公開コメントが10行を超えるレビューでは、11行目から先が畳まれて「もっと見る」が表示され、押すと全文が表示される
- id: scenarios.review.list.empty
  kind: behavior
  status: active
  statement: レビューが0件のシナリオでは、レビューがまだ無いことと「レビューを書く」が表示される
- id: scenarios.review.list.withdrawn-user
  kind: behavior
  status: active
  statement: レビューを書いた人が退会したあとにシナリオの詳細を開くと、そのレビューは残り、投稿者の名前の代わりに「退会した利用者」と表示される
- id: scenarios.review.list.first-page
  kind: behavior
  status: active
  statement: シナリオ詳細を開くと、選んでいる並び順の先頭から、1回に取得する件数（`scenarios.review.limit.page-size`）までのレビューが表示される
- id: scenarios.review.list.load-more
  kind: behavior
  status: active
  statement: 表示していないレビューが残っているときは「もっと見る」が表示され、押すと同じ並び順の続きが、1回に取得する件数（`scenarios.review.limit.page-size`）まで、今のレビューの下に足される。残りが無くなると「もっと見る」は表示されない
- id: scenarios.review.list.load-failed
  kind: behavior
  status: retired
  statement: レビューの読み込みに失敗すると、レビューの節に「読み込めませんでした」と表示され、0件のときの表示は出さない
- id: scenarios.review.list.load-failed-named
  kind: behavior
  status: active
  statement: レビューの読み込みに失敗すると、レビューの節に「レビューを読み込めませんでした」と表示され、0件のときの表示は出さない
- id: scenarios.review.list.loading-more
  kind: behavior
  status: active
  statement: 「もっと見る」を押してから続きが表示されるまで、「もっと見る」は押せず、読み込み中であることが表示される。並び順を変えてから表示し直されるまで、レビューの一覧に読み込み中であることが表示される
- id: scenarios.review.list.more-failed
  kind: behavior
  status: retired
  statement: 「もっと見る」または並び順の変更で読み込みに失敗すると、表示していたレビューは消えずに残り、「読み込めませんでした」ともう一度読み込むボタンが表示される
- id: scenarios.review.list.more-failed-named
  kind: behavior
  status: active
  statement: 「もっと見る」または並び順の変更で読み込みに失敗すると、表示していたレビューは消えずに残り、「レビューを読み込めませんでした」ともう一度読み込むボタンが表示される
- id: scenarios.review.list.load-focus
  kind: behavior
  status: active
  statement: 「もっと見る」かもう一度読み込むボタンを押すと、読み込んでいる間も失敗したときもフォーカスはそのボタンに残る。続きを読み切ってボタンが消えると、足されたレビューの先頭へ、並び順の変更の読み込み直しでボタンが消えると、レビューの節の見出しへフォーカスが移る
```

### 5.2 並び替え

```criteria
- id: scenarios.review.sort.default
  kind: behavior
  status: active
  statement: シナリオ詳細を開くと、レビューは新着順（投稿が新しい順）で並ぶ
- id: scenarios.review.sort.options
  kind: behavior
  status: active
  statement: 並び順は「新着順」「高評価順」「低評価順」から選べ、選ぶとそのシナリオのレビュー全件を対象にした順で、先頭から1回に取得する件数（`scenarios.review.limit.page-size`）までが表示し直される
- id: scenarios.review.sort.rating-order
  kind: behavior
  status: active
  statement: 高評価順では評価の高い順に、低評価順では評価の低い順に並ぶ。評価の無いレビューはどちらの並びでも評価のあるレビューの後に並び、評価が同じレビューどうしは投稿が新しいものが先に並ぶ
- id: scenarios.review.sort.no-duplicates
  kind: behavior
  status: active
  statement: 「もっと見る」で続きを足していっても、同じレビューが2回表示されることも、抜けることもない
```

### 5.3 ネタバレ

```criteria
- id: scenarios.review.spoiler.hidden
  kind: behavior
  status: retired
  statement: ネタバレを含む感想のあるレビューでは、感想の本文の代わりに「ネタバレを含むため隠しています」と「表示する」が表示される
- id: scenarios.review.spoiler.badge-hidden
  kind: behavior
  status: active
  statement: ネタバレを含む感想のあるレビューでは、感想の本文の代わりに「ネタバレ」の札と「表示する」が表示される
- id: scenarios.review.spoiler.reveal
  kind: behavior
  status: active
  statement: 「表示する」を押すと、そのレビューのネタバレを含む感想の本文が表示され、キーボードのフォーカスが本文に移る。ほかのレビューのネタバレは隠れたまま
- id: scenarios.review.spoiler.hide-again
  kind: behavior
  status: planned
  statement: 表示したネタバレを含む感想に「折りたたむ」が表示され、押すとまた「ネタバレ」の札と「表示する」だけの表示に戻る
- id: scenarios.review.spoiler.label
  kind: behavior
  status: retired
  statement: 表示したネタバレを含む感想の本文の上に「以下ネタバレ含む」と表示される
- id: scenarios.review.spoiler.badge-revealed
  kind: behavior
  status: active
  statement: 表示したネタバレを含む感想の本文の上に、隠しているときと同じ「ネタバレ」の札が表示される
```

### 5.4 他の人のレビューを非表示にする

```criteria
- id: scenarios.review.hide.button
  kind: behavior
  status: active
  statement: 他の利用者のレビューのカードに「非表示」が表示される。自分のレビューのカードには表示されない
- id: scenarios.review.hide.removes
  kind: behavior
  status: active
  statement: 「非表示」を押すと、そのレビューが一覧から消える
- id: scenarios.review.hide.focus-next
  kind: behavior
  status: active
  statement: 「非表示」を押してカードが消えると、キーボードのフォーカスが次のレビューのカードに移る。次のカードが無ければレビューの節の見出しに移る
- id: scenarios.review.hide.show-hidden
  kind: behavior
  status: active
  statement: 「非表示コメントを表示」をオンにすると、非表示にしたレビューが、投稿者名と本文の代わりに「このコメントは非表示中です」と「再表示」を表示するカードで並ぶ。オフにすると、また一覧から消える
- id: scenarios.review.hide.restore
  kind: behavior
  status: active
  statement: 非表示にしたレビューの「再表示」を押すと、そのレビューが通常のカードに戻り、スイッチをオフにしても一覧に残る
- id: scenarios.review.hide.persists-browser
  kind: behavior
  status: active
  statement: レビューを非表示にしたあとに同じブラウザでページを再読み込みしても、そのレビューは非表示のままになる
- id: scenarios.review.hide.persists-account
  kind: behavior
  status: planned
  statement: ログイン済みの利用者がレビューを非表示にすると、別の端末やブラウザで同じ利用者としてシナリオ詳細を開いても、そのレビューは非表示のままになる
```

### 5.5 投稿

```criteria
- id: scenarios.review.post.entry
  kind: behavior
  status: active
  statement: そのシナリオにまだレビューを投稿していないログイン済みの利用者には、レビューの節に「レビューを書く」が表示される。既に投稿している利用者には表示されない
- id: scenarios.review.post.form
  kind: behavior
  status: active
  statement: 「レビューを書く」を押すと、評価（星1〜5、付けなくてもよい）・公開コメント・ネタバレを含む感想を入力するフォームが開く。どの項目も空のまま投稿できる
- id: scenarios.review.post.played-confirm
  kind: behavior
  status: active
  statement: そのシナリオを未プレイの利用者が投稿すると、プレイ済みにするかを確かめるダイアログが開き、「プレイ済みにして投稿」「プレイ済みにせず投稿」「キャンセル」を選べる。キャンセルを選ぶと投稿せず、フォームの入力は残る
- id: scenarios.review.post.played-confirm-marks
  kind: behavior
  status: active
  statement: 確かめるダイアログで「プレイ済みにして投稿」を選ぶと、レビューが投稿され、プレイ済みのボタンが選択済みになる。「プレイ済みにせず投稿」を選ぶと、レビューが投稿され、プレイ済みのボタンは未選択のまま
- id: scenarios.review.post.played-skip-confirm
  kind: behavior
  status: active
  statement: そのシナリオをプレイ済みの利用者が投稿すると、確かめるダイアログは開かずにレビューが投稿される
- id: scenarios.review.post.shows
  kind: behavior
  status: active
  statement: 投稿すると、サーバーの応答を待たずに、自分のレビューがレビューの一覧に表示され、件数が1増える
- id: scenarios.review.post.shows-newest
  kind: behavior
  status: active
  statement: 高評価順か低評価順で並べているときに投稿すると、並び順が新着順に変わり、自分のレビューが先頭に表示される
- id: scenarios.review.post.from-session
  kind: behavior
  status: active
  statement: 履歴の詳細から投稿したレビューは、投稿者がそのセッションの GM か確定した PL なら、そのセッションに結び付く。作成しただけの人と観戦した人のレビューは、セッションに結び付かない
- id: scenarios.review.post.persists
  kind: behavior
  status: active
  statement: 投稿したあとにページを再読み込みしても、投稿したレビューが表示される
- id: scenarios.review.post.rating-updates-average
  kind: behavior
  status: active
  statement: 評価を付けたレビューを投稿したあとにページを再読み込みすると、シナリオ詳細の平均評価がそのレビューを含めた値で表示される
```

### 5.6 編集と削除

```criteria
- id: scenarios.review.edit.prefilled
  kind: behavior
  status: active
  statement: 自分のレビューの編集を開くと、投稿と同じフォームに今の評価・公開コメント・ネタバレを含む感想が入った状態で表示される
- id: scenarios.review.edit.saves
  kind: behavior
  status: active
  statement: 編集して保存すると、サーバーの応答を待たずに、一覧の自分のレビューが新しい内容で表示される
- id: scenarios.review.edit.persists
  kind: behavior
  status: active
  statement: 編集して保存したあとに再読み込みすると、自分のレビューが新しい内容で表示される
- id: scenarios.review.delete.confirm
  kind: behavior
  status: active
  statement: 自分のレビューの削除を押すと確認のダイアログが開き、確定するまでレビューは削除されない。キャンセルするとレビューはそのまま残る
- id: scenarios.review.delete.removes
  kind: behavior
  status: active
  statement: 確認のダイアログで削除を確定すると、サーバーの応答を待たずに、自分のレビューが一覧から消え、件数が1減る
- id: scenarios.review.delete.persists
  kind: behavior
  status: active
  statement: 削除したあとに再読み込みすると、自分のレビューは一覧に表示されない
- id: scenarios.review.delete.can-post-again
  kind: behavior
  status: active
  statement: 自分のレビューを削除すると、「レビューを書く」が表示される
```

### 5.7 平均評価

```criteria
- id: scenarios.review.average.rated-only
  kind: behavior
  status: active
  statement: シナリオ詳細の平均評価には、評価の付いたレビューの評価の平均が、小数第2位を四捨五入して小数第1位まで表示される。評価の無いレビューは平均に含めない
- id: scenarios.review.average.none
  kind: behavior
  status: active
  statement: 評価の付いたレビューが1件も無いシナリオでは、平均評価が「—」と表示される
```

## 6. 業務ルールと不変条件

```criteria
- id: scenarios.review.resend-single
  kind: invariant
  status: active
  statement: 同じ ID の投稿を何度送っても、本人のレビューは1件だけで、内容は最後に送ったものになり、成功が返る。同じ ID の行がほかの利用者のものなら、その行は変わらず、ID の重なりとして拒否される
- id: scenarios.review.one-per-user
  kind: invariant
  status: active
  statement: 同じ利用者が同じシナリオに持つレビューは1件まで。どの経路から2件目を保存しようとしても保存されない
- id: scenarios.review.rating-range
  kind: invariant
  status: active
  statement: レビューの評価は1〜5の整数か、評価なしのどちらか。どの経路からも、それ以外の値は保存されない
- id: scenarios.review.post-with-played-atomic
  kind: invariant
  status: active
  statement: 「プレイ済みにして投稿」では、レビューとプレイ済みの記録が両方保存されるか、どちらも保存されないかのどちらかになる
  conditions:
    - id: review-failed
      expectation: レビューを保存できないときは、プレイ済みも記録されない
    - id: played-failed
      expectation: プレイ済みを記録できないときは、レビューも保存されない
      reason: 統合テストの接続からは、レビューは保存できてプレイ済みの記録だけが失敗する状態を作れない
- id: scenarios.review.role-by-session
  kind: invariant
  status: active
  statement: レビューを読み出すと、セッションに紐づいたレビューには、投稿者がそのセッションの GM なら GM、それ以外なら PL の役割が付いて返る。紐づいていないレビューには役割が付かない
- id: scenarios.review.cascade.scenario-deleted
  kind: invariant
  status: active
  statement: シナリオを削除すると、そのシナリオのレビューもすべて削除される
- id: scenarios.review.cascade.session-deleted
  kind: invariant
  status: active
  statement: レビューが紐づいたセッションを削除すると、レビューは削除されずに残り、セッションとの紐づけだけが外れる
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

表は概要で、約束の正本は下の criteria。

| 入力項目 | 条件 | 違反したときの扱い |
|---------|------|-------------------|
| 評価 | 1〜5の整数、または無し | 保存しない（正本は 6 の `scenarios.review.rating-range`） |
| 公開コメント | 2000文字まで（空でもよい） | フォームにエラーを出し、保存しない |
| ネタバレを含む感想 | 2000文字まで（空でもよい） | フォームにエラーを出し、保存しない |

```criteria
- id: scenarios.review.validation.comment-length
  kind: constraint
  status: active
  statement: 公開コメントとネタバレを含む感想は、それぞれ2000文字まで。2001文字以上のレビューは、サーバーが受け付けず保存されない
- id: scenarios.review.validation.comment-length-message
  kind: behavior
  status: active
  statement: 公開コメントが2001文字以上のまま投稿しようとすると「公開コメントは2000文字以内で入力してください」と、ネタバレを含む感想なら「ネタバレコメントは2000文字以内で入力してください」と表示され、送信されない
- id: scenarios.review.error.save-failed
  kind: behavior
  status: retired
  statement: レビューの投稿または編集の保存に失敗すると、一覧と件数が送信の前に戻り、入力を保ったフォームに「レビューを保存できませんでした。時間をおいてもう一度お試しください。」と表示され、もう一度送信できる
- id: scenarios.review.error.save-failed-message
  kind: behavior
  status: active
  statement: レビューの投稿または編集の保存に失敗すると、一覧と件数が送信の前に戻り、入力を保ったフォームに「レビューを保存できませんでした」と表示され、もう一度送信できる
- id: scenarios.review.error.save-unknown
  kind: behavior
  status: retired
  statement: レビューの投稿または編集の保存で、通信が途切れてサーバーの応答を受け取れないと、一覧と件数が送信の前に戻り、入力を保ったフォームに「レビューを保存できたか確認できませんでした。もう一度試しても直らないときは、ページを再読み込みして確かめてください。」と表示される
- id: scenarios.review.error.answer-lost
  kind: behavior
  status: active
  statement: 通信が途切れてサーバーの応答を受け取れないと、画面は送信中の表示のまま同じ操作を裏で送り直し、届いた応答のとおりに成功か失敗を表示する
  conditions:
    - id: save
      expectation: 投稿の応答が途切れても、送り直しの応答が成功なら失敗を知らせず、失敗なら「レビューを保存できませんでした」と入力を保ったフォームに表示する
    - id: delete
      expectation: 削除の応答が途切れると、送り直しであることを伝えて送る。成功の応答が届けば、レビューは消えたままで失敗を知らせない
- id: scenarios.review.error.save-no-answer
  kind: behavior
  status: active
  statement: レビューの投稿または編集の保存で、送り直しても応答を受け取れないと、一覧と件数が送信の前に戻り、入力を保ったフォームに「サーバーに接続できず、レビューを保存できたか確認できませんでした」と表示され、もう一度送信できる
- id: scenarios.review.error.already-posted
  kind: behavior
  status: active
  statement: 既にそのシナリオのレビューを投稿している利用者の投稿が拒否されると、フォームに「このシナリオのレビューは投稿済みです」と表示される
- id: scenarios.review.error.delete-failed
  kind: behavior
  status: active
  statement: レビューの削除に失敗すると、レビューが一覧の元の位置に戻って件数も戻り、画面上部のシステムメッセージで「レビューを削除できませんでした」と表示される
- id: scenarios.review.error.delete-unknown
  kind: behavior
  status: retired
  statement: レビューの削除で、通信が途切れてサーバーの応答を受け取れないと、レビューが一覧の元の位置に戻って件数も戻り、画面上部のシステムメッセージで「レビューを削除できたか確認できませんでした。ページを再読み込みして確かめてください」と表示される
- id: scenarios.review.error.delete-no-answer
  kind: behavior
  status: active
  statement: レビューの削除で、送り直しても応答を受け取れないと、レビューが一覧の元の位置に戻って件数も戻り、画面上部のシステムメッセージで「サーバーに接続できず、レビューを削除できたか確認できませんでした」と表示される
- id: scenarios.review.error.played-post-failed
  kind: behavior
  status: retired
  statement: 確かめるダイアログで「プレイ済みにして投稿」を選んだあと、レビューかプレイ済みのどちらかの保存に失敗すると、一覧・件数・プレイ済みのボタンが送信の前に戻り、入力を保ったフォームに「レビューを保存できませんでした。時間をおいてもう一度お試しください。」と表示される
- id: scenarios.review.error.played-post-failed-message
  kind: behavior
  status: active
  statement: 確かめるダイアログで「プレイ済みにして投稿」を選んだあと、レビューかプレイ済みのどちらかの保存に失敗すると、一覧・件数・プレイ済みのボタンが送信の前に戻り、入力を保ったフォームに「レビューを保存できませんでした」と表示される
- id: scenarios.review.submit.no-double-submit
  kind: behavior
  status: active
  statement: 投稿・編集・削除の送信中は、確定のボタンをもう一度押しても送信されない
  conditions:
    - id: post
      expectation: 投稿の確定のボタンを続けて押しても、送信は1回になる
    - id: edit
      expectation: 編集の確定のボタンを続けて押しても、送信は1回になる
    - id: delete
      expectation: 削除の確定のボタンを続けて押しても、送信は1回になる
```


```criteria
- id: scenarios.review.error.count-load
  kind: behavior
  status: active
  statement: レビューの内容を取得できてもレビュー件数の取得に失敗した場合、件数を0件として表示せず、件数を確認できなかったことが示される
```

## 8. 非機能要件

```criteria
- id: scenarios.review.limit.page-size
  kind: constraint
  status: active
  statement: レビューの1回の取得で返すのは10件まで。その先にもレビューがあるときだけ、続きがあることも返る
- id: scenarios.review.a11y.hide-button-name
  kind: constraint
  status: active
  statement: 「非表示」と「再表示」のボタンのアクセシブル名は、それぞれ「{投稿者のニックネーム}さんのレビューを非表示」「{投稿者のニックネーム}さんのレビューを再表示」
- id: scenarios.review.a11y.rating-name
  kind: constraint
  status: active
  statement: レビューの星の評価は、スクリーンリーダーに「評価 {評価} / 5」と読み上げられる
- id: scenarios.review.a11y.sort-name
  kind: constraint
  status: active
  statement: 並び順を選ぶ欄のアクセシブル名は「コメントの並び順」
- id: scenarios.review.a11y.count-name
  kind: constraint
  status: active
  statement: 見出しの横の件数は、スクリーンリーダーに「{件数}件」と読み上げられる
- id: scenarios.review.a11y.dialog
  kind: constraint
  status: active
  statement: レビューの投稿・編集のフォーム、削除とプレイ済みの確認、ログインの案内のダイアログは、開いている間はフォーカスがダイアログの中に留まり、Escape で閉じられ、閉じると開いたボタンにフォーカスが戻り、ダイアログにアクセシブル名がある
- id: scenarios.review.a11y.form-errors
  kind: constraint
  status: active
  statement: フォームの検証エラーは該当する入力欄に結び付けられ（aria-describedby と aria-invalid）、保存の失敗の文はスクリーンリーダーに読み上げられる
  conditions:
    - id: field
      expectation: 検証エラーが、該当する入力欄に結び付けられる（aria-describedby と aria-invalid）
    - id: save-failure
      expectation: 保存の失敗の文が、スクリーンリーダーに読み上げられる
```

## 9. 決定事項

```decisions
- id: scenarios.decision.review-any-logged-in
  status: accepted
  decision: ログイン済みの利用者なら、このアプリでセッションに参加していなくても、どのシナリオにもレビューを投稿できる。未プレイのシナリオに投稿するときは、プレイ済みにするかを確かめる
  reason: アプリの外（野良卓・身内卓）で遊んだ人や、観戦しただけの人の感想も集めたいため。確かめるダイアログで、プレイ済みの記録も一緒に残せる（2026-12-19 のユーザーの判断）
  rejected:
    - このアプリで完了したセッションの参加者だけ（旧 v1 §7.2・review-ui 5.2）: アプリの外で遊んだ人が書けない
    - プレイ済みにした人だけ: 読んだだけ・観戦しただけの人の感想を受け付けられない
- id: scenarios.decision.review-hide-local-then-account
  status: accepted
  decision: 他の人のレビューの非表示は、今はブラウザごと（localStorage）に保存する。ログイン済みの利用者の非表示は、端末をまたいで続くように DB に保存する形にする（planned）
  reason: 非表示は読み手の個人的な設定なので、ログインしていても別の端末で同じレビューを隠し直さずに済むようにするため（2026-12-19 のユーザーの判断）
  rejected:
    - ブラウザごとの保存だけで終える: 端末を変えると隠し直しになる
- id: scenarios.decision.review-no-display-filter
  status: accepted
  decision: "「表示: すべて／評価あり／非表示のみ」の絞り込み（review-ui 3.1）は作らない"
  reason: 非表示にしたレビューは「非表示コメントを表示」のスイッチで見られ、件数の少ないうちは絞り込みが無くても読み分けられるため
- id: scenarios.decision.review-hidden-card-content
  status: accepted
  decision: 非表示中のレビューは、カードを薄くする代わりに、投稿者名と本文を隠して「このコメントは非表示中です」と「再表示」だけを出す
  reason: 隠したい理由は本文や投稿者にあるため、薄くしても読めてしまう形を避ける
  rejected:
    - カード全体を薄く表示する（review-ui 4.2）: 本文が読めてしまう
- id: scenarios.decision.review-average-rated-only
  status: accepted
  decision: 平均評価は、評価の付いたレビューだけで計算する
  reason: 評価なしのレビューを0点として数えると、評価なしのレビューが増えるほど平均が下がるため
  rejected:
    - 評価なしを0点として数える（以前の実装）: 評判を不当に下げる
- id: scenarios.decision.review-sort-server
  status: accepted
  decision: 並び替えと続きの読み込みはレビュー全件を対象にし、10件ずつ出す。評価なしはどちらの評価順でも後ろに置き、同じ評価なら新しいものを先にする
  reason: 読み込んだ10件の中だけで並べると、11件以上あるときに高評価順が全体の高評価順にならないため
  rejected:
    - 読み込んだ分だけを画面で並べ替える（以前の実装）: 全体の順にならない
- id: scenarios.decision.review-show-date
  status: accepted
  decision: シナリオ詳細のレビューのカードに投稿した日付を出す。今年でないときだけ年も出す（ユーザー確認 2026-12-24）
  reason: 新着順で並べても、いつの感想か分からないと、シナリオの改訂の前後などを読み手が判断できないため
- id: scenarios.decision.review-no-unrated-label
  status: accepted
  decision: 評価の無いレビューには星も「評価なし」の文言も出さない
  reason: 評価を付けないことは感想の欠けではなく、文言で目立たせる必要が無いため
  rejected:
    - 「評価なし」と表示する（review-ui 2.3）: 評価を付けなかった書き手を目立たせる
- id: scenarios.decision.review-keep-on-session-delete
  status: accepted
  decision: レビューが紐づいたセッションを削除しても、レビューは残し、セッションとの紐づけだけを外す
  reason: 感想はシナリオに対するもので、セッションが消えても読み手には役に立つため
  rejected:
    - レビューも一緒に削除する: 感想が失われる
    - レビューがあるセッションは削除させない（以前の DB の制約）: セッションの削除がレビューに妨げられる
- id: scenarios.decision.review-withdrawn-user-keeps
  status: accepted
  decision: レビューを書いた利用者が退会しても、レビューは残し、投稿者の名前の代わりに「退会した利用者」と表示する
  reason: 感想はシナリオに対するもので、書いた人がいなくなっても読み手には役に立つため。フィードバックの扱い（feedback.decision.withdrawn-user-keeps-posts）ともそろう（2026-12-25 のユーザーの判断）
  rejected:
    - レビューも一緒に消す: シナリオの評価が、書いた人の退会で変わってしまう
- id: scenarios.decision.review-shared-card
  status: accepted
  decision: レビューのカードはユーザー詳細と共通の部品にし、違いは見出し（シナリオ詳細では投稿者、ユーザー詳細ではシナリオ）だけにする。役割は、紐づいたセッションの GM なら GM、それ以外は PL とする
  reason: 同じレビューを2つの画面で同じ形に見せるため（計画 profile-mock-redesign（9934d3bf）、2026-12-03 のユーザーの判断）
- id: scenarios.decision.review-error-message-policy
  status: accepted
  decision: 保存・削除に失敗したときは、利用者が対処できる理由（投稿済み・文字数）はその文言を、それ以外は固定の文言を出す
  reason: フィードバックの失敗の表示と同じ方針で、利用者が次に何をすればよいかを伝えるため
- id: scenarios.decision.review-post-played-atomic
  status: accepted
  decision: 「プレイ済みにして投稿」では、レビューとプレイ済みの保存を1つの処理にまとめ、どちらかが失敗したら投稿全体を失敗にする
  reason: レビューだけ残ってプレイ済みが付かない、またはその逆の中途半端な状態を作らないため（2026-12-19 のユーザーの判断）
  rejected:
    - レビューは残し、プレイ済みの失敗だけを知らせる: 利用者が選んだ「プレイ済みにして投稿」の半分だけが通る
- id: scenarios.decision.review-optimistic
  status: accepted
  decision: レビューの投稿・編集・削除は、お気に入りと同じく、押した直後に一覧へ反映し、送信中は再送信させず、失敗したら元に戻して知らせる
  reason: 詳細の更新の操作を同じ手触りにするため（.claude/rules/react-rules.md の楽観的更新。2026-12-19 のユーザーの判断）
  rejected:
    - 二重送信の防止だけにして、反映はサーバーの応答を待つ: 詳細のほかの操作と手触りが違う
- id: scenarios.decision.review-post-newest-first
  status: accepted
  decision: 投稿したら並び順を新着順に戻し、投稿したレビューを一覧の先頭に出す
  reason: 評価順の途中に入ると、投稿できたことが分からないため
  rejected:
    - 選んでいる並び順のまま、評価の位置に差し込む: 10件目より後ろに入ると画面に出ない
- id: scenarios.decision.review-unknown-result
  status: superseded
  supersededBy: common.decision.error-answer-lost
  decision: 応答を受け取れなかったときは「保存できませんでした」と言い切らず、確認できなかったことと、再読み込みで確かめられることを伝える
  reason: サーバーでは保存や削除が終わっていることがあり、言い切ると、済んでいる操作を利用者がやり直すため
- id: scenarios.decision.review-sort-tie-break
  status: accepted
  decision: 並びの値（投稿日時・評価）が同じレビューどうしは、レビューの ID の順で並べ、並びを全順序にする
  reason: 「もっと見る」で続きを読むときに、同じレビューが2回出たり抜けたりしないようにするため
```

## 10. 未決定事項

なし。
