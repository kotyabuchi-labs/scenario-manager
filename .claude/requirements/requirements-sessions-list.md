# セッション一覧 要件定義書

- 状態: 検討中
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 （「セッション」ボードの SessionsMain と、カレンダー表示のボード）
- 関連する計画: sessions-mock-redesign（9f8dc1de）、session-calendar-v89（12389d2b）

## 1. 目的

GM も PL も、複数の卓に同時に関わっていると「次はいつ遊ぶか」「どの卓で自分の操作（申請の確認・スケジュールの提出）が止まっているか」を、Discord のチャンネルを行き来しないと思い出せない。自分が関わっているこれから遊ぶ卓を1つの画面にまとめ、日程が決まった卓と日程調整・募集中の卓を分けて見せ、カレンダーで月の予定を見渡せるようにする。公開されている卓を探すのは募集一覧（`/recruitments`）、遊び終えた卓の振り返りはセッション履歴（`/sessions/history`）の役目で、この画面では扱わない。

## 2. 利用者と権限

| 利用者 | できること | できないこと |
|--------|-----------|-------------|
| 未ログイン | ログインの案内を見る | 一覧・件数・カレンダー・次の開催を見る |
| ログイン済み | 自分が関わっている卓の一覧・件数・カレンダーを見る、自分が出したスケジュールをカレンダーに重ねる | 自分が関わっていない卓を一覧に出す、他人が出したスケジュールを見る |

セッション1件を誰が見られるか（公開範囲・フォロワー限定など、機能全体の閲覧の権限）は [requirements-sessions.md](requirements-sessions.md) の `sessions.access.*` で決める。ここには一覧の画面と、一覧が使う取得の権限だけを書く。

```criteria
- id: sessions.list.access.guest-login-prompt
  kind: behavior
  status: active
  statement: 未ログインの利用者がセッション一覧を開くと、「参加予定を確認するにはログインが必要です」と「ログイン / 新規登録」のボタンが表示され、セッションは1件も表示されない
- id: sessions.list.access.guest-no-side-panel
  kind: behavior
  status: active
  statement: 未ログインの利用者が開いたセッション一覧には、表示の切り替え・次の開催まで・月のカレンダーが表示されない
- id: sessions.list.access.guest-return-after-login
  kind: behavior
  status: active
  statement: 未ログインの利用者が表示の切り替え・表示の形式・表示月を指定した URL でセッション一覧を開き、ログインの案内からログインすると、同じ表示の条件のセッション一覧に戻る
- id: sessions.list.access.anon-list-denied
  kind: authorization
  status: active
  statement: ログインしていない呼び出しでセッション一覧のデータを取得すると拒否され、セッションは1件も返らない
- id: sessions.list.access.anon-next-denied
  kind: authorization
  status: active
  statement: ログインしていない呼び出しで「次の開催まで」のセッションを取得すると拒否され、セッションは返らない
- id: sessions.list.access.anon-calendar-denied
  kind: authorization
  status: active
  statement: ログインしていない呼び出しでカレンダーの日程を取得すると拒否され、セッションは1件も返らない
- id: sessions.list.access.anon-availability-denied
  kind: authorization
  status: active
  statement: ログインしていない呼び出しでカレンダーに重ねるスケジュールを取得すると拒否され、スケジュールは1件も返らない
- id: sessions.list.access.list-involved-only
  kind: authorization
  status: active
  statement: ログインした利用者がセッション一覧のデータを取得しても、自分が参加者（辞退した人を除く）でも主催者でもないセッションは返らない
- id: sessions.list.access.availability-own-only
  kind: authorization
  status: active
  statement: ログインした利用者がカレンダーに重ねるスケジュールを取得しても、他人が出したスケジュールは返らない
```

## 3. 範囲

### 対象

- セッション一覧 `/sessions` の本体（リスト表示とカレンダー表示）
- 一覧の左の列（表示の切り替えと件数・過去のセッションへのリンク・次の開催まで・月のカレンダー）と、スマホの絞り込みのシート
- 一覧から詳細を開いたときの左の縮めた一覧（PC）
- 一覧が使うデータの範囲・並び順・ページ送り・失敗したときの表示

### 範囲外

- セッション詳細の中身と操作（`requirements-sessions-detail.md`）、参加申請（`requirements-sessions-participation.md`）
- 日程調整・スケジュールの提出（[requirements-sessions-schedule.md](requirements-sessions-schedule.md)）
- 公開されている卓を探す（募集一覧 `/recruitments`。旧資料 v1 §11.6「公開卓を探す」タブはここへ移った）
- 遊び終えた卓・取り消した卓の一覧（セッション履歴 `/sessions/history`。旧資料 v1 §11.5「参加履歴」タブはここへ移った）
- セッションの作成（`/sessions/new`）。一覧の見出しの行の「セッションを作成」は、共通のレイアウトのヘッダーの主な操作の約束に従う
- セッションのデータの形と状態の移り変わり（データの形の正本は `supabase/migrations/` と `src/db/types.ts`、状態の移り変わり・参加者の種類は [requirements-sessions-detail.md](requirements-sessions-detail.md)、日程調整の段階は [requirements-sessions-schedule.md](requirements-sessions-schedule.md)。旧資料 v1 §6）
- セッション1件の閲覧の権限（[requirements-sessions.md](requirements-sessions.md)）

## 4. 利用者の流れ

GM（週末に複数の卓を回している）:

