# プロフィール設定 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92
- 関連する計画: profile-mock-redesign（9934d3bf）、[auth-onboarding-discord-dm](../../docs/plans/auth-onboarding-discord-dm.md)

## 1. 目的

利用者が、セッションや募集で一緒に遊ぶ相手に見せる自分のプロフィール（表示名・ユーザーID・自己紹介）を、初回のログインのあとに登録し、そのあとはほかの人からの見え方を確かめながら直せるようにする。表示名・ユーザーID・自己紹介・好きなシナリオの入力の規則は、この文書を正本にする。

## 2. 利用者と権限

表は概要で、約束の正本は下の criteria。

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 未ログイン | なし（ログインを案内する） | プロフィールを登録する・見る・直す |
| ログイン済み・未登録 | 初回の登録で、ユーザーID・表示名・自己紹介・好きなシナリオを入れ、Discordでログインした人はDM通知の受信を選んで登録する | 2人目の利用者を登録する |
| ログイン済み（本人） | 自分の表示名・ユーザーID・自己紹介を直す | 他人のプロフィールを直す、自分の権限・認証の情報を書き換える |

```criteria
- id: profile.access.guest-login-required
  kind: behavior
  status: active
  statement: 未ログインの利用者がプロフィール設定（/profile）を開くと、編集の画面の代わりに「プロフィールを編集するにはログインが必要です」と、ログインの案内が表示される
- id: profile.access.update-requires-login
  kind: authorization
  status: active
  statement: ログインしていない呼び出しでプロフィールを更新する操作を実行すると拒否され、どの利用者のプロフィールも変わらない
- id: profile.access.signup-requires-login
  kind: authorization
  status: active
  statement: ログインしていない呼び出しで初回の登録の操作を実行すると拒否され、利用者は作られない
- id: profile.access.update-own-only
  kind: authorization
  status: active
  statement: 利用者が、Server Action を通さずに DB を直接呼んで他人の表示名・ユーザーID・自己紹介を書き換えようとすると拒否され、他人のプロフィールは変わらない
- id: profile.access.account-fields-locked
  kind: authorization
  status: active
  statement: 本人でも、自分の権限・認証の ID・Discord のアカウント ID を書き換えようとすると、DB を直接呼んだ場合も拒否され、値は変わらない
- id: profile.access.signup-own-account
  kind: authorization
  status: active
  statement: 登録の操作を DB を直接呼んで実行しても、Discord のアカウント ID にログインしている本人のもの以外を入れた利用者や、一般の利用者以外の権限を持つ利用者は作られない
```

## 3. 範囲

### 対象

- 初回の登録のダイアログ（プロフィール設定の3手順・完了の表示）の入力と送信
- プロフィール設定（`/profile`）: ほかの人からの見え方のプレビュー、表示名・ユーザーID・自己紹介の編集
- 表示名・ユーザーID・自己紹介・好きなシナリオの入力の規則

### 範囲外

- 利用者のページ（`/users/@{ユーザーID}`）の表示（[requirements-users.md](requirements-users.md)）
- 初回ログインのあとに登録のダイアログを出すこと、登録を終えたあとにどのページに留まるか（ログインの流れ。[requirements-auth.md](requirements-auth.md)）。登録を終えたあとのヘッダーとマイページの表示は、この文書の 5.4（profile.signup.after-complete）
- プロフィール画像の取得と差し替え（Discord のアイコンをログインのたびに写す。[requirements-auth.md](requirements-auth.md)）
- 配色・Discord DM通知の受信設定・チャンネル構成の入口・アカウントの情報・ログアウト（アプリ設定。[requirements-settings.md](requirements-settings.md)）
- チャンネル構成テンプレートの一覧と編集（[requirements-profile-channel-templates.md](requirements-profile-channel-templates.md)）
- DM確認の表示内容・回答の記録・既存利用者への確認・Botの送信対象（[requirements-auth.md](requirements-auth.md) の 5.4・6）

## 4. 利用者の流れ

### 初回の登録

1. 初めてログインした利用者に、登録のダイアログが開く。閉じるボタンは無く、Escape や外側を押しても閉じない。
2. 1段目でユーザーIDと表示名を入れる（Discord でログインした人は、最初に Discord のユーザー名と表示名が入っている）。「次へ」で2段目へ進む。
   - 入力が規則に合わないと、欄にエラーが出て進めない。
3. 2段目で自己紹介と好きなシナリオを入れて「次へ」を押す。入れずに「スキップ」でもよい。「戻る」で1段目に戻れる。
4. 3段目でDiscord DM通知について確認し、「受け取る」か「受け取らない」を選んで登録する。「戻る」で2段目に戻れる。Google で登録する人にはこの段が無く、2段目で登録する（[requirements-auth-providers.md](requirements-auth-providers.md) の 5.2）。
   - ユーザーIDが既に使われていると、1段目に戻り、ユーザーIDの欄にエラーが出る。
