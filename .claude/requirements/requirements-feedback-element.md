# フィードバックの要素の選択 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 （「画面の要素を選んでいるところ」PC・スマホ、「フィードバックのダイアログ（画面の要素を選ぶ）」、「フィードバック詳細の管理者設定」のボード）
- 関連する計画: feedback-element-picker（7795d87d）

## 1. 目的

「どのボタンの話か」「画面のどこがおかしいか」を言葉で説明するのは、書く側にも読む側にも手間がかかる。送るダイアログから画面の要素を1つ選んで添付できるようにし、利用者は指すだけで場所を伝えられ、運営は書かれた内容がどの部品のことかを取り違えずに調べられるようにする。

送る操作そのもの・スクリーンショット・一覧・詳細は [requirements-feedback.md](requirements-feedback.md) に従う。

## 2. 利用者と権限

表は概要で、約束の正本は下の criteria。送る権限は [requirements-feedback.md](requirements-feedback.md) の 2 に従う。

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 未ログイン | なし | 要素を選んで送る、要素の情報を読む |
| ログイン済み（MEMBER） | 自分が送る投稿に、画面の要素を1つ添付する | 送ったあとの要素の情報と画像を見る（自分の投稿でも）、他人の投稿に添付する |
| 運営（MODERATOR） | MEMBER のすべて、投稿に添付された要素の情報と画像を見る | 他人の投稿に添付する |

```criteria
- id: feedback.element.access.detail-hidden
  kind: behavior
  status: active
  statement: 運営以外の利用者が、要素が添付された投稿の詳細を開いても（自分の投稿を含む）、選んだ要素の情報と画像は表示されない
- id: feedback.element.access.moderator-only-read
  kind: authorization
  status: active
  statement: 運営以外の利用者は、投稿者本人と未ログインを含め、DB を直接呼んでも、添付された要素の情報を読めない
- id: feedback.element.access.image-moderator-only
  kind: authorization
  status: active
  statement: 運営以外の利用者が、投稿者本人と未ログインを含め、選んだ要素の画像を直接取得しようとすると拒否され、画像は返らない
- id: feedback.element.access.own-post-only
  kind: authorization
  status: active
  statement: 投稿者以外の利用者（運営を含む）が、DB を直接呼んで他人の投稿に要素の情報を付けようとすると拒否され、何も保存されない
```

## 3. 範囲

### 対象

- 送るダイアログから要素を選ぶ操作（マウス・タッチ・キーボード）と、選んだ要素の表示・取り外し
- 選んだ要素の情報と、選んだ時点の要素とその周りの画像の、保存と公開範囲
- 運営への表示（詳細の「管理者設定」）

### 範囲外

- 2つ以上の要素の添付と、要素ごとのメモ
- 送ったあとの要素の付け替え・取り外し
- 開いたメニューやほかのダイアログの中の要素（送るダイアログを開くときに閉じるため、選べない）

## 4. 利用者の流れ

ログイン済みの利用者:

1. 送るダイアログで「画面の要素を選ぶ」を押す。ダイアログが隠れ、元の画面と案内が見える
2. 要素を選ぶ
   - マウス: 重ねた要素に枠が付き、クリックすると選ばれる
   - タッチ: タップした要素に枠が付き、「この要素を選ぶ」で決まる。違う要素をタップすると枠が移る
   - キーボード: Tab で移った要素に枠が付き、Enter で選ばれる
   - やめるときは「キャンセル」か Esc
3. ダイアログに戻る。書きかけの内容は残り、選んだ要素とその周りの画面が、要素を破線で囲んだ画像で表示され、文言と種類が添えられる。この画像も運営に届くので、違っていたり困るものが写っていたりすれば、外して選び直す
4. 送る

運営:

1. 詳細の「管理者設定」で、選ばれた要素の情報と選んだ時点の画像を、ページの URL・ブラウザの情報・アプリのコミット ID とあわせて確かめる

## 5. 機能要件

### 5.1 選ぶ操作を始める・やめる

