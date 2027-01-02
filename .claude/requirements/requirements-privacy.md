# プライバシーポリシー 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92（ボード「プライバシーポリシー」。入口は「サービスについて」と「ランディング」）
- 関連する計画: なし

## 1. 目的

利用者が、シナプレ管理くんがどんな情報を集めて何に使うか、消したいときにどうすればよいかを、いつでも確かめられるようにする。Discord のログインと Bot を使うアプリに求められるプライバシーポリシー（Discord の開発者向けサービス利用規約の第5項）を兼ねる。

## 2. 利用者と権限

ログインの有無によらず、だれでも読める。

```criteria
- id: privacy.access.guest-can-view
  kind: behavior
  status: active
  statement: 未ログインの利用者がプライバシーポリシー（/privacy）を開くと、ログインの案内のダイアログを出さずに、見出し「プライバシーポリシー」と本文が表示される
```

## 3. 範囲

### 対象

- プライバシーポリシーのページ（`/privacy`）と、そこへの導線

### 範囲外

- 利用規約と、権利者からの掲載の削除の求め（[requirements-terms.md](requirements-terms.md)）。問い合わせ先は同じものを使う
- 利用者が画面から退会する操作（[requirements-settings-withdrawal.md](requirements-settings-withdrawal.md)）

## 4. 利用者の流れ

1. 「サービスについて」・アプリ設定・トップのフッターのどれかから、プライバシーポリシーを開く（置き場所の理由は [requirements-terms.md](requirements-terms.md) の `terms.decision.entry-from-about`）
2. 集める情報・使いみち・見える範囲・消し方を読む
3. 情報の修正や削除を求めたいときは、ページの問い合わせ先にメールを送る

## 5. 機能要件

### 5.1 書いてあること

本文の正本は `src/app/(main)/privacy/_components/content.ts`。集める情報や使う外部のサービスが変わる変更では、同じ変更の中で本文と日付を直す。

```criteria
- id: privacy.content.sections
  kind: behavior
  status: active
  statement: プライバシーポリシーを開くと、「取得する情報」「利用目的」「他の利用者に表示される情報」「第三者への提供」「外部サービスの利用と外国における取扱い」「Cookie等の利用」「保存期間」「安全管理措置」「開示、訂正、削除等のご請求」「本ポリシーの変更」「お問い合わせ窓口」の節がこの順に表示される
- id: privacy.content.email-unused
  kind: behavior
  status: retired
  statement: 「取得する情報」の節に、Discord のログインでメールアドレスを受け取ることと、それをアプリの機能では使っていないことが表示される
- id: privacy.content.email-use
  kind: behavior
  status: active
  statement: 「取得する情報」の節に、DiscordとGoogleのどちらのログインでもメールアドレスを受け取ることと、ログイン方法をまとめるためと、請求を受けたときの本人確認のため（Googleは、本人に連携中のアカウントを見せるためにも）だけに使うことが表示される
- id: privacy.content.google-profile-unused
  kind: behavior
  status: active
  statement: 「取得する情報」の節に、Googleの氏名とプロフィール画像は受け取るが使っていないことが表示される
- id: privacy.content.google-service
  kind: behavior
  status: active
  statement: 「外部サービスの利用と外国における取扱い」の節に、ログインに使うGoogleの会社名と国が表示される
- id: privacy.content.withdrawal-self
  kind: behavior
  status: active
  statement: 「開示、訂正、削除等のご請求」の節に、アカウントの削除はアプリ設定から自分ででき、取り消せないこと、操作できない人は問い合わせ窓口に連絡できること、削除するもの、名前を「退会した利用者」に変えて残すものが表示される
- id: privacy.content.withdrawal
  kind: behavior
  status: retired
  statement: 「開示、訂正、削除等のご請求」の節に、アカウントの削除は問い合わせ窓口で受け付けることと、レビューとフィードバックは名前を「退会した利用者」に変えて残すことが表示される
- id: privacy.content.contact-mail
  kind: behavior
  status: active
  statement: 「お問い合わせ窓口」の節に問い合わせ先のメールアドレスが表示され、押すとその宛先でメールを書き始められる
```

### 5.2 導線

```criteria
- id: privacy.entry.landing-footer
  kind: behavior
  status: active
  statement: トップのフッターに「プライバシーポリシー」のリンクが表示され、リンク先はプライバシーポリシーのページである
- id: privacy.entry.about
  kind: behavior
  status: active
  statement: 「サービスについて」のページに「プライバシーポリシーを見る」のリンクが表示され、リンク先はプライバシーポリシーのページである
- id: privacy.entry.settings
  kind: behavior
  status: active
  statement: アプリ設定のアカウントの欄の下に「プライバシーポリシー」のリンクが表示され、リンク先はプライバシーポリシーのページである
- id: privacy.entry.login-prompt
  kind: behavior
  status: active
  statement: 「ログイン / 新規登録」の案内を開くと、ログイン方法を選ぶ前に「プライバシーポリシー」のリンクが見え、押すと新しいタブでプライバシーポリシーのページが開く
- id: privacy.entry.signup
  kind: behavior
  status: active
  statement: 初回の登録の1手順目に「プライバシーポリシー」のリンクが見え、押すと新しいタブでプライバシーポリシーのページが開き、元のタブの入力した内容は残る
- id: privacy.entry.unregistered-read
  kind: behavior
  status: active
  statement: 初回の登録を終えていない人がプライバシーポリシーのページを開くと、プロフィール設定のダイアログは開かず、本文を読める
```

## 6. 業務ルールと不変条件

なし。

## 7. 入力の検証とエラー時の振る舞い

なし。固定の文章だけを表示し、データを読まない。

## 8. 非機能要件

なし。

## 9. 決定事項