5. 完了の表示が出る。「はじめる」でダイアログを閉じる。

### プロフィール設定

1. 利用者が、アバターのメニューの「プロフィール設定」か、自分のページの「プロフィールを編集」からプロフィール設定を開く。
2. 右の面で表示名・ユーザーID・自己紹介を直す。左の面の「ほかの人からの見え方」に、入力がそのまま映る。
   - 入力が規則に合わないと、欄の下にエラーが出て、更新できない。
   - 「変更を取り消す」で、最後に保存した値に戻る。
3. 「更新する」を押す。成功すると「プロフィールを更新しました」と表示される。
   - 失敗すると、入力を保ったままエラーを表示する。
4. 「公開プロフィールを開く」で、自分のページで見え方を確かめる。

## 5. 機能要件

### 5.1 表示

```criteria
- id: profile.view.initial-values
  kind: behavior
  status: active
  statement: ログイン済みの利用者がプロフィール設定を開くと、表示名・ユーザーID・自己紹介の欄に、いま保存されている値が入っている
- id: profile.view.preview
  kind: behavior
  status: active
  statement: 表示名・ユーザーID・自己紹介の欄に入力すると、保存する前に、左の「ほかの人からの見え方」の表示名・「@」付きのユーザーID・自己紹介が入力どおりに変わる
- id: profile.view.preview-empty
  kind: behavior
  status: active
  statement: 表示名の欄を空にすると見え方の表示名の位置に「表示名」と、自己紹介の欄を空にすると見え方の自己紹介の位置に「自己紹介はまだありません」と表示される
- id: profile.view.public-link
  kind: behavior
  status: active
  statement: 「公開プロフィールを開く」を押すと、自分の利用者のページへ移る
- id: profile.view.avatar-upload
  kind: behavior
  status: planned
  statement: プロフィール設定で画像を選んで更新すると、自分のプロフィール画像がその画像に変わる
- id: profile.view.favorite-scenarios-edit
  kind: behavior
  status: planned
  statement: プロフィール設定に、初回の登録で入れた好きなシナリオが入った欄があり、直して更新すると保存される
- id: profile.view.load-error
  kind: behavior
  status: active
  statement: ログイン済みの利用者がプロフィール設定を開いたときに、ログインの確認か自分のプロフィールの取得に失敗すると、トップへ移らず、ログインの案内も出ずに、取得に失敗したことと再試行のボタンが表示される
- id: profile.view.unregistered
  kind: behavior
  status: active
  statement: 初回の登録を終えていない人がプロフィール設定を開くと、別の URL へ移らずに登録のダイアログが開き、登録を終えると、登録した表示名とユーザーIDが入った編集の画面に変わる
- id: profile.view.avatar-from-discord
  kind: behavior
  status: retired
  statement: プロフィール画像には Discord のアイコンが表示され、画像を変える入力欄は無く、「Discord 側で変更してください」という案内が表示される
- id: profile.view.avatar-discord-icon
  kind: behavior
  status: retired
  statement: プロフィール画像には Discord のアイコンが表示され、画像を変える入力欄は無く、「プロフィール画像には Discord のアイコンが表示されます。」という案内が表示される
- id: profile.view.avatar-discord-mark
  kind: behavior
  status: active
  statement: Discord を連携した利用者のプロフィール画像には Discord のアイコンが表示され、画像を変える入力欄は無く、画像の右下に Discord のマークが重なる
- id: profile.view.account
  kind: behavior
  status: retired
  statement: アカウントの欄に、ログイン方法（Discord と、Discord の表示名が分かればその名前）・権限・登録日が表示される
- id: profile.view.bio-count
  kind: behavior
  status: active
  statement: 自己紹介の欄の下に、入力している文字数と上限を「12 / 500」の形で表示し、入力するたびに数が変わる
- id: profile.view.nickname-count
  kind: behavior
  status: active
  statement: 表示名の欄の下に、入力している文字数と上限を「3 / 50」の形で表示し、入力するたびに数が変わる
```

### 5.2 更新

