# セッション（機能全体の約束） 要件定義書

- 状態: 確定
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92
- 関連する計画: session-visibility（2df36e59）

## 1. 目的

セッションの一覧・詳細・募集・履歴のどの画面からでも、同じ規則で「そのセッションを見てよい人」を決める。この文書は、画面をまたいで効く閲覧の権限（公開範囲）だけを持つ。画面ごとの約束は、それぞれの文書に書く。

- 詳細: [requirements-sessions-detail.md](requirements-sessions-detail.md)
- 参加申請・承認・辞退: [requirements-sessions-participation.md](requirements-sessions-participation.md)
- 一覧: [requirements-sessions-list.md](requirements-sessions-list.md)
- 作成時の失敗: [requirements-sessions-new.md](requirements-sessions-new.md)
- 履歴の取得失敗: [requirements-sessions-history.md](requirements-sessions-history.md)
- 募集の取得失敗: [requirements-recruitments.md](requirements-recruitments.md)

## 2. 利用者と権限

「主催者」はセッションの作成者と GM を指す（定義は [requirements-sessions-participation.md](requirements-sessions-participation.md) の ## 2）。作成者と GM は別の利用者でありうる。「関係者」は主催者と、参加をやめていない参加者（申請中を含む）を指す。表は概要で、約束の正本は下の criteria。

| 公開範囲 | 見られる利用者 | 見られない利用者 |
|---------|---------------|-----------------|
| 全体公開 | 未ログインを含む全員 | — |
| フォロワーのみ | 関係者と、GM（決まっていなければ作成者）をフォローしている利用者 | 未ログイン、関係もフォローもしていない利用者 |
| URLを知っている人だけ | 関係者と、URL を開いた人（未ログインを含む） | URL を知らない人（一覧・検索・ほかの利用者のページには出ない） |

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
  status: retired
  statement: ログイン済みの利用者が、自分が作成者でも GM でも、参加をやめていない参加者（申請中を含む）でもないフォロワーのみのセッションを読み出そうとすると、1件も返らない
- id: sessions.access.followers-only-withdrawn-denied
  kind: authorization
  status: retired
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
  status: retired
  statement: 関係者でない利用者が、フォロワーのみのセッションの詳細・募集の詳細・履歴の詳細の URL を開くと、存在しない URL と同じ「見つからない」画面が表示され、セッションの名前や内容は表示されない
- id: sessions.access.search-public-only
  kind: behavior
  status: active
  statement: セッションの公開の検索結果には、閲覧者が関係者であっても、全体公開のセッションだけが出て、フォロワーのみのセッションは出ない
- id: sessions.access.followers-can-view
  kind: authorization
  status: active
  statement: GM（GM が決まっていなければ作成者）をフォローしているログイン済みの利用者は、その人のフォロワーのみのセッションを読み出せる
- id: sessions.access.followers-only-unrelated-denied
  kind: authorization
  status: active
  statement: ログイン済みの利用者が、関係者でも、GM（GM が決まっていなければ作成者）のフォロワーでもないフォロワーのみのセッションを読み出そうとすると、1件も返らない
  conditions:
    - id: unrelated
      expectation: 関係者でも、GM や作成者のフォロワーでもない利用者には、1件も返らない
    - id: creator-follower
      expectation: GM がいるセッションは、作成者だけをフォローしている利用者にも、1件も返らない
- id: sessions.access.followers-only-unrelated-not-found
  kind: behavior
  status: active
  statement: 関係者でもフォロワーでもない利用者が、フォロワーのみのセッションの詳細・募集の詳細・履歴の詳細の URL を開くと、存在しない URL と同じ「見つからない」画面が表示され、セッションの名前や内容は表示されない
- id: sessions.access.followers-apply
  kind: authorization
  status: active
  statement: フォロワーのみのセッションに、GM（GM が決まっていなければ作成者）のフォロワーは参加を申請できる
- id: sessions.access.unfollow-denied
  kind: authorization
  status: active
  statement: フォローをやめた利用者が、関係者でないフォロワーのみのセッションを読み出そうとすると、1件も返らない
- id: sessions.access.link-only-open
  kind: authorization
  status: active
  statement: 完了していない、URL を知っている人だけのセッションは、そのセッションの ID を指定すれば、未ログインの利用者も1件だけ読み出せる
- id: sessions.access.link-only-completed-denied
  kind: authorization
  status: active
  statement: 関係者でない利用者（未ログインを含む）が、完了した URL を知っている人だけのセッションを、ID を指定して読み出しても1件も返らない
- id: sessions.access.link-only-enumerate-denied
  kind: authorization
  status: active
  statement: 関係者でない利用者（未ログインを含む）が、ID を指定せずにセッション・参加者・リンクを読み出しても、URL を知っている人だけのセッションのものは1件も返らない
