# ユーザーページ 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92
- 関連する計画: profile-mock-redesign（9934d3bf）

## 1. 目的

セッションや募集で一緒に遊ぶ相手が、どんな人で、どんな卓を遊んできたかを確かめられるようにする。利用者のページ（`/users/@{ユーザーID}`）は、プロフィール（表示名・ユーザーID・自己紹介）と、主催中の募集・遊んだセッション・書いたレビューをまとめて見せる。自分のページは、ほかの人からの見え方の確認と、プロフィール設定への入口を兼ねる。

## 2. 利用者と権限

表は概要で、約束の正本は下の criteria。プロフィールの編集の権限は [requirements-profile.md](requirements-profile.md) の 2 に従う。

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 未ログイン | 利用者のページを見る（遊んだセッションは全体公開のものだけ） | 全体公開でないセッションを見る、利用者の Discord のアカウント ID・認証の ID・DM の受け取り設定を読む |
| ログイン済み | 利用者のページを見る（遊んだセッションは自分が読めるものだけ） | 他人のプロフィールを編集する、他人の Discord のアカウント ID・認証の ID・DM の受け取り設定を読む |
| 本人 | 上に加えて、自分のページからプロフィール設定へ移る（スマホではアプリ設定へも。[requirements-settings.md](requirements-settings.md)） | — |

```criteria
- id: users.access.guest-can-view
  kind: behavior
  status: active
  statement: 未ログインの利用者が存在する利用者のページを開くと、ログインの案内を出さずに、その利用者の表示名・ユーザーID・自己紹介が表示される
- id: users.access.edit-link-own-only
  kind: behavior
  status: active
  statement: 利用者のページの「プロフィールを編集」リンクは、本人が自分のページを開いたときだけ表示される
- id: users.access.edit-link-opens-settings
  kind: behavior
  status: active
  statement: 自分の利用者のページで「プロフィールを編集」を押すと、プロフィール設定（/profile）へ移る
- id: users.access.private-account-fields
  kind: authorization
  status: active
  statement: 本人以外の利用者は、未ログインを含め DB を直接呼んでも、ほかの利用者の Discord のアカウント ID・認証の ID・Discord の DM を受け取るかの設定とその回答の日時を読めない
- id: users.access.history-readable-only
  kind: behavior
  status: active
  statement: 利用者のページの遊んだセッションの一覧には、見ている人が読めるセッションだけが入る。未ログインの利用者が開くと、全体公開でないセッションは一覧に入らない
- id: users.access.stats-readable-only
  kind: behavior
  status: active
  statement: 利用者のページの GM・PL の回数とよく遊ぶシステムは、見ている人が読めるセッションだけから数える。未ログインの利用者が開くと、全体公開でないセッションは数に入らない
```

## 3. 範囲

### 対象

- 利用者のページ（`/users/@{ユーザーID}`）の表示: プロフィールの面、主催中の募集、遊んだセッション、書いたレビュー、目次
- 存在しない利用者・取得に失敗したときの表示

### 範囲外

- プロフィールの編集と、表示名・ユーザーID・自己紹介の入力の規則（[requirements-profile.md](requirements-profile.md)）
- プロフィール画像の取得（Discord のアイコンをログインのたびに写す）は認証の担当（[requirements-auth.md](requirements-auth.md)）
- 利用者の一覧（`/users`）。ページは削除した（計画 profile-mock-redesign（9934d3bf） の決定事項）
- 募集のカード・遊んだセッションの行・レビューのカードの見た目そのもの。全画面で同じ形にする（メモリ `same-meaning-same-display`）。それぞれの部品の約束は、使う画面の要件定義書と部品の Story に置く

## 4. 利用者の流れ

1. 利用者が、セッションの参加者・募集の主催者・ヘッダーのアバター（自分）などから利用者のページを開く。
2. 左の面で、表示名・ユーザーID・自己紹介・GM と PL の回数・レビューの件数・よく遊ぶシステム・利用開始の時期を見る。
3. 右の面で、主催中の募集・遊んだセッション・書いたレビューを見る。目次から節へ移れる。
   - 遊んだセッションは「すべて」「GM」「PL」で切り替えられる。
   - 募集のカードから募集の詳細へ、遊んだセッションの行からセッションの詳細へ移れる。
4. 自分のページなら「プロフィールを編集」からプロフィール設定へ移る。

## 5. 機能要件

### 5.1 プロフィールの面

