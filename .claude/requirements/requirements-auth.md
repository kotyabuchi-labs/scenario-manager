# 認証・初回ログイン 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 （ローカルの [画面モック ZIP](../../docs/designs/mocks/シナプレ管理くん%20画面モック（フロストトーン）-project.zip) の `DialogsAccount.dc.html`・`DialogsDiscordDM.dc.html`・`Profile.dc.html`）
- 関連する計画: [auth-onboarding-discord-dm](../../docs/plans/auth-onboarding-discord-dm.md)、[google-login](../../docs/plans/google-login.md)、existing-user-dm-prompt（a138b5c5）、discord-bot（5c39d6c2、docs/plans/discord-bot.md）、[Issue #38](https://github.com/kotyabuchi-labs/scenario-manager/issues/38)

## 1. 目的

週末に遊ぶGMや初めて参加するPLが、普段使っているDiscordかGoogleのアカウントでログインし、見ていたシナリオやセッションに戻れるようにする。初めて使う人はプロフィールを登録し、セッションに関するDiscord DM通知を受け取るかを自分で決められる。登録済みの人にも同じ選択の機会を設ける。

## 2. 利用者と権限

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 未ログイン | ランディングの閲覧、DiscordかGoogleでログイン | DM通知設定の保存 |
| 認証済み・未登録 | 自分のプロフィールの登録、DM通知の選択（Discordでログインした人） | 他人の設定の変更 |
| 登録済み・DM未回答 | DM通知の選択 | 他人の設定の変更 |
| 登録済み・DM回答済み | 自分の設定を見直す | 他人の設定の変更 |

プロフィールの登録・更新の権限は [requirements-profile.md](requirements-profile.md) の 2、DM設定と回答日時の閲覧権限は [requirements-users.md](requirements-users.md) の `users.access.private-account-fields` が正本。

```criteria
- id: auth.access.dm-guest-denied
  kind: authorization
  status: active
  statement: 未ログインの呼び出しでDM通知の設定を変更しようとしても拒否され、どの利用者の設定も回答日時も変わらない
  conditions:
    - id: settings
      expectation: アプリ設定の「Discord DM通知」の変更を呼び出しても拒否され、どの利用者の設定も回答日時も変わらない
    - id: answer
      expectation: ログイン時の確認への回答を呼び出しても拒否され、どの利用者の設定も回答日時も変わらない
- id: auth.access.dm-own-only
  kind: authorization
  status: active
  statement: ログイン中の利用者が他人のDM通知の設定や回答日時を画面を通さずに変更しようとしても拒否され、他人の設定も回答日時も変わらない
  conditions:
    - id: settings
      expectation: アプリ設定の「Discord DM通知」の変更に他人を指定しても、他人の設定も回答日時も変わらない
    - id: answer
      expectation: ログイン時の確認への回答に他人を指定しても、他人の設定も回答日時も変わらない
- id: auth.access.guest-no-onboarding
  kind: behavior
  status: active
  statement: 未ログインの利用者にはプロフィール登録とDM通知の確認ダイアログが表示されない
```

## 3. 範囲

### 対象

- 認証（Discord・Google）の入口と成功・キャンセル・失敗時の遷移
- 初回登録を始める条件と完了後に戻る先
- 新規・既存利用者のDM通知の同意、その記録と再表示の条件
- Discordのアイコンの取得とログイン時の更新

### 範囲外

- プロフィール登録の入力・検証・手順間の移動・登録完了時の表示とヘッダーへの反映（[requirements-profile.md](requirements-profile.md)）、通知のスイッチの操作（[requirements-settings.md](requirements-settings.md)）
- 利用者の公開情報と最終ログインの表示（[requirements-users.md](requirements-users.md)）
- 画面を開くときや操作のときに利用者を確認できない場合（ログインの切れ・未登録・障害）の扱い（[requirements-auth-viewer.md](requirements-auth-viewer.md)）
- アプリ内通知（[requirements-notifications.md](requirements-notifications.md)）
- DM通知の種類ごとの受信設定（[requirements-settings.md](requirements-settings.md) の 5.3）
- Discord Botの通知の配送、再送、届け先のサーバーの設定、チャンネル管理（[Issue #38](https://github.com/kotyabuchi-labs/scenario-manager/issues/38)）
- ログイン方法の選択・Googleでの登録・ログイン方法の連携（[requirements-auth-providers.md](requirements-auth-providers.md)）

## 4. 利用者の流れ

1. 未ログインの利用者はランディングやヘッダー、ログインが必要な操作からログインの案内を開き、DiscordかGoogleを選んで認証を始める。
2. 認証すると、見ていたアプリ内のページに戻る。
   - Discordでログインした新規利用者はプロフィール設定を「基本情報 → 追加情報 → 通知」の3手順で進め、DMを受け取るか選ぶ。登録完了の表示で「はじめる」を押す。
   - 登録済みでDMの受け取りについて未回答の利用者は、DM通知の確認に答える。
   - 登録済みで回答済みの利用者は、そのままページを利用できる。
3. DMを受け取るかどうかは後からアプリ設定の「Discord DM通知」で切り替えられる。

## 5. 機能要件

### 5.1 ログインの入口

```criteria
- id: auth.login.landing
  kind: behavior
  status: retired
  statement: 未ログインの利用者がランディングの「Discordでログイン」を押すと、Discord認証が始まる
- id: auth.login.landing-signed-in
  kind: behavior
  status: active
  statement: ログイン済みの利用者がランディングの「ホームへ」を押すと、ホーム（/home）が開く
- id: auth.login.header
  kind: behavior
  status: retired
  statement: 未ログインの利用者がヘッダーの「ログイン」を押すと、Discord認証が始まる
- id: auth.login.header-signed-in
  kind: behavior
  status: active
  statement: 登録済みの利用者のヘッダーにはログインのボタンの代わりに自分のアバターとユーザーメニューが表示される
- id: auth.login.required-prompt
  kind: behavior
  status: active
  statement: 未ログインの利用者がログインを必要とする操作を選ぶと、「ログイン / 新規登録」の案内が表示される
- id: auth.login.prompt-continue
  kind: behavior
  status: active
  statement: ログインの案内で「Discordで続ける」を押すと、Discord認証が始まる
- id: auth.login.prompt-dismiss
  kind: behavior
  status: retired
  statement: ログインの案内で「あとで」を押すと、ダイアログが閉じて元の画面を利用できる
- id: auth.login.progress-block
  kind: behavior
  status: active
  statement: PCで認証の別ウィンドウを開いてから、認証が終わって戻り先の画面に切り替わるまで、元のウィンドウにはログイン中であることが表示され、後ろの画面を操作できない
- id: auth.login.progress-cancel
  kind: behavior
  status: active
  statement: 元のウィンドウのログイン中の表示で「キャンセル」かEscapeを押すと、認証の別ウィンドウと表示が閉じ、未ログインのまま元の画面を操作できる
- id: auth.login.popup-closed
  kind: behavior
  status: active
  statement: 認証の途中で別ウィンドウを閉じると、ログイン中の表示が消え、エラーを出さずに未ログインのまま元の画面を操作でき、もう一度ログインを始められる
- id: auth.login.home-guest
  kind: behavior
  status: active
  statement: 未ログインの利用者がホーム（/home）を直接開くと、ランディング（/）へ移る
```

### 5.2 認証後に戻る先

```criteria
- id: auth.return.original-page
  kind: behavior
  status: active
  statement: ログイン前に開いていたアプリ内のページから認証を始めて成功すると、検索条件とフラグメントを含めて元のURLに戻る
  conditions:
    - id: header
      expectation: ヘッダーかクイック操作のログインから始めると、検索条件とフラグメントを含めて元のURLに戻る
    - id: scenarios-prompt
      expectation: シナリオの一覧で出たログインの案内から始めると、検索条件と並び順を含めて元の一覧に戻る
    - id: sessions-prompt
      expectation: セッションの一覧で出たログインの案内から始めると、表示の種類や絞り込みを含めて元の一覧に戻る
- id: auth.return.default-home
  kind: behavior
  status: active
  statement: ランディングからのログインなど、戻り先が指定されていない状態で認証に成功すると、ホーム（/home）が開く
- id: auth.return.reject-external
  kind: behavior
  status: active
  statement: 認証後の戻り先にアプリ外のURLや認証のコールバックURLが指定されていても、認証後はホーム（/home）へ移る
- id: auth.return.registered
  kind: behavior
  status: active
  statement: 登録済みの利用者が認証に成功して戻ると、プロフィール登録のダイアログが表示されない
- id: auth.return.removed-routes
  kind: behavior
  status: retired
  statement: ログイン状態に関係なく、廃止した /login と /signup のURLを直接開くと404の画面が表示される
```

### 5.3 初回の登録

プロフィール設定の手順そのものは [requirements-profile.md](requirements-profile.md) の 5.4 と 7 が正本。

```criteria
- id: auth.signup.open
  kind: behavior
  status: active
  statement: 認証に成功したがまだ利用者として登録されていない人がアプリ内の戻り先を開くと、プロフィール設定のダイアログが自動的に開く（プライバシーポリシーと利用規約のページを除く。[requirements-privacy.md](requirements-privacy.md) と [requirements-terms.md](requirements-terms.md) の 5.2）
  conditions:
    - id: return
      expectation: 認証から元の画面に戻ると、プロフィール設定のダイアログが開く
    - id: privacy
      expectation: プライバシーポリシーのページでは、ダイアログを開かずに本文を読める
    - id: terms
      expectation: 利用規約のページでは、ダイアログを開かずに本文を読める
- id: auth.signup.finish
  kind: behavior
  status: active
  statement: 新規利用者が登録完了の表示で「はじめる」を押すと、ダイアログが閉じ、認証後に戻ったページが登録後の内容に更新される
```

### 5.4 Discord DM通知の確認

```criteria
- id: auth.dm.new-prompt
  kind: behavior
  status: active
  statement: Discordで初めてログインした人がプロフィール設定の3手順目を開くと、「DiscordのDMで通知を受け取りますか？」と「受け取る」「受け取らない」の選択肢が表示される
- id: auth.dm.existing-prompt
  kind: behavior
  status: active
  statement: 登録済みでDM通知について未回答の利用者がログインすると、「Discordの通知」の確認ダイアログが自動的に開き、「受け取る」「受け取らない」が表示される
- id: auth.dm.wait-for-login
  kind: behavior
  status: active
  statement: 機能の公開時点ですでにログイン中の未回答の利用者には、同じ認証状態でページの閲覧や再読み込みをしてもDM確認のダイアログは表示されず、次にDiscordでログインしたときに表示される
- id: auth.dm.explanation
  kind: behavior
  status: retired
  statement: 新規・既存いずれのDM確認でも、スケジュール提出のリマインドと日程確定のリマインド（日本時間20時）、セッション開始前のお知らせ（前日と1時間前）の説明が表示される
- id: auth.dm.notice-times
  kind: behavior
  status: active
  statement: 新規・既存いずれのDM確認でも、届くお知らせとして「スケジュール未提出」（日本時間20時）、「日程未確定」（GMと作成者に、日本時間20時）、「開催」（前日と1時間前）の名前と時刻が表示される
- id: auth.dm.optional-consent
  kind: behavior
  status: active
  statement: DM確認には、受け取らなくてもアプリの機能を利用できることが表示される
- id: auth.dm.change-later
  kind: behavior
  status: active
  statement: DM確認には、アプリ設定の「Discord DM通知」で受け取るかどうかを後から変更できることが表示される
- id: auth.dm.delivery-caveat
  kind: behavior
  status: retired
  statement: DM確認には、Discordのプライバシー設定によってDMが届かないことがある旨が表示される
- id: auth.dm.existing-cannot-dismiss
  kind: behavior
  status: active
  statement: 登録済みの未回答の人へのDM確認には閉じるボタンが無く、本人の回答が保存されるまでEscapeやダイアログの外側を押しても閉じない
- id: auth.dm.existing-close
  kind: behavior
  status: active
  statement: 登録済みの未回答の利用者が「受け取る」または「受け取らない」を選んで保存に成功すると、確認のダイアログが閉じる
- id: auth.dm.answered-no-prompt
  kind: behavior
  status: active
  statement: DM通知を受け取るかどうかを回答済みの利用者が再ログインすると、どちらの回答でもDM確認のダイアログは表示されない
- id: auth.dm.pending
  kind: behavior
  status: active
  statement: 登録済みの人へのDM確認で一方のボタンを押してから保存の応答が返るまで、どちらの回答ボタンを押しても再送信されない
```

### 5.5 Discordのアイコン

```criteria
- id: auth.avatar.first-registration
  kind: behavior
  status: active
  statement: Discordのアイコンを持つ新規利用者が登録を終えると、その人のプロフィール画像にDiscordのアイコンが表示される
- id: auth.avatar.refresh
  kind: behavior
  status: active
  statement: 登録済みの利用者がDiscord側でアイコンを変更してからDiscordでログインすると、アプリで表示されるプロフィール画像も新しい画像に変わる
```

## 6. 業務ルールと不変条件

データの形は [DM設定のマイグレーション](../../supabase/migrations/20261210090000_add_users_discord_dm_preference.sql) と [DBの型](../../src/db/types.ts) を参照する。利用者と認証アカウントの一意性は `profile.account.one-per-login`、本人の公開範囲は `users.access.private-account-fields` を参照する。

```criteria
- id: auth.dm.default-off
  kind: invariant
  status: active
  statement: DM通知について本人の回答が記録されていない利用者は受信オフである
- id: auth.dm.save-accept
  kind: invariant
  status: active
  statement: 本人がDM通知の受け取りに同意する操作の保存が成功すると、受信設定がオンになり、その回答日時が記録される
- id: auth.dm.save-decline
  kind: invariant
  status: active
  statement: 本人がDM通知の受け取りを断る操作の保存が成功すると、受信設定がオフになり、その回答日時が記録される
- id: auth.dm.no-implicit-consent
  kind: invariant
  status: active
  statement: Discordでの認証やBotのサーバー連携をしただけではDMの受信設定がオンにならない
- id: auth.dm.delivery-opt-in
  kind: invariant
  status: active
  statement: Discord Botは、送信時に本人がDM通知の受信を許可している利用者にだけ、個人宛てのDM通知を送る
- id: auth.dm.account-isolation
  kind: invariant
  status: active
  statement: 同じ端末で別のDiscordアカウントにログインし直しても、前の利用者のDM通知の回答が引き継がれない
- id: auth.dm.atomic-answer
  kind: invariant
  status: active
  statement: DM通知の回答を保存する操作が失敗した場合、受信設定と回答日時はどちらも保存前の値のままである
- id: auth.dm.concurrent-answer
  kind: invariant
  status: active
  statement: 同じ利用者の未回答者向けDM確認を複数のタブから保存すると、最初に保存が成功した回答だけが記録され、後の確認からの保存は拒否されて受信設定も回答日時も変わらない
- id: auth.signup.atomic-registration
  kind: invariant
  status: active
  statement: 新規利用者の最終手順で登録が成功した場合、利用者のプロフィールとDM通知の回答（Discordを連携していない人は未回答）は一緒に保存され、登録処理が失敗した場合はどちらも作成されない
- id: auth.dm.resend-settled
  kind: invariant
  status: active
  statement: 登録済みの利用者のDM確認の回答の送り直しは、同じ回答が済んでいれば成功が返り、違う回答が済んでいれば断られて、最初の回答が残る
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

プロフィール項目の入力規則・登録のエラーは [requirements-profile.md](requirements-profile.md) の 5.4・7 を参照する。

```criteria
- id: auth.login.cancel
  kind: behavior
  status: active
  statement: 未ログインの人が認証をキャンセルすると、未ログインのまま認証を始めた画面に戻り、エラーは表示されない
- id: auth.login.failure
  kind: behavior
  status: retired
  statement: Discord認証の開始や認証処理に失敗すると、元の画面に「ログインに失敗しました。もう一度お試しください。」と表示され、もう一度ログインを始められる
- id: auth.login.failed
  kind: behavior
  status: retired
  statement: Discord認証の開始や認証処理に失敗すると、元の画面に「ログインできませんでした。もう一度お試しください。」と表示され、もう一度ログインを始められる
- id: auth.login.failed-message
  kind: behavior
  status: active
  statement: 認証の開始や認証処理に失敗すると、元の画面に「ログインできませんでした」と表示され、もう一度ログインを始められる
- id: auth.signup.lookup-failure
  kind: behavior
  status: active
  statement: 認証後に登録済みかどうかを調べる処理が失敗すると、プロフィール登録もDM確認も開かず、取得の失敗と再試行の案内が表示される
- id: auth.dm.existing-save-failure
  kind: behavior
  status: active
  statement: 登録済みで未回答の利用者が通信やDBのエラーでDM確認の回答を保存できなかったときは、確認画面に留まり、保存の失敗を知らせ、回答を再試行できる
- id: auth.dm.answer-lost
  kind: behavior
  status: active
  statement: 登録済みの利用者のDM確認の回答の保存で、通信が途切れてサーバーの応答を受け取れないと、送信中の表示のまま同じ操作を裏で送り直し、届いた応答のとおりに成功か失敗を表示する
- id: auth.dm.no-answer
  kind: behavior
  status: active
  statement: 登録済みの利用者のDM確認の回答を送り直しても応答を受け取れないと、確認画面に留まり、「サーバーに接続できず、回答を保存できたか確認できませんでした」と表示され、もう一度回答できる
- id: auth.dm.concurrent-answer-error
  kind: behavior
  status: active
  statement: 別のタブでDM確認の回答を保存したあと、開いたままの確認画面から再び回答を保存しようとすると、すでに回答済みで保存できなかったことを示すエラーが表示される
- id: auth.dm.concurrent-answer-dismiss
  kind: behavior
  status: active
  statement: 別のタブで回答済みだと分かった利用者は、確認画面を閉じてアプリの利用を続けられる
- id: auth.dm.existing-viewer-changed
  kind: behavior
  status: active
  statement: 登録済みの利用者へのDM確認を表示したあとに、別のタブでログアウトしたか別の利用者がログインしていたときは、その確認で回答すると保存しなかったことを示すエラーが表示され、確認を閉じると画面がいまのログインの状態に切り替わる
- id: auth.avatar.refresh-failure
  kind: behavior
  status: active
  statement: Discordのアイコンの取得か差し替えが失敗しても、登録済みの利用者はログインでき、プロフィール画像は前のまま表示される
- id: auth.avatar.first-registration-failure
  kind: behavior
  status: active
  statement: 新規登録のときにDiscordのアイコンの取得に失敗しても登録は完了し、プロフィール画像は未設定で保存される
- id: auth.error.session-check-failed
  kind: behavior
  status: active
  statement: ログイン状態の問い合わせに失敗した利用者がホームを開くと、ランディングへ移らずに認証状態を確認できなかった旨と再試行が表示される
- id: auth.error.global-state-unknown
  kind: behavior
  status: active
  statement: 共通のヘッダーで認証または登録済みの利用者情報の問い合わせに失敗した場合、未ログインや新規登録の状態に切り替わらず、確認できなかった旨と再試行が表示される
- id: auth.error.no-login-prompt
  kind: behavior
  status: active
  statement: 利用者を確認できなかったときは、ログインを必要とする操作を選んでもログインの案内は開かず、確認できなかった旨が表示され、クイック操作にも「ログイン」は出ない
```

## 8. 非機能要件

```criteria
- id: auth.layout.desktop-login
  kind: constraint
  status: active
  statement: PCで認証を始めると別ウィンドウで認証でき、認証後には元のウィンドウで操作を続けられる
- id: auth.layout.mobile-login
  kind: constraint
  status: active
  statement: スマホで認証を始めると同じタブで認証へ移り、認証後にアプリへ戻れる
- id: auth.a11y.dm-dialog
  kind: constraint
  status: active
  statement: 新規・既存いずれのDM確認でも「受け取らない」と「受け取る」は表示と同じアクセシブル名を持ち、キーボードだけでどちらの回答も選べる
- id: auth.a11y.dm-focus
  kind: constraint
  status: active
  statement: DM確認が開いている間、TabとShift+Tabでフォーカスを移しても背後のページの操作へフォーカスが移らない
- id: auth.a11y.dm-error
  kind: constraint
  status: active
  statement: DM確認の回答の保存に失敗したことが支援技術に読み上げられる
- id: auth.layout.dm-mobile
  kind: constraint
  status: active
  statement: スマホでもDM確認の説明を最後まで読め、「受け取る」と「受け取らない」の両方を押せる
```

## 9. 決定事項

```decisions
- id: auth.decision.discord-only
  status: superseded
  supersededBy: auth.decision.providers-in-place
  decision: ログインはDiscord認証に統一し、独立したログイン・登録画面は設けず、登録は戻り先ページ上のダイアログで行う
  reason: 旧要件では利用者が使い慣れたDiscordで認証し、見ていたページで作業を続けられることを目的としていた
- id: auth.decision.return-home
  status: accepted
  decision: ログイン前の戻り先が指定されていないときはホーム（/home）を開く。ログイン済みでランディングのリンクを押したときもホームを開く
  reason: 既定の行き先をホームに統一すると決めた（ユーザー確認 2026-12-20）
  rejected:
    - シナリオ一覧（/scenarios）: 旧要件の一部に残っていたが、今後の既定の行き先にはしない
- id: auth.decision.login-result
  status: accepted
  decision: ログインの結果の知らせと画面の移動は、ログインを始めたタブだけで行う。ほかに開いているタブは、いまの画面のままログインの状態だけを取り直す
  reason: 結果は開いているすべてのタブに届くので、ほかのタブで見ていた画面まで移ると、見ていた場所を失う
  rejected:
    - どのタブも同じように移る: 以前の動き。ログインを始めていないタブまでホームへ移っていた
- id: auth.decision.login-progress
  status: accepted
  decision: 元の画面を止めるのは、別ウィンドウで認証するPCだけにする。別ウィンドウが閉じたら自動で元に戻し、「キャンセル」とEscapeでもやめられるようにする
  reason: 認証の途中で元の画面を操作すると、ログインを二重に始めたり、戻る前に別の画面へ移ったりする（ユーザーの依頼 2026-12-26）
  rejected:
    - スマホでも止める: 同じタブで認証先へ移るので、操作できる元の画面が残らない
    - キャンセルを置かない: 別ウィンドウがほかのウィンドウの後ろに隠れると、元の画面からやめられない
- id: auth.decision.unavailable-header
  status: accepted
  decision: 利用者を確認できないときは、ヘッダーのログインのボタンの場所に知らせと再試行を出し、再試行では画面ごと読み直す
  reason: ログイン済みかもしれない人にログインや新規登録を案内しないため。画面の中身も利用者が分からないまま描かれているので、ヘッダーだけでなく全体を取り直す
  rejected:
    - ヘッダーだけを取り直す: 画面の中身のエラーが残り、もう一度再試行を押すことになる
- id: auth.decision.removed-routes
  status: accepted
  decision: /login と /signup は廃止したままにし、直接開くと404を表示する
  reason: 認証の入口が他の画面に揃っているため、専用ルートは不要と決めた（ユーザー確認 2026-12-20）。消したページが無いことを確かめるテストは足さない規約なので、テストと結ぶ約束（auth.return.removed-routes）は廃止にした（2026-12-25）
  rejected:
    - 旧URLから認証やホームに転送する: 旧URLの互換性は維持しない
- id: auth.decision.dm-explicit-opt-in
  status: accepted
  decision: 新規登録の最後と登録済み未回答者のログイン時に、DM通知の内容を説明し、受け取るか本人に選んでもらう。受信の初期値はオフで、拒否してもアプリを利用できる
  reason: "Discord連携だけで不要なDMが届くのを防ぎ、どんな通知が届くか分かった上で本人が同意できるようにする（Issue #38・画面モック）"
- id: auth.decision.dm-answer-record
  status: accepted
  decision: 同意・拒否のどちらでも回答日時を記録し、回答を保存した人には確認を繰り返さない
  reason: "拒否した人も未回答の人と区別し、次回以降のログイン時に確認を出さないため（Issue #38・DM設定のマイグレーション）"
- id: auth.decision.dm-next-login
  status: accepted
  decision: 機能の公開時点ですでにログインしている未回答の利用者には、次回のDiscordログインの成功後に確認を表示する
  reason: 公開直後に利用中の画面を中断せず、次のログインで確認すると決めた（ユーザー確認 2026-12-20）
- id: auth.decision.dm-login-marker
  status: accepted
  decision: Discordを連携した利用者のログインが成功したときに（Googleでログインしたときも）、本人の認証のIDを入れたCookieを目印として端末に残し、目印がいまの本人のものでDM通知に未回答のときだけ確認を出す。期限は認証のCookieと同じ長さにし、アプリのログアウトのボタンで消す（/logout を直接開いたときは消せず、残る）。目印には署名しない
  reason: 答えずにブラウザーを閉じても、次に開いたときに確認を出せる。目印で変わるのは本人の画面に確認を出すかどうかだけで、書き換えても回答や他人の情報は変わらない（ユーザー確認 2026-12-23）
  rejected:
    - 目印に署名する: 守るものが無いのに、鍵の管理と、鍵が無いときの失敗が増える
- id: auth.decision.dm-concurrent-answer
  status: accepted
  decision: 未回答者向けの確認の回答は最初の保存だけ受け付ける。別のタブからの遅れた回答はエラーにし、受信設定の変更は設定画面から行える
  reason: 後の操作には保存できなかったことを表示し、すでに記録された回答を上書きしないと決めた（ユーザー確認 2026-12-20）
- id: auth.decision.dm-viewer-check
  status: accepted
  decision: 登録済みの人への確認の回答は、確認を表示した利用者といまログインしている利用者が同じときだけ保存する。違うとき・ログアウトしていたときは保存せず、そのことを知らせ、閉じたあとにページを読み直していまの状態にする
  reason: 確認を開いたまま別のアカウントでログインし直した人の回答にしないため。ログアウトした人を閉じられない確認に残さないため（ユーザー確認 2026-12-23）
- id: auth.decision.dm-single-switch
  status: accepted
  decision: 今回はDiscord DM通知全体の受信を一つの設定で切り替えられるようにする
  reason: "Issue #38のモックで決まった受信確認を本番Cron有効化前に揃えるため。通知の種類や届け先ごとの設定は別途同Issueで扱う"
- id: auth.decision.dm-save-retry
  status: accepted
  decision: 新規登録でも登録済み利用者でも、DMの回答の保存に失敗したら確認画面に留まり、エラーを出して再試行できるようにする
  reason: 本人が選んだ回答を記録できたか確認できるようにすると決めた（ユーザー確認 2026-12-20）
  rejected:
    - 受信オフのまま閉じて次回ログインで再確認する: 選んだ内容が保存されなかったまま確認を閉じることになる
- id: auth.decision.avatar-resync
  status: accepted
  decision: プロフィール画像はDiscordのアイコンに合わせ、ログインのたびに変更を反映する。画像の同期が失敗してもログインを止めない
  reason: プロフィールの画像はDiscord側で変更するという決定（profile.decision.avatar-discord-only）と整合させるため
- id: auth.decision.avatar-internal-only
  status: accepted
  decision: 保存するプロフィール画像は、アプリに写したDiscordのアイコンだけにする。写せなかったとき・Discordで画像を設定していないとき・開発環境では未設定にして代わりの表示を出し、次のログインで取り直す。すでに保存されているそれ以外の値は、制約を加えるときに未設定へ直す
  reason: DiscordのアイコンのURLにはDiscordのアカウントIDが入る。画像は誰でも読めるので、URLのまま保存すると users.access.private-account-fields を守れない。写したパスに残るアイコンのハッシュからは、アカウントIDを逆算できない
  rejected:
    - 写せなかったときだけDiscordのURLを保存する: その間、アカウントIDを誰でも読める
- id: auth.decision.dm-short-notice
  status: accepted
  decision: DM確認では、届くお知らせを名前・対象・時刻の札で並べ、下の文は「受け取らなくても、すべての機能を使えます。アプリ設定の「Discord DM通知」でいつでも変更できます。」だけにする（`auth.dm.delivery-caveat` をやめる）
  reason: 文章ではなく画面の部品で伝える（ユーザー指示 2026-12-30）。受け取らなくても使えることは、同意を決めるための約束（`auth.decision.dm-explicit-opt-in`）なので残す
```

## 10. 未決定事項

なし