```criteria
- id: profile.update.no-change
  kind: behavior
  status: retired
  statement: 開いてから何も変えていない間は、状態に「変更はありません」と表示され、「更新する」と「変更を取り消す」は押しても何も起きない（aria-disabled）
- id: profile.update.unchanged
  kind: behavior
  status: active
  statement: 開いてから何も変えていない間は、状態には何も表示されず、「更新する」と「変更を取り消す」は押しても何も起きない（aria-disabled）
- id: profile.update.dirty
  kind: behavior
  status: active
  statement: 欄の値を変えると、状態に「未保存の変更があります」と表示され、「更新する」と「変更を取り消す」が押せるようになる
- id: profile.update.reset
  kind: behavior
  status: retired
  statement: 値を変えたあとに「変更を取り消す」を押すと、欄と見え方が最後に保存した値に戻り、状態は「変更はありません」になる
- id: profile.update.reset-to-saved
  kind: behavior
  status: active
  statement: 値を変えたあとに「変更を取り消す」を押すと、欄と見え方が最後に保存した値に戻り、状態の表示が消える
- id: profile.update.pending
  kind: behavior
  status: retired
  statement: 「更新する」を押してから応答が返るまで、状態に「プロフィールを更新しています」と表示され、欄は書き換えられず、「更新する」「変更を取り消す」「ログアウト」は押しても何も起きない
- id: profile.update.pending-locked
  kind: behavior
  status: active
  statement: 「更新する」を押してから応答が返るまで、状態に「プロフィールを更新しています」と表示され、欄は書き換えられず、「更新する」「変更を取り消す」は押しても何も起きない
- id: profile.update.success
  kind: behavior
  status: active
  statement: 規則に合う値で「更新する」を押して成功すると、状態に「プロフィールを更新しました」と表示され、欄には保存した値が残り、「変更を取り消す」は保存した値に戻すようになる
- id: profile.update.persists
  kind: behavior
  status: active
  statement: 更新に成功したあとにプロフィール設定を開き直しても、保存した表示名・ユーザーID・自己紹介が欄に入っている
- id: profile.update.reflects-user-page
  kind: behavior
  status: active
  statement: 更新に成功したあとに自分の利用者のページを開くと、新しい表示名・ユーザーID・自己紹介が表示される
- id: profile.update.bio-cleared
  kind: behavior
  status: active
  statement: 自己紹介を空にして更新に成功すると、自分の利用者のページの自己紹介は「自己紹介はまだありません」と表示される
```

### 5.3 ログアウト（アプリ設定へ移した。[requirements-settings.md](requirements-settings.md)）

```criteria
- id: profile.account.logout
  kind: behavior
  status: retired
  statement: アカウントの欄の「ログアウト」を押すと、ログアウトしてトップ（/）へ移り、ヘッダーにログインの入口が表示される
- id: profile.account.logout-failure
  kind: behavior
  status: retired
  statement: ログアウトに失敗すると、プロフィール設定に留まり、「ログアウトに失敗しました」と表示され、もう一度「ログアウト」を押せる
- id: profile.account.logout-failed
  kind: behavior
  status: retired
  statement: ログアウトに失敗すると、プロフィール設定に留まり、「ログアウトできませんでした。時間をおいてもう一度お試しください」と表示され、もう一度「ログアウト」を押せる
```

### 5.4 初回の登録

手順の数が書かれていない約束の「3段目」は、Discord で初めてログインした人の登録のもの。Google で登録する人は2段目で登録する（[requirements-auth-providers.md](requirements-auth-providers.md) の 5.2）。

