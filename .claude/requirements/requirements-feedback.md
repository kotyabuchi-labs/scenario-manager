# フィードバック 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92
- 関連する計画: home-feedback-mock-redesign（6a40b053）、feedback-deferred-items（6a40b053）、dialogs-mock-redesign（800056d8）、feedback-screenshot-attachment（7533289d）

## 1. 目的

利用者が不具合や要望に気づいたとき、どの画面からでもすぐに運営へ送れるようにする。送られた声は、ログイン済みの利用者どうしで見られるようにし、同じ要望は投票とコメントで1か所に集める。運営は状態と優先度を付けて対応を進め、投稿者は詳細の画面で対応の状況を確かめられる。

## 2. 利用者と権限

表は概要で、約束の正本は下の criteria。投票の権限は [requirements-feedback-vote.md](requirements-feedback-vote.md) の 2 に従う。

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 未ログイン | なし（一覧と詳細ではログインを案内する） | 一覧・詳細を見る、送る、コメントする |
| ログイン済み（MEMBER） | 一覧・詳細を見る、送る、コメントする、自分の投稿を編集する（新規・検討中のとき）・削除する（新規のとき） | 他人の投稿を編集・削除する、状態・優先度・運営メモを変える、運営のコメントを書く、運営メモ・優先度・送ったときのページの URL とブラウザの情報を見る |
| 運営（MODERATOR） | MEMBER のすべて、状態・優先度・運営メモを変える、運営としてコメントする、状態にかかわらずどの投稿も理由を書いて削除する、削除の記録を見る。今後: 投稿の統合、管理の画面 | 他人の投稿の種類・題名・詳細を書き換える |

```criteria
- id: feedback.access.guest-list-login-required
  kind: behavior
  status: active
  statement: 未ログインの利用者が一覧を開くと、投稿の一覧の代わりに「フィードバックを見るにはログインが必要です」と表示される
- id: feedback.access.guest-detail-login-required
  kind: behavior
  status: active
  statement: 未ログインの利用者が存在する投稿の詳細を開くと、投稿の中身の代わりに「フィードバックの詳細を見るにはログインが必要です」と表示される
- id: feedback.access.guest-post-entry-hidden
  kind: behavior
  status: active
  statement: 未ログインの利用者には、クイック操作の「フィードバック」と、ヘッダーの「フィードバックを送る」が表示されない
- id: feedback.access.edit-button-visibility
  kind: behavior
  status: active
  statement: 詳細の編集ボタンは、投稿者本人が状態が新規か検討中の自分の投稿を開いたときだけ表示される
- id: feedback.access.delete-button-visibility
  kind: behavior
  status: retired
  statement: 詳細の削除ボタンは、投稿者本人が状態が新規の自分の投稿を開いたときだけ表示される
- id: feedback.access.delete-button-by-role
  kind: behavior
  status: active
  statement: 詳細の削除ボタンは、投稿者本人が状態が新規の自分の投稿を開いたときと、運営が投稿を開いたとき（状態と投稿者を問わない）だけ表示される
- id: feedback.access.admin-section-hidden
  kind: behavior
  status: active
  statement: 運営以外の利用者が詳細を開いても、「管理者設定」は表示されない
- id: feedback.access.priority-hidden
  kind: behavior
  status: active
  statement: 運営以外の利用者が詳細を開いても、優先度は表示されない。運営が開くと、見出しに「優先度 高」のように表示される
- id: feedback.access.post-requires-login
  kind: authorization
  status: active
  statement: ログインしていない呼び出しでフィードバックを送る操作を実行すると「ログインが必要です」のエラーを返し、投稿は作られない
- id: feedback.access.comment-requires-login
  kind: authorization
  status: active
  statement: ログインしていない呼び出しでコメントを送る操作を実行すると「ログインが必要です」のエラーを返し、コメントは作られない
- id: feedback.access.edit-author-only
  kind: authorization
  status: active
  statement: 投稿者以外の利用者（運営を含む）が投稿の種類・題名・詳細を書き換えようとすると拒否され、投稿は変わらない
- id: feedback.access.edit-status-limited
  kind: authorization
  status: active
  statement: 投稿者が、状態が新規・検討中のどちらでもない自分の投稿の種類・題名・詳細を書き換えようとすると、Server Action を通さずに DB を直接呼んだ場合も拒否され、投稿は変わらない
  conditions:
    - id: action
      expectation: Server Action から書き換えようとすると拒否され、投稿は変わらない
    - id: direct
      expectation: DB を直接呼んで種類・題名・詳細のどれを書き換えようとしても拒否され、投稿は変わらない
- id: feedback.access.delete-by-moderator-only
  kind: authorization
  status: active
  statement: 運営でない利用者（投稿者を含む）が、理由を書いて削除する運営の操作を実行しようとすると、Server Action を通さずに DB を直接呼んだ場合も拒否され、投稿は残り、削除の記録も作られない
  conditions:
    - id: action
      expectation: Server Action から実行しようとすると拒否され、投稿は残り、削除の記録も作られない
    - id: direct
      expectation: DB を直接呼んで実行しようとしても拒否され、投稿は残り、削除の記録も作られない
- id: feedback.access.deletion-log-page-hidden
  kind: behavior
  status: active
  statement: 運営以外の利用者には、一覧に「削除の記録」が表示されず、削除の記録のページを直接開いても、ページが見つからない表示になる
- id: feedback.access.deletion-log-read
  kind: authorization
  status: active
  statement: 運営でない利用者（投稿者と未ログインを含む）が DB を直接呼んで削除の記録を読もうとしても、1件も読めない
- id: feedback.access.deletion-log-immutable
  kind: authorization
  status: active
  statement: 利用者（運営を含む）が DB を直接呼んで削除の記録を足す・書き換える・消すことはできない
- id: feedback.access.delete-author-only
  kind: authorization
  status: active
  statement: 投稿者でも運営でもない利用者が投稿を削除しようとすると拒否され、投稿は残る
- id: feedback.access.delete-status-limited
  kind: authorization
  status: active
  statement: 投稿者が、状態が新規でない自分の投稿を削除しようとすると、Server Action を通さずに DB を直接呼んだ場合も拒否され、投稿は残る
- id: feedback.access.admin-fields-moderator-only
  kind: authorization
  status: active
  statement: 運営以外の利用者が投稿の状態・優先度・運営メモを書き換えようとすると拒否され、値は変わらない。ただし投稿者が検討中の自分の投稿を編集して新規に戻す場合は除く
- id: feedback.access.comment-count-not-writable
  kind: authorization
  status: active
  statement: 利用者（運営を含む）が投稿のコメント数を直接書き換えようとすると拒否され、コメント数は変わらない
- id: feedback.access.official-comment-moderator-only
  kind: authorization
  status: active
  statement: 運営以外の利用者が運営のコメントとしてコメントを作ろうとすると拒否され、コメントは作られない
- id: feedback.access.admin-note-private
  kind: authorization
  status: active
  statement: 運営以外の利用者は、未ログインを含めどの経路からも運営メモを読めない
- id: feedback.access.context-private
  kind: authorization
  status: active
  statement: 運営以外の利用者は、未ログインを含めどの経路からも、送ったときのページの URL とブラウザの情報を読めない
- id: feedback.access.guest-cannot-read
  kind: authorization
  status: active
  statement: ログインしていない呼び出しでは、DB を直接呼んでも、投稿・コメント・状態の履歴を読めない
- id: feedback.access.screenshot-login-only
  kind: authorization
  status: active
  statement: 未ログインの呼び出しで添付の画像を取得しようとすると拒否され、画像は返らない
- id: feedback.access.screenshot-referenced-only
  kind: authorization
  status: active
  statement: どの投稿にも添付されていない画像は、ログイン済みの利用者が取得しようとしても返らない
```

## 3. 範囲

### 対象

- 送るダイアログ（新規と編集）と、送る入口
- スクリーンショットの添付と表示
- 一覧（`/feedback`）の絞り込み・検索・並び順・読み込み
- 詳細（`/feedback/[id]`）の表示・対応の状況・統合の表示
- コメント
- 投稿者による編集と削除、運営による削除
- 運営が削除した投稿の記録（`/feedback/deletions`）
- 運営による状態・優先度・運営メモの変更と、運営としてのコメント
- 投稿とコメントの回数の制限と、ほぼ同じ内容の連続投稿の防止
- どの投稿にも付いていない添付の画像の確認。削除の criteria は planned
- 今後の運営の操作（統合・管理の画面・一括操作・通報）。criteria は planned

### 範囲外

