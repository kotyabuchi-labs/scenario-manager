# シナリオ登録 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92
- 関連する計画: scenario-new-import-mock-redesign（507a4c44）、import-url-detection（6a40b053）、dialogs-mock-redesign（800056d8）

## 1. 目的

GM や PL が、遊んだ・持っている・これから遊ぶシナリオを、名前・システム・人数・時間などの情報と一緒に登録できるようにする。登録したシナリオは一覧と詳細に並び、セッションの作成や検索で使える。

## 2. 利用者と権限

表は概要で、約束の正本は下の criteria。登録したシナリオを誰が読めるかは [requirements-scenarios-detail.md](requirements-scenarios-detail.md) に、一覧に何が出るかは [requirements-scenarios-browse.md](requirements-scenarios-browse.md) に従う。

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 未ログイン | なし（登録の画面ではログインを案内する） | 登録する、画像をアップロードする |
| ログイン済み（MEMBER） | 登録する。1時間に5件まで | 登録者を自分以外にして登録する、他人のシナリオにタグを付ける |
| 運営（MODERATOR） | MEMBER のすべて。回数の制限を受けない | — |

```criteria
- id: scenarios.new.access.guest-login-required
  kind: behavior
  status: active
  statement: 未ログインの利用者が登録の画面を開くと、フォームの代わりに「シナリオを登録するにはログインが必要です」と表示される
- id: scenarios.new.access.guest-return-after-login
  kind: behavior
  status: active
  statement: 未ログインで開いた登録の画面からログインすると、登録の画面に戻る
- id: scenarios.new.access.guest-entry-hidden-quick-action
  kind: behavior
  status: active
  statement: 未ログインの利用者には、クイック操作の「シナリオ登録」が表示されない
- id: scenarios.new.access.guest-entry-hidden-header
  kind: behavior
  status: active
  statement: 未ログインの利用者には、ヘッダーの「シナリオを登録」が表示されない
- id: scenarios.new.access.create-requires-login
  kind: authorization
  status: active
  statement: ログインしていない呼び出しでシナリオを登録する操作を実行すると「ログインが必要です」のエラーを返し、シナリオは作られない
- id: scenarios.new.access.creator-is-self
  kind: authorization
  status: active
  statement: 登録者を自分以外の利用者にしたシナリオを、画面を通さずに DB へ直接書き込もうとすると拒否され、シナリオは作られない
- id: scenarios.new.access.tags-own-scenario-only
  kind: authorization
  status: active
  statement: 自分が登録していないシナリオにタグを付けようとすると、DB を直接呼んだ場合も拒否され、タグは付かない
- id: scenarios.new.access.upload-requires-login
  kind: authorization
  status: active
  statement: ログインしていない呼び出しで画像をアップロードしようとすると拒否され、画像は保存されない
```

## 3. 範囲

### 対象

- 登録の入口（クイック操作の「シナリオ登録」、ヘッダーの「シナリオを登録」）
- 登録の画面（`/scenarios/new`）の入力・プレビュー・送信
- 表紙の画像のアップロード
- 登録の回数の制限

### 範囲外

- 登録したシナリオの一覧での表示（[requirements-scenarios-browse.md](requirements-scenarios-browse.md)。シナリオ一覧の「シナリオを登録する」ボタンも一覧の文書が正本）と、詳細での表示・誰が読めるか（[requirements-scenarios-detail.md](requirements-scenarios-detail.md)）
- シナリオの編集（[requirements-scenarios-edit.md](requirements-scenarios-edit.md)）と削除（できない。`scenarios.decision.edit-no-history`）
- ゲームシステムとタグの追加（運営が事前に用意する。利用者は既存のものから選ぶ）
- 下書きの保存、CSV での一括登録、変更の履歴（旧要件の「将来」。決まっていない）

## 4. 利用者の流れ

ログイン済みの利用者:

1. クイック操作（PC は右下のボタン、スマホは下のナビ）の「シナリオ登録」か、シナリオの画面のヘッダーの「シナリオを登録」を押す
2. 登録の画面で、基本（表紙の画像・シナリオ名・ゲームシステム・作者名・ハンドアウト形式）、概要とタグ、プレイ条件（人数・時間）、配布（配布URL）を入れる
   - 右の「一覧での見え方」で、一覧に並んだときのカードを確かめられる