1. サイドメニューの「セッション」から一覧を開く。日程が決まった卓は「参加予定」に開催日の近い順、日程を調整中・募集中の卓は「日程調整・募集中」に並ぶ
2. 「申請を確認」と出ている卓を押し、詳細から参加申請を処理する
3. 左の列の「次の開催まで」で、次に遊ぶ卓まであと何日かを確かめる
4. 「カレンダー表示」に切り替え、月の予定を見渡す。「出したスケジュールを重ねる」を入れると、調整中の卓に自分が出した空き時間が重なる

PL（申請した卓の承認を待っている）:

1. 一覧を開くと、申請した卓に「承認待ち」と出ている
2. 承認されたあとは「スケジュールを提出」と出るので、押して詳細からスケジュールを出す
   - 参加予定が1件も無ければ、「公開卓を探す」から募集一覧へ移るか、「セッションを作成する」から自分で卓を立てる

スマホ:

1. 左の列は出ず、見出しの下の「絞り込み」ボタンから同じ内容のシートを開く
2. カレンダー表示では、7列のマスの代わりに、予定のある日だけを並べた日ごとの一覧が出る

## 5. 機能要件

### 5.1 一覧に出す卓と区画

ここで決めるのは、閲覧者の一覧にどの卓が並ぶかだけ。セッションを誰が読み出せるか（全体公開・フォロワーのみ・辞退した人・関係者でない人）は [requirements-sessions.md](requirements-sessions.md) の `sessions.access.*` で決める。全体公開の卓でも、閲覧者が関わっていなければこの一覧には並ばない（公開の卓を探すのは募集一覧）。

区画は「参加予定」（開催日が決まった卓）と「日程調整・募集中」（開催日が決まっていない卓）の2つ。左の列の「表示の切り替え」で、どの区画を出すかを選ぶ。

| 表示の切り替え | 出す区画 | 日程調整・募集中の区画に出す卓 |
|---------------|---------|-----------------------------|
| すべて（既定） | 参加予定・日程調整・募集中 | 開催日が決まっていない卓すべて |
| 参加予定 | 参加予定だけ | — |
| 日程調整 | 日程調整・募集中だけ | 開催日が決まっていない、募集を締め切った卓 |
| 募集中 | 日程調整・募集中だけ | 開催日が決まっていない、募集中の卓 |

```criteria
- id: sessions.list.scope.involved-only
  kind: behavior
  status: active
  statement: ログインした利用者のセッション一覧（リスト表示とカレンダー表示）には、自分が参加者（辞退した人を除く）か主催者であるセッションだけが表示され、ほかの人の公開セッションは表示されない
- id: sessions.list.scope.pending-applicant
  kind: behavior
  status: active
  statement: 参加を申請して承認を待っている利用者のセッション一覧には、申請したセッションが表示される
- id: sessions.list.scope.spectator
  kind: behavior
  status: active
  statement: 観戦として参加が確定した利用者のセッション一覧には、観戦するセッションが表示される
- id: sessions.list.scope.withdrawn-excluded
  kind: behavior
  status: active
  statement: 参加を辞退した利用者（そのセッションの主催者ではない人）のセッション一覧には、辞退したセッションが表示されない
- id: sessions.list.scope.active-phases-only
  kind: behavior
  status: active
  statement: セッション一覧（リスト表示とカレンダー表示）には、状態が募集中・準備中・進行中のセッションだけが表示され、完了・取り消したセッションは表示されない
- id: sessions.list.scope.past-date-kept
  kind: behavior
  status: active
  statement: 開催日が今日より前で、まだ完了・取り消しになっていないセッションは、セッション一覧の「参加予定」の区画に表示される
- id: sessions.list.group.scheduled-section
  kind: behavior
  status: active
  statement: 開催日が決まったセッションは、セッション一覧の「参加予定」の区画に表示され、「日程調整・募集中」の区画には表示されない
- id: sessions.list.group.unscheduled-section
  kind: behavior
  status: active
  statement: 開催日が決まっていないセッションは、セッション一覧の「日程調整・募集中」の区画に表示され、「参加予定」の区画には表示されない
- id: sessions.list.group.default-all
  kind: behavior
  status: active
  statement: 表示の切り替えを指定せずにセッション一覧を開くと、切り替えは「すべて」が選ばれ、「参加予定」と「日程調整・募集中」の両方の区画が表示される
- id: sessions.list.group.scheduled-only
  kind: behavior
  status: active
  statement: 表示の切り替えで「参加予定」を選ぶと、「参加予定」の区画だけが表示され、「日程調整・募集中」の区画は表示されない
- id: sessions.list.group.adjusting
  kind: behavior
  status: active
  statement: 表示の切り替えで「日程調整」を選ぶと、開催日が決まっておらず状態が準備中・進行中のセッションだけが「日程調整・募集中」の区画に表示され、募集中のセッションは表示されない
- id: sessions.list.group.recruiting
  kind: behavior
  status: active
  statement: 表示の切り替えで「募集中」を選ぶと、開催日が決まっておらず状態が募集中のセッションだけが「日程調整・募集中」の区画に表示される
- id: sessions.list.group.url-persists
  kind: behavior
  status: active
  statement: 表示の切り替えで「日程調整」を選んだあとにページを再読み込みすると、切り替えは「日程調整」のまま表示される
- id: sessions.list.group.counts
  kind: behavior
  status: active
  statement: 表示の切り替えの「参加予定」「日程調整」「募集中」には、それぞれの切り替えで表示されるセッションの件数が表示される
- id: sessions.list.group.counts-total
  kind: behavior
  status: active
  statement: 表示の切り替えの「すべて」の件数は、「参加予定」の区画と「日程調整・募集中」の区画の件数の合計になる
- id: sessions.list.group.collapse
  kind: behavior
  status: active
  statement: 区画の見出しを押すとその区画のカードが隠れ、もう一度押すと表示される
```