- 投票（[requirements-feedback-vote.md](requirements-feedback-vote.md)）
- 通知の作成と表示（[requirements-notifications.md](requirements-notifications.md)。状態の変更・運営のコメント・統合の通知はそちらの criteria が正本）
- 画面の要素を選んで添付する機能（[requirements-feedback-element.md](requirements-feedback-element.md)）
- コメントの編集と削除（今は誰もできない。必要になったら要件を足す）
- ロードマップの公開・GitHub Issue との連携・似た投稿の自動提案（旧要件の Phase 3。決まっていない）

## 4. 利用者の流れ

ログイン済みの利用者:

1. どの画面でも、クイック操作（PC は右下のボタン、スマホは下のナビ）の「フィードバック」を押す。一覧と詳細では、ヘッダーの「フィードバックを送る」も使える
2. ダイアログで種類を選び、題名と詳細を書く。必要ならスクリーンショットを添付し、画面の要素を選んで添える
   - 似た声がないか、ダイアログの「みんなのフィードバックを見る」から一覧で確かめられる
   - その日の上限（10件）に達していれば、フォームの代わりに上限の案内が出る
3. 送るとお礼が表示される。送ったときのページの URL とブラウザの情報、開いていたアプリのコミット ID も一緒に記録される
4. 一覧で同じ要望を探し、投票やコメントで声を足す
5. 自分の投稿の詳細で、対応の状況と運営のコメントを確かめる
   - 新規・検討中のうちは内容を直せる（検討中で直すと新規に戻る）。新規のうちは削除できる

運営:

1. 一覧で状態を絞り込み、詳細を開く
2. 詳細の「管理者設定」で状態・優先度・運営メモを変えて保存する
3. コメント欄から書くと、運営のコメント（「運営チーム」）になる
4. 不適切な投稿は、詳細の削除ボタンから理由を書いて削除する。理由と元の内容は、あとから「削除の記録」で確かめられる
5. 今後: 重複した投稿を統合する、管理の画面でまとめて扱う

## 5. 機能要件

### 5.1 送る

```criteria
- id: feedback.post.entry-quick-action
  kind: behavior
  status: active
  statement: ログイン済みの利用者がどの画面でもクイック操作の「フィードバック」を押すと、フィードバックを送るダイアログが開く
- id: feedback.post.entry-header
  kind: behavior
  status: active
  statement: ログイン済みの利用者が PC で一覧か詳細を開くと、ヘッダーに「フィードバックを送る」が表示され、押すとフィードバックを送るダイアログが開く
- id: feedback.post.see-list-link
  kind: behavior
  status: active
  statement: 送るダイアログの「みんなのフィードバックを見る」を押すと、一覧に移る
- id: feedback.post.context-notice
  kind: behavior
  status: retired
  statement: 送るダイアログに「現在のページURLやブラウザの情報が自動で送信されます」と表示される
- id: feedback.post.disclosure
  kind: behavior
  status: retired
  statement: 送るダイアログに、「全体に公開」がタイトル・詳細・スクリーンショット、「運営だけに公開」がページのURL・ブラウザ・選んだ要素であることが表示される
- id: feedback.post.disclosure-surroundings
  kind: behavior
  status: active
  statement: 送るダイアログに、「全体に公開」がタイトル・詳細・スクリーンショット、「運営だけに公開」がページのURL・ブラウザ・選んだ要素と周りの画面であることが表示される
- id: feedback.post.success
  kind: behavior
  status: retired
  statement: 種類・題名・詳細を入れて送ると、ダイアログに「ご意見・ご要望をお送りいただきありがとうございます。」と表示される
- id: feedback.post.sent
  kind: behavior
  status: active
  statement: 種類・題名・詳細を入れて送ると、ダイアログに「フィードバックを送信しました。ありがとうございます。」と「投稿を見る」が表示され、「投稿を見る」を押すと送った投稿の詳細に移る
- id: feedback.post.appears-in-list
  kind: behavior
  status: active
  statement: 送ったあとに一覧を新着順で開くと、送った投稿が状態「新規」で先頭に表示される
- id: feedback.post.no-double-submit
  kind: behavior
  status: active
  statement: 送るボタンを押してから応答が返るまでに、もう一度押しても Enter を押しても、投稿は1件しか作られない
```

### 5.2 スクリーンショット

```criteria
- id: feedback.screenshot.attach
  kind: behavior
  status: active
  statement: 送るダイアログで画像を選んで送ると、その投稿の詳細にその画像が表示される
- id: feedback.screenshot.any-category
  kind: behavior
  status: active
  statement: 送るダイアログでは、どの種類を選んでもスクリーンショットを添付する欄が表示される
- id: feedback.screenshot.remove
  kind: behavior
  status: active
  statement: 画像を選んだあとに画像の右上の「スクリーンショットを外す」（×）を押してから送ると、画像の無い投稿になる
- id: feedback.screenshot.not-in-edit
  kind: behavior
  status: active
  statement: 編集のダイアログには、スクリーンショットを添付する欄が表示されない
- id: feedback.screenshot.load-failed
  kind: behavior
  status: active
  statement: 詳細で添付の画像を読み込めないと、画像の代わりに「スクリーンショットを表示できませんでした」と表示される
```

### 5.3 一覧

並び順の「投票数順」と、一覧の既定の並び順は [requirements-feedback-vote.md](requirements-feedback-vote.md) の 5.3 に従う。

```criteria
- id: feedback.list.default-statuses
  kind: behavior
  status: active
  statement: 状態の条件を指定せずに一覧を開くと、状態が新規・検討中・対応予定・対応中の投稿だけが表示され、完了・対応しない・重複の投稿は表示されない
- id: feedback.list.filter-category
  kind: behavior
  status: active
  statement: 一覧で種類を1つ選ぶと、その種類の投稿だけが表示される
- id: feedback.list.filter-status
  kind: behavior
  status: active
  statement: 一覧で状態のチェックを変えると、チェックした状態の投稿だけが表示される
- id: feedback.list.filter-mine
  kind: behavior
  status: active
  statement: 一覧で「自分の投稿だけ」をオンにすると、自分が送った投稿だけが表示される
- id: feedback.list.filter-counts
  kind: behavior
  status: active
  statement: 一覧の絞り込みの種類と状態の各項目に、その項目に当てはまる投稿の件数が表示される
- id: feedback.list.clear
  kind: behavior
  status: active
  statement: 既定と違う条件を選んでいるときだけ「条件をクリア」が表示され、押すと種類・状態・自分の投稿だけ・検索語が既定に戻る
- id: feedback.list.search
  kind: behavior
  status: retired
  statement: 一覧の検索欄に語を入れると、題名か詳細にその語を含む投稿だけが表示される
- id: feedback.list.search-on-enter
  kind: behavior
  status: active
  statement: 一覧の検索欄に語を入れて Enter を押すと、題名か詳細にその語を含む投稿だけが表示される。Enter を押すまで一覧は変わらない
- id: feedback.list.sort-newest
  kind: behavior
  status: active
  statement: 一覧を「新着順」にすると、新しく送られた投稿から順に並ぶ
- id: feedback.list.sort-comments
  kind: behavior
  status: active
  statement: 一覧を「コメント数順」にすると、コメントの多い投稿から順に並ぶ。コメント数が同じ投稿は、新しく送られたものが先に並ぶ
- id: feedback.list.result-count
  kind: behavior
  status: retired
  statement: 一覧の検索欄の右に、条件に合う投稿の件数が「N件」と表示される
- id: feedback.list.result-count-in-heading
  kind: behavior
  status: active
  statement: 一覧の見出し「みんなのフィードバック」の右に、条件に合う投稿の件数が表示される
- id: feedback.list.load-more
  kind: behavior
  status: active
  statement: 条件に合う投稿が20件を超えるとき、一覧は最初に20件を表示し、「もっと見る」を押すと次の20件が続けて表示される
- id: feedback.list.load-end
  kind: behavior
  status: retired
  statement: 条件に合う投稿をすべて表示し終えると、一覧の下に「すべてのフィードバックを表示しました」と表示される
- id: feedback.list.load-all
  kind: behavior
  status: active
  statement: 条件に合う投稿をすべて表示し終えると、「もっと見る」のボタンは消える
- id: feedback.list.empty-none
  kind: behavior
  status: active
  statement: 投稿が1件も無いとき、一覧に「まだフィードバックがありません」と表示される
- id: feedback.list.empty-filtered
  kind: behavior
  status: active
  statement: 投稿はあるが条件に合う投稿が無いとき、一覧に「条件に合うフィードバックはありません」と表示される
- id: feedback.list.empty-post
  kind: behavior
  status: active
  statement: 一覧が空のとき（投稿が1件も無いときと、条件に合う投稿が無いとき）、「フィードバックを送る」のボタンが表示され、押すとフィードバックを送るダイアログが開く
- id: feedback.list.card
  kind: behavior
  status: active
  statement: 一覧のカードに、状態・種類・題名・詳細の冒頭・投稿者の名前・投稿日・コメント数が表示される
- id: feedback.list.card-mine
  kind: behavior
  status: active
  statement: 自分が送った投稿のカードには「あなたの投稿」と表示され、他人の投稿のカードには表示されない
- id: feedback.list.url-shareable
  kind: behavior
  status: active
  statement: 一覧の種類・状態・自分の投稿だけ・検索語・並び順を変えた URL を別のタブで開くと、同じ条件の一覧が表示される
- id: feedback.list.open-detail
  kind: behavior
  status: active
  statement: 一覧のカードの題名を押すと、その投稿の詳細が開く
```