```criteria
- id: feedback.element.pick.entry
  kind: behavior
  status: active
  statement: 送るダイアログでは、どの種類を選んでも「画面の要素を選ぶ」が表示される
- id: feedback.element.pick.not-in-edit
  kind: behavior
  status: active
  statement: 編集のダイアログには、「画面の要素を選ぶ」が表示されない
- id: feedback.element.pick.start
  kind: behavior
  status: active
  statement: 送るダイアログで「画面の要素を選ぶ」を押すと、ダイアログが隠れて元の画面が見え、選び方の案内と「キャンセル」が表示される
- id: feedback.element.pick.cancel
  kind: behavior
  status: active
  statement: 要素を選んでいる間に「キャンセル」か Esc を押すと、要素を選ばないまま、書きかけの種類・題名・詳細・スクリーンショットが残った送るダイアログに戻る
```

### 5.2 要素を選ぶ

```criteria
- id: feedback.element.pick.hover-outline
  kind: behavior
  status: active
  statement: 要素を選んでいる間にマウスを要素に重ねると、その要素を囲む枠と、その要素の文言か種類が表示される
- id: feedback.element.pick.click
  kind: behavior
  status: active
  statement: 要素を選んでいる間に要素をマウスでクリックすると、その要素が選ばれ、書きかけの種類・題名・詳細・スクリーンショットが残った送るダイアログに戻る
- id: feedback.element.pick.touch-confirm
  kind: behavior
  status: active
  statement: 要素を選んでいる間に要素を指でタップすると、その要素に枠が付いて「この要素を選ぶ」が表示され、押すとその要素が選ばれて送るダイアログに戻る
- id: feedback.element.pick.touch-change
  kind: behavior
  status: active
  statement: 要素を指でタップして枠が付いたあとに別の要素をタップすると、枠が別の要素に移る
- id: feedback.element.pick.touch-guide-move
  kind: behavior
  status: active
  statement: スマホの画面で要素を選んでいる間に「案内を上へ移す」を押すと、選び方の案内が画面の下から上に移り、案内に隠れていた下のナビの項目を選べる
- id: feedback.element.pick.mouse-guide-move
  kind: behavior
  status: active
  statement: PC の画面で要素を選んでいる間に「案内を上へ移す」を押すと、選び方の案内が画面の下から上に移り、案内に隠れていた要素をマウスで選べる
- id: feedback.element.pick.no-page-action
  kind: behavior
  status: active
  statement: 要素を選んでいる間にリンクやボタンを押しても、画面の移動やそのボタンの操作は起きない
- id: feedback.element.pick.nearest-control
  kind: behavior
  status: active
  statement: ボタンかリンクの中のアイコンや文字を押すと、アイコンや文字ではなく、そのボタンかリンクが選ばれる
- id: feedback.element.pick.disabled-control
  kind: behavior
  status: active
  statement: 押せない状態のボタンも、要素として選べる
```

### 5.3 選んだ要素の表示と取り外し

```criteria
- id: feedback.element.selected.summary
  kind: behavior
  status: active
  statement: 要素を選んで送るダイアログに戻ると、「画面の要素を選ぶ」の代わりに、選んだ要素の文言と種類、画像の右上の「選んだ要素を外す」（×）が表示される
- id: feedback.element.selected.preview
  kind: behavior
  status: retired
  statement: 要素を選んで送るダイアログに戻ると、選んだ時点のその要素の見た目が、スクリーンショットのような画像で、文言と種類とあわせて表示される
- id: feedback.element.selected.surroundings
  kind: behavior
  status: active
  statement: 要素を選んで送るダイアログに戻ると、選んだ時点の要素と、その左右120px・上下80pxまでの画面が、要素をオレンジの破線で囲んだ1枚の画像で、文言と種類とあわせて表示される
- id: feedback.element.selected.surroundings-min
  kind: behavior
  status: active
  statement: 小さい要素を選んでも、画像には横720px・縦320px以上（画面がそれより小さいときは画面の大きさまで）の範囲が写る
- id: feedback.element.selected.surroundings-visible
  kind: behavior
  status: active
  statement: 画像に写るのは画面に見えている範囲だけで、画面の端の要素を選ぶと範囲が画面の内側に寄り、画面に収まらない要素を選ぶと見えている部分だけが写って破線で囲まれる
- id: feedback.element.selected.preparing
  kind: behavior
  status: active
  statement: 選んだ要素の見た目の画像を作っている間は「見た目を準備しています」と表示されて投稿を送れず、画像ができると送れるようになる
- id: feedback.element.selected.preview-fit
  kind: behavior
  status: retired
  statement: 見た目を表示する枠より大きい要素を選ぶと、要素の全体が、縦横の比を保って枠に収まる大きさに縮めて表示される
- id: feedback.element.selected.image-fit
  kind: behavior
  status: active
  statement: 選んだ要素の大きさによらず、画像の全体が、縦横の比を保って枠に収まる大きさで表示される
- id: feedback.element.selected.remove
  kind: behavior
  status: active
  statement: 「選んだ要素を外す」を押すと、選んだ要素の表示が消えて「画面の要素を選ぶ」に戻り、そのまま送ると要素の付いていない投稿になる
- id: feedback.element.selected.reset-on-close
  kind: behavior
  status: active
  statement: 要素を選んだあとに送るダイアログを閉じ、もう一度開くと、要素は選ばれていない
```