### 5.2 並び順とページ送り

```criteria
- id: sessions.list.sort.default-date
  kind: behavior
  status: active
  statement: 並び替えを指定せずにセッション一覧を開くと、並び替えは「開催日順」が選ばれ、「参加予定」の区画は開催日の早い順に並ぶ
- id: sessions.list.sort.same-day-by-time
  kind: behavior
  status: active
  statement: 「開催日順」のとき、「参加予定」の区画で開催日が同じセッションは開始時刻の早い順に並び、開始時刻も同じなら作成の古い順に並ぶ
- id: sessions.list.sort.unscheduled-oldest-first
  kind: behavior
  status: active
  statement: 「開催日順」のとき、「日程調整・募集中」の区画は作成の古い順に並ぶ
- id: sessions.list.sort.created-desc
  kind: behavior
  status: active
  statement: 並び替えで「登録日順」を選ぶと、両方の区画が作成の新しい順に並ぶ
- id: sessions.list.sort.url-persists
  kind: behavior
  status: active
  statement: 並び替えで「登録日順」を選んだあとにページを再読み込みすると、並び替えは「登録日順」のまま表示される
- id: sessions.list.paging.first-page
  kind: behavior
  status: active
  statement: 区画に21件以上のセッションがあるとき、最初は20件と「もっと見る」のボタンが表示される
- id: sessions.list.paging.load-more
  kind: behavior
  status: active
  statement: 「もっと見る」を押すと、表示中のカードを残したまま、続きの最大20件が後ろに表示される
- id: sessions.list.paging.end
  kind: behavior
  status: active
  statement: 区画のセッションをすべて表示し終えると、「もっと見る」のボタンは表示されない
```

### 5.3 カード

カードの見た目（日付の箱・色・レイアウト）の正本は画面モック。ここでは、何を出すかと押したときの結果だけを約束する。

```criteria
- id: sessions.list.card.title-fallback
  kind: behavior
  status: active
  statement: セッション名が空のセッションのカードには、タイトルとしてシナリオ名が表示される
- id: sessions.list.card.unscheduled-date
  kind: behavior
  status: active
  statement: 開催日が決まっていないセッションのカードには、日付の代わりに「未定」と表示され、開始時刻の代わりにシナリオの所要時間が「約」を付けて表示される
- id: sessions.list.card.time-range
  kind: behavior
  status: active
  statement: 開催日時が確定したセッションのカードには、開始と終了の時刻が「13:00〜17:00」の形で表示される
- id: sessions.list.card.participant-count
  kind: behavior
  status: active
  statement: カードの人数には、参加が確定した人（観戦を除く）の数と募集の上限が「3 / 4人」の形で表示され、申請中・辞退した人は数えない
- id: sessions.list.card.participant-count-no-limit
  kind: behavior
  status: active
  statement: 募集の上限が0のセッションのカードの人数は、確定した人の数だけが「3人」の形で表示される
- id: sessions.list.card.roles
  kind: behavior
  status: active
  statement: 自分が作成したセッションのカードには「主催」が、自分の参加の種類に応じて「GM」「PL」「観戦」のどれかが表示される
- id: sessions.list.card.roles-data
  kind: behavior
  status: active
  statement: ログインした利用者がセッション一覧のデータを取得すると、自分が作成したセッションには作成者であることが、自分が GM のセッションには GM が、PL・観戦として参加しているセッションにはその種類が返る
- id: sessions.list.card.action-review-applications
  kind: behavior
  status: active
  statement: 主催者である利用者のカードで、承認を待っている参加申請があるセッションには「申請を確認」と表示される
- id: sessions.list.card.pending-applications-data
  kind: behavior
  status: active
  statement: ログインした利用者がセッション一覧のデータを取得すると、自分が主催者であるセッションには、承認を待っている参加申請の数が返る
- id: sessions.list.card.action-submit-availability
  kind: behavior
  status: active
  statement: 日程を調整中で状態が募集中・準備中のセッションで、参加が確定した人か主催者がまだスケジュールを出していなければ、その人のカードに「スケジュールを提出」と表示される
- id: sessions.list.card.action-awaiting-approval
  kind: behavior
  status: active
  statement: 参加を申請して承認を待っている利用者のカードには「承認待ち」と表示される
- id: sessions.list.card.action-default
  kind: behavior
  status: active
  statement: 申請の確認・スケジュールの提出・承認待ちのどれにも当たらないカードには「詳細を見る」と表示される
- id: sessions.list.card.action-priority
  kind: behavior
  status: active
  statement: 主催者である利用者のカードで、承認を待っている参加申請があり、まだスケジュールも出していないセッションには、「申請を確認」だけが表示され、「スケジュールを提出」は表示されない
- id: sessions.list.card.open-detail
  kind: behavior
  status: active
  statement: カードのタイトル以外の部分（日付・人数・行動の案内）を押しても、そのセッションの詳細が開く
- id: sessions.list.card.no-spoiler
  kind: behavior
  status: active
  statement: セッション一覧のカードには、シナリオの画像・概要・タグが表示されない
```

### 5.4 左の列

本体の領域（サイドメニューを除いた部分）の幅が 1072px 以上のときは一覧の左に置き、それより狭いときは見出しの下の「絞り込み」ボタンから開くシートに同じ内容を出す。