### 5.4 詳細

```criteria
- id: feedback.detail.content
  kind: behavior
  status: active
  statement: 詳細に、状態・種類・題名・投稿者の名前・投稿日・最終更新の日・詳細の本文が表示される
- id: feedback.detail.progress
  kind: behavior
  status: active
  statement: 状態が新規・検討中・対応予定・対応中・完了のどれかの投稿の詳細には、新規から完了までの5段階の対応の状況が表示され、到達した段階にはその段階になった日が表示される
- id: feedback.detail.closed
  kind: behavior
  status: active
  statement: 状態が対応しない・重複の投稿の詳細には、5段階の代わりに、その状態と、その状態になった日が表示される
- id: feedback.detail.merged-into-link
  kind: behavior
  status: active
  statement: ほかの投稿に統合された投稿の詳細には「統合先を見る」が表示され、押すと統合先の投稿の詳細に移る
- id: feedback.detail.merged-list
  kind: behavior
  status: active
  statement: ほかの投稿が統合された投稿の詳細には「統合された投稿」が表示され、統合された投稿が古い順に並び、押すとその投稿の詳細に移る
- id: feedback.detail.withdrawn-user
  kind: behavior
  status: planned
  statement: 投稿者やコメントを書いた人が退会したあとに詳細を開くと、その投稿とコメントは残り、書いた人の名前の代わりに「退会した利用者」と表示される
- id: feedback.detail.not-found
  kind: behavior
  status: active
  statement: 存在しない投稿、または ULID の形式でない ID の詳細を開くと、見つからないことを示す画面が表示される
- id: feedback.detail.back-keeps-conditions
  kind: behavior
  status: active
  statement: 一覧で条件を変えてから詳細を開き、「一覧に戻る」を押すと、同じ条件の一覧に戻る
```

### 5.5 コメント

```criteria
- id: feedback.comment.order
  kind: behavior
  status: active
  statement: 詳細のコメントは、書かれた順に古いものから並ぶ
- id: feedback.comment.count
  kind: behavior
  status: active
  statement: 詳細のコメント欄にコメントの件数が「N件」と表示され、0件のときは「まだコメントはありません」と表示される
- id: feedback.comment.official-badge
  kind: behavior
  status: active
  statement: 運営のコメントには、書いた人の名前の代わりに「運営チーム」と表示される
- id: feedback.comment.moderator-is-official
  kind: behavior
  status: active
  statement: 運営がコメントを書いて送ると、そのコメントは「運営チーム」のコメントとして表示される
- id: feedback.comment.moderator-badge-preview
  kind: behavior
  status: active
  statement: 運営には、コメントを送るボタンの横に、送ったコメントに付く「運営チーム」の札が表示される
- id: feedback.comment.add-immediate
  kind: behavior
  status: active
  statement: コメントを書いて送ると、サーバーの応答を待たずにコメント欄の最後に追加して表示され、入力欄が空になる
- id: feedback.comment.add-persists
  kind: behavior
  status: active
  statement: コメントを送ったあとにページを再読み込みしても、そのコメントが表示される
```

### 5.6 投稿者による編集

```criteria
- id: feedback.edit.prefilled
  kind: behavior
  status: active
  statement: 詳細の編集ボタンを押すと、今の種類・題名・詳細が入った編集のダイアログが開く
- id: feedback.edit.save
  kind: behavior
  status: active
  statement: 編集のダイアログで内容を変えて保存すると「フィードバックを更新しました。」と表示され、ダイアログが閉じたあとの詳細に新しい内容が表示される
- id: feedback.edit.triaged-resets-to-new
  kind: behavior
  status: active
  statement: 状態が検討中の自分の投稿を編集して保存すると、詳細の状態が新規になる
```

### 5.7 削除

```criteria
- id: feedback.delete.confirm-typing
  kind: behavior
  status: active
  statement: 詳細の削除ボタンを押すと「フィードバックを削除しますか？」の確認のダイアログが開き、「削除する」と入力するまで削除を実行できない
- id: feedback.delete.cancel
  kind: behavior
  status: active
  statement: 確認のダイアログでキャンセルすると、投稿は削除されず詳細がそのまま表示される
- id: feedback.delete.success
  kind: behavior
  status: active
  statement: 確認のダイアログで削除を実行すると「フィードバックを削除しました」と表示されて一覧に移り、削除した投稿は一覧に表示されない
- id: feedback.delete.by-moderator
  kind: behavior
  status: active
  statement: 運営が詳細の削除ボタンから、確認のダイアログで理由を書いて削除を実行すると、状態にかかわらずその投稿が削除されて一覧に移り、削除した投稿は一覧に表示されない
- id: feedback.delete.moderator-reason-field
  kind: behavior
  status: retired
  statement: 運営がほかの人の投稿か、状態が新規でない自分の投稿の削除ボタンを押すと、確認のダイアログに「削除の理由」の入力欄が「運営だけに公開」の印とともに表示される。投稿者が状態が新規の自分の投稿を削除するときは、運営でも表示されない
- id: feedback.delete.moderator-reason-required-dialog
  kind: behavior
  status: active
  statement: 運営がほかの人の投稿か、状態が新規でない自分の投稿の削除ボタンを押すと、確認のダイアログに「削除の理由」の入力欄と、入力した文字数と上限（「0 / 500」の形）が表示される。投稿者が状態が新規の自分の投稿を削除するときは、運営でも表示されない
- id: feedback.delete.moderator-kept-data
  kind: behavior
  status: active
  statement: 運営の削除の確認のダイアログに、「消える」が投票・コメント・スクリーンショット、「運営だけに1年間残る」がタイトル・詳細・投稿者・削除の理由であることが表示される
```

#### 削除の記録

```criteria
- id: feedback.deletion-log.entry
  kind: behavior
  status: active
  statement: 運営が一覧を開くと「削除の記録」が表示され、押すと削除の記録のページに移る
- id: feedback.deletion-log.contents
  kind: behavior
  status: active
  statement: 運営が削除の記録のページを開くと、運営が理由を書いて削除した投稿が、削除の新しい順に、元の種類・題名・詳細・投稿者・投稿日時と、削除の理由・削除した人・削除した日時とともに表示される
- id: feedback.deletion-log.header
  kind: behavior
  status: active
  statement: 削除の記録のページには、読み込み中と取得できなかったときも、見出しの横に「運営だけに公開」と「1年間保存」、上に「一覧に戻る」が表示される
- id: feedback.deletion-log.withdrawn-user
  kind: behavior
  status: active
  statement: 削除の記録の投稿者か削除した人が退会しているとき、その名前の代わりに「退会した利用者」と表示される
- id: feedback.deletion-log.empty
  kind: behavior
  status: active
  statement: 削除の記録が1件も無いとき「削除の記録はありません」と表示される
```

### 5.8 運営の操作