```criteria
- id: profile.signup.cannot-dismiss
  kind: behavior
  status: active
  statement: 初回の登録のダイアログには閉じるボタンが無く、登録を終えるまで、Escape を押しても外側を押しても閉じない
- id: profile.signup.defaults
  kind: behavior
  status: active
  statement: Discord で初めてログインした人が初回の登録の1段目を開くと、ユーザーIDの欄に Discord のユーザー名（ハンドル）がそのまま、表示名の欄に Discord の表示名が入っている
- id: profile.signup.step1-blocked
  kind: behavior
  status: active
  statement: 1段目のユーザーIDか表示名が規則に合わないまま「次へ」を押すと、2段目へ進まず、規則に合わない欄にエラーの文言が表示される
- id: profile.signup.back-keeps-input
  kind: behavior
  status: active
  statement: 2段目で「戻る」を押すと1段目に戻り、1段目に入れたユーザーIDと表示名が欄に残っている
- id: profile.signup.skip
  kind: behavior
  status: retired
  statement: 2段目で「スキップ」を押すと、自己紹介と好きなシナリオを入れずに登録され、完了の表示に進む
- id: profile.signup.skip-to-notification
  kind: behavior
  status: active
  statement: 2段目で「スキップ」を押すと、自己紹介と好きなシナリオを空にして3段目の通知に進む
- id: profile.signup.details-next
  kind: behavior
  status: active
  statement: 2段目で規則に合う追加情報を入れて「次へ」を押すと、3段目の通知に進む
- id: profile.signup.details-back
  kind: behavior
  status: active
  statement: 3段目で「戻る」を押すと2段目に戻り、そこまでに入れた追加情報が欄に残っている
- id: profile.signup.steps
  kind: behavior
  status: active
  statement: Discord で初めてログインした人の初回の登録では「基本情報」「追加情報」「通知」の3手順と現在の手順が表示される
- id: profile.signup.dm-choice-completes
  kind: behavior
  status: active
  statement: 3段目で「受け取る」か「受け取らない」を押して登録に成功すると、登録完了の表示に進む
- id: profile.signup.favorite-systems
  kind: behavior
  status: planned
  statement: 初回の登録の2段目で、システムのチップを複数選んで登録すると、選んだシステムが好きなシステムとして保存される
- id: profile.signup.success
  kind: behavior
  status: retired
  statement: 規則に合う値で登録に成功すると、「登録が完了しました！」と「プロフィールはいつでも編集できます」、「はじめる」のボタンが表示される
- id: profile.signup.completed
  kind: behavior
  status: active
  statement: 規則に合う値で登録に成功すると、「登録が完了しました！」と「はじめる」のボタンが表示される
- id: profile.signup.persists
  kind: behavior
  status: active
  statement: 登録に成功した利用者の利用者のページを開くと、登録で入れた表示名・ユーザーID・自己紹介が表示される
- id: profile.signup.user-name-taken
  kind: behavior
  status: active
  statement: ほかの利用者が使っているユーザーIDで登録を押すと、1段目に戻り、ユーザーIDの欄に「このユーザーIDは既に使用されています」と表示され、ほかの欄の入力は残っている
- id: profile.signup.failure
  kind: behavior
  status: retired
  statement: ユーザーIDの重複以外の理由で最終手順の登録に失敗すると、通知の確認画面に留まり、「ユーザー登録に失敗しました」と表示され、入力を保ったまま、もう一度回答を選んで登録できる
- id: profile.signup.failed
  kind: behavior
  status: active
  statement: ユーザーIDの重複以外の理由で最終手順の登録に失敗すると、通知の確認画面に留まり、「ユーザー登録を完了できませんでした」と表示され、入力を保ったまま、もう一度回答を選んで登録できる
- id: profile.signup.answer-lost
  kind: behavior
  status: active
  statement: 最終手順の登録で、通信が途切れてサーバーの応答を受け取れないと、送信中の表示のまま同じ操作を裏で送り直し、届いた応答のとおりに成功か失敗を表示する
- id: profile.signup.no-answer
  kind: behavior
  status: active
  statement: 最終手順の登録を送り直しても応答を受け取れないと、通知の確認画面に留まり、「サーバーに接続できず、ユーザー登録を完了できたか確認できませんでした」と表示され、入力を保ったまま、もう一度回答を選んで登録できる
- id: profile.signup.user-name-check-on-blur
  kind: behavior
  status: active
  statement: 初回の登録の1段目で、規則に合うユーザーIDを入れて欄からフォーカスを外すと、使えるかを確かめ、使えれば「使用可能」、ほかの利用者が使っていれば「このユーザーIDは既に使用されています」と欄の下に表示される。確かめている間は「確認中...」と表示される
- id: profile.signup.user-name-check-failed
  kind: behavior
  status: active
  statement: 初回の登録の1段目で、フォーカスを外したときのユーザーIDの確認が通信の失敗などで終わらなくても、「次へ」で2段目に進め、登録を押したときに重複していれば profile.signup.user-name-taken と同じ表示になる
- id: profile.signup.after-complete
  kind: behavior
  status: active
  statement: 登録を終えて「はじめる」を押すと、再読み込みしなくても、ヘッダーに登録で入れた表示名が表示される
- id: profile.signup.after-complete-my-page
  kind: behavior
  status: active
  statement: 登録を終えて「はじめる」を押したあと、再読み込みせずにマイページを開くと、自分の利用者のページが表示される
- id: profile.signup.pending
  kind: behavior
  status: active
  statement: 3段目で「受け取る」か「受け取らない」を押してから登録の応答が返るまでは、どちらのボタンを押しても登録の操作は再送されない
```

### 5.5 Discord DM通知の設定（アプリ設定へ移した。[requirements-settings.md](requirements-settings.md)）