3. 「登録する」を押す
   - 必須の項目が欠けていれば、欄の下に理由が出て登録されない
   - 同じシステムに同じ名前、または同じ配布URLのシナリオがあれば、登録されず、既にあるシナリオへのリンクが出る
   - 1時間の上限（5件）に達していれば、登録されない
4. 登録されると「シナリオを登録しました」と出て、登録したシナリオの詳細に移る

## 5. 機能要件

### 5.1 入口

```criteria
- id: scenarios.new.entry.quick-action
  kind: behavior
  status: retired
  statement: ログイン済みの利用者がクイック操作の「シナリオ登録」を押すと、「シナリオを登録」のダイアログが開き、「手動で入力」と「URLから読み込む」が表示される
- id: scenarios.new.entry.header
  kind: behavior
  status: retired
  statement: ログイン済みの利用者が PC でシナリオの一覧か詳細を開くと、ヘッダーに「シナリオを登録」が表示され、押すと「シナリオを登録」のダイアログが開く
- id: scenarios.new.entry.header-hidden-on-form
  kind: behavior
  status: retired
  statement: 登録の画面と配布ページから読み込む画面では、ヘッダーに「シナリオを登録」が表示されない
- id: scenarios.new.entry.manual
  kind: behavior
  status: retired
  statement: 「シナリオを登録」のダイアログで「手動で入力」を押すと、ダイアログが閉じて登録の画面に移る
- id: scenarios.new.entry.import
  kind: behavior
  status: retired
  statement: 「シナリオを登録」のダイアログで「URLから読み込む」を押すと、ダイアログが閉じて配布ページから読み込む画面に移る
- id: scenarios.new.entry.quick-action-to-form
  kind: behavior
  status: active
  statement: ログイン済みの利用者がクイック操作の「シナリオ登録」を押すと、クイック操作が閉じて登録の画面に移る
- id: scenarios.new.entry.header-to-form
  kind: behavior
  status: active
  statement: ログイン済みの利用者が PC でシナリオの一覧か詳細を開くと、ヘッダーに「シナリオを登録」が表示され、押すと登録の画面に移る
- id: scenarios.new.entry.header-hidden-on-new
  kind: behavior
  status: active
  statement: 登録の画面では、ヘッダーに「シナリオを登録」が表示されない
```

### 5.2 入力とプレビュー

```criteria
- id: scenarios.new.form.toc
  kind: behavior
  status: active
  statement: 登録の画面の目次に「基本」「概要とタグ」「プレイ条件」「配布」が並び、押すとその節まで表示が移る
- id: scenarios.new.form.basic-complete
  kind: behavior
  status: active
  statement: シナリオ名・ゲームシステム・ハンドアウト形式をすべて入れると、目次の「基本」が完了の表示に変わる
- id: scenarios.new.form.initial-empty
  kind: behavior
  status: active
  statement: 登録の画面を開いた直後は、ゲームシステムとハンドアウト形式はどれも選ばれておらず、人数と時間の欄は空になっている
- id: scenarios.new.form.description-counter
  kind: behavior
  status: active
  statement: 概要を入力すると、欄の下に「入力した文字数 / 2000」が表示される
- id: scenarios.new.form.tags-multiple
  kind: behavior
  status: active
  statement: タグは押すたびに選ぶ・外すが切り替わり、いくつでも選べる
- id: scenarios.new.form.range-clamp
  kind: behavior
  status: active
  statement: プレイ人数の欄に1〜20の外の値、プレイ時間の欄に1〜48の外の値を入れて欄を離れると、近い方の端の値に直る
- id: scenarios.new.form.thumbnail-preview
  kind: behavior
  status: active
  statement: 表紙の画像を選ぶと、欄にその画像のプレビューと「外す」ボタンが表示される
- id: scenarios.new.form.thumbnail-remove
  kind: behavior
  status: active
  statement: 表紙の画像を選んだあとに「外す」を押すと、欄が画像を選ぶ前の表示に戻る
- id: scenarios.new.form.list-preview
  kind: behavior
  status: active
  statement: 入力したシナリオ名・ゲームシステム・プレイ人数・プレイ時間・タグ・表紙の画像が、入力を変えるたびに「一覧での見え方」のカードに表示される
- id: scenarios.new.form.import-banner
  kind: behavior
  status: retired
  statement: 配布URLの欄に BOOTH か TALTO のページの URL を入れると、欄の下に「この配布ページからシナリオ情報を読み込めます。」と「URLから読み込む」が表示される。それ以外の URL や空の欄では表示されない
- id: scenarios.new.form.import-banner-link
  kind: behavior
  status: retired
  statement: 配布URLの欄の下の「URLから読み込む」を押すと、配布ページから読み込む画面に移り、入れた URL の読み込みが始まる
- id: scenarios.new.form.sidebar-import-link
  kind: behavior
  status: retired
  statement: 登録の画面の「配布ページから読み込む」の「URLから読み込む」を押すと、配布ページから読み込む画面に移る
- id: scenarios.new.form.cancel
  kind: behavior
  status: active
  statement: 登録の画面の「キャンセル」か「一覧に戻る」を押すと、登録せずにシナリオ一覧に移る
```