```criteria
- id: feedback.admin.save
  kind: behavior
  status: active
  statement: 運営が詳細の「管理者設定」で状態・優先度・運営メモを変えて保存すると、「保存しました」と表示される
- id: feedback.admin.save-immediate
  kind: behavior
  status: active
  statement: 運営が状態を変えて保存を押すと、サーバーの応答を待たずに詳細の状態と対応の状況が新しい状態で表示される
- id: feedback.admin.save-persists
  kind: behavior
  status: active
  statement: 運営が状態・優先度・運営メモを保存したあとにページを再読み込みしても、保存した値が表示される
- id: feedback.admin.context
  kind: behavior
  status: active
  statement: 運営が詳細を開くと、「管理者設定」に、送ったときのページの URL とブラウザの情報が表示される
- id: feedback.admin.app-version
  kind: behavior
  status: active
  statement: 運営が詳細を開くと、「管理者設定」に、送った人が開いていたアプリのコミット ID の先頭7文字が、GitHub のそのコミットを開くリンクとして表示される
- id: feedback.admin.app-version-unknown
  kind: behavior
  status: active
  statement: コミット ID が記録されていない投稿では、「管理者設定」のコミット ID に「不明」と表示される
- id: feedback.admin.merge
  kind: behavior
  status: planned
  statement: 運営が投稿Aを投稿Bに統合すると、Aの状態が重複になり、Aの詳細に「統合先を見る」、Bの詳細の「統合された投稿」にAが表示される
- id: feedback.admin.dashboard
  kind: behavior
  status: planned
  statement: 運営が管理の画面を開くと、新規・対応中・今週完了の件数と、状態ごとのタブで分けた投稿の一覧が表示される
- id: feedback.admin.bulk-update
  kind: behavior
  status: planned
  statement: 運営が管理の画面で複数の投稿を選び、状態か優先度を選んで実行すると、選んだ投稿すべての値が変わる
- id: feedback.admin.report
  kind: behavior
  status: planned
  statement: ログイン済みの利用者が投稿かコメントを通報すると、運営の管理の画面にその通報が表示される
```

## 6. 業務ルールと不変条件

```criteria
- id: feedback.rule.cascade-on-delete
  kind: invariant
  status: active
  statement: 投稿を削除すると、その投稿のコメントと状態の履歴もすべて削除される
- id: feedback.rule.screenshot-gone-on-delete
  kind: invariant
  status: active
  statement: 投稿を削除すると、その投稿に添付されていた画像は誰からも取得できなくなる
- id: feedback.rule.screenshot-file-deleted
  kind: invariant
  status: active
  statement: 投稿の削除が完了したとき、その投稿に添付されていた画像は、保存先からも削除されている（見えなくするだけにしない）
- id: feedback.rule.unused-image-target
  kind: invariant
  status: active
  statement: 1日1回の処理が使われていない画像として扱うのは、保存先に置いてから24時間たち、どの投稿にも付いていない添付の画像だけ
  conditions:
    - id: in-use
      expectation: 投稿に付いているスクリーンショットと要素の画像は、置いてから24時間たっていても扱わない
    - id: unused
      expectation: 置いてから24時間たち、どの投稿にも付いていない画像は扱う
    - id: recent
      expectation: 置いてから24時間たっていない画像は、どの投稿にも付いていなくても扱わない
    - id: unreadable
      expectation: 投稿を読めないときは、どの画像も扱わない
- id: feedback.rule.unused-image-deleted
  kind: invariant
  status: planned
  statement: 使われていない画像は、1日1回の処理で、1回に100件まで保存先から削除される
- id: feedback.rule.moderator-delete-recorded
  kind: invariant
  status: active
  statement: 運営が理由を書いて投稿を削除すると、投稿の削除と同時に、元の種類・題名・詳細・投稿者・投稿日時と、削除の理由・削除した人・削除した日時が記録される
- id: feedback.rule.moderator-delete-not-bypassed
  kind: invariant
  status: active
  statement: 運営は、理由を書いて削除する操作のほかに、ほかの人の投稿を削除できない（DB を直接呼んだ場合も拒否され、投稿は残る）
- id: feedback.rule.deletion-log-retention
  kind: invariant
  status: active
  statement: 削除の記録は、削除から1年を過ぎると自動で消え、1年以内の記録は残る
- id: feedback.rule.deletion-log-survives-user
  kind: invariant
  status: active
  statement: 投稿者か削除した人の利用者を削除しても、削除の記録は残り、その人への参照だけが外れる
- id: feedback.rule.app-version-of-sender
  kind: invariant
  status: active
  statement: 投稿に記録されるコミット ID は、送った人が開いていた画面のもとになったコミットのもの。画面を開いたあとに新しい版がデプロイされても、開いていた画面のコミット ID が記録される
- id: feedback.rule.app-version-format
  kind: invariant
  status: active
  statement: コミット ID として記録されるのは40桁の16進数だけ。それ以外の値を付けて送った投稿は、コミット ID の無い投稿として保存される
- id: feedback.rule.status-history
  kind: invariant
  status: active
  statement: 投稿の状態が変わるたびに、変わったあとの状態と変わった日時が状態の履歴に1件残る。状態が変わらない更新では残らない
- id: feedback.rule.updated-at
  kind: invariant
  status: active
  statement: 詳細に「最終更新」として出す日時は、投稿の種類・題名・詳細か状態が変わったときに、その時刻になる。ほかの変更では変わらない
  conditions:
    - id: edit-and-status
      expectation: 投稿者が内容を編集するか、運営が状態を変えると、その時刻になる
    - id: moderation-only
      expectation: 運営が優先度か運営メモだけを変えても、変わらない
    - id: comment
      expectation: コメントが付いても、変わらない
    - id: vote
      expectation: 投票と投票の取り消しでは、変わらない
- id: feedback.rule.comment-count-matches
  kind: invariant
  status: active
  statement: 投稿のコメント数は、その投稿に付いているコメントの件数と一致し、0未満にならない
- id: feedback.rule.new-post-defaults
  kind: invariant
  status: active
  statement: 利用者が送った投稿は、状態が新規で、優先度・運営メモ・統合先が空のまま作られる。送る側が別の値を指定しても変わらない
- id: feedback.rule.limits-on-every-path
  kind: invariant
  status: active
  statement: 運営以外の利用者の、保存されている投稿とコメントの件数は、Server Action を通さずに DB を直接呼んだ場合も、同時に送った場合も、1日10件・1時間20件の上限を超えない
- id: feedback.rule.user-deleted-keeps-posts
  kind: invariant
  status: planned
  statement: 利用者を削除しても、その利用者が送った投稿と書いたコメントは削除されずに残る
- id: feedback.rule.merge-target-undeletable
  kind: invariant
  status: planned
  statement: ほかの投稿が統合されている投稿は、投稿者も運営も、どの経路からも削除できない
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

表は概要で、約束の正本は下の criteria。

| 入力項目 | 条件 | 違反したときの扱い |
|---------|------|-------------------|
| 種類 | 不具合・機能要望・画面・操作性・その他のどれか | 受け付けない |
| 題名 | 必須（空白だけは不可）、100文字まで | 欄の下に理由を出す。サーバーも受け付けない |
| 詳細 | 必須（空白だけは不可）、2000文字まで | 欄の下に理由を出す。サーバーも受け付けない |
| スクリーンショット | 任意、PNG・JPEG・WebP、5MB まで | 欄の下に理由を出す。サーバーも受け付けない |
| コメント | 必須（空白だけは不可）、1000文字まで | 入力欄の下に理由を出す。サーバーも受け付けない |
| 運営メモ | 2000文字まで | 理由を出す。サーバーも受け付けない |

失敗の表示は、利用者が対処できる理由（上限・入力・投稿の状態）はその理由の文言を、それ以外（DB や通信の失敗）は固定の文言を出し、ログインが切れていたときはログインの案内を開く（`feedback.decision.error-message-policy`）。

```criteria
- id: feedback.validation.post-required
  kind: behavior
  status: active
  statement: 題名か詳細を空のまま、または空白だけで送ると、その欄の下に「タイトルを入力してください」または「詳細を入力してください」が表示され、最初に誤りのある欄にフォーカスが移り、投稿は作られない
- id: feedback.validation.title-max
  kind: constraint
  status: active
  statement: 題名は100文字まで。101文字の題名で送る操作を実行すると、サーバーは受け付けず、投稿は作られない
- id: feedback.validation.description-max
  kind: constraint
  status: active
  statement: 詳細は2000文字まで。2001文字の詳細で送る操作を実行すると、サーバーは受け付けず、投稿は作られない
- id: feedback.validation.screenshot-type
  kind: constraint
  status: active
  statement: 添付できる画像は PNG・JPEG・WebP の5MB以下。それ以外のファイルで送る操作を実行すると、サーバーは受け付けず、投稿は作られない
- id: feedback.validation.screenshot-type-message
  kind: behavior
  status: active
  statement: 送るダイアログで PNG・JPEG・WebP 以外のファイルを選ぶと、「PNG・JPEG・WebP 形式の画像を選んでください」と表示され、画像は添付されない
- id: feedback.validation.comment-max
  kind: constraint
  status: active
  statement: コメントは1000文字まで。1001文字のコメントを送る操作を実行すると、サーバーは受け付けず、コメントは作られない
- id: feedback.validation.comment-blank
  kind: behavior
  status: active
  statement: コメントを空のまま、または空白だけで送ると「コメントを入力してください」と表示され、コメントは作られない