```criteria
- id: profile.dm.current-setting
  kind: behavior
  status: retired
  statement: 登録済みの利用者が自分のプロフィール設定を開くと、「通知」欄の「Discord DM通知」のスイッチは保存済みの受信設定を示す
- id: profile.dm.toggle-save
  kind: behavior
  status: retired
  statement: Discord DM通知のスイッチを切り替えると、「更新する」を押さなくてもその設定が保存される
- id: profile.dm.saved-notice
  kind: behavior
  status: retired
  statement: Discord DM通知のスイッチのそばには、ふだんは何も表示されず、切り替えた設定が保存された直後だけ「保存しました」と表示される
- id: profile.dm.persists
  kind: behavior
  status: retired
  statement: Discord DM通知の設定の切り替えが保存されたあとプロフィール設定を開き直すと、スイッチは最後に保存した状態を示す
- id: profile.dm.pending
  kind: behavior
  status: retired
  statement: Discord DM通知のスイッチの保存中にスイッチを再び操作しても、新たな設定変更は送信されない
- id: profile.dm.keeps-form-draft
  kind: behavior
  status: retired
  statement: プロフィールの未保存の変更がある状態でDiscord DM通知の設定を切り替えても、入力していたプロフィールの内容は欄に残る
```

## 6. 業務ルールと不変条件

```criteria
- id: profile.user-name.unique
  kind: invariant
  status: active
  statement: 同じユーザーIDを持つ利用者は2人以上いない。既に使われているユーザーIDに変えようとすると、どの経路から書き込んでも保存されない
- id: profile.account.one-per-login
  kind: invariant
  status: active
  statement: 1つのログインのアカウント（Discord か Google の認証）に結び付く利用者は1人まで。登録済みのアカウントで登録の操作をもう一度実行しても、2人目の利用者は作られない
- id: profile.user-name.case-sensitive
  kind: invariant
  status: active
  statement: ユーザーIDは大文字と小文字を区別する。「Taro」を使っている利用者がいても、別の利用者は「taro」を使える
- id: profile.signup.resend-single
  kind: invariant
  status: active
  statement: 初回の登録を送り直しても、利用者は1人しか作られない。前に送った同じ内容の登録が済んでいれば成功が返り、内容が違えば失敗が返る
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

表は概要で、約束の正本は下の criteria。

| 入力項目 | 条件 | 違反したときの扱い |
|---------|------|-------------------|
| 表示名 | 必須、1〜50文字 | 欄の下にエラー、更新できない |
| ユーザーID | 必須、2〜32文字、半角英字（大文字・小文字）・数字・アンダースコア・ドットだけ、ほかの利用者と重複しない | 欄の下にエラー、更新できない。重複は更新を押したあとに表示 |
| 自己紹介 | 任意、0〜500文字 | 欄の下にエラー、文字数を強調、更新できない |
| 好きなシナリオ（初回の登録だけ） | 任意、0〜500文字 | 500文字より多くは入らない |

```criteria
- id: profile.input.nickname-length
  kind: constraint
  status: active
  statement: 表示名は1文字以上50文字以下。空や51文字以上の表示名は、登録・更新の操作を画面を通さずに呼んでも、DB を直接書き込んでも保存されない
- id: profile.input.user-name-length
  kind: constraint
  status: active
  statement: ユーザーIDは2文字以上32文字以下。初回の登録でもプロフィール設定でも同じ。1文字以下や33文字以上のユーザーIDは、登録・更新の操作を画面を通さずに呼んでも、DB を直接書き込んでも保存されない
- id: profile.input.user-name-chars
  kind: constraint
  status: active
  statement: ユーザーIDに使える文字は半角英字（大文字・小文字）・数字・アンダースコア・ドットだけ。ほかの文字（ひらがな・ハイフン・空白・@ など）を含むユーザーIDは、登録・更新の操作を画面を通さずに呼んでも、DB を直接書き込んでも保存されない
- id: profile.input.bio-length
  kind: constraint
  status: active
  statement: 自己紹介は空でもよく、500文字まで。501文字以上の自己紹介は、登録・更新の操作を画面を通さずに呼んでも、DB を直接書き込んでも保存されない
- id: profile.input.favorite-scenarios-length
  kind: constraint
  status: active
  statement: 好きなシナリオは空でもよく、500文字まで。501文字以上の好きなシナリオは、登録の操作を画面を通さずに呼んでも、DB を直接書き込んでも保存されない
- id: profile.input.field-error
  kind: behavior
  status: active
  statement: 欄の値が規則に合わなくなると、入力したその場で、その欄の下の説明の代わりにエラーの文言が表示され、状態に「入力内容を直すと更新できます」と表示され、「更新する」は押しても何も起きない
- id: profile.input.nickname-error-messages
  kind: behavior
  status: active
  statement: 表示名を空にすると「表示名を入力してください」、51文字以上にすると「表示名は50文字以内で入力してください」と表示される
