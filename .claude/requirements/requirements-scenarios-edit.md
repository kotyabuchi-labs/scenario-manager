# シナリオ編集 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92#artboard-ScenarioEdit
- 関連する計画: scenario-edit（be225827）

## 1. 目的

登録したシナリオの名前・人数・時間・配布URLなどに間違いがあったとき、画面から直せるようにする。直せないと、間違った情報が一覧と検索に残り続け、同じシナリオを登録し直すこともできない（同じ名前と配布URLは登録で止まる）。

## 2. 利用者と権限

表は概要で、約束の正本は下の criteria。

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 未ログイン | なし（編集の画面ではログインを案内する） | 編集する |
| ログイン済み（MEMBER） | 自分が登録したシナリオを編集する | 他人が登録したシナリオと、登録者が無いシナリオを編集する |
| 運営（MODERATOR） | すべてのシナリオを編集する。登録者が無いシナリオも含む | — |

```criteria
- id: scenarios.edit.access.guest-login-required
  kind: behavior
  status: active
  statement: 未ログインの利用者が編集の画面を開くと、フォームの代わりに「シナリオを編集するにはログインが必要です」と表示される
- id: scenarios.edit.access.form-for-editors
  kind: behavior
  status: active
  statement: シナリオの登録者か運営が編集の画面を開くと、フォームが表示される
- id: scenarios.edit.access.not-allowed-message
  kind: behavior
  status: active
  statement: 登録者でも運営でもない利用者が編集の画面を開くと、フォームの代わりに「このシナリオを編集できるのは、登録した人と運営だけです」と、シナリオの詳細に戻るリンクが表示される
- id: scenarios.edit.access.requires-login
  kind: authorization
  status: active
  statement: ログインしていない呼び出しでシナリオを編集する操作を実行すると「ログインが必要です」のエラーを返し、シナリオは変わらない
- id: scenarios.edit.access.owner-or-moderator
  kind: authorization
  status: active
  statement: 登録者でも運営でもない利用者がシナリオを編集しようとすると、DB を直接呼んだ場合も拒否され、シナリオもタグも変わらない
- id: scenarios.edit.access.ownerless-moderator-only
  kind: authorization
  status: active
  statement: 登録者が無いシナリオは運営だけが編集でき、ほかの利用者が編集しようとすると、DB を直接呼んだ場合も拒否され、シナリオは変わらない
```

## 3. 範囲

### 対象

- 詳細の画面の「編集」ボタン
- 編集の画面（`/scenarios/{シナリオの ID}/edit`）の入力・プレビュー・保存
- 表紙の画像の差し替えと、使わなくなった画像の後片付け

### 範囲外

- 入力の欄の形（目次・タグの選び方・人数と時間の範囲・文字数の表示・一覧での見え方）と、欄ごとの条件。登録と同じ部品を使い、[requirements-scenarios-new.md](requirements-scenarios-new.md) に従う
- シナリオの削除、変更の履歴、変更の通知（2026-12-25 に Issue #18 で、含めないと決めた）
- 登録者を変えること
- ログインが切れていたときの入力の保存（[requirements-common-login-expired.md](requirements-common-login-expired.md)）

## 4. 利用者の流れ

登録者か運営:

1. シナリオの詳細で「編集」を押す
2. 編集の画面に、今の内容が入った状態のフォームが出る。間違いを直す
3. 「保存する」を押す
   - 入力の誤りや、ほかのシナリオとの重複があれば、理由が出て保存されない
4. 保存されると「シナリオを更新しました」と出て、直した内容の詳細に移る

## 5. 機能要件

### 5.1 入口

```criteria
- id: scenarios.edit.entry.button
  kind: behavior
  status: active
  statement: シナリオの登録者か運営が詳細を開くと、操作欄に「編集」が表示され、押すと編集の画面に移る
- id: scenarios.edit.entry.button-hidden
  kind: behavior
  status: active
  statement: 登録者でも運営でもない利用者と、未ログインの利用者が詳細を開いても、操作欄に「編集」は表示されない
- id: scenarios.edit.entry.header-hidden
  kind: behavior
  status: active
  statement: 編集の画面では、ヘッダーに「シナリオを登録」が表示されない
```

### 5.2 入力

```criteria
- id: scenarios.edit.form.prefilled
  kind: behavior
  status: active
  statement: 編集の画面を開くと、シナリオ名・ゲームシステム・作者名・ハンドアウト形式・概要・タグ・プレイ人数・プレイ時間・配布URL の欄に、今の値が入っている
- id: scenarios.edit.form.thumbnail-current
  kind: behavior
  status: active
  statement: 表紙の画像があるシナリオの編集の画面を開くと、画像の欄に今の画像と「外す」ボタンが表示される
- id: scenarios.edit.form.cancel
  kind: behavior
  status: active
  statement: 編集の画面の「キャンセル」か「シナリオ詳細に戻る」を押すと、保存せずにそのシナリオの詳細に移る
- id: scenarios.edit.form.terms-note
  kind: behavior
  status: retired
  statement: 編集の画面を開くと、「保存する」のそばに、保存すると利用規約に同意したものとみなされることと、画像は自分で作成したものか権利者がWebサイトへの掲載を許可しているものを利用することが表示される
- id: scenarios.edit.form.terms-agreement
  kind: behavior
  status: active
  statement: 編集の画面を開くと、「保存する」のそばに、保存すると利用規約に同意したものとみなされることが、サムネイル画像の欄に「ご自身で作成した画像か、掲載を許可された画像を使用してください。」と表示される
```

