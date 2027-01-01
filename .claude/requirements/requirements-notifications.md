# 通知 要件定義書

- 状態: 検討中
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 （「通知」「ヘッダーの通知を確認できないとき」ボードと、全画面のヘッダーの簡易通知）
- 関連する計画: notifications（3324cf67）、session-member-changes（0038a83d）、session-reschedule（2b5e9b20）

## 1. 目的

セッションへの参加申請・承認・日程の確定・キャンセルや、フィードバックへの運営の対応は、相手が画面を開いて確かめない限り気づけない。GM は申請に、プレイヤーはスケジュールの提出やキャラシの登録の依頼に気づくのが遅れ、日程調整が長引く（`requirements-session-flow.md` の課題）。自分に関係する出来事を、アプリの中の1か所（ヘッダーのベルと通知の画面）にまとめて知らせる。GitHub Issue #21。

## 2. 利用者と権限

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 未ログイン | なし | ベルを見る、通知の画面で通知を見る |
| ログイン済み | 自分あての通知を読む・既読にする | 他人の通知を読む・既読にする、通知を作る、既読以外の内容を書き換える |
| セッションの主催者（GM・作成者。[requirements-sessions-participation.md](requirements-sessions-participation.md) の 2） | キャラシ未登録のプレイヤーに登録を促す | （GM・作成者でないセッションでは促せない） |

```criteria
- id: notifications.access.guest-no-bell
  kind: behavior
  status: active
  statement: 未ログインの利用者が開いた画面のヘッダーには、通知のボタンが表示されない
- id: notifications.access.guest-page-login-required
  kind: behavior
  status: active
  statement: 未ログインの利用者が通知の画面を開くと、ログインを促す表示が出て、通知は1件も表示されない
- id: notifications.access.anon-cannot-read
  kind: authorization
  status: active
  statement: ログインしていない呼び出しで通知を読み出すと、1件も返らない
- id: notifications.access.read-own-only
  kind: authorization
  status: active
  statement: ログインした利用者が他人あての通知を読み出そうとしても、その通知は返らない
- id: notifications.access.mark-read-own-only
  kind: authorization
  status: active
  statement: ログインした利用者が他人あての通知を既読にする操作を直接実行すると拒否され、その通知は未読のまま変わらない
- id: notifications.access.no-direct-create
  kind: authorization
  status: active
  statement: ログインした利用者が通知を直接作ろうとすると拒否され、通知は作られない
- id: notifications.access.no-content-edit
  kind: authorization
  status: active
  statement: ログインした利用者が自分あての通知の、既読かどうか以外の内容（種類・受け取る人・対象・操作した人・作成日時）を書き換えようとすると拒否され、内容は変わらない
- id: notifications.access.remind-gm-only
  kind: authorization
  status: active
  statement: セッションの主催者でない利用者が、そのセッションでキャラシの登録を促す操作を直接実行すると拒否され、通知は作られない
- id: notifications.access.remind-button-gm-only
  kind: behavior
  status: active
  statement: セッション詳細のキャラシの登録を促すボタンは、そのセッションの主催者にだけ表示される
```

## 3. 範囲

### 対象

- 通知を作る出来事と、受け取る人（## 6）
- ヘッダーのベルと、その簡易な一覧（## 5.1）
- 通知の画面 `/notifications`（## 5.2）
- 通知の行の文言と、押したときに移る先（## 5.3）
- キャラシの登録を促す操作（## 5.4）
- 保存期間（## 6）

### 範囲外

