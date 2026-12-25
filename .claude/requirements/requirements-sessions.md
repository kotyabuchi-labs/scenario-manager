# セッション（機能全体の約束） 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92
- 関連する計画: なし

## 1. 目的

セッションの一覧・詳細・募集・履歴のどの画面からでも、同じ規則で「そのセッションを見てよい人」を決める。この文書は、画面をまたいで効く閲覧の権限（公開範囲）だけを持つ。画面ごとの約束は、それぞれの文書に書く。

- 詳細: [requirements-sessions-detail.md](requirements-sessions-detail.md)
- 参加申請・承認・辞退: [requirements-sessions-participation.md](requirements-sessions-participation.md)
- 一覧: [requirements-sessions-list.md](requirements-sessions-list.md)
- 作成時の失敗: [requirements-sessions-new.md](requirements-sessions-new.md)
- 履歴の取得失敗: [requirements-sessions-history.md](requirements-sessions-history.md)
- 募集の取得失敗: [requirements-recruitments.md](requirements-recruitments.md)

## 2. 利用者と権限

「主催者」はセッションの作成者と GM を指す。作成者と GM は別の利用者でありうる。「関係者」は主催者と、参加をやめていない参加者（申請中を含む）を指す。表は概要で、約束の正本は下の criteria。

| 公開範囲 | 見られる利用者 | 見られない利用者 |
|---------|---------------|-----------------|
| 全体公開 | 未ログインを含む全員 | — |
| フォロワーのみ | 関係者 | 未ログイン、関係のないログイン済みの利用者、辞退した参加者 |

```criteria
- id: sessions.access.public-anyone
  kind: authorization
  status: active
  statement: 全体公開のセッションは、未ログインの利用者もログイン済みの利用者も、セッションの情報を読み出せる
- id: sessions.access.followers-only-anon-denied
  kind: authorization
  status: active
  statement: 未ログインの利用者が、フォロワーのみのセッションを読み出そうとすると、どの経路でも1件も返らない
- id: sessions.access.followers-only-members
  kind: authorization
  status: active
  statement: ログイン済みの利用者は、自分が作成者・GM・参加をやめていない参加者（申請中を含む）であるフォロワーのみのセッションを読み出せる
- id: sessions.access.followers-only-others-denied
  kind: authorization
  status: active
  statement: ログイン済みの利用者が、自分が作成者でも GM でも、参加をやめていない参加者（申請中を含む）でもないフォロワーのみのセッションを読み出そうとすると、1件も返らない
- id: sessions.access.followers-only-withdrawn-denied
  kind: authorization
  status: active
  statement: フォロワーのみのセッションを辞退した参加者が、そのセッションの作成者でも GM でもなければ、そのセッションを読み出そうとすると1件も返らない
- id: sessions.access.participants-follow-session
  kind: authorization
  status: active
  statement: フォロワーのみのセッションの参加者は、そのセッションを読み出せない利用者（未ログインを含む）がどの経路で読み出しても1件も返らない
- id: sessions.access.links-follow-session
  kind: authorization
  status: active
  statement: フォロワーのみのセッションのリンクは、そのセッションを読み出せない利用者（未ログインを含む）がどの経路で読み出しても1件も返らない
- id: sessions.access.followers-only-apply-denied
  kind: authorization
  status: active
  statement: ログイン済みの利用者が、自分が読み出せないフォロワーのみのセッションに参加を申請しても拒否され、そのセッションを読み出せないままになる
- id: sessions.access.followers-only-not-found
  kind: behavior
  status: active
  statement: 関係者でない利用者が、フォロワーのみのセッションの詳細・募集の詳細・履歴の詳細の URL を開くと、存在しない URL と同じ「見つからない」画面が表示され、セッションの名前や内容は表示されない
- id: sessions.access.search-public-only
  kind: behavior
  status: active
  statement: セッションの公開の検索結果には、閲覧者が関係者であっても、全体公開のセッションだけが出て、フォロワーのみのセッションは出ない
- id: sessions.access.followers-can-view
  kind: authorization
  status: planned
  statement: 主催者をフォローしている利用者は、その主催者のフォロワーのみのセッションを読み出せる
```

## 3. 範囲

### 対象

- セッションの公開範囲（全体公開・フォロワーのみ）ごとの、読み出せる利用者

### 範囲外

