# プライバシーポリシー 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92（専用のボードは無い。骨組みは「サービスについて」のボードにそろえる）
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

- 利用規約と、権利者からの掲載の取り下げの求め（[requirements-scenarios-import.md](requirements-scenarios-import.md)）。問い合わせ先は同じものを使う
- 利用者が画面から退会する操作（Issue #328）

## 4. 利用者の流れ

1. トップのフッターか「サービスについて」から、プライバシーポリシーを開く
2. 集める情報・使いみち・見える範囲・消し方を読む
3. 情報の修正や削除を求めたいときは、ページの問い合わせ先にメールを送る

## 5. 機能要件

### 5.1 書いてあること

本文の正本は `src/app/(main)/privacy/_components/content.ts`。集める情報や使う外部のサービスが変わる変更では、同じ変更の中で本文と改定日を直す。

```criteria
- id: privacy.content.sections
  kind: behavior
  status: active
  statement: プライバシーポリシーを開くと、「集める情報」「使いみち」「ほかの人に見える情報」「利用している外部のサービス」「ブラウザーに保存する情報」「保存する期間」「確認・修正・削除」「ポリシーの変更」「お問い合わせ」の節がこの順に表示される
- id: privacy.content.email-unused
  kind: behavior
  status: active
  statement: 「集める情報」の節に、Discord のログインでメールアドレスを受け取ることと、それをアプリの機能では使っていないことが表示される
- id: privacy.content.withdrawal
  kind: behavior
  status: active
  statement: 「確認・修正・削除」の節に、アカウントの削除は問い合わせ先で受け付けることと、レビューとフィードバックは名前を「退会した利用者」に変えて残すことが表示される
- id: privacy.content.contact-mail
  kind: behavior
  status: active
  statement: 「お問い合わせ」の節に問い合わせ先のメールアドレスが表示され、押すとその宛先でメールを書き始められる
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
- id: privacy.decision.withdrawal-by-contact
  status: accepted
  decision: アカウントの削除は、当面は問い合わせで受けて運営が手で行う。画面からの退会は別に作る
  reason: 削除を求める方法を先に用意するため（2026-12-25 のユーザーの判断）
- id: privacy.decision.disclose-email
  status: accepted
  decision: メールアドレスは、受け取っているがアプリの機能では使っていないと書く
  reason: Discord のログインの仕組みが既定で求めるため、受け取らない形にできると確かめられていない（2026-12-25 のユーザーの判断）
- id: privacy.decision.path
  status: accepted
  decision: 置き場所は /privacy にする
  reason: Discord の開発者ポータルに登録する URL なので、短く変わらないものにするため
```

## 10. 未決定事項

なし。