### 5.4 運営への表示

ページの URL とブラウザの情報の表示は [requirements-feedback.md](requirements-feedback.md) の `feedback.admin.context` に、アプリのコミット ID の表示は `feedback.admin.app-version` に従う。

```criteria
- id: feedback.element.admin.shown
  kind: behavior
  status: active
  statement: 運営が、要素が添付された投稿の詳細を開くと、「管理者設定」に、選ばれた要素の文言・種類・位置と大きさ・CSS セレクタが表示される
- id: feedback.element.admin.image
  kind: behavior
  status: active
  statement: 運営が、要素の画像が付いた投稿の詳細を開くと、「管理者設定」に、送った人のダイアログに表示されていたものと同じ、選んだ時点の要素とその周りの画像が表示される
- id: feedback.element.admin.image-open
  kind: behavior
  status: active
  statement: 運営が「管理者設定」の要素の画像か「拡大」を押すと、その画像だけが新しいタブで開く。画像を表示できないときは「拡大」が表示されない
- id: feedback.element.admin.image-missing
  kind: behavior
  status: active
  statement: 要素の画像が付いていないか、画像を読み込めないとき、「管理者設定」には画像の代わりに「見た目の画像を表示できません」と表示され、要素のほかの情報は表示される
- id: feedback.element.admin.snapshot-notice
  kind: behavior
  status: retired
  statement: 「管理者設定」の要素の情報には、「選んだ時点の情報です。今の画面とは異なることがあります」と表示される
- id: feedback.element.admin.snapshot-time
  kind: behavior
  status: active
  statement: 「管理者設定」の要素の情報の見出しの横に、要素を選んで送った日時が「12/20 14:03 時点」の形で表示される
- id: feedback.element.admin.copy-selector
  kind: behavior
  status: active
  statement: 運営が「管理者設定」の CSS セレクタのコピーを押すと、セレクタがクリップボードに入り「コピーしました」と表示される
```

## 6. 業務ルールと不変条件

```criteria
- id: feedback.element.rule.saved-with-post
  kind: invariant
  status: active
  statement: 要素を付けて送った投稿は、投稿と、要素の情報と、要素の画像（作れたとき）のすべてが保存されるか、どれも保存されないかのどちらかになる
  conditions:
    - id: image-or-post
      expectation: 画像か投稿の行を保存できなければ何も残らず、どれも保存できれば投稿・要素の情報・要素の画像がすべて残る
    - id: element
      expectation: 要素の情報を保存できなければ、投稿も残らない
- id: feedback.element.rule.one-per-post
  kind: invariant
  status: active
  statement: 1つの投稿に付く要素は1つまで
- id: feedback.element.rule.cascade-on-delete
  kind: invariant
  status: active
  statement: 投稿を削除すると、その投稿に付いた要素の情報も削除される
- id: feedback.element.rule.image-gone-on-delete
  kind: invariant
  status: active
  statement: 投稿の削除が完了したとき、その投稿に付いた要素の画像は、保存先からも削除されている（見えなくするだけにしない）
```

## 7. 入力の検証とエラー時の振る舞い

表は概要で、約束の正本は下の criteria。送れなかったときの表示は [requirements-feedback.md](requirements-feedback.md) の `feedback.error.post-failed` に従う（要素の情報を保存できなかったときも同じ）。要素の画像を消せなかったときの投稿の削除は、`feedback.error.delete-image-failed` に従う。

