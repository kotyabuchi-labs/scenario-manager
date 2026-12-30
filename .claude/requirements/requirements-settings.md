# アプリ設定 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92（ボード「アプリ設定」「プロフィール設定とアプリ設定（スマホ）」）
- 関連する計画: なし

## 1. 目的

利用者が、アプリの使い方に関わる設定（配色・Discord DM通知・チャンネル構成）と、ログインしているアカウントの確認・ログアウトを、ほかの人に見せるプロフィールの編集とは別の画面で行えるようにする。

## 2. 利用者と権限

表は概要で、約束の正本は下の criteria。

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 未ログイン | 前にこのブラウザで選んだ配色のまま使う | アプリ設定を開く（ログインを案内する） |
| ログイン済み（本人） | 配色を選ぶ、DM通知の受信を切り替える、チャンネル構成の編集へ移る、アカウントを確かめる、ログアウトする | 他人の設定を変える（[requirements-auth.md](requirements-auth.md) の `auth.access.dm-own-only`） |

```criteria
- id: settings.access.guest-login-required
  kind: behavior
  status: active
  statement: 未ログインの利用者がアプリ設定（/settings）を開くと、設定の画面の代わりに「アプリ設定を開くにはログインが必要です」と、ログインの案内が表示される
```

## 3. 範囲

### 対象

- アプリ設定（`/settings`）: 配色、Discord DM通知の受信設定、チャンネル構成の入口、アカウントの情報、ログアウト、利用規約とプライバシーポリシーへのリンクの置き場所
- アプリ設定への入口（サイドメニュー・アバターのメニュー・自分の利用者のページ）

### 範囲外

- 表示名・ユーザーID・自己紹介の編集（プロフィール設定。[requirements-profile.md](requirements-profile.md)）
- チャンネル構成のテンプレートの一覧と編集（[requirements-profile-channel-templates.md](requirements-profile-channel-templates.md)）
- DM通知の確認の表示内容・回答の記録・Bot の送信対象（[requirements-auth.md](requirements-auth.md) の 5.4・6）
- 利用規約・プライバシーポリシーのリンクの約束（[requirements-terms.md](requirements-terms.md) の `terms.entry.settings`、[requirements-privacy.md](requirements-privacy.md) の `privacy.entry.settings`）
- アプリ内の通知の受け取り設定（作らない。`settings.decision.in-app-always`）
- デスクトップ通知（今は作らない）

## 4. 利用者の流れ

1. PC ではサイドメニューかアバターのメニュー、スマホでは自分のページの「アプリ設定」から開く。
2. 配色の見本を選ぶと、その場で画面全体の色が変わる。
3. Discord DM通知のスイッチを切り替えると、その場で保存される。
4. 「テンプレートを編集」でチャンネル構成の画面へ移る。
5. アカウントの欄でログイン方法・権限・登録日を確かめる。「ログアウト」でログアウトする。

## 5. 機能要件

### 5.1 入口と表示

```criteria
- id: settings.entry.menus
  kind: behavior
  status: active
  statement: ログイン済みの利用者には、PC のサイドメニューとアバターのメニューに「アプリ設定」が表示され、押すとアプリ設定へ移る
  conditions:
    - id: side-menu
      expectation: サイドメニューの「アプリ設定」から移れる
    - id: avatar-menu
      expectation: アバターのメニューの「アプリ設定」から移れる
- id: settings.entry.my-page
  kind: behavior
  status: active
  statement: 自分の利用者のページを、サイドメニューの出ない幅で開くと「アプリ設定」が表示され、押すとアプリ設定へ移る。サイドメニューの出る幅では表示されない
- id: settings.view.load-error
  kind: behavior
  status: active
  statement: ログイン済みの利用者がアプリ設定を開いたときに、ログインの確認か自分の設定の取得に失敗すると、トップへ移らず、ログインの案内も出ずに、取得に失敗したことと再試行のボタンが表示される
- id: settings.view.account
  kind: behavior
  status: active
  statement: アカウントの欄に、ログイン方法（Discord と、Discord の表示名が分かればその名前）・権限・登録日が表示される
```

### 5.2 配色

```criteria
- id: settings.tone.choose
  kind: behavior
  status: active
  statement: 配色の見本を選ぶと、その場で画面全体がその配色に変わり、選んだ見本にだけチェックが付く
- id: settings.tone.persists
  kind: behavior
  status: active
  statement: 選んだ配色はブラウザに残り、開き直したときも、ログアウトしたあとも、その配色で表示される
```

### 5.3 Discord DM通知