```criteria
- id: users.profile.identity
  kind: behavior
  status: active
  statement: 利用者のページを開くと、左の面に、プロフィール画像・表示名（ページの h1）・「@」を前に付けたユーザーID・自己紹介が表示される
- id: users.profile.bio-empty
  kind: behavior
  status: active
  statement: 自己紹介が空か空白だけの利用者のページを開くと、自己紹介の位置に「自己紹介はまだありません」と表示される
- id: users.profile.avatar-fallback
  kind: behavior
  status: active
  statement: プロフィール画像が無い利用者のページを開くと、画像の代わりに表示名の最初の1文字が表示される
- id: users.profile.avatar-load-error
  kind: behavior
  status: active
  statement: プロフィール画像の読み込みに失敗すると、画像の代わりに表示名の最初の1文字が表示され、代替テキストの「{表示名}のプロフィール画像」は保たれる
- id: users.profile.stats
  kind: behavior
  status: active
  statement: 左の面に GM と PL の回数が表示される。GM は完了したセッションのうち本人が GM だったもの、PL は完了したセッションのうち本人が PL だったものの数で、中止したセッションと観戦は数えない。遊んだセッションの一覧の100件の上限に関係なく、見ている人が読める完了したセッションをすべて数える
- id: users.profile.review-count
  kind: behavior
  status: active
  statement: 左の面に、本人が書いたレビューの件数が表示される
- id: users.profile.frequent-systems
  kind: behavior
  status: active
  statement: 左の面の「よく遊ぶシステム」に、見ている人が読める完了したセッションすべての、シナリオのシステムを、回数の多い順（同じ回数ならシステム名の順）に最大3つ表示する
- id: users.profile.frequent-systems-empty
  kind: behavior
  status: active
  statement: 完了したセッションが無い利用者のページを開くと、「よく遊ぶシステム」は見出しごと表示されない
- id: users.profile.member-since
  kind: behavior
  status: active
  statement: 左の面に、登録した年月を日本時間で「2026年11月から利用」の形で表示する
- id: users.url.by-user-name
  kind: behavior
  status: active
  statement: 「/users/@」にユーザーIDを続けた URL（たとえば /users/@taro）を開くと、そのユーザーIDの利用者のページが表示される
- id: users.url.by-internal-id
  kind: behavior
  status: retired
  statement: 利用者の内部の ID を使った URL（/users/{内部の ID}）を開いても、その利用者のページが表示される
- id: users.url.site-links
  kind: behavior
  status: active
  statement: サイトの中の利用者のページへのリンクは、リンク先が「/users/@{ユーザーID}」の形になっている
  conditions:
    - id: side-menu
      expectation: PC のサイドメニューの「マイページ」のリンク先が、本人の「/users/@{ユーザーID}」になっている
    - id: header-avatar
      expectation: スマホのヘッダーのアバター（マイページ）のリンク先が、本人の「/users/@{ユーザーID}」になっている
    - id: public-profile
      expectation: プロフィール設定の「公開プロフィールを開く」のリンク先が、入力中の値ではなく保存済みのユーザーIDの「/users/@{ユーザーID}」になっている
    - id: recruitment-host
      expectation: 募集の詳細の GM の名前のリンク先が、GM の「/users/@{ユーザーID}」になっている
    - id: session-gm
      expectation: 過去のセッションの詳細の GM の名前のリンク先が、GM の「/users/@{ユーザーID}」になっている
    - id: applicant
      expectation: 参加申請の管理の申請者の名前のリンク先が、申請者の「/users/@{ユーザーID}」になっている
    - id: review-author
      expectation: シナリオの詳細のレビューの投稿者の名前のリンク先が、投稿者の「/users/@{ユーザーID}」になっている
    - id: video-poster
      expectation: シナリオの詳細のプレイ動画の投稿者の名前のリンク先が、投稿者の「/users/@{ユーザーID}」になっている
    - id: follow-people
      expectation: フォロー中とフォロワーの一覧の名前のリンク先が、その人の「/users/@{ユーザーID}」になっている
- id: users.url.renamed-not-found
  kind: behavior
  status: active
  statement: 利用者がユーザーIDを変えたあとに、古いユーザーIDの URL（/users/@{古いユーザーID}）を開くと、見つからない画面が表示される。新しいユーザーIDの URL へは移らない
- id: users.profile.last-login
  kind: behavior
  status: active
  statement: 左の面の利用開始の後ろに、最後にログインした日を日本時間で「・最終ログイン 12月3日」（今年の日付のとき）の形で表示する
- id: users.profile.last-login-year
  kind: behavior
  status: active
  statement: 最後にログインした日が、日本時間で今年でないときは、年も付けて「・最終ログイン 2025年12月3日」の形で表示する
- id: users.profile.last-login-none
  kind: behavior
  status: active
  statement: 最後のログインの記録が無い利用者のページを開くと、左の面には利用開始だけが表示され、最終ログインは表示されない
- id: users.profile.last-login-recorded
  kind: behavior
  status: active
  statement: 利用者がログインしたあとに、その利用者のページを開くと、最終ログインにログインした日が表示される
- id: users.profile.favorite-scenarios
  kind: behavior
  status: planned
  statement: 好きなシナリオを登録した利用者のページを開くと、左の面に好きなシナリオが表示される
- id: users.page.title
  kind: behavior
  status: active
  statement: 存在する利用者のページを開くと、ブラウザのタブの題名が「{表示名}のプロフィール」になる
```