### 5.3 登録する

```criteria
- id: scenarios.new.submit.success
  kind: behavior
  status: active
  statement: 必須の項目を入れて「登録する」を押すと、「シナリオを登録しました」と表示され、登録したシナリオの詳細に移る
- id: scenarios.new.submit.required-only
  kind: behavior
  status: active
  statement: シナリオ名・ゲームシステム・ハンドアウト形式だけを入れて登録しても、シナリオが作られる
- id: scenarios.new.submit.persisted
  kind: behavior
  status: active
  statement: 登録したシナリオの詳細に、入力したシナリオ名・ゲームシステム・作者名・ハンドアウト形式・概要・プレイ人数・プレイ時間・配布URL・タグが表示される
- id: scenarios.new.submit.thumbnail
  kind: behavior
  status: active
  statement: 表紙の画像を選んで登録すると、登録したシナリオの詳細にその画像が表示される
- id: scenarios.new.submit.thumbnail-removed
  kind: behavior
  status: active
  statement: 表紙の画像を選んでから「外す」を押して登録すると、画像の無いシナリオになる
- id: scenarios.new.submit.thumbnail-square
  kind: behavior
  status: active
  statement: 表紙の画像は、中央を正方形に切り抜き、一辺が600pxを超えるときは600pxに縮めた JPEG で保存される
- id: scenarios.new.submit.appears-in-list
  kind: behavior
  status: active
  statement: 登録したあとにシナリオ一覧を開くと、登録したシナリオが表示される
- id: scenarios.new.submit.no-double-submit
  kind: behavior
  status: active
  statement: 「登録する」を押してから応答が返るまで、ボタンは「登録中...」になって押せず、シナリオは1件しか作られない
- id: scenarios.new.submit.image-rights-confirm
  kind: behavior
  status: retired
  statement: 表紙の画像を選んだときは「この画像の利用権限を持っています」にチェックを入れないと登録できず、入れずに「登録する」を押すとその欄の下に理由が表示され、シナリオは作られない
- id: scenarios.new.submit.terms-note
  kind: behavior
  status: retired
  statement: シナリオの登録の画面を開くと、「登録する」のそばに、登録すると利用規約に同意したものとみなされることと、画像は自分で作成したものか権利者がWebサイトへの掲載を許可しているものを利用することが表示され、「利用規約」は、入力した内容を残したまま新しいタブで利用規約のページを開く
- id: scenarios.new.submit.terms-agreement
  kind: behavior
  status: active
  statement: シナリオの登録の画面を開くと、「登録する」のそばに、登録すると利用規約に同意したものとみなされることが表示され、「利用規約」は、入力した内容を残したまま新しいタブで利用規約のページを開く
- id: scenarios.new.submit.image-usage-note
  kind: behavior
  status: active
  statement: シナリオの登録の画面を開くと、サムネイル画像の欄に「ご自身で作成した画像か、掲載を許可された画像を使用してください。」と表示される
```

画像の権利は、チェックの欄ではなくサムネイル画像の欄の注意書きで伝える（`scenarios.decision.new-image-usage-note`）。

## 6. 業務ルールと不変条件