### 5.3 保存する

```criteria
- id: scenarios.edit.submit.success
  kind: behavior
  status: active
  statement: 内容を直して「保存する」を押すと、「シナリオを更新しました」と表示され、そのシナリオの詳細に移る
- id: scenarios.edit.submit.persisted
  kind: behavior
  status: active
  statement: 保存したあとに詳細を再読み込みしても、直した内容が表示される
- id: scenarios.edit.submit.list-follows
  kind: behavior
  status: active
  statement: シナリオ名を直して保存したあとにシナリオ一覧を開くと、直した名前で表示される
- id: scenarios.edit.submit.playtime-kept
  kind: behavior
  status: active
  statement: プレイ時間が1時間の倍数でないシナリオで、プレイ時間の欄に触れずに保存すると、プレイ時間は元の分数のまま送られる
- id: scenarios.edit.submit.no-double-submit
  kind: behavior
  status: active
  statement: 「保存する」を押してから応答が返るまで、ボタンは「保存中...」になって押せない
```

## 6. 業務ルールと不変条件

```criteria
- id: scenarios.edit.rule.replaces-all-fields
  kind: invariant
  status: active
  statement: 編集を保存すると、シナリオ名・ゲームシステム・作者名・ハンドアウト形式・概要・プレイ人数・プレイ時間・配布URL・表紙の画像・タグが保存した内容に置き換わり、空にした任意の項目は値の無い状態になる
- id: scenarios.edit.rule.creator-unchanged
  kind: invariant
  status: active
  statement: 運営が他人のシナリオを編集しても、登録者と登録した日時は変わらず、更新した日時は保存した時刻になる
- id: scenarios.edit.rule.tags-atomic
  kind: invariant
  status: active
  statement: シナリオとそのタグはまとめて保存され、タグの保存に失敗したときは、シナリオもタグも編集の前のまま変わらない
- id: scenarios.edit.rule.replaced-image-removed
  kind: invariant
  status: active
  statement: 表紙の画像を差し替えるか外して保存すると、使わなくなった前の画像は、ほかのどのシナリオからも使われていなければ削除される。使われていれば残る
- id: scenarios.edit.rule.untouched-image-kept
  kind: invariant
  status: active
  statement: 編集の画面を開いたあとにほかの人が表紙の画像を差し替えていても、画像を変えずに保存すると、差し替えた後の画像が残る
- id: scenarios.edit.rule.unused-upload-removed
  kind: invariant
  status: active
  statement: 編集のために新しい画像をアップロードしたあとに保存の失敗が確定すると、その画像は削除され、前の画像は残る。ログインを確かめられずに失敗したときは、新しい画像も残る
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。欄ごとの条件は [requirements-scenarios-new.md](requirements-scenarios-new.md) の 7 の表と同じ。

```criteria
- id: scenarios.edit.validation.required
  kind: behavior
  status: active
  statement: シナリオ名を空にして「保存する」を押すと、欄の下に「シナリオ名は必須です」が表示され、保存されない
- id: scenarios.edit.validation.server
  kind: constraint
  status: active
  statement: 登録で受け付けない値（空白だけの名前、101文字の名前、範囲の外の人数か時間、最小が最大より大きい人数か時間）で編集する操作を実行すると、サーバーは受け付けず、シナリオは変わらない
- id: scenarios.edit.validation.duplicate-message
  kind: behavior
  status: active
  statement: 名前か配布URLがほかのシナリオと重なって保存できなかったとき、入力を保ったまま、登録と同じ理由の文と、重なったシナリオの詳細へのリンクが表示される
- id: scenarios.edit.validation.duplicate-server
  kind: constraint
  status: active
  statement: 名前かゲームシステムを変えて同じシステムのほかのシナリオと同じ名前にするか、配布URLを変えてほかのシナリオと同じにする編集は、サーバーが受け付けず、シナリオは変わらない
- id: scenarios.edit.validation.duplicate-unchanged
  kind: constraint
  status: active
  statement: 名前・ゲームシステム・配布URLを変えていなければ、同じ名前か同じ配布URLのシナリオが既にほかにあっても、ほかの項目の編集を保存できる
- id: scenarios.edit.error.save-failed
  kind: behavior
  status: retired
  statement: DB の失敗で保存できなかったとき、入力を保ったまま「シナリオの更新に失敗しました」と表示され、もう一度「保存する」を押せる
- id: scenarios.edit.error.save-failed-named
  kind: behavior
  status: active
  statement: DB の失敗で保存できなかったとき、入力を保ったまま「シナリオを更新できませんでした」と表示され、もう一度「保存する」を押せる