```criteria
- id: sessions.list.side.history-link
  kind: behavior
  status: active
  statement: 左の列の「過去のセッション」を押すと、セッション履歴に移る
- id: sessions.list.side.next-upcoming
  kind: behavior
  status: active
  statement: 左の列の「次の開催まで」には、自分が主催者か、参加が確定したセッションのうち、状態が完了・取り消し以外で、日本時間の今日以降に確定した日程があるもののうち最も早いものの、あと何日か・開催日時・セッション名が表示される
- id: sessions.list.side.next-upcoming-excludes-pending
  kind: behavior
  status: active
  statement: 参加を申請して承認を待っているだけのセッションは、「次の開催まで」に表示されない
- id: sessions.list.side.next-upcoming-link
  kind: behavior
  status: active
  statement: 「次の開催まで」のセッション名を押すと、そのセッションの詳細が開く
- id: sessions.list.side.next-upcoming-none
  kind: behavior
  status: active
  statement: 今日以降に確定した日程があるセッションが無い利用者の「次の開催まで」には、「予定されているセッションはありません」と表示される
- id: sessions.list.side.mini-calendar-marks
  kind: behavior
  status: active
  statement: 左の列の月のカレンダーでは、自分のセッションの確定した日程がある日に印が表示される
- id: sessions.list.side.mini-calendar-day
  kind: behavior
  status: active
  statement: 左の列の月のカレンダーで日付を押すと、本体がその日を含む月のカレンダー表示になる
- id: sessions.list.side.mini-calendar-day-mark
  kind: behavior
  status: active
  statement: 左の列の月のカレンダーで日付を押して開いたカレンダー表示では、押した日のマスに印が付く
- id: sessions.list.side.mobile-sheet
  kind: behavior
  status: active
  statement: 本体の領域（サイドメニューを除いた部分）の幅が 1072px より狭いときは、左の列は表示されず、「絞り込み」のボタンを押すと表示の切り替えを含むシートが開く
- id: sessions.list.side.mobile-active-count
  kind: behavior
  status: active
  statement: 本体の領域（サイドメニューを除いた部分）の幅が 1072px より狭いとき、表示の切り替えが「すべて」以外のとき、「絞り込み」のボタンに適用中の条件が1件あることが表示される
```

### 5.5 カレンダー表示

```criteria
- id: sessions.list.calendar.switch
  kind: behavior
  status: active
  statement: 「カレンダー表示」を押すと、本体が月のカレンダーに変わる
- id: sessions.list.calendar.view-persists
  kind: behavior
  status: active
  statement: カレンダー表示に切り替えたあとにページを再読み込みすると、カレンダー表示のまま表示される
- id: sessions.list.calendar.default-month
  kind: behavior
  status: active
  statement: 表示月を指定せずにカレンダー表示を開くと、日本時間の今日を含む月が表示される
- id: sessions.list.calendar.invalid-month
  kind: behavior
  status: active
  statement: URL の表示月が月として読めない値か、1900年1月から2100年12月の外の月のとき、カレンダー表示は日本時間の今日を含む月を表示する
- id: sessions.list.calendar.confirmed-schedules
  kind: behavior
  status: active
  statement: カレンダー表示のマスには、確定した日程が、開始日のマスに「13:00 セッション名」の形で表示される
- id: sessions.list.calendar.overnight
  kind: behavior
  status: active
  statement: 日をまたぐ日程は、終了日のマスに「〜02:00 セッション名」の形でも表示される
- id: sessions.list.calendar.date-only
  kind: behavior
  status: active
  statement: 時刻が決まっていない日程は、その日のマスにセッション名だけで表示される
- id: sessions.list.calendar.entry-link
  kind: behavior
  status: active
  statement: マスの日程を押すと、そのセッションの詳細が開く
- id: sessions.list.calendar.entry-back
  kind: behavior
  status: active
  statement: マスの日程から詳細を開いたあとに「一覧に戻る」を押すと、詳細を開く前と同じ表示月のカレンダー表示に戻る
- id: sessions.list.calendar.group-independent
  kind: behavior
  status: active
  statement: 表示の切り替えで「日程調整」か「募集中」を選んでいても、カレンダーのマスには確定した日程がすべて表示される
- id: sessions.list.calendar.all-entries
  kind: behavior
  status: active
  statement: 1日に4件以上の日程があっても、そのマスにすべての日程が表示される
- id: sessions.list.calendar.month-nav
  kind: behavior
  status: active
  statement: 「前の月」「次の月」を押すと、表示月が1か月ずつ移り、その月の日程が表示される
- id: sessions.list.calendar.month-nav-history
  kind: behavior
  status: active
  statement: カレンダー表示の本体か左の列の月のカレンダーで月を移したあと、ブラウザの戻るを押すと、移す前の月ではなく、その画面を開く前の画面に戻る
- id: sessions.list.calendar.swipe
  kind: behavior
  status: active
  statement: タッチ操作でカレンダーを左へ横に払うと次の月に、右へ払うと前の月に移る
- id: sessions.list.calendar.month-sessions
  kind: behavior
  status: active
  statement: カレンダー表示の「この月のセッション」には、その月に確定した日程があるセッションが「参加予定」の組に、開催日が決まっていないセッションが「日程調整・募集中」の組に表示される
- id: sessions.list.calendar.month-sessions-group
  kind: behavior
  status: active
  statement: 表示の切り替えで「参加予定」を選んでいるとき、カレンダー表示の「この月のセッション」には「日程調整・募集中」の組が表示されない
- id: sessions.list.calendar.month-sessions-mobile
  kind: behavior
  status: active
  statement: 幅が 768px より狭い画面のカレンダー表示では、「この月のセッション」に「参加予定」の組は表示されず、「日程調整・募集中」の組だけが表示される
- id: sessions.list.calendar.empty-month
  kind: behavior
  status: active
  statement: 表示月に確定した日程が1件も無いとき、カレンダー表示に「この月に日程が決まったセッションはありません」と表示され、マスの表は表示されたままになる
- id: sessions.list.calendar.availability-overlay
  kind: behavior
  status: active
  statement: 「出したスケジュールを重ねる」を入れると、自分が出したスケジュールが、その日のマスに「13:00〜17:00 セッション名」の形で表示される
- id: sessions.list.calendar.availability-adjusting-only
  kind: behavior
  status: active
  statement: ログインした利用者がカレンダーに重ねるスケジュールを取得すると、日程を調整中のセッションに出したものだけが返り、日程が確定したセッション・完了したセッションに出したものは返らない
- id: sessions.list.calendar.availability-not-link
  kind: behavior
  status: active
  statement: マスに重ねたスケジュールは押してもどこにも移らず、同じマスの確定した日程だけがセッションの詳細へ移るリンクになる
- id: sessions.list.calendar.availability-url
  kind: behavior
  status: active
  statement: 「出したスケジュールを重ねる」を入れたあとにページを再読み込みしても、スイッチは入ったままで、出したスケジュールが重なって表示される
- id: sessions.list.calendar.availability-legend
  kind: behavior
  status: active
  statement: 出したスケジュールを3件以下のセッションで重ねているとき、凡例にそのセッションの名前が「、」でつないで表示される
- id: sessions.list.calendar.availability-legend-overflow
  kind: behavior
  status: active
  statement: 出したスケジュールを4件以上のセッションで重ねているとき、凡例には先頭の3件の名前と「ほか N卓」が表示される
- id: sessions.list.calendar.availability-empty
  kind: behavior
  status: active
  statement: 出したスケジュールを重ねていて、表示月に出したスケジュールが無いとき、「この月に出したスケジュールはありません」と表示される
- id: sessions.list.calendar.mobile-agenda
  kind: behavior
  status: active
  statement: 幅が 768px より狭い画面のカレンダー表示では、7列のマスの代わりに、日程か出したスケジュールがある日だけが日付の順に並んだ一覧が表示される
- id: sessions.list.calendar.past-days-linked
  kind: behavior
  status: active
  statement: カレンダーの今日より前の日のマスにある日程も、押すとそのセッションの詳細が開く
```