```criteria
- id: scenarios.new.rule.creator-recorded
  kind: invariant
  status: active
  statement: 登録したシナリオの登録者は、登録の操作をした利用者になる
- id: scenarios.new.rule.tags-atomic
  kind: invariant
  status: active
  statement: シナリオとそのタグはまとめて保存され、タグの保存に失敗したときはシナリオも作られない
- id: scenarios.new.rule.creator-deleted
  kind: invariant
  status: active
  statement: 登録者の利用者を削除しても、その利用者が登録したシナリオは残り、登録者が無い状態になる
- id: scenarios.new.rule.resend-single
  kind: invariant
  status: active
  statement: 同じ ID の登録を何度送っても、登録の回数の上限に達したあとでも、シナリオは1件だけで、成功が返る。同じ ID のシナリオがほかの利用者のものなら、そのシナリオは変わらず、ID の重なりとして拒否される
- id: scenarios.new.rule.unique-name
  kind: invariant
  status: planned
  statement: どの経路から登録しても、同じゲームシステムに同じ名前のシナリオは1件までしか作られない。同時に登録した場合も2件目は作られない
- id: scenarios.new.rule.unique-distribute-url
  kind: invariant
  status: planned
  statement: どの経路から登録しても、同じ配布URLのシナリオは1件までしか作られない。同時に登録した場合も2件目は作られない
```

重複は、今は登録の操作の中でサーバーが確かめて止める（7 の `scenarios.new.validation.duplicate-*`）。DB で守る約束（上の2件）は、既にある重複のデータを整理してから満たす（`scenarios.decision.new-duplicate-check`）。


```criteria
- id: scenarios.new.rule.unused-upload
  kind: invariant
  status: active
  statement: 新規登録のために新たな表紙画像をアップロードした後に登録の失敗が確定し、どのシナリオにも画像が参照されていない場合、その画像は登録の後片付けで削除される
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

表は概要で、約束の正本は下の criteria。

| 入力項目 | 条件 | 違反したときの扱い |
|---------|------|-------------------|
| シナリオ名 | 必須（空白だけは不可）、100文字まで。同じゲームシステムのほかのシナリオと同じ名前は不可 | 欄の下に理由を出す。重複は登録の時点で理由とリンクを出す。サーバーも受け付けない |
| ゲームシステム | 必須。既存のシステムから1つ | 欄の下に理由を出す。サーバーも受け付けない |
| ハンドアウト形式 | 必須。なし・公開・秘匿のどれか | 欄の下に理由を出す。サーバーも受け付けない |
| 作者名 | 任意、100文字まで | 入力は100文字で止まる。サーバーも受け付けない |
| 概要 | 任意、2000文字まで | 入力は2000文字で止まる。サーバーも受け付けない |
| プレイ人数 | 任意、1〜20人、最小 ≦ 最大 | 範囲外は端の値に直る。最小 > 最大は欄の下に理由を出す。サーバーも受け付けない |
| プレイ時間 | 任意、1〜48時間、最小 ≦ 最大 | 同上 |
| 配布URL | 任意、URL の形式。ほかのシナリオと同じ URL は不可 | 欄の下に理由を出す。重複は登録の時点で理由とリンクを出す。サーバーも受け付けない |
| 表紙の画像 | 任意、JPEG・PNG・WebP・GIF、5MB まで | 欄の下に理由を出し、画像は選ばれない。サーバーも受け付けない |

```criteria
- id: scenarios.new.validation.required
  kind: behavior
  status: active
  statement: シナリオ名・ゲームシステム・ハンドアウト形式のどれかを入れずに「登録する」を押すと、その欄の下に「シナリオ名は必須です」「システムを選択してください」「ハンドアウト形式を選択してください」のうち該当するものが表示され、シナリオは作られない
- id: scenarios.new.validation.name-blank
  kind: behavior
  status: active
  statement: シナリオ名に空白だけを入れて「登録する」を押すと、欄の下に「シナリオ名は必須です」が表示され、シナリオは作られない
- id: scenarios.new.validation.name-blank-server
  kind: constraint
  status: active
  statement: 空白だけのシナリオ名で登録する操作を実行すると、サーバーは受け付けず、シナリオは作られない
- id: scenarios.new.validation.optional-blank-author
  kind: behavior
  status: active
  statement: 作者名に空白だけを入れて登録すると、登録したシナリオの詳細に作者名が表示されない
- id: scenarios.new.validation.optional-blank-description
  kind: behavior
  status: active
  statement: 概要に空白だけを入れて登録すると、登録したシナリオの詳細に概要が表示されない
- id: scenarios.new.validation.name-max
  kind: constraint
  status: active
  statement: シナリオ名は100文字まで。101文字の名前で登録する操作を実行すると、サーバーは受け付けず、シナリオは作られない
- id: scenarios.new.validation.author-max
  kind: constraint
  status: active
  statement: 作者名は100文字まで。101文字の作者名で登録する操作を実行すると、サーバーは受け付けず、シナリオは作られない