- id: feedback.validation.admin-note-max
  kind: constraint
  status: active
  statement: 運営メモは2000文字まで。2001文字の運営メモを保存する操作を実行すると、サーバーは受け付けず、運営メモは変わらない
- id: feedback.error.post-failed
  kind: behavior
  status: retired
  statement: DB や通信の失敗で投稿を送れなかったとき、ダイアログは入力を保ったまま「送信に失敗しました。時間をおいてもう一度お試しください。」と表示し、もう一度送れる
- id: feedback.error.post-failed-named
  kind: behavior
  status: retired
  statement: DB や通信の失敗で投稿を送れなかったとき、ダイアログは入力を保ったまま「フィードバックを送信できませんでした。時間をおいてもう一度お試しください。」と表示し、もう一度送れる
- id: feedback.error.post-failed-short
  kind: behavior
  status: active
  statement: サーバーが失敗を返して投稿を送れなかったとき、ダイアログは入力を保ったまま「フィードバックを送れませんでした」と表示し、もう一度送れる
- id: feedback.error.post-limit-on-open
  kind: behavior
  status: retired
  statement: その日の上限に達した利用者が送るダイアログを開くと、フォームの代わりに「1日のフィードバック投稿上限（10件）に達しました。」「明日またお試しください。」と、一覧へのリンクが表示される
- id: feedback.error.post-limit-open-until
  kind: behavior
  status: active
  statement: その日の上限に達した利用者が送るダイアログを開くと、フォームの代わりに「フィードバックを送れるのは1日10件までです。」「明日また送れます。」と、一覧へのリンクが表示される
- id: feedback.error.post-limit-on-submit
  kind: behavior
  status: retired
  statement: ダイアログを開いたあとに上限に達し、送るボタンを押して受け付けられなかったとき、入力を保ったまま「1日のフィードバック投稿上限（10件）に達しました。明日またお試しください。」と表示される
- id: feedback.error.post-limit-submit-until
  kind: behavior
  status: active
  statement: ダイアログを開いたあとに上限に達し、送るボタンを押して受け付けられなかったとき、入力を保ったまま「フィードバックを送れるのは1日10件までです。明日また送れます。」と表示される
- id: feedback.error.edit-failed
  kind: behavior
  status: retired
  statement: DB や通信の失敗で編集を保存できなかったとき、ダイアログは入力を保ったまま「更新に失敗しました。時間をおいてもう一度お試しください。」と表示し、もう一度保存できる
- id: feedback.error.edit-failed-named
  kind: behavior
  status: retired
  statement: DB や通信の失敗で編集を保存できなかったとき、ダイアログは入力を保ったまま「フィードバックを更新できませんでした。時間をおいてもう一度お試しください。」と表示し、もう一度保存できる
- id: feedback.error.edit-failed-short
  kind: behavior
  status: active
  statement: サーバーが失敗を返して編集を保存できなかったとき、ダイアログは入力を保ったまま「フィードバックを更新できませんでした」と表示し、もう一度保存できる
- id: feedback.error.edit-status-changed
  kind: behavior
  status: active
  statement: 編集のダイアログを開いている間に投稿の状態が新規・検討中以外に変わり、保存できなかったとき、入力を保ったまま「受付中または検討中のフィードバックのみ編集できます」と表示される
- id: feedback.error.delete-failed
  kind: behavior
  status: retired
  statement: 削除に失敗したとき、確認のダイアログに「削除に失敗しました。時間をおいて再度お試しください」と表示され、投稿は残る
- id: feedback.error.delete-failed-named
  kind: behavior
  status: retired
  statement: 削除に失敗したとき、確認のダイアログに「投稿を削除できませんでした。時間をおいて再度お試しください」と表示され、投稿は残る
- id: feedback.error.delete-failed-short
  kind: behavior
  status: active
  statement: 削除に失敗したとき、確認のダイアログに「投稿を削除できませんでした」と表示され、投稿は残る
- id: feedback.error.delete-unconfirmed
  kind: behavior
  status: retired
  statement: 投稿者または運営が削除を実行して応答が返らなかったとき、確認のダイアログに「結果を確認できませんでした。ページを再読み込みして確かめてください」と表示される
- id: feedback.error.author-delete-unconfirmed
  kind: behavior
  status: retired
  statement: 投稿者として削除を実行して応答が返らなかったとき、確認のダイアログに「結果を確認できませんでした。ページを再読み込みして確かめてください」と表示される
- id: feedback.error.moderator-delete-unconfirmed
  kind: behavior
  status: retired
  statement: 運営として削除を実行して応答が返らなかったとき、確認のダイアログに「投稿を削除できたか確認できませんでした」と表示され、「削除する」の代わりに「一覧を確かめる」が表示される。「一覧を確かめる」を押すと一覧に移る
- id: feedback.error.answer-lost
  kind: behavior
  status: active
  statement: 投稿・編集・コメント・管理者設定の保存・削除で、通信が途切れてサーバーの応答を受け取れないと、送信中の表示のまま同じ操作を裏で送り直し、済んでいれば1回で成功したときと同じ表示になる
  conditions:
    - id: post
      expectation: 投稿が済んでいるのに応答だけが途切れたとき、裏で送り直し、成功の表示になる
    - id: edit
      expectation: 編集が済んでいるのに応答だけが途切れたとき、裏で送り直し、成功の表示になる
    - id: comment
      expectation: コメントが済んでいるのに応答だけが途切れたとき、裏で送り直し、成功の表示になる
    - id: admin-save
      expectation: 管理者設定の保存が済んでいるのに応答だけが途切れたとき、裏で送り直し、成功の表示になる
    - id: author-delete
      expectation: 投稿者の削除が済んでいるのに応答だけが途切れたとき、裏で送り直し、成功の表示になる
    - id: moderator-delete
      expectation: 運営の削除が済んでいるのに応答だけが途切れたとき、裏で送り直し、成功の表示になる
- id: feedback.error.no-answer
  kind: behavior
  status: active
  statement: 投稿・編集・コメント・管理者設定の保存・削除を送り直しても応答を受け取れないと、入力を保ったまま「サーバーに接続できず、（対象）を（操作）できたか確認できませんでした」と表示され、もう一度実行できる
  conditions:
    - id: post
      expectation: 「サーバーに接続できず、フィードバックを送れたか確認できませんでした」と表示され、もう一度送れる
    - id: edit
      expectation: 「サーバーに接続できず、フィードバックを更新できたか確認できませんでした」と表示され、もう一度保存できる
    - id: comment
      expectation: 追加して見せたコメントが消え、「サーバーに接続できず、コメントを送れたか確認できませんでした」と表示され、もう一度送れる
    - id: admin-save
      expectation: 詳細の状態の表示が保存前に戻り、「サーバーに接続できず、管理者設定を保存できたか確認できませんでした」と表示され、選んだ値のままもう一度保存できる
    - id: author-delete
      expectation: 投稿者の確認のダイアログに「サーバーに接続できず、投稿を削除できたか確認できませんでした」と表示され、もう一度削除できる
    - id: moderator-delete
      expectation: 運営の確認のダイアログに「サーバーに接続できず、投稿を削除できたか確認できませんでした」と表示され、もう一度削除できる
- id: feedback.error.resend-single
  kind: behavior
  status: active
  statement: 応答を受け取れなかった投稿かコメントを、同じ内容のままもう一度送っても、1件だけが保存される
  conditions:
    - id: post
      expectation: 結果が分からないままの投稿をもう一度送っても、投稿は1件だけ
    - id: comment
      expectation: 結果が分からないままのコメントをもう一度送っても、コメントは1件だけ
- id: feedback.error.delete-image-failed
  kind: behavior
  status: active
  statement: 添付の画像を保存先から消せなかったとき、投稿の削除は失敗として扱われ、投稿は残って、もう一度削除できる
- id: feedback.error.comment-failed
  kind: behavior
  status: retired
  statement: DB や通信の失敗でコメントを送れなかったとき、追加して見せたコメントは消え、入力欄に書いた内容を保ったまま「コメントを送れませんでした。時間をおいてもう一度お試しください。」と表示される
  conditions:
    - id: server-failed
      expectation: サーバーが DB の失敗を返したとき、追加したコメントが消え、書いた内容が残り、理由が出る
    - id: no-response
      expectation: 通信の失敗で応答が返らないとき、追加したコメントが消え、書いた内容が残り、同じ理由が出る
- id: feedback.error.comment-failed-short
  kind: behavior
  status: active
  statement: サーバーが失敗を返してコメントを送れなかったとき、追加して見せたコメントは消え、入力欄に書いた内容を保ったまま「コメントを送れませんでした」と表示される