```criteria
- id: settings.dm.current-setting
  kind: behavior
  status: active
  statement: 登録済みの利用者がアプリ設定を開くと、「Discord DM通知」のスイッチは保存済みの受信設定を示す
- id: settings.dm.toggle-save
  kind: behavior
  status: active
  statement: Discord DM通知のスイッチを切り替えると、ほかのボタンを押さなくてもその設定が保存される
- id: settings.dm.saved-notice
  kind: behavior
  status: active
  statement: Discord DM通知のスイッチのそばには、ふだんは何も表示されず、切り替えた設定が保存された直後だけ「保存しました」と表示される
- id: settings.dm.persists
  kind: behavior
  status: active
  statement: Discord DM通知の設定の切り替えが保存されたあとアプリ設定を開き直すと、スイッチは最後に保存した状態を示す
- id: settings.dm.pending
  kind: behavior
  status: active
  statement: Discord DM通知のスイッチの保存中にスイッチを再び操作しても、新たな設定変更は送信されない
```

### 5.4 ログアウト

```criteria
- id: settings.account.logout
  kind: behavior
  status: active
  statement: アカウントの欄の「ログアウト」を押すと、ログアウトしてトップ（/）へ移り、ヘッダーにログインの入口が表示される
- id: settings.account.logout-failed
  kind: behavior
  status: active
  statement: ログアウトに失敗すると、アプリ設定に留まり、「ログアウトできませんでした。時間をおいてもう一度お試しください」と表示され、もう一度「ログアウト」を押せる
```

## 6. 業務ルールと不変条件

なし（DM通知の設定の不変条件は [requirements-auth.md](requirements-auth.md) の 6）

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

```criteria
- id: settings.dm.save-failure
  kind: behavior
  status: active
  statement: Discord DM通知の設定の保存に失敗すると、スイッチが最後に保存した設定に戻り、保存の失敗が表示され、再試行できる
```

## 8. 非機能要件

```criteria
- id: settings.a11y.dm-switch
  kind: constraint
  status: active
  statement: Discord DM通知のスイッチは「Discord DM通知」のアクセシブル名を持ち、オン・オフの状態が支援技術に伝わる
- id: settings.a11y.tone
  kind: constraint
  status: active
  statement: 配色の見本は「配色」の名前の選択肢のまとまりで、それぞれが色の名前を持ち、キーボードだけで選べる
- id: settings.layout.pc
  kind: constraint
  status: active
  statement: PC では左に目次、右に設定の欄を並べる
- id: settings.layout.mobile
  kind: constraint
  status: active
  statement: スマホでは目次を出さず、題名の下に設定の欄を1列に並べる
```

## 9. 決定事項

```decisions
- id: settings.decision.split-from-profile
  status: accepted
  decision: 自分の利用者のページ（見る）・プロフィール設定（/profile。ほかの人に見せる項目を直す）・アプリ設定（/settings。使い方の設定とアカウント）の3つに分ける。通知・チャンネル構成・アカウント・ログアウトはアプリ設定へ移し、前の URL からは転送しない
  reason: チャンネル構成などプロフィールと関係のない設定が増えた（ユーザー指示 2026-12-30）。転送しないのは、後方互換を残さない開発の原則による
- id: settings.decision.in-app-always
  status: accepted
  decision: アプリ内の通知は常に届け、受け取りの設定を置かない。受け取りを選べるのは、アプリの外へ届く通知だけにする
  reason: アプリ内の通知まで切れると、何も気づけなくなる（ユーザー指示 2026-12-31）
- id: settings.decision.tone-in-settings
  status: accepted
  decision: 配色の選択はヘッダーからアプリ設定へ移す。未ログインの人には選ぶ場所を出さず、前にこのブラウザで選んだ配色をそのまま使う
  reason: 毎回使うものではなく、設定の画面ができた（ユーザー指示 2026-12-31）
- id: settings.decision.tone-samples
  status: accepted
  decision: 配色は、その配色で塗った見本を並べて選ぶ。選んだものはチェックマークだけで示す
  reason: 名前の一覧より、見本のほうがどう変わるかが分かる。選択の見た目はチェックマークだけにそろえる（ユーザー指示 2026-12-30）
  rejected:
    - 名前だけを並べた選択肢（以前のヘッダーの形）: 選ぶまで色が分からない
- id: settings.decision.tone-per-browser
  status: accepted
  decision: 配色はアカウントではなくブラウザごとに保存する
  reason: ログイン前から同じ配色で描けるようにし、端末ごとに変えられるようにする
- id: settings.decision.immediate-save
  status: accepted
  decision: アプリ設定の変更はどれも操作した時点で保存し、「更新する」のボタンを置かない
  reason: DM通知は本人の受信の意思をその場で反映する（Issue 38）。欄ごとに保存の仕方が違うと迷う
- id: settings.decision.logout-failure
  status: accepted
  decision: ログアウトに失敗したら、アプリ設定に留まって失敗を表示する
  reason: 失敗しても何も出ないと、ログアウトできたかが分からない（ユーザー確認 2026-12-19）
  rejected:
    - 約束にしない: ログアウトできたかを利用者が確かめられない
```

## 10. 未決定事項

なし