- id: sessions.access.link-only-apply
  kind: authorization
  status: active
  statement: ログイン済みの利用者は、URL を知っている人だけのセッションの ID を指定して参加を申請できる
- id: sessions.invite.not-organizer-denied
  kind: authorization
  status: active
  statement: 作成者でも GM でもない利用者が、招待を送る操作を実行すると「この操作を行う権限がありません」のエラーになり、通知は届かない
- id: sessions.access.link-only-page
  kind: behavior
  status: active
  statement: 未ログインの利用者が、URL を知っている人だけの募集中のセッションの募集の詳細の URL を開くと、全体公開の募集と同じ内容が表示される
- id: sessions.access.link-only-unlisted
  kind: behavior
  status: active
  statement: URL を知っている人だけのセッションは、募集の一覧・シナリオの詳細・ほかの利用者のページのどれにも、関係者でない利用者には出ない
- id: sessions.access.link-only-noindex
  kind: behavior
  status: active
  statement: URL を知っている人だけのセッションのページは、検索エンジンに載せないよう指定されている
```

## 3. 範囲

### 対象

- セッションの公開範囲（全体公開・フォロワーのみ・URL を知っている人だけ）ごとの、読み出せる利用者
- 公開範囲を選ぶ入力
- URL を知っている人だけの募集への、アプリの中での招待

### 範囲外

- 関係者だけに見せる項目（キャラクターシートの URL、主催者のメモなど）の出し分け。セッションを見られる人のうち誰に見せるかは、詳細の文書が持つ（[requirements-sessions-detail.md](requirements-sessions-detail.md) の ## 2）
- フォローする・やめる操作とフォロー中の募集の見つけ方（[requirements-users-follow.md](requirements-users-follow.md)）

## 4. 利用者の流れ

1. 利用者がセッションの URL を開く、または一覧を検索する
2. 全体公開なら誰でも見られる。フォロワーのみなら、関係者とフォロワーだけが見られ、それ以外の人には存在しないものとして扱う。URL を知っている人だけなら、URL を開いた人は見られるが、一覧や検索には出ない

## 5. 機能要件

公開範囲の選び方だけを書く。ほかの画面の操作は各画面の文書に書く。

### 5.1 公開範囲を選ぶ

```criteria
- id: sessions.visibility.choices
  kind: behavior
  status: retired
  statement: セッションの作成画面と基本情報の編集では、公開範囲を「全体公開」「フォロワーのみ」「URLを知っている人だけ」の3つから1つ選べ、「フォロワーのみ」を選ぶと GM のフォロワーだけが見られること、「URLを知っている人だけ」を選ぶと募集の一覧や検索に出ないことが、保存や作成のボタンの近くか見え方の欄に表示される
- id: sessions.visibility.choice-cards
  kind: behavior
  status: active
  statement: セッションの作成画面と基本情報の編集では、公開範囲を「全体公開」「フォロワーのみ」「URLを知っている人だけ」の3つから1つ選べ、選択肢のそれぞれに、募集一覧に表示されること・GMのフォロワーにだけ表示されること・募集一覧には表示されないことが添えられる
- id: sessions.visibility.default
  kind: behavior
  status: active
  statement: セッションの作成画面を開くと、公開範囲は「全体公開」が選ばれている
- id: sessions.visibility.created
  kind: behavior
  status: active
  statement: 主催者が公開範囲を選んでセッションを作成すると、詳細の基本情報に選んだ公開範囲が表示される
- id: sessions.visibility.changed
  kind: behavior
  status: active
  statement: 主催者が基本情報の編集で公開範囲を変えて保存すると、再読み込みしても変えた公開範囲が表示される
- id: sessions.visibility.copy-link
  kind: behavior
  status: active
  statement: 主催者が URL を知っている人だけの募集中のセッションの詳細を開くと、募集の URL をコピーするボタンが表示され、押すと募集の詳細の URL がクリップボードに入り、コピーしたことが表示される
```

### 5.2 アプリの中で招待を送る

招待は、募集の詳細を開ける通知を届けるだけで、参加は確定しない。受け取った人は、URL を受け取った人と同じく参加を申請する。申請を待たずに確定させるときは「参加者を追加」（`sessions.participation.add.*`）を使う。GM に外された作成者は、GM がいる間は主催者ではないので、ほかの利用者と同じく招待できる。

```criteria
- id: sessions.invite.entry
  kind: behavior
  status: active
  statement: URL を知っている人だけの募集中のセッションの詳細では、主催者に「招待を送る」が表示される
- id: sessions.invite.following-first
  kind: behavior
  status: active
  statement: 「招待を送る」のダイアログを開くと、検索する前はフォロー中の人（`sessions.invite.candidates-following`）が候補に並ぶ