### 5.2 主催中の募集

```criteria
- id: users.recruitments.viewable-list
  kind: behavior
  status: active
  statement: 「主催中の募集」の節に、本人が GM で、募集中か準備中の、全体公開か見る人が見られるフォロワーのみのセッションが、確定した開催日の早い順（開催日が決まっていないものは最後）に、募集一覧と同じカードで件数と一緒に表示される
- id: users.recruitments.list
  kind: behavior
  status: retired
  statement: 「主催中の募集」の節に、本人が GM で、募集中か準備中の全体公開のセッションが、確定した開催日の早い順（開催日が決まっていないものは最後）に、募集一覧と同じカードで件数と一緒に表示される
- id: users.recruitments.empty
  kind: behavior
  status: active
  statement: 主催中の募集が無い利用者のページを開くと、「主催中の募集」の節に「主催中の募集はありません」と件数の 0 が表示される
- id: users.recruitments.link
  kind: behavior
  status: active
  statement: 主催中の募集のカードを押すと、その募集の詳細へ移る
```

### 5.3 遊んだセッション

```criteria
- id: users.history.scope
  kind: behavior
  status: active
  statement: 遊んだセッションには、本人が GM だったか、参加が確定した参加者だった、完了または中止のセッションだけが表示される。参加を辞退した・確定していないセッションは表示されない
- id: users.history.order
  kind: behavior
  status: active
  statement: 遊んだセッションは開催日時の新しい順に並び、日本時間の年月の見出しで区切られる。開催日時が決まっていないセッションは最後に並ぶ
- id: users.history.limit
  kind: behavior
  status: active
  statement: 遊んだセッションが100件を超える利用者のページを開くと、開催日時の新しい100件だけが表示される
- id: users.history.limit-notice
  kind: behavior
  status: retired
  statement: 遊んだセッションが100件を超える利用者のページを開くと、遊んだセッションの一覧の下に「新しい100件を表示しています」と表示される。100件以下の利用者には表示しない
- id: users.history.limit-badge
  kind: behavior
  status: active
  statement: 遊んだセッションが100件を超える利用者のページを開くと、「遊んだセッション」の見出しの横に「直近100件」と表示される。100件以下の利用者には表示しない
- id: users.history.row
  kind: behavior
  status: active
  statement: 遊んだセッションの各行に、開催日・システム名・題名・確定した参加者の顔・遊んだ時間・本人の役割（GM・PL・観戦）・状態（完了・中止）が表示される。中止したセッションの時間は表示しない
- id: users.history.title-fallback
  kind: behavior
  status: active
  statement: 遊んだセッションの行の題名は、セッション名があればセッション名、無ければシナリオ名、どちらも無ければ「無題のセッション」と表示する
- id: users.history.link
  kind: behavior
  status: active
  statement: 遊んだセッションの行を押すと、そのセッションの詳細へ移る
- id: users.history.role-filter
  kind: behavior
  status: active
  statement: 遊んだセッションの「GM」を選ぶと本人が GM だった行だけが、「PL」を選ぶと PL だった行だけが、「すべて」を選ぶとすべての行が表示される。最初は「すべて」が選ばれている
- id: users.history.role-filter-keeps-selection
  kind: behavior
  status: active
  statement: 選ばれている役割をもう一度押しても、選んだ状態は外れず、表示も変わらない
- id: users.history.empty
  kind: behavior
  status: active
  statement: 選んでいる役割で遊んだセッションが無いと、「この役割で遊んだセッションはまだありません。」と表示される
```