- id: scenarios.new.validation.description-max
  kind: constraint
  status: active
  statement: 概要は2000文字まで。2001文字の概要で登録する操作を実行すると、サーバーは受け付けず、シナリオは作られない
- id: scenarios.new.validation.player-range
  kind: constraint
  status: active
  statement: プレイ人数は1〜20人。0人か21人を含む値で登録する操作を実行すると、サーバーは受け付けず、シナリオは作られない
- id: scenarios.new.validation.playtime-range
  kind: constraint
  status: active
  statement: プレイ時間は1〜48時間（60〜2880分）。59分か2881分を含む値で登録する操作を実行すると、サーバーは受け付けず、シナリオは作られない
- id: scenarios.new.validation.min-max-order
  kind: behavior
  status: active
  statement: プレイ人数かプレイ時間の最小に最大より大きい値を入れて「登録する」を押すと、欄の下に「最小プレイ人数は最大プレイ人数以下にしてください」または「最小プレイ時間は最大プレイ時間以下にしてください」が表示され、シナリオは作られない
- id: scenarios.new.validation.min-max-order-server
  kind: constraint
  status: active
  statement: 最小が最大より大きいプレイ人数かプレイ時間で登録する操作を実行すると、サーバーは受け付けず、シナリオは作られない
- id: scenarios.new.validation.url-format
  kind: behavior
  status: active
  statement: 配布URLに URL の形式でない文字列を入れて「登録する」を押すと、欄の下に「配布URLは有効なURL形式で入力してください」が表示され、シナリオは作られない
- id: scenarios.new.validation.image-type-message
  kind: behavior
  status: active
  statement: 表紙の画像に JPEG・PNG・WebP・GIF 以外のファイルを選ぶと、「JPEG・PNG・WebP・GIF形式の5MB以下の画像を選んでください」と表示され、画像は選ばれない
- id: scenarios.new.validation.image-size-message
  kind: behavior
  status: active
  statement: 表紙の画像に5MBを超えるファイルを選ぶと、「JPEG・PNG・WebP・GIF形式の5MB以下の画像を選んでください」と表示され、画像は選ばれない
- id: scenarios.new.validation.image-type
  kind: constraint
  status: active
  statement: アップロードできる画像は JPEG・PNG・WebP・GIF の5MB以下。それ以外のファイルをアップロードする操作を実行すると、サーバーは受け付けず、画像は保存されない
- id: scenarios.new.error.save-failed
  kind: behavior
  status: retired
  statement: DB の失敗でシナリオを保存できなかったとき、入力を保ったまま「シナリオの作成に失敗しました」と表示され、もう一度「登録する」を押せる
- id: scenarios.new.error.save-failed-named
  kind: behavior
  status: active
  statement: DB の失敗でシナリオを保存できなかったとき、入力を保ったまま「シナリオを登録できませんでした」と表示され、もう一度「登録する」を押せる
- id: scenarios.new.error.answer-lost
  kind: behavior
  status: active
  statement: 登録を送ったあとに通信が途切れてサーバーの応答を受け取れないと、画面は「登録中...」のまま同じ登録を裏で送り直し、届いた応答のとおりに成功か失敗を表示する
- id: scenarios.new.error.no-answer
  kind: behavior
  status: active
  statement: 登録を送り直しても応答を受け取れないと、入力を保ったまま「サーバーに接続できず、シナリオを登録できたか確認できませんでした」と表示される。入力を変えずにもう一度「登録する」を押すと同じ登録の送り直しになり、入力を変えると新しい登録になる
- id: scenarios.new.error.upload-failed
  kind: behavior
  status: retired
  statement: 表紙の画像のアップロードに失敗したとき、入力を保ったまま「画像のアップロードに失敗しました」と表示され、シナリオは作られない
- id: scenarios.new.error.upload-failed-named
  kind: behavior
  status: active
  statement: サムネイル画像のアップロードに失敗したとき、入力を保ったまま「サムネイル画像をアップロードできませんでした」と表示され、シナリオは作られない
- id: scenarios.new.validation.duplicate-name
  kind: behavior
  status: active
  statement: 同じゲームシステムに同じ名前のシナリオが既にあるときに「登録する」を押すと、入力を保ったまま「同じシステムに同名のシナリオが既に登録されています」と、既にあるシナリオの詳細へのリンクが表示され、シナリオは作られない