| 入力項目 | 条件 | 違反したときの扱い |
|---------|------|-------------------|
| 要素の文言 | 80文字まで | 選んだ時点で先頭の80文字にする。サーバーは81文字以上を受け付けない |
| CSS セレクタ | 1000文字まで | サーバーは1001文字以上を受け付けない |
| 要素の画像 | PNG・JPEG・WebP の500KBまで | 選んだ時点で収まる大きさに縮める。サーバーはそれ以外を受け付けない |

```criteria
- id: feedback.element.validation.label-truncated
  kind: behavior
  status: active
  statement: 文言が80文字を超える要素を選ぶと、送るダイアログには先頭の80文字までが表示される
- id: feedback.element.validation.server-limits
  kind: constraint
  status: active
  statement: 要素の文言は80文字、CSS セレクタは1000文字まで。どちらかを超える要素の情報を付けて送る操作を実行すると、サーバーは受け付けず、投稿は作られない
- id: feedback.element.validation.image-limits
  kind: constraint
  status: active
  statement: 要素の画像は PNG・JPEG・WebP の500KB以下。それ以外の画像を要素に付けて送る操作を実行すると、サーバーは受け付けず、投稿は作られない
- id: feedback.element.error.preview-failed
  kind: behavior
  status: active
  statement: 選んだ要素の見た目の画像を作れなかったときは、画像の代わりに「見た目を表示できませんでした」と表示され、文言と種類は表示されたまま、画像の無い要素の情報を付けて送れる
- id: feedback.element.error.keeps-selection
  kind: behavior
  status: active
  statement: 要素を付けて送った投稿の保存に失敗したとき、選んだ要素はダイアログに残り、もう一度送れる
```

## 8. 非機能要件

```criteria
- id: feedback.element.privacy.no-input-values
  kind: constraint
  status: active
  statement: どの要素を選んで送っても、利用者が入力欄に書いた文字と選択欄で選んだ値は、入力中の内容をその場で映す写しやプレビューの分も、要素の文言にも画像にも含まれない
  conditions:
    - id: fields
      expectation: 入力欄・選択欄と、それらと入力中の内容の写しを含む要素を選んでも、書いた文字と選んだ値が文言にも画像にも含まれない
    - id: surroundings
      expectation: 選んだ要素の周りに写る入力欄・選択欄に、書いた文字と選んだ値が含まれない
    - id: scenario-search
      expectation: シナリオの検索欄の写しに出た検索語が、要素の文言に含まれない
    - id: scenario-preview
      expectation: シナリオの作成画面の「見え方」に出た入力中のシナリオ名が、要素の文言に含まれない
    - id: session-preview
      expectation: セッションの作成画面の「見え方」に出た入力中の内容が、要素の文言に含まれない
    - id: profile-preview
      expectation: プロフィールの「見え方」に出た入力中の内容が、要素の文言に含まれない
- id: feedback.element.a11y.keyboard
  kind: constraint
  status: active
  statement: 要素を選ぶ操作はキーボードだけで行える。Tab で移った先の要素に枠が付き、Enter を押すとその要素が選ばれて送るダイアログに戻る
- id: feedback.element.a11y.start-announced
  kind: constraint
  status: active
  statement: 要素を選ぶ操作が始まると、選び方の案内がスクリーンリーダーに読み上げられる（role="status"）
- id: feedback.element.a11y.focus-return
  kind: constraint
  status: active
  statement: 送るダイアログに戻ると、フォーカスは、要素を選んだときは「選んだ要素を外す」に、やめたときは「画面の要素を選ぶ」に移る
```

## 9. 決定事項