- id: profile.input.user-name-error-messages
  kind: behavior
  status: active
  statement: ユーザーIDを2文字より短くすると「ユーザーIDは2文字以上で入力してください」、33文字以上にすると「ユーザーIDは32文字以内で入力してください」、使えない文字を含めると「ユーザーIDは英数字・アンダースコア・ドットのみ使用できます」と表示される
- id: profile.input.bio-error-message
  kind: behavior
  status: active
  statement: 自己紹介を501文字以上にすると「自己紹介は500文字以内で入力してください」と表示され、文字数の表示がエラーの色になる
- id: profile.input.user-name-taken
  kind: behavior
  status: retired
  statement: ほかの利用者が使っているユーザーIDにして「更新する」を押すと、状態に「このユーザーIDは既に使用されています」と表示され、欄の入力は保たれ、直してもう一度更新できる。押す直前にほかの利用者が同じユーザーIDを取った場合も同じ表示になる
- id: profile.input.user-name-taken-field
  kind: behavior
  status: active
  statement: ほかの利用者が使っているユーザーIDにして「更新する」を押すと、ユーザーIDの欄の下に「このユーザーIDは既に使用されています」と表示されて欄へ移り、欄の入力は保たれ、直してもう一度更新できる。押す直前にほかの利用者が同じユーザーIDを取った場合も同じ表示になる
- id: profile.update.failure
  kind: behavior
  status: retired
  statement: ユーザーIDの重複とログインが切れていたこと以外の理由で更新に失敗すると、状態に「プロフィールの更新に失敗しました」と表示され、欄の入力は保たれ、もう一度更新できる。DB や通信のエラーの文はそのまま表示しない
- id: profile.update.failed
  kind: behavior
  status: active
  statement: ユーザーIDの重複とログインが切れていたこと以外の理由で更新に失敗すると、状態に「プロフィールを更新できませんでした」と表示され、欄の入力は保たれ、もう一度更新できる。DB や通信のエラーの文はそのまま表示しない
- id: profile.update.answer-lost
  kind: behavior
  status: active
  statement: プロフィールの更新で、通信が途切れてサーバーの応答を受け取れないと、送信中の表示のまま同じ操作を裏で送り直し、届いた応答のとおりに成功か失敗を表示する
- id: profile.update.no-answer
  kind: behavior
  status: active
  statement: プロフィールの更新を送り直しても応答を受け取れないと、状態に「サーバーに接続できず、プロフィールを更新できたか確認できませんでした」と表示され、欄の入力は保たれ、もう一度更新できる
- id: profile.dm.save-failure
  kind: behavior
  status: retired
  statement: Discord DM通知の設定の保存に失敗すると、スイッチが最後に保存した設定に戻り、保存の失敗が表示され、再試行できる
```

## 8. 非機能要件

```criteria
- id: profile.a11y.labels
  kind: constraint
  status: active
  statement: 表示名・ユーザーID・自己紹介の欄は、それぞれの見出しの文言をアクセシブル名に持ち、説明かエラーの文言が欄の説明として結び付いている。規則に合わない欄は aria-invalid が true になる
- id: profile.a11y.status-announced
  kind: constraint
  status: active
  statement: 更新の状態（未保存・更新中・成功・失敗・入力エラー）の文言は、変わるたびに支援技術に読み上げられる
- id: profile.a11y.signup-labels
  kind: constraint
  status: active
  statement: 初回の登録の各欄は見出しの文言をアクセシブル名に持ち、説明かエラーの文言が欄の説明として結び付いている。規則に合わない欄と、使われているユーザーIDの欄は aria-invalid が true になる
- id: profile.a11y.signup-announced
  kind: constraint
  status: active
  statement: 初回の登録の、ユーザーIDの確認の結果（確認中・使用可能・使用済み）と、スキップや登録の結果は、変わるたびに支援技術に読み上げられる。登録の失敗は警告として読み上げられる
- id: profile.a11y.signup-focus
  kind: constraint
  status: active
  statement: 初回の登録で「次へ」「戻る」を押すと、移った段の最初の欄または通知の見出しにフォーカスが移る。ユーザーIDの重複で1段目に戻ったときはユーザーIDの欄に、登録を終えたときは「はじめる」にフォーカスが移る
- id: profile.a11y.dm-switch
  kind: constraint
  status: retired
  statement: Discord DM通知のスイッチは「Discord DM通知」のアクセシブル名を持ち、オン・オフの状態が支援技術に伝わる
- id: profile.layout.pc
  kind: constraint
  status: active
  statement: PC では見え方の面を左、編集の面を右に並べる
- id: profile.layout.mobile
  kind: constraint
  status: active
  statement: スマホでは見え方の面のあとに編集の面を並べ、状態と「変更を取り消す」「更新する」の段は画面の下に固定する