- id: sessions.invite.search
  kind: behavior
  status: active
  statement: 「招待を送る」のダイアログで2文字以上入れると、一致する利用者（`sessions.invite.search-match`）が候補に並ぶ
- id: sessions.invite.status
  kind: behavior
  status: active
  statement: 「招待を送る」の候補のうち、確定した参加者には「参加中」、申請中の利用者には「申請中」、招待を送った利用者には「招待済み」、参加者の一覧にいない主催者には「主催者」が添えられ、どれも選べない
- id: sessions.invite.done
  kind: behavior
  status: active
  statement: 候補から1人以上を選んで送り、成功すると、ダイアログが閉じ、招待を送った人数が表示される
```

## 6. 業務ルールと不変条件

閲覧の権限は ## 2 の criteria が正本。

```criteria
- id: sessions.invite.not-participation
  kind: invariant
  status: active
  statement: 主催者が招待を送っても、招待された利用者の参加は申請中にも確定にもならない（通知は `notifications.create.session-invited`）
- id: sessions.invite.once
  kind: invariant
  status: active
  statement: 招待された通知が残っている間に同じ利用者をもう一度招待しても、招待の通知は増えない
- id: sessions.invite.recruiting-link-only
  kind: invariant
  status: active
  statement: URL を知っている人だけの募集中のセッションでなければ、招待はサーバーが受け付けず、通知は届かない
- id: sessions.invite.candidates-following
  kind: invariant
  status: active
  statement: 主催者が招待の候補を読み出すと、その主催者がフォローしている人だけが返り、主催者がフォローしていないフォロワーは入らない
- id: sessions.invite.search-match
  kind: invariant
  status: active
  statement: 招待する利用者を2文字以上で検索すると、ユーザーIDか表示名の一部が一致する利用者だけが返る
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

フォロワーのみのセッションについて、閲覧権限が無いことを確認できた場合は `sessions.access.followers-only-unrelated-not-found` に従う。権限の問い合わせ自体が失敗した場合は共通要件に従う。

見られないセッションの表示は `sessions.access.followers-only-unrelated-not-found`。

```criteria
- id: sessions.access.viewer-check-error
  kind: behavior
  status: retired
  statement: 存在するセッションの詳細・募集の詳細・履歴の詳細の URL を開いたとき、見ている人の認証または利用者情報の取得に失敗すると、見つからない画面や未ログインの人向けの表示の代わりに、「セッションの取得に失敗しました」と再試行のボタンが表示される
- id: sessions.access.viewer-check-failed
  kind: behavior
  status: active
  statement: 存在するセッションの詳細・募集の詳細・履歴の詳細の URL を開いたとき、見ている人の認証または利用者情報の取得に失敗すると、見つからない画面や未ログインの人向けの表示の代わりに、「セッションを取得できませんでした」（募集の詳細では「募集を取得できませんでした」）と再試行のボタンが表示される
- id: sessions.access.history-viewer-check-error
  kind: behavior
  status: retired
  statement: ログイン済みの利用者が過去のセッションの一覧を開いたとき、認証または利用者情報の取得に失敗すると、ログインの案内の代わりに「セッションの取得に失敗しました」と再試行のボタンが表示される
- id: sessions.access.history-viewer-check-failed
  kind: behavior
  status: active
  statement: ログイン済みの利用者が過去のセッションの一覧を開いたとき、認証または利用者情報の取得に失敗すると、ログインの案内の代わりに「セッションを取得できませんでした」と再試行のボタンが表示される
- id: sessions.invite.error
  kind: behavior
  status: active
  statement: 招待を送る操作に失敗すると、ダイアログは開いたまま、選んだ利用者を保ってエラーが表示される
- id: sessions.invite.answer-lost
  kind: behavior
  status: active
  statement: 招待を送ったあとに通信が途切れてサーバーの応答を受け取れないと、ダイアログは送信中の表示のまま同じ招待を裏で送り直し、届いた応答のとおりに成功か失敗を表示する
- id: sessions.invite.no-answer
  kind: behavior
  status: active
  statement: 招待を送り直しても応答を受け取れないと、選んだ利用者を保ったまま「サーバーに接続できず、招待を送れたか確認できませんでした」と表示され、もう一度送れる
- id: sessions.invite.resend-settled
  kind: invariant
  status: active
  statement: 招待の送り直しは、前に送ったものが済んでいれば成功が返り、通知は1人に1通だけ届く
- id: sessions.invite.limit
  kind: constraint
  status: active
  statement: 1回に招待できるのは50人までで、51人以上を選んで送ると「1回に招待できるのは50人までです」のエラーになり、招待は送られない
- id: sessions.invite.limit-server
  kind: constraint
  status: active
  statement: 画面を通さない呼び出しで、1回に51人以上へ招待を送ろうとしても、サーバーが受け付けない
```

## 8. 非機能要件

画面をまたぐ非機能の約束は無い。