```decisions
- id: feedback.decision.element-own-implementation
  status: accepted
  decision: 要素を選ぶ部分は自前で書き、Agentation などのライブラリを本番に載せない
  reason: 要素を選ぶ公式の API は React にも無く、既存のライブラリは開発用でライセンスか本番ビルドの条件が合わないため
  rejected:
    - agentation: ライセンス（PolyForm Shield 1.0.0）が競合する製品での利用を禁じており、出力も開発者向けで利用者の画面に合わない
    - react-grab などの開発用の道具: 部品の名前を開発ビルドの情報から取るので、本番では役に立たない
- id: feedback.decision.element-snapshot
  status: accepted
  decision: 送るのは、選んだ時点の要素の文言・種類・位置と大きさ・CSS セレクタと、要素とその周りの画像にする。画像は送る前に本人にも見せる
  reason: 送ったあとにデータや画面が変わると、CSS セレクタは見つからなくなるか別の要素を指すため、当時の見た目の記録が要る。本人には、狙った要素を選べたかと、何が運営に届くかを確かめてもらう
  rejected:
    - 画像を送らず文言や位置だけにする: 画面が変わったあとに、何の話だったかを確かめられない
    - 画像を本人の確認だけに使う: 上と同じ
- id: feedback.decision.element-surroundings
  status: accepted
  decision: 画像には要素だけでなく周りの画面も写し、要素を破線で囲む。破線はオレンジにする
  reason: 要素だけの画像では、ページのどの部分の話かが分かりにくいため。破線の色は、設定で選べるどの配色（緑・青・紺）の主色とも、エラーや削除の赤とも見分けられるものにする
  rejected:
    - 緑・青の破線: 配色の主色と同じ系統で、ボタンや選択中の印と見分けにくい
    - 赤の破線: エラーや削除の表示に見える
    - 要素だけを写す: 小さいボタンなどは、どこにあったものかを読み取れない
    - 画面全体を写す: 縮めると要素が読めず、関係の無いほかの利用者の情報も多く写り、画像を作るのに何秒もかかる
- id: feedback.decision.element-moderator-only
  status: accepted
  decision: 要素の情報と画像は運営だけが見られる。投稿者には送る前にダイアログで中身を見せる
  reason: 文言や画像に非公開のセッションの名前やほかの利用者の名前が混ざることがあり、ページの URL と同じ扱いにするため
  rejected:
    - 文言だけ全員に見せる: 選んだ人が意図せず、非公開の情報を公開してしまう
    - 画像をスクリーンショットと同じくログイン済みの全員に見せる: 上と同じ
- id: feedback.decision.element-one
  status: accepted
  decision: 選べる要素は1つの投稿に1つだけにする
  reason: 投票と対応の状況が「1つの投稿に1つの話題」を前提にしており、操作も短く済むため
  rejected:
    - 5つまで: 選び続ける・番号を付ける・個別に外す操作が増える
    - 要素ごとのメモ: 題名と詳細と役割が重なる
- id: feedback.decision.element-from-dialog
  status: accepted
  decision: 要素を選ぶ操作は送るダイアログの中から始め、選ぶ間だけダイアログを隠す
  reason: スクリーンショットと同じ添付の1つとして並べられ、送る入口を増やさずに済むため
  rejected:
    - クイック操作に「要素を選んで送る」を足す: メニューの項目が増え、フィードバックの入口が2つに分かれる
- id: feedback.decision.element-touch-confirm
  status: accepted
  decision: マウスはクリックで決まり、タッチはタップのあとに「この要素を選ぶ」で決める
  reason: マウスは重ねた時点で何が選ばれるか見えるが、タッチには重ねる操作が無く、指の下の要素が選ぶ前に分からないため
- id: feedback.decision.element-visible-elements-only
  status: accepted
  decision: 選べるのは、送るダイアログを隠したときに見えている要素だけにする
  reason: メニューやほかのダイアログは、送るダイアログを開くときに閉じる作りのため。それらの中の話は、スクリーンショットか文章で伝えられる
- id: feedback.decision.element-user-values
  status: accepted
  decision: 書きかけの内容を映す場所（検索欄の写し、作成やプロフィールの画面の「見え方」）は、入力欄と同じ扱いにして文言と画像から除く。確定した検索の条件や、保存した内容の表示は除かない
  reason: 書きかけの内容はまだ誰にも見せていないため。確定した検索の条件はページの URL に入って届いており、保存した内容の扱いは feedback.decision.element-moderator-only に従う
  rejected:
    - 画面のすべての入力欄の値を集め、同じ文字を文言から探して除く: 短い値がほかの文言と偶然一致し、画像からは除けない
```

## 10. 未決定事項

なし
