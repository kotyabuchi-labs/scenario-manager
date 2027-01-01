# 認証（ログイン方法） 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 （`LoginGoogle`・`AppSettingsGoogle`・`LoginGoogleMobile`・`SessionDiscordUnlinked`・`SessionDiscordUnlinkedMobile`。ログインの案内と設定の行は `DialogsAccount`・`HomeGuest`・`AppSettings`・`FailureNotices` も同じ形に直した）
- 関連する計画: [google-login](../../docs/plans/google-login.md)

## 1. 目的

Discordのアカウントを使わない人も、Googleアカウントで登録・ログインできるようにする。あとからもう一方を連携すれば、どちらでログインしても同じ利用者として使え、Discordの通知も受け取れる。

## 2. 利用者と権限

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 未ログイン | DiscordかGoogleでログインを始める | ログイン方法の連携 |
| 認証済み・未登録 | 登録を終える、別の方法でログインし直す | ログイン方法の連携 |
| 登録済み（本人） | まだつないでいない方法を自分に連携する | 他人のログイン方法を見る・変える |

```criteria
- id: auth.providers.access-own-only
  kind: authorization
  status: planned
  statement: ログイン中の利用者が他人のログイン方法やDiscordとのつながりを画面を通さずに変更しようとしても拒否され、他人のつながりは変わらない
- id: auth.providers.access-restart-own-unregistered
  kind: authorization
  status: planned
  statement: 別の方法でログインし直すときに消えるのは、登録を終えていない本人の認証の記録だけで、登録済みの利用者や未ログインの呼び出しでは拒否され、何も消えない
- id: auth.providers.access-unlinked-participants
  kind: authorization
  status: planned
  statement: セッションのどの参加者がDiscordを連携していないかは、そのセッションのGMと主催者にだけ返り、ほかの参加者や参加していない人が画面を通さずに問い合わせても返らない
```

## 3. 範囲

### 対象

- ログイン方法の選択（Discord・Google）
- Googleで登録するときのプロフィール設定の違い
- アプリ設定でのログイン方法の表示と連携
- Discordを連携していない利用者の、DM通知・Bot・プロフィール画像・セッションの参加者の表示の扱い

### 範囲外

- メールアドレスとパスワードなど、ほかのログイン方法（`auth.decision.providers-google-only`）
- 連携の解除（`auth.decision.providers-no-unlink`）
- 別々に登録した2人の利用者を1人にまとめること
- 認証後に戻る先、ログイン中の表示、DM通知の確認の内容（[requirements-auth.md](requirements-auth.md)）

## 4. 利用者の流れ

1. ログインの案内で「Discordで続ける」か「Googleで続ける」を選ぶ。
2. Googleで初めてログインした人は、プロフィール設定を「基本情報 → 追加情報」の2手順で登録する。
3. Discordの通知を使いたくなったら、アプリ設定で「Discordを連携」を押して認証し、DM通知を受け取るかを選ぶ。

## 5. 機能要件

### 5.1 ログイン方法を選ぶ

```criteria
- id: auth.providers.login-choices
  kind: behavior
  status: planned
  statement: ログインの案内には「Discordで続ける」と「Googleで続ける」が、この順に同じ大きさで表示される
- id: auth.providers.login-header-opens-choices
  kind: behavior
  status: planned
  statement: 未ログインの利用者がヘッダーかクイック操作の「ログイン」を押すと、ログインの案内が開く
- id: auth.providers.login-landing-opens-choices
  kind: behavior
  status: planned
  statement: 未ログインの利用者がランディングの「ログイン」か「はじめる」を押すと、ログインの案内が開く
- id: auth.providers.login-google
  kind: behavior
  status: planned
  statement: ログインの案内で「Googleで続ける」を押すと、Google認証が始まる
- id: auth.providers.login-close
  kind: behavior
  status: planned
  statement: ログインの案内は右上の×かEscapeで閉じ、元の画面を利用できる
- id: auth.providers.login-progress-name
  kind: behavior
  status: planned
  statement: PCで認証の別ウィンドウを開いている間の表示には、選んだログイン方法の名前が表示される
- id: auth.providers.login-same-user
  kind: behavior
  status: planned
  statement: DiscordとGoogleの両方を連携した利用者がどちらでログインしても、同じ利用者としてログインする
```