```

## 9. 決定事項

```decisions
- id: profile.decision.avatar-discord-only
  status: accepted
  decision: 今はプロフィール画像に Discord のアイコンを使い、アプリでは変えられない。画像のアップロードは後回し（planned）にする
  reason: 旧要件（2026-01）で、Discord から取得した画像をそのまま使い、アップロードは将来検討としていた（ユーザー確認 2026-12-19 で planned に残す）
- id: profile.decision.avatar-note-short
  status: superseded
  supersededBy: profile.decision.note-to-ui
  decision: プロフィール画像の案内は「プロフィール画像には Discord のアイコンが表示されます。」の1文だけにする（`profile.view.avatar-from-discord` を `profile.view.avatar-discord-icon` に置き換える）
  reason: 案内はこの1文で足りる（ユーザー指示 2026-12-23）
- id: profile.decision.self-edit-only
  status: accepted
  decision: プロフィールを編集できるのは本人だけにする。運営（MODERATOR）もほかの人のプロフィールは編集できない
  reason: 運営向けの編集の入口が無く、荒らし対策の流れも決まっていない。作るなら別の機能として要件から決める（ユーザー確認 2026-12-19）
  rejected:
    - 運営が任意の利用者を編集できる（旧要件 2.2）: 入口も流れも無いまま約束だけが残っていた
- id: profile.decision.user-name-rules-discord
  status: accepted
  decision: ユーザーIDの規則を Discord のユーザー名の規則（英字・数字・`_`・`.`、2〜32文字）にそろえ、初回の登録の初期値に Discord のユーザー名をそのまま入れる。大文字も許し、大文字と小文字は区別する。初回の登録もプロフィール設定も同じ規則にする
  reason: 多くの人が初期値のまま登録を進められるようにする。今の規則（英数字と `_`、3〜30文字）を含むので、既存の利用者のユーザーIDはどれも新しい規則に合う（ユーザー確認 2026-12-19）
  rejected:
    - 3〜30文字・英数字と `_` のまま、Discord のユーザー名を置き換えて入れる: ユーザーが規則のほうを合わせると決めた
    - 小文字だけにする: ユーザーが大文字も許すと決めた
    - 数字だけの Discord のアカウント ID を初期値にする: 公開しないと決めたアカウント ID が URL に出る（users.decision.public-fields）
    - どちらも20文字: 既存の利用者のユーザーIDが規則に合わなくなるおそれがある
- id: profile.decision.input-rules-in-db
  status: accepted
  decision: 表示名・ユーザーID・自己紹介・好きなシナリオの上限と形式は、Server Action だけでなく DB でも守る
  reason: ログイン中の利用者は自分の行を DB に直接書き込めるので、画面と Server Action の検証だけでは上限を超える値が入る（ユーザー確認 2026-12-19）
  rejected:
    - Server Action で守れば足りる: 直接の書き込みで規則が破れる
- id: profile.decision.update-failure-message
  status: accepted
  decision: 更新に失敗したときは、ユーザーIDの重複なら重複の文言、それ以外は「プロフィールを更新できませんでした」を出し、入力を保つ。自分のプロフィールの読み込みに失敗したときは、利用者のページと同じく、失敗したことと再試行を出す
  reason: DB の英語のエラー文は利用者に意味が通じず、何も言わずにトップへ移ると何が起きたか分からない（ユーザー確認 2026-12-19）
  rejected:
    - DB のエラー文をそのまま出す・読み込みの失敗でトップへ移る（今の実装）: 利用者が原因も次の操作も分からない
- id: profile.decision.error-under-field
  status: accepted
  decision: 原因の入力欄が分かる更新の失敗（ユーザーIDの重複）は、下の状態ではなく、その欄の下に表示して欄へフォーカスを移す。欄が無い失敗は状態に表示する
  reason: どこを直せばよいかが一目で分かるようにする（ユーザー指摘 2026-12-23）
  rejected:
    - 状態にまとめて表示する: どの欄が原因かを文言から読み取る必要がある
- id: profile.decision.signup-check-on-blur
  status: accepted
  decision: 初回の登録では、ユーザーIDの欄からフォーカスが外れたときに使えるかを確かめて表示する。入力のたびには確かめない。押したあとの重複の表示も残す
  reason: 入力のたびに問い合わせずに、次の段へ進む前に重複に気づける（ユーザー確認 2026-12-19）
  rejected:
    - 入力のたびに確かめる: 問い合わせが増える
    - 押したあとの表示だけ: 2段目まで入れてから1段目に戻されることになる