### 5.6 詳細を開いたとき

```criteria
- id: sessions.list.detail.compact-list
  kind: behavior
  status: active
  statement: 本体の領域（サイドメニューを除いた部分）の幅が 1072px 以上のときにセッション一覧から詳細を開くと、左に一覧が縮めた形で残り、開いているセッションの行が選ばれた状態で表示される
- id: sessions.list.detail.narrow-detail-only
  kind: behavior
  status: active
  statement: 本体の領域（サイドメニューを除いた部分）の幅が 1072px より狭いときにセッション一覧から詳細を開くと、一覧は表示されず、詳細だけが表示される
- id: sessions.list.detail.back-to-list
  kind: behavior
  status: active
  statement: 詳細を開いたあとに「一覧に戻る」を押すと、詳細を開く前と同じ表示の条件のセッション一覧に戻る
- id: sessions.list.detail.compact-group
  kind: behavior
  status: active
  statement: 縮めた一覧の「表示の切り替え」を変えると、縮めた一覧に出るセッションが選んだ切り替えのものに変わり、詳細は開いたまま残る
```

### 5.7 ほかの画面での操作の反映

```criteria
- id: sessions.list.sync.after-create
  kind: behavior
  status: active
  statement: セッションを作成したあとにセッション一覧へ移ると、作成したセッションがカードに表示される
- id: sessions.list.sync.after-confirm-date
  kind: behavior
  status: active
  statement: 日程を確定したあとにセッション一覧へ移ると、そのセッションのカードが「日程調整・募集中」の区画から「参加予定」の区画へ移って表示される
- id: sessions.list.sync.after-submit-availability
  kind: behavior
  status: active
  statement: スケジュールを出したあとにセッション一覧へ移ると、そのセッションのカードの「スケジュールを提出」が表示されなくなる
```

## 6. 業務ルールと不変条件

なし（この画面はデータを書き換えない。セッションのデータを誰が読めるかは [requirements-sessions.md](requirements-sessions.md) の `sessions.access.*` で決める）

## 7. 入力の検証とエラー時の振る舞い

エラーの分類と基本の表示・復旧は [共通エラーハンドリング](requirements-common.md) に従う。

この画面の入力は URL の表示の条件だけ。

| 入力項目 | 条件 | 違反したときの扱い |
|---------|------|-------------------|
| 表示の切り替え | すべて・参加予定・日程調整・募集中のどれか | 既定の「すべて」で表示する |
| 並び替え | 開催日順・登録日順のどれか | 既定の「開催日順」で表示する |
| 表示の形式 | リスト・カレンダーのどちらか | 既定のリスト表示にする |
| 表示月 | 1900年1月〜2100年12月の年月 | 日本時間の今日を含む月を表示する（`sessions.list.calendar.invalid-month`） |