```criteria
- id: auth.providers.login-last-used
  kind: behavior
  status: planned
  statement: 前にログインに成功したことのあるブラウザーでログインの案内を開くと、最後に使ったログイン方法のボタンにだけ「前回」と表示される
- id: auth.providers.login-last-used-none
  kind: behavior
  status: planned
  statement: ログインに成功したことのないブラウザーでは、ログインの案内のどちらのボタンにも「前回」は表示されない
```

### 5.2 Googleでの登録

```criteria
- id: auth.providers.signup-two-steps
  kind: behavior
  status: planned
  statement: Googleで初めてログインした人のプロフィール設定は「基本情報」「追加情報」の2手順で、DM通知の手順は表示されない
- id: auth.providers.signup-google-blank
  kind: behavior
  status: planned
  statement: Googleで初めてログインした人の基本情報では、ユーザーIDと表示名の欄が空で、Googleの名前や画像は表示されない
- id: auth.providers.signup-current-account
  kind: behavior
  status: planned
  statement: 基本情報の手順に、いま使っているログイン方法のマークとアカウント名（DiscordはDiscordのユーザー名、Googleはメールアドレス）が表示される
- id: auth.providers.signup-restart
  kind: behavior
  status: planned
  statement: 基本情報の手順で「別の方法でログイン」を押すと、ログインしていない状態に戻り、ログインの案内が開く
```

### 5.3 連携

アカウントの欄の「ログイン方法」と、Discordの連携が要る設定をまとめた「Discord連携」の節。プッシュ通知はDiscordに関係しないので、この節の外に置く。

```criteria
- id: auth.providers.link-list
  kind: behavior
  status: planned
  statement: アプリ設定のアカウントの欄に、DiscordとGoogleの2行が表示され、連携済みの行にはアカウント名（DiscordはDiscordの表示名、Googleはメールアドレス。取得できないときは「連携済み」）、連携していない行には「連携」が表示される
- id: auth.providers.link-start
  kind: behavior
  status: planned
  statement: 連携していない行の「連携」を押すと、そのログイン方法の認証が始まる
- id: auth.providers.link-done
  kind: behavior
  status: planned
  statement: 連携に成功するとアプリ設定に戻り、その行に「連携」の代わりにアカウント名が表示される
- id: auth.providers.link-cancel
  kind: behavior
  status: planned
  statement: 連携の認証を取り消すか別ウィンドウを閉じると、エラーを出さずに元のアプリ設定を操作でき、連携は増えない
- id: auth.providers.group-contents
  kind: behavior
  status: planned
  statement: アプリ設定の「Discord連携」の節に、DM通知とチャンネル構成がまとめて表示される
- id: auth.providers.group-account
  kind: behavior
  status: planned
  statement: 「Discord連携」の節の見出しの横に、連携済みならDiscordの表示名（取得できないときは「連携済み」）、連携していなければ「連携」が表示される
- id: auth.providers.group-channels-unlinked
  kind: behavior
  status: planned
  statement: Discordを連携していない利用者も、「Discord連携」の節からチャンネル構成の画面へ移れる
- id: auth.providers.dm-unlinked
  kind: behavior
  status: planned
  statement: Discordを連携していない利用者の「Discord連携」の節では、DM通知のスイッチがオフの薄い表示になり、押しても切り替わらない
- id: auth.providers.group-link-start
  kind: behavior
  status: planned
  statement: 「Discord連携」の節の「連携」を押すと、Discord認証が始まる
- id: auth.providers.dm-after-link
  kind: behavior
  status: planned
  statement: DM通知について未回答の利用者がDiscordの連携に成功すると、DM通知の確認ダイアログが開く
- id: auth.providers.dm-no-prompt-unlinked
  kind: behavior
  status: planned
  statement: Discordを連携していない利用者がログインしても、DM通知の確認ダイアログは開かない
```

### 5.4 プロフィール画像

```criteria
- id: auth.providers.avatar-initial
  kind: behavior
  status: planned
  statement: Discordを連携していない利用者のプロフィール画像には表示名の頭文字が表示され、Discordのマークは重ならない
- id: auth.providers.avatar-after-link
  kind: behavior
  status: planned
  statement: Discordのアイコンを持つ利用者がDiscordを連携すると、プロフィール画像がDiscordのアイコンに変わる
- id: auth.providers.avatar-google-login
  kind: behavior
  status: planned
  statement: 両方を連携した利用者がGoogleでログインしても、表示名とプロフィール画像は変わらない
```