### 5.4 書いたレビュー

```criteria
- id: users.reviews.list
  kind: behavior
  status: active
  statement: 「書いたレビュー」の節に、本人が書いたレビューが書いた日時の新しい順に、件数と一緒に表示される。各レビューにはシナリオ名・星の評価・書いた日付・本文が表示される
- id: users.reviews.date-year
  kind: behavior
  status: active
  statement: レビューを書いた日が、日本時間で今年でないときは、年も付けて「2025年11月9日」の形で表示する
- id: users.reviews.role
  kind: behavior
  status: active
  statement: レビューを書いたセッションの GM が本人なら「GM」、それ以外なら「PL」の役割がレビューに表示される。セッションに結び付かないレビューには役割を表示しない
- id: users.reviews.scenario-link
  kind: behavior
  status: active
  statement: レビューのシナリオ名を押すと、そのシナリオの詳細へ移る
- id: users.reviews.spoiler-hidden
  kind: behavior
  status: active
  statement: ネタバレを含むレビューは、最初は本文を隠して「表示する」ボタンを表示し、押すと本文が表示される
- id: users.reviews.empty
  kind: behavior
  status: active
  statement: レビューを書いていない利用者のページを開くと、「書いたレビュー」の節に「まだレビューを書いていません。」と件数の 0 が表示される
```

### 5.5 目次

```criteria
- id: users.toc.jump
  kind: behavior
  status: active
  statement: 目次の「主催中の募集」「遊んだセッション」「書いたレビュー」を押すと、それぞれの節へ移る
```

## 6. 業務ルールと不変条件

このページは表示だけで、データを変えない（表示する集合の規則は 5 に書いた）。表示する最終ログインは、ログインのときに保存する。

```criteria
- id: users.login.last-login-saved
  kind: invariant
  status: active
  statement: 登録済みの利用者がログインすると、保存されているその利用者の最終ログインの日時が、ログインした時刻に変わる
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

入力は無い。表示の失敗だけを扱う。

| 状況 | 扱い |
|------|------|
| 存在しない利用者 | 見つからない画面 |
| 取得の失敗 | エラーの表示と再試行 |

```criteria
- id: users.page.not-found
  kind: behavior
  status: active
  statement: 存在しない利用者のページを開くと、見つからないことを伝える画面が表示され、タブの題名は「ユーザーが見つかりません」になる
- id: users.page.load-error
  kind: behavior
  status: retired
  statement: 利用者のページの表示に要るデータ（プロフィール・遊んだセッション・主催中の募集・レビューのいずれか）の取得に失敗すると、「公開プロフィールの取得に失敗しました」と再試行のボタンが表示される
- id: users.page.load-failed
  kind: behavior
  status: active
  statement: 利用者のページの表示に要るデータ（プロフィール・遊んだセッション・主催中の募集・レビューのいずれか）の取得に失敗すると、「公開プロフィールを取得できませんでした」と再試行のボタンが表示される
- id: users.page.viewer-check-error
  kind: behavior
  status: retired
  statement: 存在する利用者のページを開いたとき、見ている人の認証または利用者情報の取得に失敗すると、「公開プロフィールの取得に失敗しました」と再試行のボタンが表示される
- id: users.page.viewer-check-failed
  kind: behavior
  status: active
  statement: 存在する利用者のページを開いたとき、見ている人の認証または利用者情報の取得に失敗すると、「公開プロフィールを取得できませんでした」と再試行のボタンが表示される
```


```criteria
- id: users.error.metadata-load
  kind: behavior
  status: active
  statement: 公開プロフィールの取得に一時的に失敗したとき、ブラウザーのページタイトルは利用者が存在しないと判明した場合のタイトルにならない
```

## 8. 非機能要件

```criteria
- id: users.a11y.role-filter
  kind: constraint
  status: active
  statement: 遊んだセッションの役割の切り替えは「役割で絞り込む」という名前の単一選択のグループで、矢印キーで選べ、選んでいる項目が支援技術に伝わる
- id: users.a11y.avatar-alt
  kind: constraint
  status: active
  statement: プロフィール画像の代替テキストは「{表示名}のプロフィール画像」になる
- id: users.a11y.rating
  kind: constraint
  status: active
  statement: 書いたレビューの星の評価は、「評価 4 / 5」のように点数を含む名前で支援技術に伝わる
- id: users.a11y.spoiler-focus
  kind: constraint
  status: active
  statement: ネタバレを含むレビューの「表示する」を押すと、現れた本文にフォーカスが移る