```criteria
- id: sessions.list.input.invalid-group
  kind: behavior
  status: active
  statement: URL の表示の切り替えに決められた値以外を指定してセッション一覧を開くと、「すべて」が選ばれた一覧が表示される
- id: sessions.list.input.invalid-sort
  kind: behavior
  status: active
  statement: URL の並び替えに決められた値以外を指定してセッション一覧を開くと、「開催日順」が選ばれた一覧が表示される
- id: sessions.list.input.invalid-view
  kind: behavior
  status: active
  statement: URL の表示の形式に決められた値以外を指定してセッション一覧を開くと、リスト表示の一覧が表示される
- id: sessions.list.input.month-range
  kind: constraint
  status: active
  statement: カレンダー表示で移れる月は1900年1月から2100年12月までで、端の月では「前の月」または「次の月」のボタンが押せない
- id: sessions.list.error.section-fetch
  kind: behavior
  status: retired
  statement: 区画のセッションの取得に失敗すると、その区画に「一覧を取得できませんでした。もう一度お試しください。」と「再試行」のボタンが表示され、ほかの区画は表示されたままになる
- id: sessions.list.error.section-fetch-named
  kind: behavior
  status: retired
  statement: 区画のセッションの取得に失敗すると、その区画に「セッションの一覧を取得できませんでした。もう一度お試しください。」と「再試行」のボタンが表示され、ほかの区画は表示されたままになる
- id: sessions.list.error.section-fetch-short
  kind: behavior
  status: active
  statement: 区画のセッションの取得に失敗すると、その区画に「セッションの一覧を取得できませんでした」と「再試行」のボタンが表示され、ほかの区画は表示されたままになる
- id: sessions.list.error.section-retry
  kind: behavior
  status: active
  statement: 区画の取得に失敗したあと「再試行」を押し、取得に成功すると、その区画にセッションのカードが表示される
- id: sessions.list.error.load-more
  kind: behavior
  status: retired
  statement: 「もっと見る」の取得に失敗すると、表示済みのカードを残したまま、「一覧を取得できませんでした。もう一度お試しください。」と「再試行」のボタンが表示される
- id: sessions.list.error.load-more-named
  kind: behavior
  status: retired
  statement: 「もっと見る」の取得に失敗すると、表示済みのカードを残したまま、「セッションの一覧を取得できませんでした。もう一度お試しください。」と「再試行」のボタンが表示される
- id: sessions.list.error.load-more-short
  kind: behavior
  status: active
  statement: 「もっと見る」の取得に失敗すると、表示済みのカードを残したまま、「セッションの一覧を取得できませんでした」と「再試行」のボタンが表示される
- id: sessions.list.error.calendar
  kind: behavior
  status: active
  statement: カレンダーの日程の取得に失敗すると、「カレンダーを取得できませんでした。」と「再試行」のボタンが表示される
- id: sessions.list.error.availability
  kind: behavior
  status: active
  statement: 重ねるスケジュールの取得に失敗すると、「出したスケジュールを取得できませんでした。」と「再試行」のボタンが表示される
- id: sessions.list.error.availability-keeps
  kind: behavior
  status: active
  statement: 重ねるスケジュールの取得に失敗しても、「出したスケジュールを重ねる」のスイッチは入ったまま、マスの確定した日程は表示されたままになる
- id: sessions.list.error.month-sessions
  kind: behavior
  status: active
  statement: 「この月のセッション」の取得に失敗すると、「この月のセッションを取得できませんでした。」と「再試行」のボタンが表示される
- id: sessions.list.error.next-upcoming
  kind: behavior
  status: active
  statement: 「次の開催まで」の取得に失敗すると、「次の開催日程を取得できませんでした」と表示され、ほかの左の列の内容と一覧は表示されたままになる
- id: sessions.list.error.mini-calendar
  kind: behavior
  status: active
  statement: 左の列の月のカレンダーの日程の取得に失敗すると、「開催日程を取得できませんでした」と表示される
- id: sessions.list.empty.scheduled
  kind: behavior
  status: active
  statement: 「参加予定」の区画に出すセッションが無いとき、「参加予定のセッションはありません」と、募集一覧へ移る「公開卓を探す」のボタンが表示される
- id: sessions.list.empty.scheduled-create
  kind: behavior
  status: active
  statement: 「参加予定」の区画に出すセッションが無いとき、その区画に「セッションを作成する」のボタンが表示され、押すとセッションの作成の画面に移る
- id: sessions.list.empty.unscheduled
  kind: behavior
  status: active
  statement: 表示の切り替えが「すべて」で「日程調整・募集中」の区画に出すセッションが無いとき、その区画に「日程未定のセッションはありません」と表示される
- id: sessions.list.empty.adjusting
  kind: behavior
  status: active
  statement: 表示の切り替えが「日程調整」で出すセッションが無いとき、「日程調整中のセッションはありません」と表示される
- id: sessions.list.empty.recruiting
  kind: behavior
  status: active
  statement: 表示の切り替えが「募集中」で出すセッションが無いとき、「募集中のセッションはありません」と表示される
- id: sessions.list.error.api-message-hidden
  kind: constraint
  status: active
  statement: 一覧・次の開催まで・カレンダー・重ねるスケジュールの取得がデータベースの失敗で返せないとき、応答にデータベースのエラーの文面は含まれない
- id: sessions.list.loading.section
  kind: behavior
  status: active
  statement: 区画のセッションを取得している間、その区画に「参加予定を読み込み中」または「日程調整・募集中を読み込み中」と読み上げられる仮の表示が出る
- id: sessions.list.loading.calendar
  kind: behavior
  status: active
  statement: カレンダーの日程を取得している間、「カレンダーを読み込み中」と読み上げられる仮の表示が出る
- id: sessions.list.error.viewer-check
  kind: behavior
  status: retired
  statement: ログイン済みの利用者がセッション一覧を開いたとき、認証または利用者情報の取得に失敗すると、ログインの案内の代わりに「セッションの取得に失敗しました」と再試行のボタンが表示される
- id: sessions.list.error.viewer-check-failed
  kind: behavior
  status: active
  statement: ログイン済みの利用者がセッション一覧を開いたとき、認証または利用者情報の取得に失敗すると、ログインの案内の代わりに「セッションを取得できませんでした」と再試行のボタンが表示される
```

## 8. 非機能要件

