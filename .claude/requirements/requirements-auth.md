# 認証・初回ログイン 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92
- 関連する計画: [共通エラーハンドリング](../../docs/plans/common-criteria-coverage.md)

## 1. 目的

週末に遊ぶGMや初めて参加するPLが、普段使っているDiscordアカウントでログインし、見ていたシナリオやセッションに戻れるようにする。初めて使う人はプロフィールを登録できる。

## 2. 利用者と権限

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 未ログイン | ランディングの閲覧、Discordでログイン | 認証を必要とする操作 |
| Discord認証済み・未登録 | 自分のプロフィールの登録 | 他人の設定の変更 |
| 登録済み | 自分のプロフィールの更新 | 他人の設定の変更 |

プロフィールの登録・更新の権限は [requirements-profile.md](requirements-profile.md) の 2 を参照する。

```criteria
- id: auth.access.guest-no-onboarding
  kind: behavior
  status: active
  statement: 未ログインの利用者にはプロフィール登録ダイアログが表示されない
```

## 3. 範囲

### 対象

- Discord認証の入口と成功・キャンセル・失敗時の遷移
- 初回登録を始める条件と完了後に戻る先
- Discordのアイコンの取得とログイン時の更新

### 範囲外

- プロフィール登録の入力・検証・手順間の移動・登録完了時の表示とヘッダーへの反映（[requirements-profile.md](requirements-profile.md)）
- 利用者の公開情報と最終ログインの表示（[requirements-users.md](requirements-users.md)）
- アプリ内通知（[requirements-notifications.md](requirements-notifications.md)）
- Discord Botの通知の配送、再送、通知の種類ごとの受信・届け先設定、チャンネル管理（[Issue #38](https://github.com/kotyabuchi-labs/scenario-manager/issues/38)）
- Discord以外のログイン方法（requirements-v1.md の将来機能）

## 4. 利用者の流れ

1. 未ログインの利用者はランディングやヘッダーからDiscord認証を始める。ログインが必要な操作ではログインの案内から認証を始められる。
2. Discordで認証すると、見ていたアプリ内のページに戻る。
   - 新規利用者はプロフィール設定を進め、登録を完了する。
   - 登録済みの利用者は、そのままページを利用できる。

## 5. 機能要件

### 5.1 ログインの入口

```criteria
- id: auth.login.landing
  kind: behavior
  status: active
  statement: 未ログインの利用者がランディングの「Discordでログイン」を押すと、Discord認証が始まる
- id: auth.login.landing-signed-in
  kind: behavior
  status: active
  statement: ログイン済みの利用者がランディングの「ホームへ」を押すと、ホーム（/home）が開く
- id: auth.login.header
  kind: behavior
  status: active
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
  status: active
  statement: ログインの案内で「あとで」を押すと、ダイアログが閉じて元の画面を利用できる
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
  statement: ログイン前に開いていたアプリ内のページからDiscord認証を始めて成功すると、検索条件とフラグメントを含めて元のURLに戻る
- id: auth.return.default-home
  kind: behavior
  status: active
  statement: ランディングからのログインなど、戻り先が指定されていない状態でDiscord認証に成功すると、ホーム（/home）が開く
- id: auth.return.reject-external
  kind: behavior
  status: active
  statement: 認証後の戻り先にアプリ外のURLや認証のコールバックURLが指定されていても、認証後はホーム（/home）へ移る
- id: auth.return.registered
  kind: behavior
  status: active
  statement: 登録済みの利用者がDiscord認証に成功して戻ると、プロフィール登録のダイアログが表示されない
- id: auth.return.removed-routes
  kind: behavior
  status: active
  statement: ログイン状態に関係なく、廃止した /login と /signup のURLを直接開くと404の画面が表示される
```

### 5.3 初回の登録

プロフィール設定の手順そのものは [requirements-profile.md](requirements-profile.md) の 5.4 と 7 が正本。

```criteria
- id: auth.signup.open
  kind: behavior
  status: active
  statement: Discord認証に成功したがまだ利用者として登録されていない人がアプリ内の戻り先を開くと、プロフィール設定のダイアログが自動的に開く
- id: auth.signup.finish
  kind: behavior
  status: active
  statement: 新規利用者が登録完了の表示で「はじめる」を押すと、ダイアログが閉じ、認証後に戻ったページが登録後の内容に更新される
```

### 5.4 Discordのアイコン

```criteria
- id: auth.avatar.first-registration
  kind: behavior
  status: active
  statement: Discordのアイコンを持つ新規利用者が登録を終えると、その人のプロフィール画像にDiscordのアイコンが表示される
- id: auth.avatar.refresh
  kind: behavior
  status: active
  statement: 登録済みの利用者がDiscord側でアイコンを変更してからログインすると、アプリで表示されるプロフィール画像も新しい画像に変わる
```

## 6. 業務ルールと不変条件

利用者と認証アカウントの一意性は `profile.account.one-per-login` を参照する。


## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

プロフィール項目の入力規則・登録のエラーは [requirements-profile.md](requirements-profile.md) の 5.4・7 を参照する。

```criteria
- id: auth.login.cancel
  kind: behavior
  status: active
  statement: 未ログインの人がDiscord認証をキャンセルすると、未ログインのまま認証を始めた画面に戻り、エラーは表示されない
- id: auth.login.failure
  kind: behavior
  status: active
  statement: Discord認証の開始や認証処理に失敗すると、元の画面に「ログインに失敗しました。もう一度お試しください。」と表示され、もう一度ログインを始められる
- id: auth.signup.lookup-failure
  kind: behavior
  status: active
  statement: Discord認証後に登録済みかどうかを調べる処理が失敗すると、プロフィール登録は開かず、取得の失敗と再試行の案内が表示される
- id: auth.avatar.refresh-failure
  kind: behavior
  status: active
  statement: Discordのアイコンの取得か差し替えが失敗しても、登録済みの利用者はログインでき、プロフィール画像は前のまま表示される
```


```criteria
- id: auth.error.session-check-failed
  kind: behavior
  status: active
  statement: ログイン状態の問い合わせに失敗した利用者がホームを開くと、ランディングへ移らずに認証状態を確認できなかった旨と再試行が表示される
- id: auth.error.global-state-unknown
  kind: behavior
  status: active
  statement: 共通のヘッダーで認証または登録済みの利用者情報の問い合わせに失敗した場合、未ログインや新規登録の状態に切り替わらず、確認できなかった旨と再試行が表示される
```

## 8. 非機能要件

```criteria
- id: auth.layout.desktop-login
  kind: constraint
  status: active
  statement: PCでDiscord認証を始めると別ウィンドウで認証でき、認証後には元のウィンドウで操作を続けられる
- id: auth.layout.mobile-login
  kind: constraint
  status: active
  statement: スマホでDiscord認証を始めると同じタブで認証へ移り、認証後にアプリへ戻れる
```

## 9. 決定事項

```decisions
- id: auth.decision.discord-only
  status: accepted
  decision: ログインはDiscord認証に統一し、独立したログイン・登録画面は設けず、登録は戻り先ページ上のダイアログで行う
  reason: 旧要件では利用者が使い慣れたDiscordで認証し、見ていたページで作業を続けられることを目的としていた
- id: auth.decision.return-home
  status: accepted
  decision: ログイン前の戻り先が指定されていないときはホーム（/home）を開く。ログイン済みでランディングのリンクを押したときもホームを開く
  reason: 既定の行き先をホームに統一すると決めた（ユーザー確認 2026-12-20）
  rejected:
    - シナリオ一覧（/scenarios）: 旧要件の一部に残っていたが、今後の既定の行き先にはしない
- id: auth.decision.removed-routes
  status: accepted
  decision: /login と /signup は廃止したままにし、直接開くと404を表示する
  reason: 認証の入口が他の画面に揃っているため、専用ルートは不要と決めた（ユーザー確認 2026-12-20）
  rejected:
    - 旧URLから認証やホームに転送する: 旧URLの互換性は維持しない
- id: auth.decision.avatar-resync
  status: accepted
  decision: プロフィール画像はDiscordのアイコンに合わせ、ログインのたびに変更を反映する。画像の同期が失敗してもログインを止めない
  reason: プロフィールの画像はDiscord側で変更するという決定（profile.decision.avatar-discord-only）と整合させるため
```

## 10. 未決定事項

なし