- id: users.layout.pc
  kind: constraint
  status: active
  statement: PC ではプロフィールの面を左、節を右に並べ、節の右に目次を出す
- id: users.layout.mobile
  kind: constraint
  status: active
  statement: スマホでは1列にし、プロフィールの面のあとに節を並べ、目次はボタンで下から開く
```

## 9. 決定事項

```decisions
- id: users.decision.history-viewer-scope
  status: accepted
  decision: 遊んだセッションと GM・PL の回数は、見ている人が読めるセッションから作る。本人のページでも他人のページでも、見る人によって数が変わりうる
  reason: 全体公開でないセッションを他人に見せないため。回数だけを別の集合から数えると、一覧と数が合わない（ユーザー確認 2026-12-03）
  rejected:
    - 全員に同じ数を見せる（集計を DB で持つ）: 非公開のセッションの存在が回数から漏れる。DB の変更が要る
- id: users.decision.history-confirmed-only
  status: accepted
  decision: 遊んだセッションには、参加が確定した参加だけを入れる。辞退・未確定の参加は、記録にも参加者の顔にも入れない。GM はセッションの GM として入れる
  reason: 辞退した人を「遊んだ」に数えない。セッション詳細の参加者と同じ集合にする
- id: users.decision.history-phases
  status: accepted
  decision: 遊んだセッションの対象は完了と中止のセッション。GM・PL の回数とよく遊ぶシステムは完了したものだけから数える
  reason: セッション履歴と同じ集合にする。中止は遊んでいないので回数に入れない
- id: users.decision.history-limit
  status: accepted
  decision: 遊んだセッションの一覧は最新100件までにし、ページ送りは付けない。GM・PL の回数とよく遊ぶシステムは、この上限に関係なく、見ている人が読める完了したセッションをすべて数える
  reason: 一度に読む量を抑える。100件を超える利用者は当面いない。回数は経歴として見られるので、上限で頭打ちにしない（ユーザー確認 2026-12-19）
  rejected:
    - ページ送り・続きを読む: 今の利用者の規模では要らない
    - 回数も直近100件の中で数える: 100件を超える利用者の回数が実際より小さくなる
- id: users.decision.history-limit-notice
  status: superseded
  supersededBy: users.decision.history-limit-badge
  decision: 遊んだセッションが100件を超えるときだけ、新しい100件を表示していることを一覧の下で知らせる
  reason: 回数は全件から数えるので、100件を超える利用者は回数と一覧の行数が合わなくなる。その理由を画面で分かるようにする（ユーザー確認 2026-12-19）
  rejected:
    - 知らせない: 回数と行数の食い違いの理由が分からない
- id: users.decision.no-list-limits
  status: accepted
  decision: 主催中の募集と書いたレビューには、件数の上限を付けない
  reason: 募集は同時に多くならない。レビューは1つのシナリオに1件で、当面は少ない（ユーザー確認 2026-12-19）
  rejected:
    - レビューだけ100件まで: 今の規模では要らない
    - 両方に上限を付ける: 今の規模では要らない
- id: users.decision.frequent-systems-max
  status: accepted
  decision: よく遊ぶシステムは最大3つ
  reason: 左の面が長くならないようにする。モックは2つ
- id: users.decision.review-role
  status: accepted
  decision: レビューの役割は、シナリオ詳細のレビューと同じ判定（セッションの GM が本人なら GM、それ以外は PL、セッション無しは出さない）にする
  reason: 同じ意味は同じ表示
- id: users.decision.url-by-user-name
  status: accepted
  decision: 利用者のページの URL は「/users/@{ユーザーID}」にし、サイトの中のリンクもこの形にそろえる。開けるのはこの形だけにする。ユーザーIDを変えたあとの古い URL は見つからない画面にし、転送しない
  reason: 人に伝えやすい。「@」を付けると、画面の表示（「@taro」）と同じ形になる。転送しないのは、ユーザーIDの変更の履歴を持たずに済ませるため。古いユーザーIDはほかの利用者が取り直せるので、共有済みの古い URL が別の人のページを開くことがある（ユーザー確認 2026-12-19）。2026-12-19 には内部の ID の URL（/users/{内部の ID}）も開けるまま残すと決めたが、古い URL のための互換は持たないことにしてやめた（users.url.by-internal-id。ユーザー確認 2026-12-31）
  rejected:
    - 内部の ID の URL だけにする: ユーザーIDで開けることを選んだ
    - /users/{ユーザーID}（@ なし）: 画面に出るユーザーIDの形（「@taro」）とそろわない
    - 古いユーザーIDの URL を新しい URL へ転送する: 変更の履歴を持つ必要がある
    - サイトの中のリンクは内部の ID のまま: ユーザーIDの URL にそろえることを選んだ