### 5.5 Discord Bot

```criteria
- id: auth.providers.bot-unlinked
  kind: behavior
  status: planned
  statement: Discordを連携していない人がBotのコマンドを使うと、本人だけに見える返事で「シナプレ管理くんのアカウントと連携していません。」と、アプリ設定を開くボタンが表示される
```

### 5.6 セッションの参加者

セッションのDiscordのチャンネルには、Discordを連携していない参加者が入れない。GM・主催者と本人が気づけるようにする。連携したあとの権限は、Botの定期の同期で付く。

```criteria
- id: auth.providers.session-unlinked-manager
  kind: behavior
  status: planned
  statement: 開催前か進行中のセッションの詳細をGMか主催者が開くと、Discordを連携していない参加者のカードに「Discord未連携」と表示される
- id: auth.providers.session-unlinked-self
  kind: behavior
  status: planned
  statement: Discordを連携していない参加者が、参加している開催前か進行中のセッションの詳細を開くと、自分のカードに「Discord未連携」と「連携」が表示される
- id: auth.providers.session-unlinked-others
  kind: behavior
  status: planned
  statement: GMでも主催者でもない人のセッションの詳細には、ほかの参加者がDiscordを連携していないことは表示されない
- id: auth.providers.session-unlinked-finished
  kind: behavior
  status: planned
  statement: 完了か中止のセッションの詳細には「Discord未連携」は表示されない
- id: auth.providers.session-link
  kind: behavior
  status: planned
  statement: セッションの詳細の自分のカードで「連携」を押してDiscordの連携に成功すると、同じセッションの詳細に戻り、「Discord未連携」が消える
```

## 6. 業務ルールと不変条件

```criteria
- id: auth.providers.one-user-per-account
  kind: invariant
  status: planned
  statement: 1つのDiscordアカウントまたはGoogleアカウントは、同時に1人の利用者にだけつながる
- id: auth.providers.verified-email-same-user
  kind: invariant
  status: planned
  statement: 確認済みのメールアドレスが同じDiscordアカウントとGoogleアカウントでログインすると、2人目の利用者は作られず、先に登録した利用者に連携される
- id: auth.providers.discord-id-source
  kind: invariant
  status: planned
  statement: Discordに連携していない利用者には、Discordの利用者の番号が保存されない
- id: auth.providers.discord-id-sync
  kind: invariant
  status: planned
  statement: Discordを連携すると、BotとDM通知がその利用者を見つけるためのDiscordの番号が、連携したDiscordアカウントのものとして保存される
- id: auth.providers.dm-off-unlinked
  kind: invariant
  status: planned
  statement: Discordを連携していない利用者は、DM通知の送信の対象にならない
- id: auth.providers.restart-frees-account
  kind: invariant
  status: planned
  statement: 登録を終えずに「別の方法でログイン」を押すと、使っていたアカウントはどの利用者にもつながっていない状態に戻り、あとから登録済みの利用者に連携できる
```

確認済みのメールアドレスが同じときの連携は、認証基盤（Supabase Auth）の動きで、ログインしたときに自動で行われる。このときDM通知が未回答なら、次に開いた画面で今ある確認が出る（[requirements-auth.md](requirements-auth.md) の `auth.dm.existing-prompt`）。

## 7. 入力の検証とエラー時の振る舞い

```criteria
- id: auth.providers.link-conflict
  kind: behavior
  status: planned
  statement: 別の利用者につながっているアカウントを連携しようとすると、押したボタンのある節（アプリ設定かセッションの詳細の参加者）に「Discordを連携できませんでした。このDiscordアカウントは、別の登録で使われています。」と表示され、どちらの利用者のつながりも変わらない（Googleのときは名前が「Google」になる）
- id: auth.providers.link-failed
  kind: behavior
  status: planned
  statement: ほかの理由で連携に失敗すると、押したボタンのある節（アプリ設定かセッションの詳細の参加者）に「Discordを連携できませんでした。」と表示される（Googleのときは名前が「Google」になる）
- id: auth.providers.restart-failed
  kind: behavior
  status: planned
  statement: 「別の方法でログイン」の処理に失敗すると、プロフィール設定のダイアログに失敗したことが表示され、入力した内容は残る
```