```criteria
- id: sessions.list.a11y.page-heading
  kind: constraint
  status: active
  statement: 詳細を開いていないセッション一覧の見出しの最上位は「セッション」の h1 で、各区画は見出しの名前で区切られた領域として読み上げられる
- id: sessions.list.a11y.section-toggle
  kind: constraint
  status: active
  statement: 区画の見出しのボタンには開いているかどうかが aria-expanded で示され、キーボードの Enter と Space で開閉できる
- id: sessions.list.a11y.count-label
  kind: constraint
  status: active
  statement: 表示の切り替えと区画の件数は、数字だけでなく「N件」として読み上げられる
- id: sessions.list.a11y.calendar-table
  kind: constraint
  status: active
  statement: カレンダーのマスは表として読み上げられ、曜日の列見出しは「月曜日」などの曜日の名前で読み上げられ、今日の日付には aria-current="date" が付く
- id: sessions.list.a11y.calendar-entry-name
  kind: constraint
  status: active
  statement: マスの日程のリンクは「12月5日（土） 13:00 セッション名」のように日付を含めて読み上げられ、重ねたスケジュールは「出したスケジュール」と前置きして読み上げられる
- id: sessions.list.a11y.calendar-month-announce
  kind: constraint
  status: active
  statement: カレンダーの表示月を移すと、新しい表示月の見出し（「2026年12月」の形）が読み上げられる
- id: sessions.list.a11y.compact-current
  kind: constraint
  status: active
  statement: 縮めた一覧で開いているセッションの行には aria-current="page" が付く
- id: sessions.list.a11y.errors-announced
  kind: constraint
  status: active
  statement: 区画・カレンダー・重ねるスケジュール・この月のセッションの取得の失敗は、表示したときに読み上げられる。カレンダーとこの月のセッションの両方に出る同じ失敗は、1回だけ読み上げる
```

## 9. 決定事項