- 公開範囲を選ぶ入力（作成の文書が持つ）
- 関係者だけに見せる項目（キャラクターシートの URL、主催者のメモなど）の出し分け。セッションを見られる人のうち誰に見せるかは、詳細の文書が持つ（[requirements-sessions-detail.md](requirements-sessions-detail.md) の ## 2）
- フォローの仕組み（`sessions.access.followers-can-view` は planned）

## 4. 利用者の流れ

1. 利用者がセッションの URL を開く、または一覧を検索する
2. 全体公開なら誰でも見られる。フォロワーのみなら、関係者だけが見られ、それ以外の人には存在しないものとして扱う

## 5. 機能要件

この文書は画面をまたぐ権限だけを持つため、画面の操作は各画面の文書に書く。

## 6. 業務ルールと不変条件

閲覧の権限は ## 2 の criteria が正本。DB の行の状態についての約束は、この文書には無い。

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

限定公開のセッションについて、閲覧権限が無いことを確認できた場合は `sessions.access.followers-only-not-found` に従う。権限の問い合わせ自体が失敗した場合は共通要件に従う。

入力は無い。見られないセッションの表示は `sessions.access.followers-only-not-found`。

```criteria
- id: sessions.access.viewer-check-error
  kind: behavior
  status: active
  statement: 存在するセッションの詳細・募集の詳細・履歴の詳細の URL を開いたとき、見ている人の認証または利用者情報の取得に失敗すると、見つからない画面や未ログインの人向けの表示の代わりに、「セッションの取得に失敗しました」と再試行のボタンが表示される
- id: sessions.access.history-viewer-check-error
  kind: behavior
  status: active
  statement: ログイン済みの利用者が過去のセッションの一覧を開いたとき、認証または利用者情報の取得に失敗すると、ログインの案内の代わりに「セッションの取得に失敗しました」と再試行のボタンが表示される
```

## 8. 非機能要件

画面をまたぐ非機能の約束は無い。

## 9. 決定事項

```decisions
- id: sessions.decision.access-followers-members
  status: accepted
  decision: フォローの仕組みができるまで、フォロワーのみのセッションは関係者（作成者・GM・参加をやめていない参加者。申請中を含む）だけに見せる
  reason: フォローの仕組みは別の機能として作る。それまでは関係者に限ることで、作成者が限定したつもりの募集を外に出さない。フォローの仕組みを作るときに sessions.access.followers-can-view を active にする
  rejected:
    - 全体公開と同じに扱う: 作成者が限定したつもりの募集を誰でも見られる
    - 作成者だけに見せる: 申請中・参加中の人が自分のセッションを開けなくなる
- id: sessions.decision.access-db-enforced
  status: accepted
  decision: 公開範囲は DB の読み出しの権限（行の単位）で守り、画面の側でも同じ条件で見つからないとして扱う。セッションに付く参加者とリンクも、セッションを読み出せる人にだけ返す（リンクはさらに、主催者と参加が確定した人に限る。sessions.decision.detail-links-members-only）。参加の申請も、セッションを読み出せる人だけができる
  reason: 参加者とリンクの範囲は 2026-12-19 にユーザーが決めた。画面の側だけで絞ると、API を直接呼べばフォロワーのみのセッションも読めてしまう。読み出す経路を足しても DB が守る。申請を限るのは、申請中の参加者がセッションを読み出せるため
  rejected:
    - 画面の側だけで絞る: 直接の呼び出しを止められない
    - セッションだけを絞る: セッションの ID が分かれば、参加者とリンクから中身が分かる
- id: sessions.decision.access-not-found
  status: accepted
  decision: 見られないセッションの URL を開いたときは、存在しない URL と同じ見つからない画面を出す
  reason: 権限が無いと出すと、限定したセッションがあることが分かってしまう
  rejected:
    - 権限が無いと出す: 限定したセッションの存在を明かす
- id: sessions.decision.access-search-public-only
  status: accepted
  decision: 公開の検索には全体公開のセッションだけを出す。自分が関わるフォロワーのみのセッションは、予定・履歴など自分のセッションの一覧から開く
  reason: 関係者のフォロワーのみのセッションを混ぜると、同じ検索条件でも利用者ごとに結果が変わり、共有した検索の URL の結果が人によって違う
  rejected:
    - 関係者には検索でも出す: 件数や並びが利用者ごとに変わる
```

## 10. 未決定事項

| 論点 | 選択肢 | 決める時期 |
|------|-------|-----------|
| フォローの仕組み | フォロー関係のテーブルを作り、フォロワーにも見せる | フォローの機能の要件定義のとき |