- id: scenarios.new.validation.duplicate-url
  kind: behavior
  status: active
  statement: 同じ配布URLのシナリオが既にあるときに「登録する」を押すと、入力を保ったまま「この配布URLのシナリオは既に登録されています」と、既にあるシナリオの詳細へのリンクが表示され、シナリオは作られない
- id: scenarios.new.validation.duplicate-name-server
  kind: constraint
  status: active
  statement: 同じゲームシステムに同じ名前のシナリオが既にあるとき、登録する操作を実行するとサーバーは受け付けず、シナリオは作られない
- id: scenarios.new.validation.duplicate-url-server
  kind: constraint
  status: active
  statement: 同じ配布URLのシナリオが既にあるとき、登録する操作を実行するとサーバーは受け付けず、シナリオは作られない
- id: scenarios.new.validation.duplicate-url-trailing-slash
  kind: constraint
  status: active
  statement: 既にある配布URLと末尾の「/」の有無だけが違う配布URLで登録する操作を実行すると、同じ配布URLとしてサーバーは受け付けず、シナリオは作られない
- id: scenarios.new.error.limit-reached
  kind: behavior
  status: retired
  statement: 登録の回数の上限に達して受け付けられなかったとき、入力を保ったまま「しばらく時間をおいてから再度お試しください」と表示され、上限の数値と残りの回数は表示されない
- id: scenarios.new.error.limit-reached-until
  kind: behavior
  status: active
  statement: 登録の回数の上限に達して受け付けられなかったとき、入力を保ったまま「いまはこれ以上シナリオを登録できません。1時間たつと、また登録できます。」と表示され、上限の件数と残りの回数は表示されない
- id: scenarios.new.error.load-failed
  kind: behavior
  status: retired
  statement: 登録の画面を開くときにゲームシステムかタグを読み込めないと、「ゲームシステムとタグの取得に失敗しました」と「再試行」のボタンが表示され、押すともう一度読み込む
- id: scenarios.new.error.load-failed-named
  kind: behavior
  status: active
  statement: 登録の画面を開くときにゲームシステムかタグを読み込めないと、「システムとタグの一覧を取得できませんでした」と「再試行」のボタンが表示され、押すともう一度読み込む
```

失敗の表示の文言は、利用者が対処できる理由（ログイン・入力・重複・上限）はその理由を、それ以外（DB や通信の失敗）は固定の文言を出す。画面を開くときの失敗は、通知・セッションの画面と同じ「〜を取得できませんでした」と「再試行」の形にそろえる。

## 8. 非機能要件

```criteria
- id: scenarios.new.limit.hourly
  kind: constraint
  status: active
  statement: 運営以外の利用者が登録できるシナリオは1時間に5件まで。6件目の登録はサーバーが受け付けない
- id: scenarios.new.limit.count-created-only
  kind: constraint
  status: active
  statement: 登録の回数には、実際に作られたシナリオだけを数える。入力の誤り・重複・保存の失敗で作られなかった操作は数えない
- id: scenarios.new.limit.shared-across-servers
  kind: constraint
  status: active
  statement: 1時間に5件の上限は、その利用者が直近1時間に実際に作ったシナリオの件数で判定する。サーバーの再起動や、受けたサーバーの違いで数え直さない
- id: scenarios.new.limit.moderator-exempt
  kind: constraint
  status: active
  statement: 運営は、1時間に6件以上でもシナリオを登録できる
- id: scenarios.new.a11y.required-announced
  kind: constraint
  status: active
  statement: シナリオ名・ゲームシステム・ハンドアウト形式の入力欄は、支援技術に必須の項目として伝わる
- id: scenarios.new.a11y.error-described
  kind: constraint
  status: active
  statement: 入力欄の下に出たエラーは、その入力欄の説明（aria-describedby）として結び付けられる
- id: scenarios.new.a11y.submit-blocked-announced
  kind: constraint
  status: active
  statement: 必須の項目が欠けたまま「登録する」を押すと、「登録できません。」に続けて欠けている項目が読み上げられる
- id: scenarios.new.a11y.labels
  kind: constraint
  status: active
  statement: 登録の画面のすべての入力欄に、アクセシブル名が付いている
```

## 9. 決定事項

```decisions
- id: scenarios.decision.new-register-dialog
  status: superseded
  supersededBy: scenarios.decision.new-entry-direct
  decision: 登録の入口では、まず「シナリオを登録」のダイアログで「手動で入力」と「URLから読み込む」を選ばせる
  reason: 配布ページがあるシナリオは読み込む方が早く、入口で選べるようにすると手入力の手間を省けるため