```decisions
- id: sessions.decision.list-own-sessions-only
  status: accepted
  decision: セッション一覧（/sessions）は、自分が関わっているこれから遊ぶ卓だけを出す。公開卓を探すのは募集一覧（/recruitments）、遊び終えた卓はセッション履歴（/sessions/history）に分ける
  reason: 自分の卓の管理と、ほかの人の卓を探すことでは、絞り込みも並びも違う。1つの画面にタブで詰めると、どちらの条件も URL と画面が複雑になる
  rejected:
    - 参加予定・参加履歴・公開卓を探すの3タブ（旧資料 v1 §11.2）: 公開卓の検索条件と履歴の絞り込みが同じ URL に混ざり、詳細を開いて戻ったときに条件を引き継ぐ範囲が決められない
- id: sessions.decision.list-guest-login-prompt
  status: accepted
  decision: 未ログインの利用者には、一覧の代わりにログインの案内を出し、ログインの画面へは移さない。ログインしたら同じ表示の条件の一覧に戻す
  reason: 一覧は自分の卓だけを出すので、未ログインで見せられるものが無い。URL を変えずに案内すると、共有されたリンクを開いた人もログイン後に同じ表示に戻れる
- id: sessions.decision.list-group-by-date
  status: accepted
  decision: 区画は開催日が決まっているかどうかで「参加予定」と「日程調整・募集中」に分け、左の列の「表示の切り替え」（すべて・参加予定・日程調整・募集中）で出す区画と卓を選ぶ。切り替えは URL に持つ
  reason: 利用者が一覧で知りたいのは「いつ遊ぶか決まっているか」。切り替えを URL に持つと、詳細を開いて戻っても同じ切り替えのまま残る
- id: sessions.decision.list-past-date-kept
  status: accepted
  decision: 開催日が過ぎても、完了・取り消しにしていない卓は一覧に残す
  reason: 完了・取り消しを押し忘れた卓が一覧から消えると、履歴にも入らず、どこからも開けなくなる
- id: sessions.decision.list-include-pending
  status: accepted
  decision: 一覧には、申請中・観戦の参加も出す。左の列の「次の開催まで」は、参加が確定した卓と、主催者の卓だけで決める
  reason: 申請中の卓が一覧に無いと、承認されたかを確かめる場所が無い。次の開催は「遊ぶことが決まった卓」を知らせるものなので、申請中は含めない
- id: sessions.decision.list-sort-options
  status: accepted
  decision: 並び替えは「開催日順」（既定）と「登録日順」の2つ。開催日順では、日程が未定の区画は作成の古い順にする
  reason: 日程が未定の卓は並べる日付が無い。古い順にすると、調整が長引いている卓が上に来て、先に片付けるものが目に入る
  rejected:
    - 開催日順のときも日程未定の区画を新しい順にする: 長く止まっている卓が下に埋もれる
- id: sessions.decision.list-page-size
  status: accepted
  decision: 区画ごとに20件ずつ取り、「もっと見る」で続きを出す
  reason: 募集一覧・フィードバックの一覧と同じ慣習にそろえる
- id: sessions.decision.list-card-action-label
  status: accepted
  decision: カードには、次に取るべき行動を「申請を確認」「スケジュールを提出」「承認待ち」「詳細を見る」の順に判定して1つだけ出す。ボタンにはせず、カード全体が詳細へのリンクになる
  reason: 複数の卓のどこで自分の操作が止まっているかを、一覧を見ただけで分かるようにするため（画面モック）。カードの中に操作の要素を入れ子にしない
- id: sessions.decision.list-participant-count
  status: accepted
  decision: カードの人数は、参加が確定した人（観戦を除く）と募集の上限で表す。上限が0のときは人数だけを出す
  reason: 詳細の参加者の数え方とそろえる。申請中・辞退した人を数えると、埋まっていない席が埋まって見える
- id: sessions.decision.list-no-spoiler
  status: accepted
  decision: 一覧のカードにはシナリオの画像・概要・タグを出さない
  reason: PL として参加する卓のシナリオの中身が、一覧で目に入らないようにするため（旧資料 v1 §11.6 の公開卓のネタバレ保護を引き継ぐ）
- id: sessions.decision.list-empty-actions
  status: accepted
  decision: 参加予定が0件のときは、「公開卓を探す」（募集一覧へ）と「セッションを作成する」（作成の画面へ）の2つを案内する
  reason: 卓が1つも無い利用者が次に取る行動は、ほかの人の卓に入るか自分で立てるかのどちらか。空の状態の中で両方を示す（旧資料 v1 §11.8 の案内。2026-12-19 ユーザーが選んだ）
  rejected:
    - 「公開卓を探す」だけにする（作成は見出しの行にあるため）: 空の状態を見ている利用者に、自分で立てる道が示されない
- id: sessions.decision.list-side-panel
  status: accepted
  decision: 一覧の左の列に、表示の切り替えと件数・過去のセッション・次の開催まで・月のカレンダーを置く。本体の領域（サイドメニューを除いた部分）の幅が 1072px より狭いときは「絞り込み」のシートに同じ内容を出す
  reason: 画面モックの配置。募集一覧・セッション履歴と同じ2ペインの作りにそろえる。画面の幅ではなく本体の領域の幅で切り替えるのは、サイドメニューの開閉で一覧に使える幅が変わるため
- id: sessions.decision.list-next-upcoming-server-today
  status: accepted
  decision: 「次の開催まで」とカレンダーの今日は、サーバーが日本時間で決めた日付を使う
  reason: 利用者の端末の時計で決めると、サーバーで描いた表示と食い違う。日程は日本時間で扱っている
- id: sessions.decision.list-calendar-confirmed-only
  status: accepted
  decision: カレンダーのマスには確定した日程だけを出す。日程調整の候補は出さず、自分が出したスケジュールだけをスイッチで重ねる
  reason: 候補をすべて出すと、まだ決まっていない予定と決まった予定が見分けにくい。自分の空き時間を重ねると、ほかの卓との重なりを確かめられる
- id: sessions.decision.list-calendar-group-independent
  status: accepted
  decision: 表示の切り替えはカレンダーのマスに効かせず、右の「この月のセッション」の組だけに効かせる
  reason: 日程調整中の卓を見ているときこそ、確定した日程にスケジュールを重ねて見る機能が役に立つ（session-calendar-v89.md の Q3 でユーザーが選んだ）
  rejected:
    - 「日程調整」「募集中」ではマスに日程を出さない: マスが空になる理由を文で出す必要があり、重ねる機能が使えない
- id: sessions.decision.list-calendar-day-highlight-only
  status: accepted
  decision: URL の日付（day）は、左の列の月のカレンダーから来たときに、その日のマスに印を付けて画面の中へスクロールするためだけに使う。日の一覧は出さない
  reason: マスの日程のリンクから直接詳細へ移れるので、日を選んで一覧を出す操作は要らない（session-calendar-v89.md の Q2 でユーザーが選んだ）
- id: sessions.decision.list-calendar-all-entries
  status: accepted
  decision: 1日の日程が多くても、すべてマスに出し、その週の行を伸ばす
  reason: 重ねたスケジュールが毎日数件出ても、行が伸びるだけで操作は増えない（session-calendar-v89.md の Q4 でユーザーが選んだ）
  rejected:
    - 3件まで出して「ほか N件」: 押したあとの移り先が要り、操作が増える
    - マスの中をスクロールさせる: マスの中のスクロールに気づきにくい
- id: sessions.decision.list-calendar-mobile-agenda
  status: accepted
  decision: 幅が 768px より狭い画面では、7列のマスの代わりに、予定か出したスケジュールがある日だけを並べた日ごとの一覧を出す
  reason: 390px の7列では1マスが約 50px になり、「13:00 セッション名」が読めない（session-calendar-v89.md の Q1 でユーザーが選んだ）
  rejected:
    - 7列のマスに印だけを出し、押すと下にその日の一覧を出す: PC と動きが変わり、やめた日の選択が戻る
    - 7列のマスを横にスクロールさせる: 横のスクロールに気づきにくい
- id: sessions.decision.list-calendar-month-history-replace
  status: accepted
  decision: カレンダーの月の移動（本体と左の列の月のカレンダー）は、ブラウザの履歴を積まずに URL を書き換える
  reason: 月を何度も移したあとに戻るを押すと、移した月の数だけ戻る操作が要る。表示月は URL に残し、詳細を開いて戻っても同じ月を見せる
- id: sessions.decision.list-calendar-month-range
  status: accepted
  decision: カレンダーで移れる月を1900年1月から2100年12月までにする
  reason: 日付の計算と URL の値が壊れない範囲に限る。遊ぶ日程の範囲としては十分に広い
- id: sessions.decision.list-calendar-table-no-grid
  status: accepted
  decision: カレンダーのマスは表（table）で作り、矢印キーでマスを移る操作は付けない。Tab でマスの中の日程のリンクを週ごとに月曜から順にたどる
  reason: マスの中にリンクがあるので、ARIA の grid にすると矢印キーの移動とリンクの操作が重なり重くなる。予定の無いマスにフォーカスを止めない
- id: sessions.decision.list-error-short
  status: accepted
  decision: 取得に失敗したときは「〇〇を取得できませんでした」だけを出し、「もう一度お試しください」は付けない
  reason: すぐ下に「再試行」のボタンがあり、同じことを2回伝えない（ユーザー指示 2026-12-30）
```

## 10. 未決定事項

なし