- id: profile.decision.signup-after-complete
  status: accepted
  decision: 登録を終えたあとのヘッダーとマイページの表示は、この文書に書く。ログインの流れの文書（requirements-auth.md）からはリンクする
  reason: プロフィール登録の結果表示として一緒に扱い、認証の文書との重複を避ける
- id: profile.decision.signup-three-steps
  status: accepted
  decision: 初回の登録を基本情報・追加情報・通知の3手順とし、追加情報をスキップしても通知確認を経て登録する
  reason: "追加情報は任意のまま、DM通知の受け取りは新規利用者全員が選べるようにする（Issue #38・画面モック）"
  rejected:
    - 2段目のスキップで登録を完了する（profile.signup.skip）: 通知確認の手順を飛ばしてしまう
- id: profile.decision.dm-immediate-save
  status: superseded
  supersededBy: settings.decision.immediate-save
  decision: Discord DM通知の設定はスイッチの操作で即保存する
  reason: "本人の受信の意思をその場で反映するため（Issue #38）"
- id: profile.decision.no-user-name-history
  status: accepted
  decision: ユーザーIDの変更の履歴は持たない
  reason: 使い道が決まっていない。古いユーザーIDの URL も転送しない（requirements-users.md の users.decision.url-by-user-name）（ユーザー確認 2026-12-19）
  rejected:
    - 変更の履歴を保持する（旧要件 6.2）: 使い道が無い
- id: profile.decision.no-response-time-target
  status: accepted
  decision: プロフィールの取得の応答時間の目標（旧要件 3.2 の 500ms 以内）は約束にしない
  reason: ほかの画面に性能の約束が無く、測る仕組みも無い（ユーザー確認 2026-12-19）
- id: profile.decision.favorite-scenarios-later
  status: accepted
  decision: 好きなシナリオは、初回の登録で入れられるが、編集（profile.view.favorite-scenarios-edit）と利用者のページでの表示（requirements-users.md の users.profile.favorite-scenarios）は後回し（planned）にする
  reason: 入れたのに見えないのは不自然だが、見せ方のモックが無い（ユーザー確認 2026-12-19）
- id: profile.decision.favorite-systems-later
  status: accepted
  decision: 初回の登録の2段目の好きなシステム（旧要件と画面モックにある）は、今は作らず planned にする
  reason: シナリオを選ぶ材料として使い道は見えるが、保存先も見せ方もまだ決まっていない（ユーザー確認 2026-12-19）
- id: profile.decision.logout-failure
  status: superseded
  supersededBy: settings.decision.logout-failure
  decision: ログアウトに失敗したら、プロフィール設定に留まって失敗を表示する
  reason: 失敗しても何も出ないと、ログアウトできたかが分からない（ユーザー確認 2026-12-19）
  rejected:
    - 約束にしない: ログアウトできたかを利用者が確かめられない
- id: profile.decision.preview-same-form
  status: accepted
  decision: 見え方のプレビューは、保存前の入力値をそのまま映す。保存のあとで見え方を作り直す処理は持たない
  reason: 画面モックの「ほかの人からの見え方」は、入力しながら見え方を確かめる形になっている（計画 profile-mock-redesign（9934d3bf））
- id: profile.decision.save-blocked-states
  status: accepted
  decision: 変更が無い・入力エラーがある・送信中の間は「更新する」を aria-disabled にし、押しても送らない
  reason: 画面モックの送信の段に合わせた。押せない理由は状態の文言で伝える（計画 profile-mock-redesign（9934d3bf））
- id: profile.decision.note-to-ui
  status: accepted
  decision: 画面の説明文をやめ、画像に重ねる Discord のマーク・文字数・保存した直後の知らせで示す（`profile.view.avatar-discord-icon` を `profile.view.avatar-discord-mark` に、`profile.update.no-change` を `profile.update.unchanged` に、`profile.update.reset` を `profile.update.reset-to-saved` に置き換える）
  reason: 文章ではなく画面の部品で伝える（ユーザー指示 2026-12-30）。ユーザーIDの「プロフィールのURLになります」も消す。あとで URL はユーザーIDの形になったが（`users.decision.url-by-user-name`）、画面の文章では説明しない
- id: profile.decision.app-settings-moved
  status: accepted
  decision: 通知・チャンネル構成・アカウント・ログアウトの約束は requirements-settings.md へ移す（`profile.dm.*`・`profile.view.account`・`profile.account.*`・`profile.a11y.dm-switch` をやめて `settings.*` に置き換え、更新中に押せない操作からログアウトを外して `profile.update.pending` を `profile.update.pending-locked` に置き換える。`profile.dm.keeps-form-draft` は、同じ画面に編集の欄が無くなったのでやめる）
  reason: 画面を分けた（`settings.decision.split-from-profile`）
```

## 10. 未決定事項

なし