## 8. 非機能要件

```criteria
- id: auth.providers.link-focus
  kind: constraint
  status: planned
  statement: 連携に成功して「連携」が消えたあと、フォーカスは画面の先頭に戻らず、Discordの連携では「DM通知」のスイッチか開いたダイアログに、Googleの連携ではログイン方法の行に、セッションの詳細では「参加者」の見出しに移る
- id: auth.providers.dm-unlinked-reason
  kind: constraint
  status: planned
  statement: Discordを連携していないときのDM通知のスイッチは、押せないことと「Discordの連携が必要です」という理由が支援技術に伝わる
- id: auth.providers.link-error-announced
  kind: constraint
  status: planned
  statement: 連携に失敗したことが支援技術に読み上げられる
- id: auth.providers.login-button-names
  kind: constraint
  status: planned
  statement: 「Discordで続ける」と「Googleで続ける」は表示と同じアクセシブル名を持ち（「前回」は補足として伝わる）、キーボードだけで選べる
```

## 9. 決定事項

```decisions
- id: auth.decision.providers-discord-group
  status: accepted
  decision: アプリ設定のDM通知とチャンネル構成は、「Discord連携」の節にまとめる
  reason: Googleでもログインできるようになり、Discordの連携が前提ではなくなる（ユーザーの指示 2027-01-01）
- id: auth.decision.providers-google-only
  status: accepted
  decision: 足すログイン方法はGoogleだけにする
  reason: メールなどは管理の手間が大きい（ユーザーの決定 2027-01-01）
  rejected:
    - メールアドレスとパスワード: 再設定や届かないメールへの対応が増える
- id: auth.decision.providers-in-place
  status: accepted
  decision: 独立したログイン・登録画面は設けず、ログイン方法は案内のダイアログで選び、登録は戻り先のページ上のダイアログで行う
  reason: 見ていたページで作業を続けられるようにするため。ログイン方法が2つになったので、押してすぐDiscord認証が始まる入口は無くす
- id: auth.decision.providers-link-in-settings
  status: accepted
  decision: 2つのアカウントをつなぐ操作は、ログインしたあとのアプリ設定に置く
  reason: 先にログインしている本人だと分かっているときだけつなげば、他人のアカウントを取り込む事故を防げる
- id: auth.decision.providers-no-unlink
  status: accepted
  decision: 連携の解除は今回は作らない
  reason: 最後の1つを外すとログインできなくなるなど、別に決めることが多い。求められてから考える
- id: auth.decision.providers-google-no-import
  status: accepted
  decision: Googleの名前と画像は、プロフィールに写さない
  reason: 本名や顔写真のことが多く、利用者の一覧に公開されるため
- id: auth.decision.providers-last-used
  status: accepted
  decision: 前回使ったログイン方法は、ログインに成功したときにそのブラウザーだけに記録し、案内のボタンに「前回」と示す
  reason: 方法を忘れて別の方法で登録すると、同じ人の利用者が2人できるため（ユーザーの決定 2027-01-01）
- id: auth.decision.providers-session-unlinked
  status: accepted
  decision: セッションの詳細の参加者のカードに、GM・主催者には全員分、本人には自分の分の「Discord未連携」を出し、本人のカードから連携を始められるようにする
  reason: 連携していない参加者がチャンネルに入れない理由に、GMと本人が気づけるようにするため（ユーザーの決定 2027-01-01）
  rejected:
    - ほかの参加者にも出す: 知っても対応できず、本人の登録の状態を広げるだけになる
    - 完了・中止したセッションにも出す: チャンネルを使い終えていて、連携を促す理由が無い
- id: auth.decision.providers-popup-result
  status: accepted
  decision: 認証を始めたときに、別ウィンドウかどうか・目的（ログインか連携か）・ログイン方法・始めた画面を見分ける番号を短い期限のCookieに残し、戻ってきたときはそれで結果の渡し方を決める
  reason: 認証先のページが元のウィンドウとのつながりを切ると、ウィンドウの名前で見分ける今の方法が使えなくなる。URLに印を付ける方法は、認証基盤の戻り先の許可の設定に左右される
```

## 10. 未決定事項

なし