- id: scenarios.edit.error.answer-lost
  kind: behavior
  status: active
  statement: 保存を送ったあとに通信が途切れてサーバーの応答を受け取れないと、画面は「保存中...」のまま同じ保存を裏で送り直し、届いた応答のとおりに成功か失敗を表示する
- id: scenarios.edit.error.no-answer
  kind: behavior
  status: active
  statement: 保存を送り直しても応答を受け取れないと、入力を保ったまま「サーバーに接続できず、シナリオを更新できたか確認できませんでした」と表示され、もう一度「保存する」を押せる
- id: scenarios.edit.error.upload-failed
  kind: behavior
  status: retired
  statement: 表紙の画像のアップロードに失敗したとき、入力を保ったまま「画像のアップロードに失敗しました」と表示され、保存されない
- id: scenarios.edit.error.upload-failed-named
  kind: behavior
  status: active
  statement: サムネイル画像のアップロードに失敗したとき、入力を保ったまま「サムネイル画像をアップロードできませんでした」と表示され、保存されない
- id: scenarios.edit.error.not-found
  kind: behavior
  status: active
  statement: 存在しないシナリオの ID で編集の画面を開くと、ページが見つからないことを示す画面が表示される
- id: scenarios.edit.error.load-failed
  kind: behavior
  status: retired
  statement: 編集の画面を開くときにシナリオ・ゲームシステム・タグのどれかを読み込めないと、「シナリオの編集に必要な情報の取得に失敗しました」と「再試行」のボタンが表示される
- id: scenarios.edit.error.load-failed-named
  kind: behavior
  status: active
  statement: 編集の画面を開くときにシナリオ・ゲームシステム・タグのどれかを読み込めないと、「シナリオの編集に必要な情報を取得できませんでした」と「再試行」のボタンが表示される
```

## 8. 非機能要件

```criteria
- id: scenarios.edit.a11y.submit-blocked-announced
  kind: constraint
  status: active
  statement: 必須の項目が欠けたまま「保存する」を押すと、「保存できません。」に続けて欠けている項目が読み上げられる
- id: scenarios.edit.a11y.no-violations
  kind: constraint
  status: active
  statement: 編集の画面に、色のコントラストを除く axe のアクセシビリティ違反が無い
```

## 9. 決定事項

```decisions
- id: scenarios.decision.edit-editors
  status: accepted
  decision: 編集できるのは登録者と運営だけにする。登録者が退会したシナリオは運営だけが編集できる
  reason: 書いた本人が直せれば多くの間違いは直り、本人がいないときも運営が直せるため（2026-12-25 に Issue（#18）で決定）
- id: scenarios.decision.edit-all-fields
  status: accepted
  decision: 登録で入れられる項目は、すべて編集できる
  reason: どの項目も間違えて登録できるため（2026-12-25 に Issue（#18）で決定）
- id: scenarios.decision.edit-no-history
  status: accepted
  decision: 削除・変更の履歴・変更の通知は設けない
  reason: 間違いを直すことに要らないため（2026-12-25 に Issue（#18）で決定）
- id: scenarios.decision.edit-single-write-path
  status: accepted
  decision: 利用者がシナリオを書き換える経路は、権限を確かめてシナリオとタグをまとめて保存する1つの操作だけにし、表への直接の更新は許さない
  reason: 登録者の付け替えや、タグだけが欠けた状態を、どの経路からも作れないようにするため
  rejected:
    - 表への更新を登録者と運営に許す: 登録者や登録日時まで書き換えられ、列ごとの守りが別に要る
- id: scenarios.decision.edit-duplicate-only-changed
  status: accepted
  decision: 重複は、名前・ゲームシステム・配布URLのうち変えたものだけを確かめる
  reason: 既に重複しているシナリオで、関係のない人数や概要まで直せなくなるのを避けるため
- id: scenarios.decision.edit-last-write-wins
  status: accepted
  decision: 2人が同時に編集したときは、後から保存した内容を残す
  reason: 編集できるのは登録者と運営だけで、同時に直すことがほとんど無いため
- id: scenarios.decision.edit-untouched-image-kept
  status: accepted
  decision: 画像を変えずに保存したときは、画面を開いたときの画像ではなく、保存する時点の画像を残す
  reason: 画面を開いている間にほかの人が画像を差し替えると前の画像は消えるので、開いたときの画像に戻すと、どちらの画像も失われるため
- id: scenarios.decision.edit-no-limit
  status: accepted
  decision: 編集の回数は制限しない
  reason: 登録の上限は大量の登録を防ぐもので、編集ではシナリオが増えないため
- id: scenarios.decision.edit-image-cleanup-safe
  status: accepted
  decision: 使わなくなった画像は、ログインを確かめられ、どのシナリオからも使われていないと確かめられたときだけ消す。確かめられなければ残し、消せなくても保存は成功とする
  reason: 使っている画像を消すと元に戻せないが、残った画像は害が小さいため
```

## 10. 未決定事項

なし