- アプリの外への通知（Discord Botなど）は [Issue #38](https://github.com/kotyabuchi-labs/scenario-manager/issues/38) で扱う。Discord DM通知の同意・確認は [requirements-auth.md](requirements-auth.md)、受信設定の切り替えは [requirements-settings.md](requirements-settings.md) の 5.3 が正本。通知の種類・届け先ごとの受け取り設定とリマインダー時刻の追加は同Issueで検討する
- 1件ずつの参加申請の却下の通知。却下（`rejectApplicationAction`）は申請の行を消すので、通知が指す対象が残らない。締め切ったあとの一括拒否だけは、セッションを対象にして知らせる（`notifications.create.bulk-rejected`。決め事は [requirements-sessions-participation.md](requirements-sessions-participation.md) の `sessions.decision.participation-bulk-reject-notice`）
- 投票した人への通知（`requirements-feedback-vote.md` の範囲。今は作らない）

## 4. 利用者の流れ

GM（募集したセッションの作成者）:

1. プレイヤーが参加を申請すると、ベルに未読の件数が出る
2. ベルを押し、パネルで「〜さんが『〜』に参加を申請しました」を押す
3. 通知が既読になり、参加申請の画面に移る。承認すると、申請者に通知が届く
4. 日程が確定すると、確定した参加者に通知が届く
5. キャラシが未登録のプレイヤーがいれば、セッション詳細で登録を促す

プレイヤー:

1. 申請が承認されると、ベルに未読の件数が出る
   - 日程が調整中の卓なら、承認とスケジュールの提出の依頼を兼ねた通知が1件だけ届く
2. 通知を押すと、セッション詳細（調整中ならスケジュールの提出の画面）に移る
3. 通知の画面は、最初は未読の通知だけを出す。種類（すべて / セッション / フィードバック。スマホではセッションとフィードバックのチェックボックス）と「未読だけ / すべて」で絞り込み、「すべて既読にする」でまとめて既読にする

フィードバックの投稿者:

1. 運営が状態を変える・公式のコメントを書く・別の投稿に統合すると、通知が届く
2. 通知を押すと、フィードバックの詳細に移る

## 5. 機能要件

### 5.1 ヘッダーのベル

未読の件数は、画面を移るたびにベルが取り直す。開いている画面の件数は、ほかの人の操作では変わらない（`notifications.decision.count-refresh-on-navigation`）。

```criteria
- id: notifications.bell.badge-count
  kind: behavior
  status: active
  statement: 未読の通知が3件あるログイン中の利用者には、ヘッダーの通知のボタンに「3」のバッジが表示される
- id: notifications.bell.no-badge-when-zero
  kind: behavior
  status: active
  statement: 未読の通知が0件のログイン中の利用者には、通知のボタンに件数のバッジが表示されない
- id: notifications.bell.badge-cap
  kind: behavior
  status: active
  statement: 未読の通知が120件あるログイン中の利用者には、通知のボタンに「99+」のバッジが表示される
- id: notifications.bell.count-on-navigation
  kind: behavior
  status: active
  statement: 画面を開いたあとで自分あての通知が作られたとき、別の画面へ移ると、通知のボタンのバッジに増えた未読の件数が表示される
- id: notifications.bell.panel-latest-five
  kind: behavior
  status: active
  statement: 通知が6件以上ある利用者が通知のボタンを押すと、新しい順に5件の通知を並べたパネルが開く
- id: notifications.bell.panel-to-list
  kind: behavior
  status: active
  statement: パネルの「すべての通知を見る」を押すと、通知の画面に移る
- id: notifications.bell.mobile-to-list
  kind: behavior
  status: active
  statement: スマホの幅でベルを押すと、パネルは開かず、通知の画面に移る
- id: notifications.bell.mark-all-read
  kind: behavior
  status: active
  statement: 未読の通知がある利用者がパネルの「すべて既読にする」を押すと、パネルのすべての行から未読の表示が消え、バッジが消える
- id: notifications.bell.mark-all-read-persists
  kind: behavior
  status: active
  statement: パネルの「すべて既読にする」を押したあとにページを再読み込みすると、それまでに届いていた通知はすべて既読として表示され、バッジは表示されない
```

### 5.2 通知の画面

```criteria
- id: notifications.list.order-newest
  kind: behavior
  status: active
  statement: 通知の画面では、通知が作られた日時の新しい順に並ぶ
- id: notifications.list.group-today-yesterday
  kind: behavior
  status: active
  statement: 今日作られた通知は「今日」の見出しの下に、昨日作られた通知は「昨日」の見出しの下に表示される
- id: notifications.list.group-this-week
  kind: behavior
  status: active
  statement: 6日前に作られた通知は「今週」の見出しの下に、7日前に作られた通知は「それより前」の見出しの下に表示される
- id: notifications.list.show-more
  kind: behavior
  status: active
  statement: 表示する通知が31件ある利用者が通知の画面を開くと、新しい順に30件が表示され、「もっと見る」を押すと31件目が表示される
- id: notifications.list.filter-category
  kind: behavior
  status: active
  statement: 種類で「セッション」を選ぶと、セッションの通知だけが表示され、フィードバックの通知は表示されない
- id: notifications.list.filter-category-checks
  kind: behavior
  status: active
  statement: 種類の列を並べられない狭い画面では、「セッション」と「フィードバック」のチェックボックスが両方チェックされた状態で表示され、「フィードバック」のチェックを外すと、セッションの通知だけが表示される
- id: notifications.list.filter-category-none
  kind: behavior
  status: active
  statement: 種類のチェックをすべて外すと、通知は1件も表示されず、「通知の種類が選ばれていません」と表示される
- id: notifications.list.filter-category-select-all
  kind: behavior
  status: active
  statement: 「通知の種類が選ばれていません」の表示の「すべての種類を選択」を押すと、すべての種類にチェックが入り、通知が表示される
- id: notifications.list.default-unread
  kind: behavior
  status: active
  statement: 未読と既読の通知がある利用者が、絞り込みを指定せずに通知の画面を開くと、未読の通知だけが表示され、「未読だけ」が選ばれている
- id: notifications.list.filter-all
  kind: behavior
  status: active
  statement: 通知の画面で「すべて」を選ぶと、既読の通知も表示される
- id: notifications.list.filter-unread
  kind: behavior
  status: active
  statement: 「すべて」を選んだあとで「未読だけ」を選ぶと、未読の通知だけが表示される
- id: notifications.list.filter-in-url
  kind: behavior
  status: active
  statement: 種類と「未読だけ」を選んだ状態の URL を開くと、同じ絞り込みで通知が表示される
- id: notifications.list.empty
  kind: behavior
  status: active
  statement: 通知が1件も無い利用者が通知の画面で「すべて」を選ぶと、「通知はまだありません」と表示される
- id: notifications.list.empty-unread
  kind: behavior
  status: active
  statement: 未読の通知が無い利用者が通知の画面を開くと、「未読の通知はありません」と表示される
- id: notifications.list.empty-unread-show-all
  kind: behavior
  status: active
  statement: 「未読の通知はありません」の表示の「すべての通知を見る」を押すと、「すべて」が選ばれ、既読の通知が表示される
- id: notifications.list.mark-all-read-in-category
  kind: behavior
  status: active
  statement: 種類で「フィードバック」を選んで「すべて既読にする」を押すと、フィードバックの通知だけが既読になり、セッションの未読の通知は未読のまま残る
- id: notifications.list.mark-all-read-disabled
  kind: behavior
  status: active
  statement: 選んでいる種類に未読の通知が無いとき、「すべて既読にする」は押せない状態で表示される
- id: notifications.list.open-marks-read
  kind: behavior
  status: active
  statement: 移る先のある未読の通知の行を押すと、その通知は既読として表示される
- id: notifications.list.leave-by-closing
  kind: behavior
  status: active
  statement: 「未読だけ」を選んだ一覧で通知が既読になると、その行は上へ閉じながら消え、下の行が続いて上がる。動きを減らす設定の端末では、動きを付けずに消える
- id: notifications.list.open-marks-read-persists
  kind: behavior
  status: active
  statement: 未読の通知の行を押して移ったあとに通知の画面へ戻ると、その通知は既読として表示される
```

### 5.3 行の文言と移る先

1行目は種類と対象から組み立てる。2行目（補足）は、対象から組み立てられるものだけを出し、それ以外の種類では出さない（`notifications.decision.second-line-from-target`）。例外は主催者が書いた文（一括拒否の理由、参加者から外す・再調整のメッセージ）で、通知の側に持つ。種類の言葉とアイコンは画面モックの通知のボードに従う。名前（セッション名・フィードバックの題名・利用者名）は表示するときの名前で、変更すると過去の通知の表示も変わる。

| 種類 | 種類の言葉 | 1行目 | 2行目 | 押すと移る先 |
|------|------|------|------|------|
| 参加申請が届いた | 参加申請 | 〜さんが「セッション名」に参加を申請しました | なし | 参加申請の画面 |
| 申請が承認された | 参加申請 | 「セッション名」への参加が承認されました | なし | セッション詳細 |
| 参加者に追加された | 参加者 | 「セッション名」の参加者に追加されました | なし | セッション詳細 |
| 募集に招待された | 招待 | 〜さんから「セッション名」に招待されました | なし | 募集の詳細 |
| 確定した参加者が辞退した | 辞退 | 〜さんが「セッション名」を辞退しました | なし | セッション詳細 |
| スケジュールの提出の依頼（承認と同時） | スケジュール | 「セッション名」への参加が承認されました。スケジュール調整に参加してください | なし | スケジュールの提出の画面 |
| スケジュールの提出の依頼（再調整） | スケジュール | 「セッション名」の日程を再調整します。スケジュールを見直してください | 主催者が書いたメッセージ（書いたとき） | スケジュールの提出の画面 |
| 日程が確定した | 日程 | 「セッション名」の日程が決まりました | 確定している日程の日時 | セッション詳細 |
| セッションが中止された | 中止 | 「セッション名」が中止になりました | なし | セッション詳細 |
| シナリオが決まった・変わった | シナリオ | 「セッション名」のシナリオが決まりました | シナリオ名 | セッション詳細 |
| プレイ動画が登録された | プレイ動画 | 〜さんが「セッション名」のプレイ動画を登録しました | なし | シナリオ詳細のプレイ動画の節 |
| GM が交代した | 参加者 | 「セッション名」の GM が交代しました | なし | 本人が今も見られるならセッション詳細。見られないなら移らない |
| 参加者から外された | 参加者 | 「セッション名」の参加者から外れました | 主催者が書いたメッセージ（書いたとき） | 本人が今も見られるならセッション詳細。見られないなら移らない |
| 承認待ちの申請がまとめて断られた | 参加申請 | 「セッション名」への参加申請は見送りになりました | 主催者が書いた理由（書いたとき） | 本人が今も見られるならセッション詳細。見られないなら移らない |
| キャラシの登録の依頼 | キャラシ提出 | 「セッション名」のキャラシを登録してください | なし | セッション詳細 |
| フィードバックの状態が変わった | フィードバック | 「題名」が〜になりました | なし | フィードバックの詳細 |
| 運営がコメントした | フィードバック | 「題名」に運営がコメントしました | そのコメントの先頭 | フィードバックの詳細 |
| ほかの投稿に統合された | フィードバック | 「題名」が似た投稿に統合されました | 統合先の題名 | フィードバックの詳細 |

```criteria
- id: notifications.display.application-received
  kind: behavior
  status: active
  statement: ゆずさんが「夜明けのない図書館」に参加を申請した通知は、1行目に「ゆずさんが「夜明けのない図書館」に参加を申請しました」と表示される
- id: notifications.display.application-approved
  kind: behavior
  status: active
  statement: 「夜明けのない図書館」への申請が承認された通知は、1行目に「「夜明けのない図書館」への参加が承認されました」と表示される
- id: notifications.display.participant-added
  kind: behavior
  status: active
  statement: 「夜明けのない図書館」の参加者に追加された通知は、1行目に「「夜明けのない図書館」の参加者に追加されました」と表示される
- id: notifications.display.session-invited
  kind: behavior
  status: active
  statement: あおいさんから「深海卓」に招待された通知は、1行目に「あおいさんから「深海卓」に招待されました」と表示され、押すと募集の詳細が開く
- id: notifications.display.participant-withdrawn
  kind: behavior
  status: active
  statement: ゆずさんが「夜明けのない図書館」を辞退した通知は、1行目に「ゆずさんが「夜明けのない図書館」を辞退しました」と表示される
- id: notifications.display.schedule-requested-on-approval
  kind: behavior
  status: active
  statement: 日程が調整中の「深海卓」で申請が承認された通知は、1行目に「「深海卓」への参加が承認されました。スケジュール調整に参加してください」と表示される
- id: notifications.display.schedule-requested-on-reschedule
  kind: behavior
  status: active
  statement: 「深海卓」の日程の再調整が始まった通知は、1行目に「「深海卓」の日程を再調整します。スケジュールを見直してください」、主催者がメッセージを書いたときは2行目にそのメッセージが表示される
- id: notifications.display.date-confirmed
  kind: behavior
  status: active
  statement: 「廃線ラストトレイン卓」の日程が確定した通知は、1行目に「「廃線ラストトレイン卓」の日程が決まりました」、2行目に表示する時点で確定している日程の日時が表示される
- id: notifications.display.session-cancelled
  kind: behavior
  status: active
  statement: 「深海卓」が中止された通知は、1行目に「「深海卓」が中止になりました」と表示され、2行目は表示されない
- id: notifications.display.scenario-decided
  kind: behavior
  status: active
  statement: 「深海卓」のシナリオが「狂気山脈」に決まった通知は、1行目に「「深海卓」のシナリオが決まりました」、2行目にシナリオ名「狂気山脈」が表示される
- id: notifications.display.video-registered
  kind: behavior
  status: active
  statement: あかねさんが「深海卓」のプレイ動画を登録した通知は、1行目に「あかねさんが「深海卓」のプレイ動画を登録しました」と表示され、押すとそのシナリオの詳細のプレイ動画の節に移る
- id: notifications.display.keeper-replaced
  kind: behavior
  status: active
  statement: 「深海卓」の GM が交代した通知は、1行目に「「深海卓」の GM が交代しました」と表示され、2行目は表示されない
- id: notifications.display.participant-removed
  kind: behavior
  status: active
  statement: 「深海卓」の参加者から外された通知は、1行目に「「深海卓」の参加者から外れました」、主催者がメッセージを書いたときは2行目にそのメッセージが表示される
- id: notifications.display.bulk-rejected
  kind: behavior
  status: active
  statement: 「深海卓」で申請がまとめて断られた通知は、1行目に「「深海卓」への参加申請は見送りになりました」、主催者が理由を書いたときは2行目にその理由が表示される
- id: notifications.display.character-sheet-requested
  kind: behavior
  status: active
  statement: 「深海卓」でキャラシの登録を促された通知は、1行目に「「深海卓」のキャラシを登録してください」と表示される
- id: notifications.display.feedback-status-changed
  kind: behavior
  status: active
  statement: 「ダークモードに対応してほしい」が対応中になった通知は、1行目に「「ダークモードに対応してほしい」が対応中になりました」と表示される
- id: notifications.display.feedback-comment
  kind: behavior
  status: active
  statement: 「スマホで募集を絞り込みたい」に運営がコメントした通知は、1行目に「「スマホで募集を絞り込みたい」に運営がコメントしました」、2行目にそのコメントの本文の先頭が表示される
- id: notifications.display.feedback-merged
  kind: behavior
  status: planned
  statement: 「通知を一覧で見たい」が「通知の画面がほしい」に統合された通知は、1行目に「「通知を一覧で見たい」が似た投稿に統合されました」、2行目に「通知の画面がほしい」が表示される
- id: notifications.display.actor-deleted
  kind: behavior
  status: active
  statement: 参加を申請した人が退会したあとの、参加申請が届いた通知は、1行目に「退会したユーザーが「夜明けのない図書館」に参加を申請しました」と表示される
- id: notifications.display.unread-label
  kind: behavior
  status: retired
  statement: 未読の通知の行には「未読」の文字が表示され、既読の行には表示されない
- id: notifications.display.unread-dot
  kind: behavior
  status: active
  statement: 未読の通知の行の右上には、時刻の右に未読の印（点）が表示され、「未読」と読み上げられる。既読の行には印が無く、読み上げられない
- id: notifications.link.application-received
  kind: behavior
  status: active
  statement: 参加申請が届いた通知を押すと、そのセッションの参加申請の画面に移る
- id: notifications.link.schedule-requested
  kind: behavior
  status: active
  statement: スケジュールの提出を依頼する通知を押すと、そのセッションのスケジュールの提出の画面に移る
- id: notifications.link.other-session
  kind: behavior
  status: active
  statement: 参加申請が届いた通知・スケジュールの提出の依頼・一括拒否の通知・GM が交代した通知を除く、セッションの通知を押すと、そのセッションの詳細に移る
- id: notifications.link.left-session-public
  kind: behavior
  status: active
  statement: 全体公開のセッションの、一括拒否の通知か GM が交代した通知を押すと、そのセッションの詳細に移る
- id: notifications.link.left-session-link-only
  kind: behavior
  status: active
  statement: 完了していない、URL を知っている人だけのセッションの、一括拒否・GM の交代・参加者から外された通知を押すと、そのセッションの詳細に移る
- id: notifications.link.left-session-follower
  kind: behavior
  status: active
  statement: フォロワーのみのセッションの、一括拒否・GM の交代・参加者から外された通知を、そのセッションを見られるフォロワーが押すと、そのセッションの詳細に移る
- id: notifications.link.left-session-followers-only
  kind: behavior
  status: retired
  statement: フォロワーのみのセッションの、一括拒否の通知か GM が交代した通知を押しても、ほかの画面に移らず通知の一覧のまま残る
- id: notifications.link.participant-removed
  kind: behavior
  status: active
  statement: 全体公開のセッションの参加者から外された通知を押すと、そのセッションの詳細に移る
- id: notifications.link.feedback
  kind: behavior
  status: active
  statement: フィードバックの通知を押すと、そのフィードバックの詳細に移る
```

### 5.4 キャラシの登録を促す

```criteria
- id: notifications.remind.sent
  kind: behavior
  status: active
  statement: GM がセッション詳細でキャラシの登録を促すボタンを押すと、送ったことが画面に表示される
- id: notifications.remind.no-targets-disabled
  kind: behavior
  status: retired
  statement: 確定したプレイヤー全員がキャラシを登録済みのセッションでは、GM のセッション詳細に、キャラシの登録を促すボタンが押せない状態で表示され、未登録のプレイヤーがいないことが添えて表示される
- id: notifications.remind.no-targets-button
  kind: behavior
  status: active
  statement: 確定したプレイヤー全員がキャラシを登録済みのセッションでは、GM のセッション詳細に、キャラシの登録を促すボタンが押せない状態で表示され、読み上げでは未登録のプレイヤーがいないことが伝わる
```

## 6. 業務ルールと不変条件

通知は、出来事を起こした操作と同じ処理の中で作る（`notifications.decision.create-in-db`）。どの画面・経路から操作しても、下の通知が作られる。

```criteria
- id: notifications.create.application-received
  kind: invariant
  status: active
  statement: プレイヤーがセッションに参加を申請すると、そのセッションの主催者である作成者に、参加申請が届いた通知が1件作られる
  conditions:
    - id: manager
      expectation: 作成者が主催者であるセッションに申請すると、作成者に通知が1件作られる
    - id: removed-creator
      expectation: GM に外されて主催者でなくなった作成者には、そのあとの申請の通知が作られない
- id: notifications.create.application-received-keeper
  kind: invariant
  status: active
  statement: 作成者でない GM がいるセッションに、利用者がどの枠でも参加を申請すると、その GM のそれぞれにも、参加申請が届いた通知が1件作られる
  conditions:
    - id: any-role
      expectation: プレイヤー・GM・観戦のどの枠で申請しても、また辞退したあとに申請し直しても、作成者でない GM に通知が1件作られる
    - id: every-keeper
      expectation: GM が2人以上いるセッションでは、作成者でない GM のそれぞれに通知が1件ずつ作られる
- id: notifications.create.application-approved
  kind: invariant
  status: active
  statement: 日程が調整中でないセッションで申請が承認されると、申請者に、申請が承認された通知が1件作られる
- id: notifications.create.schedule-requested-on-approval
  kind: invariant
  status: active
  statement: 日程が調整中のセッションで申請が承認されると、申請者に、スケジュールの提出を依頼する通知が1件だけ作られ、申請が承認された通知は作られない
- id: notifications.create.participant-added
  kind: invariant
  status: active
  statement: 申請を経ずに確定した参加者として加えられた利用者に、参加者に追加された通知が1件作られる
  conditions:
    - id: on-create
      expectation: セッションの作成のときに招待された利用者に通知が1件作られる
    - id: added-later
      expectation: 今あるセッションに主催者が加えた利用者に通知が1件作られる
    - id: re-added
      expectation: 辞退した利用者を主催者が加え直すと、その利用者に通知が1件作られる
- id: notifications.create.participant-withdrawn
  kind: invariant
  status: active
  statement: 確定した参加者が辞退すると、セッションの作成者に、辞退の通知が1件作られる
- id: notifications.create.participant-withdrawn-keeper
  kind: invariant
  status: active
  statement: 作成者でない GM がいるセッションで、GM 以外の確定した参加者が辞退すると、その GM にも、辞退の通知が1件作られる
- id: notifications.create.no-notice-on-application-withdrawal
  kind: invariant
  status: active
  statement: 承認される前の申請を申請者が取り下げても、通知は作られない
  conditions:
    - id: cancel
      expectation: 承認される前の申請を取り下げても、どの利用者にも通知が作られない
    - id: withdraw
      expectation: 承認される前の申請者が参加を辞退しても、どの利用者にも通知が作られない
- id: notifications.create.schedule-requested-on-reschedule
  kind: invariant
  status: active
  statement: 確定していた日程の再調整が始まると、確定した参加者それぞれに、スケジュールの提出を依頼する通知が1件ずつ作られる
- id: notifications.create.date-confirmed
  kind: invariant
  status: active
  statement: 日程が確定する、または確定している日程が変わると、確定した参加者それぞれに、日程が確定した通知が1件ずつ作られる
- id: notifications.create.scenario-decided
  kind: invariant
  status: active
  statement: 主催者がセッションにシナリオを設定するか、決まっていたシナリオを別のシナリオに変えると、確定した参加者と申請中の利用者それぞれに、シナリオが決まった通知が1件ずつ作られる
- id: notifications.create.video-registered
  kind: invariant
  status: active
  statement: 完了したセッションの動画が登録されると、そのセッションの主催者・GM・参加が確定した PL と観戦者のうち、登録した本人を除くそれぞれに、プレイ動画が登録された通知が1件ずつ作られる
- id: notifications.create.keeper-replaced
  kind: invariant
  status: active
  statement: GM の枠の申請の承認で GM が置き換わると、前の GM に、GM が交代した通知が1件作られる
- id: notifications.create.session-invited
  kind: invariant
  status: active
  statement: 主催者が募集への招待を送ると、選ばれた利用者に、招待された通知が1件作られる
- id: notifications.create.participant-removed
  kind: invariant
  status: active
  statement: 主催者が確定した参加者を外すと、外された人に、参加者から外された通知が1件作られ、辞退の通知は誰にも作られない
- id: notifications.create.no-notice-on-scenario-cleared
  kind: invariant
  status: active
  statement: 主催者がセッションのシナリオを解除して未定に戻しても、シナリオが決まった通知は作られない
- id: notifications.create.bulk-rejected
  kind: invariant
  status: active
  statement: 主催者が承認待ちの申請をまとめて拒否すると、断られた申請者それぞれに、申請が見送られた通知が1件ずつ作られる
- id: notifications.create.session-cancelled
  kind: invariant
  status: active
  statement: セッションがキャンセルされると、確定した参加者と申請中の利用者それぞれに、キャンセルの通知が1件ずつ作られる
  conditions:
    - id: cancel
      expectation: 主催者がセッションを中止すると、確定した参加者と申請中の利用者それぞれに通知が1件ずつ作られる
    - id: phase-change
      expectation: 主催者がセッションの状態を中止に変えたときも、確定した参加者と申請中の利用者それぞれに通知が1件ずつ作られる
- id: notifications.create.character-sheet-requested
  kind: invariant
  status: active
  statement: 主催者がキャラシの登録を促すと、そのセッションの確定したプレイヤーのうちキャラシが未登録の人それぞれに、キャラシの登録を依頼する通知が1件ずつ作られ、登録済みの人には作られない
- id: notifications.create.feedback-status-changed
  kind: invariant
  status: active
  statement: フィードバックの状態が変わると、その投稿者に、状態が変わった通知が1件作られる
- id: notifications.create.feedback-official-comment
  kind: invariant
  status: active
  statement: 運営がフィードバックに公式のコメントを書くと、その投稿者に、運営がコメントした通知が1件作られる
- id: notifications.create.no-notice-on-unofficial-comment
  kind: invariant
  status: active
  statement: 運営以外の利用者がフィードバックにコメントを書いても、通知は作られない
- id: notifications.create.feedback-merged
  kind: invariant
  status: planned
  statement: フィードバックがほかの投稿に統合されると、統合された側の投稿者に、統合の通知が1件作られる
- id: notifications.create.no-self-notice
  kind: invariant
  status: active
  statement: 出来事を起こした本人が受け取る人に当たる場合、その本人には通知が作られない
  conditions:
    - id: create
      expectation: 参加者としてセッションを作成した本人には、参加者に追加された通知が作られない
    - id: withdraw
      expectation: 辞退した GM 本人には、辞退の通知が作られない
    - id: confirm-date
      expectation: 日程を確定した主催者本人には、日程が確定した通知が作られない
    - id: cancel
      expectation: 中止した主催者本人には、キャンセルの通知が作られない
    - id: reschedule
      expectation: 再調整を始めた主催者本人には、参加者でもスケジュールの提出を依頼する通知が作られない
    - id: replace-keeper
      expectation: 自分の交代になる申請を承認した前の GM 本人には、GM の交代の通知が作られない
    - id: apply
      expectation: 自分のセッションに参加を申請し、それを自分で承認した作成者本人には、参加申請が届いた通知も、承認の通知も作られない
    - id: reject-all
      expectation: 自分の申請を含めて承認待ちをまとめて拒否した主催者本人には、申請が見送られた通知が作られない
    - id: remind
      expectation: キャラシの登録を促した主催者本人には、キャラシが未登録のプレイヤーでも、登録を依頼する通知が作られない
    - id: feedback
      expectation: 自分の投稿の状態を変えた、または自分の投稿に公式のコメントを書いた運営本人には、その通知が作られない
- id: notifications.create.no-voter-notice
  kind: invariant
  status: active
  statement: フィードバックの状態の変更・公式のコメント・統合では、投票した人には通知が作られない
  conditions:
    - id: status
      expectation: 状態が変わっても、投票した人には通知が作られない
    - id: official-comment
      expectation: 公式のコメントが付いても、投票した人には通知が作られない
    - id: merge
      expectation: ほかの投稿に統合されても、投票した人には通知が作られない
      reason: 投稿を統合する操作がまだ無く、利用者の権限では統合先を書き込めないため、統合を起こして確かめられない
- id: notifications.create.unread-on-create
  kind: invariant
  status: active
  statement: 作られた通知は未読の状態で始まる
- id: notifications.lifecycle.target-deleted
  kind: invariant
  status: active
  statement: 通知の対象のセッション・コメントが削除されると、その対象の通知もすべて削除される
- id: notifications.lifecycle.feedback-deleted
  kind: invariant
  status: active
  statement: 投稿者がフィードバックを削除すると、そのフィードバックとそのコメントの通知もすべて削除される
- id: notifications.lifecycle.recipient-deleted
  kind: invariant
  status: active
  statement: 利用者が削除されると、その利用者あての通知もすべて削除される
- id: notifications.lifecycle.retention
  kind: invariant
  status: active
  statement: 作られてから180日を過ぎた通知は、既読・未読を問わず、その日から1日以内に削除される
```

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

利用者が入力する項目は無い。失敗しうる操作は、既読にする操作とキャラシの登録を促す操作。

| 操作 | 失敗したときの扱い |
|------|-------------------|
| 1件を既読にする・すべて既読にする | 表示を未読に戻し、画面の上部にメッセージを出す |
| キャラシの登録を促す | 同じ日の2回目は「今日はもう送りました」と表示する（制限そのものは ## 8）。それ以外の失敗は画面の上部にメッセージを出す |

```criteria
- id: notifications.read.rollback-on-failure
  kind: behavior
  status: active
  statement: 既読にする操作が失敗すると、既読にした行は未読の表示に戻り、未読の件数も元に戻る
  conditions:
    - id: page
      expectation: 通知の画面で既読にする操作が失敗すると、行が未読の表示に戻り、未読の件数も元に戻る
    - id: bell
      expectation: ベルのパネルの「すべて既読にする」が失敗すると、行が未読の表示に戻り、未読の件数とバッジも元に戻る
- id: notifications.read.error-message
  kind: behavior
  status: retired
  statement: 既読にする操作が失敗すると、画面の上部に既読にできなかったことを知らせるメッセージが表示される
- id: notifications.read.failure-message
  kind: behavior
  status: active
  statement: 既読にする操作がログインが切れていたこと以外の理由で失敗すると、画面の上部に既読にできなかったことを知らせるメッセージが表示される
  conditions:
    - id: page
      expectation: 通知の画面で既読にする操作が失敗すると、メッセージが表示される
    - id: bell
      expectation: ベルのパネルの「すべて既読にする」が失敗すると、メッセージが表示される
- id: notifications.remind.once-per-day-message
  kind: behavior
  status: active
  statement: 同じ日の2回目にキャラシの登録を促すボタンを押すと、「今日はもう送りました」と表示される
- id: notifications.remind.error-message
  kind: behavior
  status: retired
  statement: 1日1回の制限以外の理由でキャラシの登録を促す操作が失敗すると、画面の上部に送れなかったことを知らせるメッセージが表示される
- id: notifications.remind.failure-message
  kind: behavior
  status: active
  statement: 1日1回の制限とログインが切れていたこと以外の理由でキャラシの登録を促す操作が失敗すると、画面の上部に送れなかったことを知らせるメッセージが表示される
- id: notifications.remind.error-reason
  kind: behavior
  status: retired
  statement: キャラシの登録を促す操作が、権限が無い・ログインが必要・利用者を確認できないのどれかで失敗すると、送れなかったことを知らせる文に続けて、その理由が表示される
- id: notifications.remind.error-permission-or-unconfirmed
  kind: behavior
  status: active
  statement: キャラシの登録を促す操作が、権限が無い・利用者を確認できないのどちらかで失敗すると、送れなかったことを知らせる文に続けて、その理由が表示される
- id: notifications.error.list-load
  kind: behavior
  status: retired
  statement: 通知の画面で一覧を取得できなかった場合、通知がないときの表示の代わりに「通知の取得に失敗しました」と再試行の導線が表示される
- id: notifications.error.list-load-failed
  kind: behavior
  status: active
  statement: 通知の画面で一覧を取得できなかった場合、通知がないときの表示の代わりに「通知を取得できませんでした」と再試行の導線が表示される
- id: notifications.error.viewer-check
  kind: behavior
  status: retired
  statement: ログイン済みの利用者が通知の画面を開いたとき、認証または利用者情報の取得に失敗すると、ログインの案内の代わりに「通知の取得に失敗しました」と再試行の導線が表示される
- id: notifications.error.viewer-check-failed
  kind: behavior
  status: active
  statement: ログイン済みの利用者が通知の画面を開いたとき、認証または利用者情報の取得に失敗すると、ログインの案内の代わりに「通知を取得できませんでした」と再試行の導線が表示される
- id: notifications.error.bell-initial-load
  kind: behavior
  status: active
  statement: ログイン済みの利用者が画面を開きベル用の通知の取得に失敗すると、未読0件として表示されず、通知を確認できなかったことが分かる
- id: notifications.error.bell-refresh
  kind: behavior
  status: active
  statement: ベルの通知を取り直す処理に失敗すると、最後に取得できた未読件数と通知の表示は残り、最新の状態を確認できなかった旨が表示される
- id: notifications.error.bell-mark
  kind: behavior
  status: active
  statement: ベル用の通知の取得に失敗している間は、パネルを開かなくても、PCとスマホのベルに確認できていないことを示す印が表示される
- id: notifications.error.bell-retry
  kind: behavior
  status: active
  statement: ベル用の通知の取得に失敗しているとき、PCのパネルの「再試行」を押して取得に成功すると、未読の件数と通知が表示され、確認できなかった旨の表示が消える
- id: notifications.read.error-reason
  kind: behavior
  status: retired
  statement: 既読にする操作が、ログインが切れていたか利用者を確認できなかったために失敗すると、既読にできなかったことに続けて、その理由（requirements-auth-viewer.md の 7 の文言）が表示される
- id: notifications.read.error-unconfirmed
  kind: behavior
  status: active
  statement: 既読にする操作が、利用者を確認できなかったために失敗すると、既読にできなかったことに続けて、その理由（requirements-auth-viewer.md の 7 の文言）が表示される
- id: notifications.read.answer-lost
  kind: behavior
  status: active
  statement: 既読にする操作で、通信が途切れてサーバーの応答を受け取れないと、既読の表示のまま同じ操作を裏で送り直し、成功の応答が届けば既読の表示を続け、失敗の応答が届けば失敗を表示する
  conditions:
    - id: page
      expectation: 通知の画面で既読にする操作の応答が途切れると、裏で送り直し、済んでいれば既読の表示を続ける
    - id: bell
      expectation: ベルのパネルで既読にする操作の応答が途切れると、裏で送り直し、済んでいれば既読の表示を続ける
- id: notifications.read.no-answer
  kind: behavior
  status: active
  statement: 既読にする操作を送り直しても応答を受け取れないと、未読の表示に戻り、画面の上部に「サーバーに接続できず、通知を既読にできたか確認できませんでした」と表示される
  conditions:
    - id: page
      expectation: 通知の画面で送り直しても応答が無いと、未読の表示に戻り、確認できなかったことを知らせる
    - id: bell
      expectation: ベルのパネルで送り直しても応答が無いと、未読の表示に戻り、確認できなかったことを知らせる
```

## 8. 非機能要件

```criteria
- id: notifications.a11y.bell-name
  kind: constraint
  status: active
  statement: 未読の通知が3件あるとき、通知のボタンのアクセシブル名は「通知（未読 3件）」、未読が0件のときは「通知」になる
- id: notifications.a11y.filter-pressed
  kind: constraint
  status: active
  statement: 通知の画面の種類と「未読だけ / すべて」の切り替えのボタンは、選ばれているものに aria-pressed="true"、それ以外に aria-pressed="false" を持つ
- id: notifications.a11y.panel-escape
  kind: constraint
  status: active
  statement: 通知のパネルが開いているときに Escape キーを押すとパネルが閉じ、フォーカスが通知のボタンに戻る
- id: notifications.a11y.no-link-row
  kind: constraint
  status: active
  statement: 押しても移る先が無い通知の行（見られないセッションの一括拒否・GM の交代・参加者から外された通知）は、リンクとしてもボタンとしても読み上げられない
- id: notifications.remind.once-per-day
  kind: constraint
  status: active
  statement: 同じセッションでキャラシの登録を促す操作は、日本時間の同じ日付の中で1回まで。同じ日付の2回目はサーバーが受け付けず、通知は作られない
  conditions:
    - id: same-day
      expectation: 同じセッションでは、日本時間の同じ日付の2回目は受け付けられず、日付が変わると受け付けられる
    - id: per-session
      expectation: 同じ日付でも、別のセッションで促す操作は受け付けられ、そのセッションの通知が作られる
- id: notifications.remind.no-targets-rejected
  kind: constraint
  status: active
  statement: 確定したプレイヤー全員がキャラシを登録済みのセッションでキャラシの登録を促す操作を実行すると、サーバーが受け付けず、通知は作られず、その日の1回も使われない（同じ日に未登録のプレイヤーが出れば促せる）
```

## 9. 決定事項

```decisions
- id: notifications.decision.in-app-only
  status: accepted
  decision: 届け先はアプリ内だけ（ヘッダーのベルと通知の画面）にする
  reason: 外部サービスを足さずに出せる。Discord ボットでの外部通知は後で別に作る
- id: notifications.decision.no-reminder
  status: accepted
  decision: 前日・当日・1週間前のリマインダーは作らない
  reason: アプリ内だけだと、アプリを開いた人にしか見えず役に立たない。外部に届けられるようになったときに作る
- id: notifications.decision.count-refresh-on-navigation
  status: accepted
  decision: 未読の件数は画面を移るたびにベルが取り直す。開いている画面の件数を、ほかの人の操作で即座に変えることはしない
  reason: いちばん単純で、問い合わせも増えない。ベルは共通のレイアウトにあり、レイアウトはクライアントでの画面移動では描き直されないので、ベルの側で取り直す
  rejected:
    - 一定間隔で取り直す: 問い合わせが増える
    - Realtime で受け取る: 仕組みが増える。アプリ内だけの通知では即時性の利得が小さい
- id: notifications.decision.retention-180-days
  status: accepted
  decision: 既読・未読を問わず、作成から180日で削除する。未読の件数に上限は設けない
  reason: ルールを1つにする。モックの説明文の「90日」は「半年」に直す
  rejected:
    - 30日を過ぎた既読を消し、未読が100件を超えたら古いものを既読にする: ルールが2つになり、勝手に既読になると見落とす
- id: notifications.decision.bell-only-entry
  status: accepted
  decision: 通知の入口はヘッダーのベルだけにし、サイドメニューの「通知」は外す。通知の画面へはパネルの「すべての通知を見る」から行く
  reason: ベルと役目が重なるため
- id: notifications.decision.no-grouping
  status: accepted
  decision: 通知はまとめない。1件の出来事に、受け取る人ごとに1件
  reason: 単純で、誰が何をしたかが行ごとに分かる
- id: notifications.decision.no-per-type-setting
  status: accepted
  decision: アプリ内の通知には、種類ごとの受け取り設定を作らない。アプリの外へ届く Discord の DM だけは、アプリ設定で種類ごとに選べる（requirements-settings.md の settings.dm.kinds-shown）
  reason: アプリ内の通知まで切れると何も気づけなくなる（settings.decision.in-app-always）
- id: notifications.decision.no-self-notice
  status: accepted
  decision: 出来事を起こした本人には通知しない
  reason: 自分の操作は自分が知っている
- id: notifications.decision.create-in-db
  status: accepted
  decision: 通知は DB のトリガーで、出来事を起こした操作と同じトランザクションの中で作る。トリガーの無いキャラシの登録の依頼だけは、呼んだ人の権限を確かめる専用の DB 関数で作る
  reason: RLS で他人の行は書けず、アプリは service_role の鍵を使わない。操作と同じトランザクションで作るので、作り忘れも作り過ぎもない
  rejected:
    - Server Action で作る: 他人あての行を書くために service_role の鍵が要る。操作の経路ごとに作り忘れが起きうる
- id: notifications.decision.text-built-on-display
  status: accepted
  decision: 通知には種類・操作した人・対象だけを持たせ、文言と移る先は表示するときに組み立てる
  reason: DB に日本語の文言を書かない。セッション名などを変えても、過去の通知の表示が追従する
- id: notifications.decision.status-kept-on-notice
  status: accepted
  decision: フィードバックの状態が変わった通知だけは、変わった後の状態を通知に持たせる（text-built-on-display の例外）
  reason: 表示するときの状態で組み立てると、対応中から完了に進んだあと、同じ投稿の過去の通知がすべて「完了になりました」になる。状態は enum の値なので、DB に日本語は書かない
- id: notifications.decision.recreate-table
  status: accepted
  decision: 今の通知のテーブル（title・message・link_url 列と、FEEDBACK の3値だけの種類）は作り直す
  reason: text-built-on-display と矛盾する。書き込む処理が無いので行は無く、後方互換も残さない
- id: notifications.decision.actor-deleted
  status: accepted
  decision: 出来事を起こした人が退会しても通知は残し、名前の代わりに「退会したユーザー」と表示する
  reason: 申請や辞退があったこと自体は、受け手にとって意味が残る。2026-12-12 に利用者が決めた
- id: notifications.decision.no-trigger-operation-yet
  status: accepted
  decision: フィードバックの統合の通知は、その操作がアプリにできるまで作らない（criteria は planned）
  reason: 統合はアプリに操作が無く、運営がダッシュボードで直接書き換えている。確定した日程を調整中に戻す操作も無い。操作した人が分からない書き込みでは通知を作らない（自分への通知を避けられず、テストの fixture でも通知ができてしまう）。2026-12-12 に利用者が決めた
- id: notifications.decision.second-line-from-target
  status: accepted
  decision: 行の2行目は、対象から組み立てられる補足だけを出す（日程の日時、コメントの本文の先頭、統合先の題名、シナリオ名）。そのため、コメントの通知はどのコメントかを持つ。例外は一括拒否の理由で、申請の行が拒否で消えるため通知の側に持つ（sessions.decision.participation-bulk-reject-notice）
  reason: ユーザーの判断（2026-12-12）。固定の案内文より、行を開かずに中身が分かる
  rejected:
    - 1行目だけにする: 日程の日時やコメントの中身を見るために、毎回画面を移る必要がある
    - 種類ごとの決まった案内文: 対象の中身が分からない
- id: notifications.decision.no-link-row-read
  status: accepted
  decision: 移る先の無い通知の行は、1件ずつ既読にする操作を持たない。「すべて既読にする」で既読にする
  reason: 行を押せるものとして読み上げない（notifications.a11y.no-link-row）。ごく少ない種類のためだけに、行の中のボタンを足さない
- id: notifications.decision.cascade-on-target-delete
  status: accepted
  decision: 対象（セッション・フィードバック・コメント）を削除すると、その通知も削除する
  reason: ユーザーの判断（2026-12-12）。押しても移る先の無い通知を残さない
  rejected:
    - 残して「削除されました」と表示する: 対象の名前を出すために、名前の控えを通知に持たせる必要がある
- id: notifications.decision.remind-once-per-day
  status: accepted
  decision: キャラシの登録を促す操作は、同じセッションで1日1回までにする
  reason: ユーザーの判断（2026-12-12）。GM が何度も押すと、プレイヤーに同じ通知が繰り返し届く
  rejected:
    - 制限しない: 同じ通知が繰り返し届く
    - 未読の依頼が残っていれば作らない: 依頼が埋もれて読まれないまま、再度の依頼もできなくなる
- id: notifications.decision.mark-all-read-scope
  status: accepted
  decision: 通知の画面の「すべて既読にする」は、選んでいる種類の通知だけを既読にする。パネルの「すべて既読にする」は、すべての通知を既読にする
  reason: 画面モックの振る舞いに合わせた。種類で絞っているときは、見えている通知だけを既読にするのが自然
- id: notifications.decision.filter-in-url
  status: accepted
  decision: 通知の画面の種類と「未読だけ / すべて」は URL のクエリに持たせる
  reason: 絞り込みは URL と同期する決まり（form-rules.md の nuqs）。再読み込みしても絞り込みが残る
- id: notifications.decision.default-unread
  status: accepted
  decision: 通知の画面は、最初は「未読だけ」を選んだ状態で開く。読み終えた通知は「すべて」で見る
  reason: 2026-12-12 に利用者が決めた。通知の画面は新しい動きを確かめに来る場所なので、読み終えた通知を最初から並べない
- id: notifications.decision.category-checks-on-narrow
  status: accepted
  decision: 種類の列を並べられない狭い画面では、列の代わりに、一覧の上にチェックボックスを1行で出す。最初はすべてにチェックを入れる
  reason: 2026-12-29 に利用者が決めた。列をそのまま上に積むと、一覧が画面の下へ押し出される
- id: notifications.decision.page-note-retention-only
  status: accepted
  decision: 通知の画面の説明は、半年で消えることだけを一覧の下に書く。既読になる・画面へ移る・最初は未読だけ、は書かない
  reason: 2026-12-29 に利用者が決めた。操作すれば分かることは説明しない。消えることだけは、画面を見ても分からない
- id: notifications.decision.unread-dot
  status: accepted
  decision: 未読は、行の右上の時刻の右に点だけで示す。「未読」の文字は画面に出さず、読み上げにだけ残す
  reason: 2026-12-29 に利用者が決めた。題名の太さでも見分けられるので、行ごとに文字を繰り返さない
- id: notifications.decision.mobile-bell-to-list
  status: accepted
  decision: スマホではベルを押してもパネルを出さず、通知の画面に移る
  reason: 狭い画面に幅400のパネルを出すと通知の画面とほぼ同じになり、2つを持つ意味が無い。「すべて既読にする」も通知の画面にある
- id: notifications.decision.recipients
  status: accepted
  decision: 参加申請と辞退の通知はセッションの主催者のそれぞれに（GM に外された作成者には、GM がいる間は届けない）、キャンセルとシナリオが決まった・変わった通知は確定した参加者と申請中の利用者に、日程の通知は確定した参加者に、一括拒否の通知は断られた申請者に、GM が交代した通知は前の GM に届ける。承認前の申請の取り下げは通知しない
  reason: 申請と辞退は、承認の権限を持つ主催者が知る必要がある。作成者だけにすると、作成者でない GM が申請に気づけない（2026-12-19 にユーザーが決めた）。取り下げは承認前なので GM への通知は要らない（取り下げは申請中のときだけできる。sessions.participation.rule.cancel-pending-only）。キャンセルは、申請中の人も予定を立てているため知らせる
- id: notifications.decision.list-all-show-in-pages
  status: accepted
  decision: 通知の画面は180日分の通知を1回で取得し、種類と「未読だけ / すべて」の絞り込みは画面の中で行う。表示は新しい順に30件ずつで、「もっと見る」で続きを出す
  reason: 2026-12-14 に利用者が決めた。180日分でも件数は数百件に収まる見込みで、取得は軽い。重いのは行を一度に描くことなので、描く数だけを絞る。全件が手元にあるので、絞り込みにサーバーの仕組みが要らない。押して増やす形は、スクロールで自動に読む形よりキーボードと読み上げで扱いやすい
  rejected:
    - 一定件数ごとにサーバーから続きを読み込む: 絞り込みをサーバーで行う仕組みが要り、件数の見込みに対して仕組みが重い
- id: notifications.decision.this-week-seven-days
  status: accepted
  decision: 通知の画面の「今週」は、今日から数えて7日以内（今日と昨日を除く）にする。それより古いものは「それより前」
  reason: 2026-12-14 に利用者が決めた。月曜に開いても週末の通知が「今週」に残り、見出しの切り替わりで急に古く見えない
  rejected:
    - 月曜始まりの暦の週: 月曜の朝に開くと、前日の通知も「それより前」になる
- id: notifications.decision.badge-cap
  status: accepted
  decision: ベルのバッジは、未読が100件以上なら「99+」と表示する。アクセシブル名には正確な件数を入れる
  reason: 2026-12-14 に利用者が決めた。3桁以上でバッジの幅が崩れないようにする
- id: notifications.decision.error-at-top
  status: accepted
  decision: 既読にする操作とキャラシの登録を促す操作の失敗は、画面の上部にメッセージで知らせる。ログインが切れていたときは、代わりにログインの案内を開く（[requirements-common-login-expired.md](requirements-common-login-expired.md)）
  reason: 2026-12-14 に利用者が決めた。「すべて既読にする」のように行に結びつかない操作の失敗も同じ場所に出せる
- id: notifications.decision.bell-failure-mark
  status: accepted
  decision: ベル用の通知を確認できていないことは、件数のバッジとは別の印（ベルの右下の「!」）で表し、アクセシブル名にも入れる。最初の取得の失敗では件数と「すべて既読にする」を出さず、取り直しの失敗では前の件数と通知を残す
  reason: 2026-12-23 に利用者が画面モックで決めた。スマホのベルはパネルを開かないので、ベルだけで分かるようにする
- id: notifications.decision.remind-no-targets
  status: accepted
  decision: キャラシが未登録のプレイヤーがいないとき、登録を促すボタンは押せない状態で出し、理由の文言は画面に出さず読み上げにだけ添える。直接呼ばれてもサーバーは受け付けず、1日1回の回数も使わない
  reason: 2026-12-15 に、通知の画面の「すべて既読にする」が0件で押せなくなるのと同じ扱いにして、GM がボタンの場所を見失わないようにすると利用者が決めた。2026-12-23 に、画面の理由の文言は不要と利用者が決めた
  rejected:
    - 出さない: 画面はすっきりするが、なぜ無いのかが伝わらない
- id: notifications.decision.remind-day-boundary
  status: accepted
  decision: 1日1回の「1日」は、日本時間の日付（0時で区切る）で数える
  reason: 2026-12-15 に利用者が決めた。2回目の表示「今日はもう送りました」と言葉が合う
  rejected:
    - 最後に送ってから24時間: 送る間隔は必ず空くが、「今日は」の表示とずれる
```

## 10. 未決定事項

| 項目 | 選択肢 | 決める時期 |
|------|-------|-----------|
| 取り下げと再申請を繰り返したときの申請の通知 | 1回ごとに作る（今の決まり） / 同じ申請者・同じセッションで短い間隔の重複を作らない | 運用で問題が出たとき |