- id: feedback.error.comment-limit
  kind: behavior
  status: retired
  statement: コメントの上限に達して受け付けられなかったとき、入力欄に書いた内容を保ったまま「コメントの投稿上限に達しました。しばらくお待ちください。」と表示される
- id: feedback.error.comment-limit-until
  kind: behavior
  status: active
  statement: コメントの上限に達して受け付けられなかったとき、入力欄に書いた内容を保ったまま「コメントを送れるのは1時間に20件までです。1時間たつと、また送れます。」と表示される
- id: feedback.error.admin-save-failed
  kind: behavior
  status: retired
  statement: 運営の「管理者設定」の保存に失敗すると「保存に失敗しました」と表示され、状態・優先度・運営メモと、詳細の状態の表示が保存前の値に戻る
- id: feedback.error.admin-save-failed-named
  kind: behavior
  status: retired
  statement: 運営の「管理者設定」の保存にログインが切れていたこと以外の理由で失敗すると「管理者設定を保存できませんでした」と表示され、状態・優先度・運営メモと、詳細の状態の表示が保存前の値に戻る
  conditions:
    - id: server-failed
      expectation: サーバーが DB の失敗を返したとき、失敗と出て、値と詳細の状態の表示が保存前に戻る
    - id: no-response
      expectation: 通信の失敗で応答が返らないとき、失敗と出て、値と詳細の状態の表示が保存前に戻る
- id: feedback.error.admin-save-refused
  kind: behavior
  status: active
  statement: 運営の「管理者設定」の保存に、ログインが切れていたこと以外の理由でサーバーが失敗を返すと「管理者設定を保存できませんでした」と表示され、状態・優先度・運営メモと、詳細の状態の表示が保存前の値に戻る
- id: feedback.error.list-fetch-failed
  kind: behavior
  status: retired
  statement: 一覧の取得に失敗すると「一覧を取得できませんでした。もう一度お試しください。」と「再試行」が表示され、「再試行」を押すと取得し直す
- id: feedback.error.list-fetch-failed-named
  kind: behavior
  status: retired
  statement: 一覧の取得に失敗すると「フィードバックの一覧を取得できませんでした。もう一度お試しください。」と「再試行」が表示され、「再試行」を押すと取得し直す
  conditions:
    - id: first
      expectation: 最初の取得に失敗したとき、文言と「再試行」が出て、押すと取得し直す
    - id: more
      expectation: 「もっと見る」で続きを取得できなかったとき、文言と「再試行」が出て、押すと続きを取得し直す
- id: feedback.error.list-fetch-failed-short
  kind: behavior
  status: active
  statement: 一覧の取得に失敗すると「フィードバックの一覧を取得できませんでした」と「再試行」が表示され、「再試行」を押すと取得し直す
  conditions:
    - id: first
      expectation: 最初の取得に失敗したとき、文言と「再試行」が出て、押すと取得し直す
    - id: more
      expectation: 「もっと見る」で続きを取得できなかったとき、文言と「再試行」が出て、押すと続きを取得し直す
- id: feedback.error.viewer-unavailable
  kind: behavior
  status: active
  statement: 認証または利用者情報の取得に失敗した利用者が一覧か詳細を開くと、ログインの案内は出ず、取得できなかった旨と「再試行」が表示され、「再試行」を押すと取得し直す
- id: feedback.error.duplicate-post
  kind: behavior
  status: active
  statement: 直前の自分の投稿とほぼ同じ内容の投稿を送って受け付けられなかったとき、入力を保ったまま「直前の投稿とほぼ同じ内容です。」と、直前の投稿の題名が表示され、題名を押すとその投稿の詳細が新しいタブで開く
- id: feedback.error.deletion-reason-required
  kind: behavior
  status: active
  statement: 運営が理由を書かずに（空白だけを含む）削除を実行しようとすると「削除の理由を入力してください」と表示され、投稿は削除されない
- id: feedback.error.moderator-delete-failed
  kind: behavior
  status: retired
  statement: 運営の削除に失敗したとき、確認のダイアログに「投稿を削除できませんでした。時間をおいて再度お試しください」と表示され、投稿と書いた理由は残る
- id: feedback.error.moderator-delete-failed-short
  kind: behavior
  status: active
  statement: 運営の削除に失敗したとき、確認のダイアログに「投稿を削除できませんでした」と表示され、投稿と書いた理由は残って、もう一度「削除する」を押せる
- id: feedback.error.deletion-log-load-failed
  kind: behavior
  status: active
  statement: 削除の記録を取得できなかったとき、取得できなかった旨と「再試行」が表示され、「再試行」を押すと取得し直す
```


```criteria
- id: feedback.error.detail-load
  kind: behavior
  status: active
  statement: フィードバックの詳細の本体を読み込めなかった場合、存在しない場合の画面の代わりに「フィードバックを取得できませんでした」と再試行の導線が表示される
- id: feedback.error.comments-load
  kind: behavior
  status: active
  statement: コメントの取得に失敗すると、コメントの節に取得の失敗と再試行が表示され、コメントが0件であるときの表示は出ない
- id: feedback.error.vote-state-load
  kind: behavior
  status: active
  statement: 自分の投票状態を取得できない場合、投票ボタンは未投票として表示されず、状態の取得に失敗したことが表示される
- id: feedback.error.merged-load
  kind: behavior
  status: active
  statement: 統合元の投稿の取得に失敗すると、統合元を表示する区画に取得できなかった旨と再試行が表示される
- id: feedback.error.screenshot-reference
  kind: constraint
  status: active
  statement: ログイン済みの利用者から添付画像を求められ、投稿からの参照を一時的な障害で確認できない場合、画像を返さず503を返す
```

## 8. 非機能要件

```criteria
- id: feedback.limit.post-daily
  kind: constraint
  status: active
  statement: 運営以外の利用者が、日本時間の同じ日に送れる投稿は10件まで。11件目はサーバーが受け付けず、日本時間の0時を過ぎるとまた送れる
- id: feedback.limit.comment-hourly
  kind: constraint
  status: active
  statement: 運営以外の利用者が直近1時間に書けるコメントは20件まで。21件目はサーバーが受け付けない
- id: feedback.limit.moderator-exempt
  kind: constraint
  status: active
  statement: 運営は、投稿とコメントのどちらの上限にもかからない
- id: feedback.limit.fail-closed
  kind: constraint
  status: active
  statement: 上限の判定に使う件数を確かめられないとき、サーバーは投稿とコメントを受け付けない
- id: feedback.limit.duplicate-post
  kind: constraint
  status: active
  statement: 利用者（運営を含む）が、24時間以内に送って残っている直前の自分の投稿と、題名と詳細をつないだ文が75%以上一致する投稿を送ると、サーバーは受け付けない
  conditions:
    - id: similar
      expectation: 75%以上一致する投稿は、記号・空白・種類が違っていても受け付けられない
    - id: different
      expectation: 一致が75%に満たない投稿は受け付けられる
    - id: window
      expectation: 直前の投稿から24時間を過ぎていれば、同じ内容でも受け付けられる
    - id: latest-only
      expectation: 直前より前の自分の投稿や、ほかの利用者の投稿とは、同じ内容でも受け付けられる
    - id: moderator
      expectation: 運営が送っても、同じように受け付けられない
    - id: direct
      expectation: Server Action を通さずに DB を直接呼んだ場合も受け付けられない
    - id: concurrent
      expectation: 同じ内容を同時に2つ送ると、1つだけが受け付けられる
- id: feedback.limit.deletion-reason-length
  kind: constraint
  status: active
  statement: 削除の理由は、前後の空白を除いて1文字以上500文字以内で、外れる理由ではサーバーは削除を受け付けず、投稿は残る
- id: feedback.a11y.result-count-announced
  kind: constraint
  status: active
  statement: 一覧の件数「N件」が変わると、スクリーンリーダーに新しい件数が読み上げられる（aria-live="polite"）
- id: feedback.a11y.admin-result-announced
  kind: constraint
  status: retired
  statement: 運営の「管理者設定」の保存の結果（「保存しました」「保存に失敗しました」）は、スクリーンリーダーに読み上げられる（aria-live="polite"）
- id: feedback.a11y.admin-result-announced-named
  kind: constraint
  status: active
  statement: 運営の「管理者設定」の保存の結果（「保存しました」「管理者設定を保存できませんでした」）は、スクリーンリーダーに読み上げられる（aria-live="polite"）
- id: feedback.a11y.admin-pending-keeps-focus
  kind: constraint
  status: active
  statement: 「管理者設定」の保存中は保存ボタンが aria-disabled="true" になり、キーボードのフォーカスはボタンに残る