- id: scenarios.decision.new-entry-direct
  status: accepted
  decision: クイック操作・ヘッダー・一覧の0件の表示の入口から、登録の画面へ直接移る
  reason: 登録の方法が1つなので、選ばせる手順が要らないため（2026-12-20 ユーザー判断）
  rejected:
    - 選択肢が1つのダイアログを残す: 押す回数が増えるだけになる
- id: scenarios.decision.new-image-rights-later
  status: superseded
  supersededBy: scenarios.decision.new-image-usage-note
  decision: 表紙の画像の権利の確認は、決まっているが後で作る（planned）
  reason: 確認の根拠になる利用規約のページと一緒に出すため（GitHub の Issue（#25）。2026-12-19 ユーザー判断）
- id: scenarios.decision.new-terms-note
  status: superseded
  supersededBy: scenarios.decision.new-image-usage-note
  decision: 画像の利用権限をチェックの欄で確かめず、「登録する」のそばの注意書きで、利用規約への同意と使ってよい画像を示す。画像を選んでいなくても常に出す
  reason: 登録の手順を増やさずに、守ることを押す前に伝えられるため。シナリオに付いてくる素材も、権利者がWebサイトへの掲載を許可していれば使える（2026-12-25 ユーザー判断）
  rejected:
    - 画像を選んだときだけ「この画像の利用権限を持っています」にチェックさせる: 手順が増える
    - 画像の代わりに表紙を自動で作る: AI で生成した画像と受け取られると、TRPG の利用者に嫌う人がいる（2026-12-25 ユーザー判断）
- id: scenarios.decision.new-wording
  status: superseded
  supersededBy: scenarios.decision.import-withdrawn
  decision: 画面の言葉は「読み込む」と「手動で入力（する）」にそろえる。「インポート」「取り込む」は画面に使わない
  reason: 同じ行き先が画面ごとに別の言葉で出ると迷うため（scenario-new-import-mock-redesign の J1・J2）
- id: scenarios.decision.new-handout-unselected
  status: accepted
  decision: ハンドアウト形式は、既定の値を入れずに未選択から始める
  reason: 既定の「なし」のまま登録されて、秘匿のシナリオが誤って「なし」で並ぶのを防ぐため（J4）
- id: scenarios.decision.new-number-inputs
  status: accepted
  decision: プレイ人数とプレイ時間は、最小と最大の数値の欄で入れる。時間は時間単位で入れ、保存は分にする
  reason: 画面モックに合わせ、スマホでもスライダーより正確に入れられるため
  rejected:
    - スライダーと数値の併用（旧要件の §3）: 欄が増え、スマホで端の値を合わせにくい
- id: scenarios.decision.new-list-preview
  status: accepted
  decision: 入力中に「一覧での見え方」として、一覧と同じカードで表示する
  reason: 一覧でどう見えるかを登録の前に確かめられるようにするため。カードは一覧の部品をそのまま使う（J11）
- id: scenarios.decision.new-import-banner
  status: superseded
  supersededBy: scenarios.decision.import-withdrawn
  decision: 配布URLに BOOTH・TALTO の URL が入ったら、その URL から読み込む画面への案内を出す
  reason: 手入力を始めたあとでも、読み込みに切り替えられるようにするため（計画 import-url-detection（6a40b053））
- id: scenarios.decision.new-after-submit
  status: accepted
  decision: 登録したら完了の画面を出さず、「シナリオを登録しました」を出して詳細に移る
  reason: 登録したシナリオをその場で確かめられ、続けて操作する画面が詳細にそろっているため（J8）
- id: scenarios.decision.new-thumbnail-resize
  status: accepted
  decision: 表紙の画像は、ブラウザで中央を正方形に切り抜いて600px以下の JPEG に縮めてからアップロードする
  reason: 一覧のカードの表示に足りる大きさにそろえ、アップロードの量と保存先の容量を抑えるため
- id: scenarios.decision.new-no-draft
  status: accepted
  decision: 下書きの状態は設けず、登録したシナリオはすぐに一覧と詳細に並ぶ
  reason: 入力の項目が少なく、一度に登録できるため
- id: scenarios.decision.new-limit-message
  status: superseded
  supersededBy: scenarios.decision.new-limit-message-until
  decision: 回数の上限に達したときは、上限の数値や残りの回数を画面に出さない
  reason: 上限ぎりぎりまで登録を繰り返す荒らしに手がかりを与えないため