## 9. 決定事項

```decisions
- id: sessions.decision.access-followers-members
  status: superseded
  supersededBy: sessions.decision.access-follower-of
  decision: フォローの仕組みができるまで、フォロワーのみのセッションは関係者（作成者・GM・参加をやめていない参加者。申請中を含む）だけに見せる
  reason: フォローの仕組みは別の機能として作る。それまでは関係者に限ることで、作成者が限定したつもりの募集を外に出さない。フォローの仕組みを作るときに sessions.access.followers-can-view を active にする
  rejected:
    - 全体公開と同じに扱う: 作成者が限定したつもりの募集を誰でも見られる
    - 作成者だけに見せる: 申請中・参加中の人が自分のセッションを開けなくなる
- id: sessions.decision.access-three-scopes
  status: accepted
  decision: 公開範囲は、全体公開・フォロワーのみ・URL を知っている人だけの3つから、セッションごとに選ぶ
  reason: 2026-12-25 にユーザーが決めた（Issue 386）。フォロワーのみは、いつも遊ぶ人に募集を見つけてもらうため、URL を知っている人だけは、登録前の友人も含めて声をかけた相手にだけ見せるために使い、役割が違う
  rejected:
    - URL を知っている人だけにする: フォロワーに募集を見つけてもらえない
    - フォロワーのみにする: URL を送った友人が、登録とフォローを済ませるまで見られない
- id: sessions.decision.access-follower-of
  status: accepted
  decision: フォロワーのみのセッションを見られるのは GM のフォロワーにする。GM が決まっていないセッションでは、作成者のフォロワーにする
  reason: 募集の主催として画面に出る人と、フォローする相手をそろえる。GM が代わると見られる人も代わる
  rejected:
    - 作成者と GM の両方のフォロワー: 誰に見えるかを主催者が見通しにくい
- id: sessions.decision.invite-notice-only
  status: accepted
  decision: URL を知っている人だけの募集では、URL のコピーに加えて、アプリの中で利用者を選んで招待を送れる。招待は通知を届けるだけで、受け取った人は参加を申請し、主催者が承認する
  reason: 2026-12-25 にユーザーが、アプリの中でも招待を送りたいと決めた。URL を受け取った人と同じ流れにすると、席と枠の決め方が1つで済む。承認を挟まずに確定させる手段は「参加者を追加」にある。招待したあとに公開範囲を狭めても、届いた通知のセッションの名前は残る。招待した時点で知らせた内容なので、さかのぼって隠さない
  rejected:
    - 招待した人は承認なしで参加できる: 招待が席の数より多いときの扱いと、承諾待ちの状態が増える
- id: sessions.decision.invite-link-only-scope
  status: accepted
  decision: 招待を送れるのは、URL を知っている人だけの募集中のセッションだけにする。同じ人には、招待の通知が残っている間はもう一度送れない
  reason: 全体公開とフォロワーのみの募集は一覧から見つけられる。何度も送れると、望まない人に通知が届き続ける
- id: sessions.decision.invite-limit
  status: accepted
  decision: 1回に招待できる人数を50人までにする
  reason: 1つの卓に誘う人数には十分で、画面を通さない呼び出しで大勢に通知を届けることを抑える。期間あたりの回数は、使われ方を見てから決めるので制限しない
- id: sessions.decision.access-link-only-by-id
  status: accepted
  decision: URL を知っている人だけのセッションは、ID を指定した読み出しだけを DB で許し、条件での一覧の読み出しには返さない
  reason: 一覧の画面から外すだけでは、API を直接呼べばまとめて読み出せる
  rejected:
    - 画面の一覧から外すだけにする: URL を知らない人にも読める
- id: sessions.decision.access-link-only-completed
  status: accepted
  decision: URL を知っている人だけのセッションは、完了したら、関係者（作成者・GM・参加者）だけが読み出せる
  reason: 完了したセッションにはレビューを結び付けられ、誰でも読めるレビューの表からセッションの ID が分かる。ID を知っていることを、URL を受け取ったことの証拠にできなくなる
  rejected:
    - レビューの表からセッションの ID を読めなくする: レビューの画面が列をまとめて読んでいて、2回のリリースに分けないと本番のレビューが開けなくなる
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
- id: sessions.decision.visibility-in-cards
  status: accepted
  decision: 公開範囲ごとに誰に見えるかは、離れた見え方の欄ではなく、選択肢の中に添える
  reason: 文章ではなく画面の部品で伝える（ユーザー指示 2026-12-30）。選ぶ前に3つを見比べられる
```

## 10. 未決定事項

| 論点 | 選択肢 | 決める時期 |
|------|-------|-----------|
| 広まった URL を無効にして作り直せるようにするか | URL を作り直す操作を足す / 公開範囲の変更で対応する | 使われ方を見てから |