```

## 9. 決定事項

```decisions
- id: feedback.decision.access-login-only
  status: accepted
  decision: 一覧と詳細はログイン済みの利用者だけに見せる。未ログインにはログインを案内する
  reason: ログインを必須にして荒らしを抑え、投稿者の名前を出す前提をそろえるため
- id: feedback.decision.post-dialog-only
  status: accepted
  decision: 送る画面は専用のページを設けず、ダイアログだけにする。入口はクイック操作（全画面）と、一覧・詳細のヘッダーの主な操作
  reason: どの画面からでも、今見ている画面を離れずに2回の操作で送れるようにするため
  rejected:
    - 専用ページ（/feedback/new）: 送るときに今のページを離れ、送ったときのページの URL も取りにくくなる
- id: feedback.decision.moderator-role
  status: accepted
  decision: 運営の操作は、利用者の役割 MODERATOR に許す。別の管理者の役割は作らない
  reason: 既存の役割で足りるため
- id: feedback.decision.category-labels
  status: accepted
  decision: 種類の表示名を「不具合 / 機能要望 / 画面・操作性 / その他」、状態の表示名を「新規 / 検討中 / 対応予定 / 対応中 / 完了 / 対応しない / 重複」にする。DB の値は変えない
  reason: 画面モックの表示名に、一覧・詳細・ダイアログでそろえるため
- id: feedback.decision.default-statuses
  status: accepted
  decision: 一覧の状態の既定は、新規・検討中・対応予定・対応中（未完了）の4つにする。状態は7つの個別のチェックで選ぶ
  reason: 画面モックの初期値。まだ対応が終わっていない声を探すのが主な使い方で、完了したものはチェック1つで足せる
  rejected:
    - 対応予定・対応中・完了だけを既定にし、検討中をトグルで足す（旧要件）: 新しい声と検討中の声が既定で見えず、同じ要望を探す役に立たない
    - 「見送り・統合済みも表示」のトグル1つ: 状態ごとの件数を見せられない
- id: feedback.decision.search-on-enter
  status: accepted
  decision: 一覧の検索は、シナリオ一覧と同じく Enter で確定する。入力欄の右端には「検索欄をクリア」と「Enterで検索」を置き、件数は見出しの右に移す
  reason: 2026-12-29 に利用者が決めた。画面ごとに検索の始まり方が違うと迷う
  rejected:
    - 入力のたびに検索する: シナリオ一覧と操作がそろわない
- id: feedback.decision.empty-message-unified
  status: accepted
  decision: 空の状態の文言は「1件も無い」と「条件に合わない」の2つにし、検索で0件のときの専用の文言は設けない
  reason: 画面モックで空の状態の文言を全画面でそろえたため
- id: feedback.decision.screenshot-any-category
  status: accepted
  decision: スクリーンショットは、どの種類でも1枚まで添付できる
  reason: 種類を切り替えるたびに添付の欄が出たり消えたりして、スマホで下の欄が上下に動いたため。不具合などに限る理由は弱い
  rejected:
    - 不具合・画面・操作性のときだけ添付できる（計画 feedback-screenshot-attachment（7533289d） の当初の案）: 種類を選び直すたびに画面が揺れる
- id: feedback.decision.screenshot-private-storage
  status: accepted
  decision: 添付の画像は非公開の保存先に置き、ログイン済みで、かつその画像を添付した投稿があるときだけ返す
  reason: 公開の保存先に置くと、「ログイン済みだけが見られる」を守れないため
  rejected:
    - シナリオの表紙と同じ公開の保存先: 画像の場所を知っていれば誰でも見られる
- id: feedback.decision.status-history
  status: accepted
  decision: 状態の変更を履歴として残し、詳細の対応の状況に段階ごとの日付を出す
  reason: 投稿者が、いつ対応が進んだかを確かめられるようにするため。通知の作成にも使える
- id: feedback.decision.edit-delete-window
  status: accepted
  decision: 投稿者の編集は状態が新規・検討中のあいだだけ、削除は新規のあいだだけにする。検討中で編集すると新規に戻す
  reason: 運営が対応を決めたあとに内容が変わると、判断と内容がずれるため。検討中の編集は、運営に見直してもらうために新規に戻す
- id: feedback.decision.delete-confirm-typing
  status: accepted
  decision: 削除の確認では「削除する」と入力させる
  reason: 投票とコメントもすべて消え、元に戻せないため
- id: feedback.decision.moderator-delete
  status: accepted
  decision: 運営は、状態にかかわらずどの投稿も、理由を書いて削除できる。ボタンは投稿者の削除と同じ題名の下に置き、「削除する」と入力する確認も同じにする。投稿者には通知しない。運営が、状態が新規の自分の投稿を削除するときは、投稿者として扱い、理由を求めない
  reason: 不適切な投稿は、対応を進めたあとに見つかることもあるため。同じ操作は同じ場所と手順にそろえる（2026-12-31 ユーザーの承認）
  rejected:
    - 「管理者設定」の中に置く: 値を選んで保存する欄に、元に戻せない操作が混ざる
    - 削除したことを投稿者に通知する: 通知から開ける投稿が残っておらず、荒らしへの反応にもなる
- id: feedback.decision.deletion-log
  status: accepted
  decision: 運営の削除では、理由を必須にし、元の投稿の種類・題名・詳細・投稿者・投稿日時とともに1年間残して、運営だけが専用のページで見られるようにする。画像・投票・コメントは残さない。記録のページは件数で区切らず、残っているものをすべて並べる。記録は DB の関数の中で投稿の削除と同時に作り、運営にも投稿を直接消す権限と記録を書き換える権限を与えない
  reason: なぜ削除されたかを、運営があとから確かめられるようにするため（2026-12-31 のユーザーの要望）。理由だけでは何を消したか分からないので、元の文面も残す。個人の情報を含みうるので、期限を決めて消す
  rejected:
    - 投稿に削除済みの印を付けて残す: 一覧・検索・件数・通知など、投稿を読むすべての場所で除く必要があり、漏れると消したはずの投稿が見える
    - 期限なしで残す: 消した個人情報を持ち続けることになる
- id: feedback.decision.admin-on-detail
  status: accepted
  decision: 運営の操作（状態・優先度・運営メモ）は、詳細の「管理者設定」に置く。管理の画面は後で作る。削除だけは feedback.decision.moderator-delete のとおり、投稿者と同じ場所に置く
  reason: 1件ずつ扱う今の件数では、詳細で足りるため
- id: feedback.decision.rate-limit-db-count
  status: accepted
  decision: 回数の上限は、DB に保存された投稿とコメントの件数を数えて判定する
  reason: Cloudflare の環境は処理ごとに状態を持てず、メモリで数えられないため
- id: feedback.decision.limits-enforced-in-db
  status: accepted
  decision: 投稿者による編集・削除の制限と、投稿・コメントの回数の上限、ほぼ同じ内容の連続投稿の防止は、DB で守る（編集・削除・回数は Server Action でも判定する）。票数とコメント数は、運営も含めて利用者には書き換えさせない
  reason: Server Action の判定は利用者に理由を伝えるためのもので、それだけでは DB を直接呼ぶ書き込みと同時の送信を防げないため
  rejected:
    - Server Action だけで守る: 上の理由
- id: feedback.decision.rate-limit-calendar-day
  status: accepted
  decision: 投稿の上限は、日本時間の日付ごとに数える
  reason: 上限の案内の「明日また送れます」と、実際に送れるようになる時刻を一致させるため
  rejected:
    - 直近24時間で数える: 「明日」の文言と合わず、いつ送れるようになるかが分からない
- id: feedback.decision.rate-limit-fail-closed
  status: accepted
  decision: 上限の判定に使う件数を確かめられないときは、投稿とコメントを受け付けず、こちら側の不調であることを表示する
  reason: 件数を読めないときは保存もできない見込みが高い。通すと理由の分からない失敗か、上限の効かない状態になるため
  rejected:
    - 件数を確かめられないときは通す: 保存も失敗しやすく、荒らし対策が効かない時間ができる
- id: feedback.decision.rate-limit-check-on-open
  status: accepted
  decision: ダイアログを開くときにも上限を確かめて案内を出すが、この確認に失敗したときはフォームを開く。受け付けるかどうかは送るときのサーバーの判定で決める
  reason: 開くときの確認は、書く前に知らせるための案内で、守るのは送るときの判定だから
- id: feedback.decision.moderator-limit-exempt
  status: accepted
  decision: 運営は、投稿とコメントのどちらの上限にもかからない。ほぼ同じ内容の連続投稿は、運営も止める
  reason: 運営がまとめて回答や整理をするときに止まらないようにするため。ほぼ同じ内容を続けて送る必要は運営にも無い