- id: scenarios.decision.new-limit-message-until
  status: accepted
  decision: 回数の上限に達したときは、いつまた登録できるか（1時間）だけを出し、上限の件数や残りの回数は画面に出さない
  reason: いつ直るかが分からないと、利用者が待てばよいのか判断できないため（2027-01-01 ユーザー判断）。件数を出さないのは、上限ぎりぎりまで登録を繰り返す荒らしに手がかりを与えないため
- id: scenarios.decision.new-guest-login-prompt
  status: accepted
  decision: 未ログインで登録の画面を開いたら、その画面にとどまってログインを案内し、ログインしたら同じ画面に戻す
  reason: ほかの画面と同じ案内の形にそろえるため（2026-12-19 ユーザー判断）
  rejected:
    - ログインのページへリダイレクトする（旧要件の 2.1）: ほかの画面の案内の形とずれる
- id: scenarios.decision.new-playtime-range
  status: accepted
  decision: プレイ時間は1〜48時間（60〜2880分）にし、画面とサーバーで同じ範囲を守る
  reason: 画面は時間単位で入れるので、サーバーだけ広いと画面で入れられない値が直接の呼び出しで入るため（2026-12-19 ユーザー判断）
  rejected:
    - 30〜480分（旧要件）: 画面を時間単位の入力に作り直したときに決めた1〜48時間（計画 scenario-new-import-mock-redesign（507a4c44））と合わない
    - サーバーは1〜14400分のまま: 画面と範囲がずれる
- id: scenarios.decision.new-duplicate-check
  status: accepted
  decision: 同じゲームシステムの同じ名前と、同じ配布URLの重複は、登録の操作の中でサーバーが確かめて止め、既にあるシナリオへのリンクを出す。DB の一意制約は、既にある重複のデータを整理してから入れる（planned）
  reason: DB の一意制約には既存データの整理と移行が要り、別の計画で扱う方が安全なため。リンクを出すと、登録しようとした人が既にあるシナリオを使える（2026-12-19 ユーザー判断）
  rejected:
    - すぐに DB の一意制約で守る: 既にある重複のデータの整理が先に要る
    - 名前の前後の空白・大文字小文字を同一視して比べる: 同一視の規則を決める材料が無く、DB の制約と一緒に決める
- id: scenarios.decision.new-limit-count
  status: accepted
  decision: 登録の回数の制限は1時間に5件、運営は対象外。数えるのは実際に作られたシナリオだけにし、回数の記録はサーバーをまたいで共有する
  reason: 入力の誤りや重複で止まった操作まで数えると、直して登録し直す人が止まるため。サーバーごとの記録では、複数のサーバーで動く本番では制限が効かないため（2026-12-19 ユーザー判断）
  rejected:
    - 試した回数を数える: 正しく直して登録し直す人が上限に当たる
- id: scenarios.decision.new-atomic-save
  status: accepted
  decision: シナリオとタグはまとめて保存し、どちらかが失敗したらどちらも残さない
  reason: タグが付かないまま「登録しました」と出ると、利用者が気づかずに検索で見つからなくなるため（2026-12-19 ユーザー判断）
  rejected:
    - タグの保存の失敗を許す: 登録の結果が利用者の入力と食い違う
- id: scenarios.decision.new-blank-text
  status: accepted
  decision: シナリオ名は前後の空白を除いて1文字以上を必須にする。作者名と概要は、空白だけなら空として扱う
  reason: 空白だけの名前のシナリオが一覧に並ぶと探せないため。フィードバックの題名と同じ扱いにそろえる（2026-12-19 ユーザー判断）
- id: scenarios.decision.new-load-error
  status: accepted
  decision: 登録の画面を開くときに必要なデータを読み込めなかったら、ほかの画面と同じエラーの表示（理由と「再試行」）を出す
  reason: 既定のエラー画面では何が起きたかもどうすればよいかも分からないため（2026-12-19 ユーザー判断）
- id: scenarios.decision.new-image-usage-note
  status: accepted
  decision: 画像の利用権限をチェックの欄で確かめず、使ってよい画像はサムネイル画像の欄で、利用規約への同意は「登録する」のそばで示す。どちらも画像を選んでいなくても常に出す
  reason: 画像を選ぶときに目に入る場所で伝える（ユーザー指示 2026-12-30）。登録の手順は増やさない
```

## 10. 未決定事項

なし