```decisions
- id: privacy.decision.contact-by-mail
  status: accepted
  decision: 問い合わせ先はメールアドレスにし、プライバシーポリシーのページに載せる
  reason: 削除の求めには本人の情報が書かれるため、だれでも読める場所では受けられない（2026-12-25 のユーザーの判断）
  rejected:
    - GitHub の Issue で受ける: 公開なので、求めた人の情報がだれにでも見える
    - みんなのフィードバックで受ける: ほかの利用者に見え、ログインできない人が使えない
- id: privacy.decision.withdrawal-by-self
  status: accepted
  decision: アカウントの削除は、利用者がアプリ設定から自分で行う。ログインできないなど、操作できない人だけを問い合わせで受ける
  reason: 画面から退会できるようになったため（settings.withdrawal.entry）。ログインに使うアカウントを失った人は画面から退会できないので、問い合わせは残す
- id: privacy.decision.withdrawal-by-contact
  status: superseded
  supersededBy: privacy.decision.withdrawal-by-self
  decision: アカウントの削除は、当面は問い合わせで受けて運営が手で行う。画面からの退会は別に作る
  reason: 削除を求める方法を先に用意するため（2026-12-25 のユーザーの判断）
- id: privacy.decision.disclose-email
  status: superseded
  supersededBy: privacy.decision.disclose-email-use
  decision: メールアドレスは、受け取っているがアプリの機能では使っていないと書く
  reason: Discord のログインの仕組みが既定で求めるため、受け取らない形にできると確かめられていない（2026-12-25 のユーザーの判断）
- id: privacy.decision.disclose-email-use
  status: accepted
  decision: メールアドレスは、ログイン方法をまとめるため、本人に連携中のGoogleアカウントを見せるため、請求を受けたときの本人確認のためだけに使うと書く。Googleの氏名と画像は、受け取っているが使っていないと書く
  reason: Googleでもログインできるようになり、認証の仕組みが、確かめ済みの同じメールアドレスのアカウントを同じ利用者にまとめるようになった（auth.providers.verified-email-same-user）ので、使っていないとは書けなくなったため
- id: privacy.decision.formal-wording
  status: accepted
  decision: プライバシーポリシーの本文だけは、ほかの画面の短い言い切りにそろえず、「本サービス」「運営者」を使う改まった言葉使いで書く
  reason: 利用者への約束を示す文書であり、ほかのサービスのプライバシーポリシーと同じ書き方のほうが正確に伝わるため（2026-12-25 のユーザーの指摘）
- id: privacy.decision.screen-scope
  status: accepted
  decision: ほかの利用者に見える範囲は、画面と Discord で表示される範囲として書く
  reason: 実装で確かめられる事実だけを約束するため
- id: privacy.decision.published-items
  status: accepted
  decision: 本文に載せる項目は、個人情報保護法第32条第1項の公表事項（氏名と住所、利用目的、請求の手続、安全管理措置、苦情の申出先）を満たす形にする
  reason: 個人情報保護委員会のガイドライン通則編（2026年6月改正）3-8-1 と照らした（2026-12-25）。2026年7月公布の改正法が施行されるまでに、16歳未満の利用者の扱いを見直す
- id: privacy.decision.deletion-log-retention
  status: accepted
  decision: 「保存期間」に、運営者が削除したフィードバックの内容と削除の理由を、削除から1年間保存すると書く
  reason: 運営が削除した投稿の文面を記録として残すため（requirements-feedback.md の feedback.decision.deletion-log。2026-12-31 のユーザーの承認）。書かないと、消えたはずの内容を持ち続けることが利用者に分からない
- id: privacy.decision.push-provider
  status: accepted
  decision: プッシュ通知の配信で使うブラウザの提供元を「外部サービスの利用」に、送信先の URL と鍵を「取得する情報」に、残す期間を「保存期間」に書く
  reason: 送信先はブラウザごとに決まり、運営者は選べないが、送信の事実と相手は利用者に分かるようにするため。内容は暗号化するので、提供元は読めない（requirements-settings-push.md）
- id: privacy.decision.no-cookie-banner
  status: accepted
  decision: Cookie の同意の画面は置かず、使う目的と外部への送信をプライバシーポリシーで示す
  reason: Cookie とブラウザーの保存領域は、ログインと表示の設定と、ログインが切れたときの入力を本人に戻すこと（requirements-common-login-expired.md）と、プッシュ通知をオンにしたブラウザの判別（requirements-settings-push.md）だけに使い、広告やアクセス解析の送信が無いため。日本の外部送信規律は、対象になる送信でも通知・公表・同意・オプトアウトのどれかを求めるもので、同意だけを求めてはいない（総務省の外部送信規律の FAQ、2026-12-25 に確認）。アクセス解析や広告を足すときは、公表する項目と同意の要否を見直す
- id: privacy.decision.operator-on-request
  status: accepted
  decision: 運営者の氏名と住所はページに載せず、請求に応じて遅滞なく回答すると書く
  reason: 個人情報保護法第32条第1項は、求めに応じて遅滞なく回答する形も認めているため（2026-12-25 のユーザーの判断）
- id: privacy.decision.notice-before-input
  status: accepted
  decision: ログインの案内と初回の登録の1手順目に、プライバシーポリシーへのリンクを置く。リンクは新しいタブで開く
  reason: 個人情報保護委員会のガイドライン通則編 3-3-4 が、入力を送る前に利用目的が目に留まる配置を望ましいとしているため。同じタブで開くと入力中の内容が消える
- id: privacy.decision.path
  status: accepted
  decision: 置き場所は /privacy にする
  reason: Discord の開発者ポータルに登録する URL なので、短く変わらないものにするため
```

## 10. 未決定事項

なし。