- id: users.decision.site-links-lint
  status: accepted
  decision: サイトの中のリンクを内部の ID で組み立てる書き方（/users/ のあとに「@」が無い文字列）は、Biome のプラグイン（`biome-plugins/no-internal-user-url.grit`）で止め、理由と直し方をエラーの文言に書く
  reason: リンクを押すまで、開けない URL だと気づけない。文書だけでは漏れるので、リンターで縛る（ユーザー確認 2026-12-28）
- id: users.decision.host-is-gm
  status: accepted
  decision: 「主催中の募集」の主催は、セッションの GM とする。作成者ではない
  reason: 同じページの GM の回数と同じ人を主催と呼ぶ。作成者と GM は別の人になりうる（ユーザー確認 2026-12-19）
  rejected:
    - セッションを作った人: 遊んだセッションの GM の判定と食い違う
- id: users.decision.public-fields
  status: accepted
  decision: 利用者の情報のうち、Discord のアカウント ID・認証の ID・DM の受け取りの設定（と回答の日時）は本人だけが読めるようにする。ほかの項目（表示名・ユーザーID・自己紹介・画像・登録日・最終ログイン・権限・更新日時・好きなシナリオ）は誰でも読める
  reason: Discord のアカウント ID は Discord 上の本人を特定でき、DM の設定は本人の同意の記録で、他人に見せる理由が無い（ユーザー確認 2026-12-19）
  rejected:
    - 全員が全項目を読める（今の DB）: 本人を特定できる情報と同意の記録が漏れる
    - 権限と更新日時も本人だけにする: ユーザーが公開と決めた（ユーザー確認 2026-12-19）
- id: users.decision.last-login-public
  status: accepted
  decision: 最終ログインを記録し、利用者のページに日付だけを出す
  reason: モックにあり、募集の主催者が相手が最近使っているかを判断する材料になる。今は記録する処理が無いので作る（ユーザー確認 2026-12-19）
  rejected:
    - 表示をやめる: 判断の材料が無くなる
- id: users.decision.last-login-year
  status: accepted
  decision: 最終ログインの日付は、今年でないときだけ年も出す
  reason: 月日だけだと、1年以上前のログインが最近のものに見える（ユーザー確認 2026-12-24）
  rejected:
    - いつも年を出す: ほとんどの日付は今年なので、表示が長くなるだけになる
- id: users.decision.review-date-year
  status: accepted
  decision: 書いたレビューの日付も、最終ログインと同じく、今年でないときだけ年も出す
  reason: 月日だけだと、1年以上前の感想が最近のものに見える（ユーザー確認 2026-12-24）
  rejected:
    - いつも年を出す: ほとんどの日付は今年なので、表示が長くなるだけになる
- id: users.decision.last-login-recording
  status: accepted
  decision: 最終ログインは、Discord か Google の認証が終わるたびに今の時刻へ書き換える。初回は、登録で行を作った時を最初のログインとする。記録に失敗してもログインは成功させ、失敗はログにだけ残す。記録を始める前から登録していた人は、次にログインするまで最終ログインを出さない
  reason: 最終ログインは参考の表示で、記録できないことを理由に利用者を締め出すほどの情報ではない
  rejected:
    - 登録日を最終ログインの代わりに埋める: ログインしていない日を出すことになる
- id: users.decision.role-filter-local
  status: accepted
  decision: 遊んだセッションの役割の切り替えは、URL に残さず画面の中だけで切り替える
  reason: 共有したい状態ではなく、表示の切り替えにすぎない
- id: users.decision.no-user-list
  status: accepted
  decision: 利用者の一覧のページ（/users）は作らない
  reason: 中身の無い空のページで、ナビからも使われていなかった（ユーザー確認 2026-12-03）
- id: users.decision.history-limit-badge
  status: accepted
  decision: 遊んだセッションが100件を超えるときだけ、見出しの横に「直近100件」の札を出す
  reason: 回数は全件から数えるので、100件を超える利用者は回数と一覧の行数が合わなくなる。その理由を、文章ではなく札で示す（ユーザー指示 2026-12-30）
```

## 10. 未決定事項

なし