- id: feedback.decision.duplicate-post-check
  status: accepted
  decision: 連続投稿は、24時間以内に送って残っている直前の自分の投稿1件と、題名と詳細をつないだ文を比べて判定する。全角と半角・大文字と小文字の違いをそろえ、記号と空白を除いてから、2文字ずつの並びがどれだけ重なるか（Dice 係数）を出し、75%以上なら止める。種類と画像の違いは見ない
  reason: 少しだけ変えた文面の連投も止めるため（2026-12-31 のユーザーの要望）。試した例では、止めたい文面は77%以上、別の要望は68%以下だった。直前の投稿は、対応予定などに進むと編集できないので、編集を勧める文は書かず、投稿へのリンクを出す（2026-12-31 のユーザーの決定）
  rejected:
    - 完全に同じ文面だけを止める: 1文字変えれば続けて送れる
    - pg_trgm の similarity を使う: 日本語の短い文では値が低く出て、止めたい文面と別の要望が分かれなかった
    - 過去のすべての投稿と比べる: 直ったあとに再発した不具合を、同じ文面で知らせられなくなる
- id: feedback.decision.error-message-policy
  status: accepted
  decision: 失敗の表示は、利用者が対処できる理由（ログイン・上限・入力・投稿の状態）はその理由の文言にし、上限はいつまた送れるかを書く。それ以外（DB の失敗など）は、起きたことだけを「〜できませんでした」と書く。入力は保ち、次にすることは画面の状態（もう一度押せるボタン・「再試行」）で見せる。投票・投稿・編集・コメント・管理者設定でログインが切れていたときは、文言の代わりにログインの案内を開く（[requirements-common-login-expired.md](requirements-common-login-expired.md)）。応答が届かなかったときは、失敗とは言わず、アプリが裏で同じ操作を送り直して成否を確かめる。それでも応答が無いときだけ「〜できたか確認できませんでした」と書く
  reason: DB の生のエラー文は利用者に意味が無く、内部の情報を見せてしまうため。「時間をおいてもう一度」は、いつ直るか分からないまま待たせるので使わない（2027-01-01 ユーザーの決定）。応答が届かないときに一覧へ戻って確かめてもらうのは、どれが自分の投稿か分かりづらく手間なので、アプリが確かめる（2027-01-01 ユーザーの決定）
  rejected:
    - サーバーが返した文をそのまま出す: DB の生のエラー文が出る
- id: feedback.decision.db-read-scope
  status: accepted
  decision: 投稿・コメント・状態の履歴・票は、DB でもログイン済みの利用者だけが読めるようにする。運営メモと、送ったときのページの URL・ブラウザの情報は、運営だけが読める
  reason: 画面で守っている範囲（ログイン済みだけ）を DB でも守るため。ページの URL とブラウザの情報は運営が不具合を調べるための情報で、ほかの利用者に見せる理由が無いため
  rejected:
    - 今のまま未ログインでも読める: 公開の anon キーで、画面でログインを求めている中身を読めてしまう
    - ログイン済みなら URL とブラウザの情報も読める: 利用者の環境の情報を、ほかの利用者に渡す理由が無い
- id: feedback.decision.delete-images-first
  status: accepted
  decision: 投稿の削除では、先に添付の画像を保存先から消し、消せたときだけ投稿を消す
  reason: 投稿を先に消すと、画像の削除に失敗したときに、どの投稿の画像か分からないファイルが残り続けるため。画像を消したあとで投稿の削除に失敗すると画像の無い投稿が残るが、もう一度削除できる。画像を消している間に運営が状態を変えたときだけは、投稿は画像の無いまま残り、投稿者には削除できなくなる（運営は削除できる）
  rejected:
    - 投稿を先に消し、画像の削除の失敗は記録だけする: 利用者が消したつもりの画像が保存先に残る
- id: feedback.decision.unused-image-cleanup
  status: accepted
  decision: どの投稿にも付いていない画像は、Discord Bot の Worker が1日1回（日本時間の4時5分）、保存先の一覧と投稿を突き合わせて探す。今ある定期実行に相乗りし、専用の定期実行は足さない。最初は件数とキーをログに出すだけにし、本番に残っている数を利用者（運営者）が確かめてから、削除を有効にする
  reason: 投稿の保存の応答が途切れたときや、処理が途中で止まったときに、画像だけが残るため。消した画像は戻せないので、置いてから24時間は送信の途中とみなし、投稿を一度でも読めないか、DB が数えた件数と返った行の数が合わなければ何も扱わない。無料プランの定期実行はアカウント全体で5本までなので、本数を増やさない（2026-12-25 に方針、2027-01-02 に相乗りを決定）
  rejected:
    - 専用の定期実行を1本足す: 5本の枠のうち4本を Bot が使うことになる
    - アプリの Worker で行う: OpenNext の Worker には定期実行を足しにくい
- id: feedback.decision.app-version-of-sender
  status: accepted
  decision: すべての投稿に、送った人が開いていた画面のコミット ID を記録する。値はビルドのときに画面に埋め込み、投稿と一緒に送る
  reason: 報告された画面を、そのときのコードと突き合わせて調べられるようにするため。古い画面を開いたままの人がいるので、保存した時点の最新のデプロイとは一致しないことがある
  rejected:
    - 保存した時点でデプロイされている最新のコミットを記録する: デプロイの前から画面を開いていた人の投稿で、見ていない版を指してしまう
    - 要素を選んだ投稿だけに記録する: 不具合の報告など、要素を選ばない投稿でも調べるのに要る
- id: feedback.decision.priority-moderator-only
  status: accepted
  decision: 優先度は運営だけに表示する。投稿者を含むほかの利用者には、対応の進み具合を状態で伝える
  reason: 優先度は運営が作業の順番を決めるための値で、「低」を見た投稿者が後回しにされたと受け取りやすいため
  rejected:
    - 全員に見せる（画面モックの詳細の見出し）: 上の理由。モックの優先度は運営から見た表示として扱う
- id: feedback.decision.updated-at-visible-changes
  status: accepted
  decision: 「最終更新」は、投稿の内容か状態が変わったときだけ変える。優先度と運営メモの変更では変えない
  reason: 投稿者が、書いた内容と対応の進み具合がいつのものかを知るための日付だから。運営だけが見る値で動くと、何も変わっていないのに日付だけが新しくなり、運営の作業も伝わってしまう
  rejected:
    - 投稿の行が変わるたびに変える: 投票やコメントが付くたびに日付が新しくなり、内容と対応の新しさが分からなくなる
- id: feedback.decision.blank-text-rejected
  status: accepted
  decision: 空白（スペースや改行）だけの題名・詳細は、空として受け付けない
  reason: 中身の無い投稿が一覧に並ぶのを防ぐため。コメントの扱いとそろえる
- id: feedback.decision.comment-input-readonly-while-sending
  status: accepted
  decision: コメントを送っている間は、空にした入力欄を編集できないようにし、応答が来たら書けるようにする
  reason: 送れなかったときは書いた内容を入力欄に戻すので、待つ間に書いたものを上書きしてしまうため
- id: feedback.decision.withdrawn-user-keeps-posts
  status: accepted
  decision: 投稿やコメントを書いた利用者が退会しても、その投稿とコメントは残し、名前の代わりに「退会した利用者」と表示する
  reason: ほかの利用者の票とコメント、運営の回答がぶら下がっており、消すと議論ごと失われるため
  rejected:
    - 投稿とコメントも一緒に削除する: ほかの利用者の票・コメントと運営の回答まで消える
- id: feedback.decision.merge-target-undeletable
  status: accepted
  decision: ほかの投稿が統合されている投稿は、投稿者も運営も削除できないようにし、DB で守る
  reason: 統合で複数の投稿の票が集まっており、消すと複数人の声がまとめて失われ、統合元の「統合先を見る」も行き先を失うため
  rejected:
    - 統合元の状態を新規に戻す: 統合先に移った票は戻らず、同じ要望が再び分かれる
    - 統合元に「統合先は削除されました」と出す: 声が失われることは変わらない
- id: feedback.decision.note-to-ui
  status: accepted
  decision: 送るダイアログの注意書きは、公開の範囲の札と項目名の2行にまとめる。送ったあとと一覧が空のときの案内は、文章ではなく次に押すボタンで示す
  reason: 文章ではなく画面の部品で伝える（ユーザー指示 2026-12-30）。取得に失敗したときの「もう一度お試しください」は、すぐ下の「再試行」と重なるので出さない
```

## 10. 未決定事項

なし
