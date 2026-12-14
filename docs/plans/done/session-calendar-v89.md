# セッション一覧のカレンダー表示をモック v89 に合わせる

## Context

画面モック「画面モック（フロストトーン）」（https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92）のボード SessionsMain のカレンダー表示（社内で v89 と呼んでいる版）に合わせて、セッション一覧（`/sessions?view=calendar`）のカレンダー表示を作り直す。一覧の外枠・左の列（表示の切り替え・次の開催まで・ミニカレンダー）とリスト表示は `sessions-mock-redesign.md` で作り直し済みで、この計画では触らない。

今の `CalendarView`（`src/app/(main)/sessions/_components/CalendarView/`）は前の形のまま残っている。マスにはタイトルの頭4文字を2件まで出し、残りは「+N」にしている。日付を押すと、その日のセッションの一覧を下に出す。日程未確定の一覧（「日程未確定のセッション: N件」）はコードには残っているが、API が `unscheduledSessions: []` しか返さないので一度も出ない。そのため `UpcomingTab` は、カレンダーの下にリスト表示用の「日程調整・募集中」のカードを並べている。

モックは PC（1920px）だけを描いている。スマホ、読み込み中・エラー・空の状態は、実装済みの一覧・募集の慣習に合わせて決める。

### モックと今の実装の差

| 観点 | 今の実装 | v89 のモック | 対応 |
|---|---|---|---|
| 枠 | `panelSectionSurface` に罫線、見出しの左右に「前月」「次月」 | 見出し（20px・600）の行に「出したスケジュールを重ねる」のスイッチ、区切りの線、「前の月」「次の月」（補助ボタン 40）。下に `.surface`（角丸 24、内側 14、間 6）の7列 | 作り直す（B4） |
| マス | `button`。押すと日を選ぶ | `.cell`（高さ 118、角丸 14、地 `#f6f8f7`、予定がある日は白、ホバーで枠）。前後の月は薄く、予定は出さない。今日より前の日も薄くする | 作り直す（B4） |
| マスの中身 | タイトルの頭4文字を2件まで、残りは「+N」 | 「13:00 タイトル」を件数分すべて出す（accent の地に白、11px・600、1行で省略）。押すと詳細へ移る | 作り直す（B1・B4） |
| 出したスケジュール | 出さない | スイッチを入れると、日程を調整中の卓に出した空き時間を、枠線だけのチップ「卓名 20:00〜24:00」で重ねる（リンクにしない） | 取得を足す（B2）、出す（B4） |
| 凡例 | 無い | 「日程が決まったセッション」（塗り）、スイッチを入れたときだけ「出したスケジュール（卓名）」（枠線） | 足す（B4） |
| 日付を押したとき | 下にその日の一覧を出す（URL の `day`） | マスの中のリンクから直接詳細へ移る | 日の選択をやめる（B4・B6） |
| 右の列 | 無い（カレンダーの下に日程未確定の文字の一覧とカード） | 幅 340 の「この月のセッション」（h2）。縮めた一覧と同じ3段の行（日付ブロック小・システム・タイトル・補足）を組に分ける | 足す（B5） |
| 週の行数 | 常に6行（42マス） | その月に要る週の数だけ（12月は5行） | 合わせる（B1・B4） |
| スマホ | 7列の小さなボタン | 描かれていない | 日ごとの一覧にする（B6、要ユーザー判断 Q1） |

## 決定事項

`（決定 Q*）` と書いたものは、下の「要ユーザー判断」で選んだ案。それ以外は推奨の案で決めた。

| 項目 | 方針 | 理由 |
|---|---|---|
| カレンダー API の形 | `/api/sessions/calendar` は、日ごとに展開した行の代わりにセッション1件ごとの行を返す。行には `gameSessionId`・`sessionName`・`sessionPhase`・`schedulePhase`・`scheduleDate`・`scheduleTimeBlocks`（月の範囲と重なる確定ブロック）・`scenario{name, system{name}}`・`myRole`・`isOrganizer`・`isHost` を入れる。`CalendarSession` は `MySessionWithRole` の Pick にする。使われていない `unscheduledSessions` は消す | 開始時刻・システム名・役割は今の行に無く、マスと右の一覧の両方で要る。どの日に出すかは表示側の純関数で決める（1か所にまとめる）。原則1により互換は残さない |
| 日への振り分け | 新しい `calendarMonth.ts` の純関数で、ブロックを JST の日に振り分ける（既存の `getCalendarBlockDays` を使う）。開始日は「13:00 タイトル」、日をまたいだ翌日は「〜02:00 タイトル」、時刻の無い日程（`scheduleDate` が日付だけのもの）はタイトルだけにする | マス・ミニカレンダーの印・スマホの一覧が同じ規則で日を決める |
| 出したスケジュールの取得 | 新しい API `/api/sessions/calendar/availability?year&month` と adapter `getCalendarAvailability` を足す。自分の `session_availability_time_blocks` のうち、閲覧者の範囲（`getSessionScope` の ID）にあり、`schedule_phase = ADJUSTING` かつ `session_phase` が開催前のもので、月の範囲と重なるものを返す | 既存の adapter はセッション1件の提出（`schedule/availability/adapter.ts`）と提出の有無（`getSessionActionData`）しか取れない。月の範囲で取る口が無い |
| マイグレーション | 要らない。`(session_id, user_id)`・`(session_id, start_at)` の索引（0012 で作成、0020 で改名）と、参加者・作成者に読める select の RLS（0020・0028）で足りる。ID を 100 件ずつに分け、`.in('session_id')` と `.eq('user_id')` で絞る | `user_id` を先頭にした索引は無いが、範囲の ID で絞れば既存の索引が効く |
| 出したスケジュールのキャッシュ | `sessionListKeys.calendarAvailability(viewerId, year, month)` を足し、スイッチが入っているときだけ取る。カレンダー本体とは別の問い合わせにする | 左の列のミニカレンダーも本体と同じキーを使っている。スイッチを入れない人の分まで取らない。`sessions` の下のキーにするので、提出（`SubmitAvailabilityWorkspace` の `markSessionListsDirty`）のあとに一緒に無効化される |
| スイッチの状態 | URL（nuqs）の `availability`（`parseAsBoolean`、既定は false）に持つ。`history: 'replace'`。`routeState.ts` の `/sessions` で引き継ぐキーに足す | 詳細を開いて戻っても、重ねた状態を保つ。月（`month`）・表示（`view`）と同じ扱いにする |
| スイッチの部品 | `SessionVisibilitySwitch` の「名前＋補足＋`Switch`」の形を `src/components/blocks/LabeledSwitch/` に切り出し、両方で使う。名前は `aria-labelledby`、補足は `aria-describedby` でつなぐ | consistency.md の「表示のオン・オフ」で、セッション作成と同じ部品にすると決まっている。2つ目の使い手ができた |
| 月の移動 | 本体の「前の月」「次の月」と左の列のミニカレンダーは、同じ URL の `month` を動かす（今と同じ）。`history: 'replace'`。範囲の端では `canShiftCalendarMonth` で押せなくする（`aria-disabled`） | 同じ月を見せ続ける。ボタンの名前をミニカレンダーとそろえる（今の「前月」「次月」は変える） |
| 日の選択（`day`） | （決定 Q2）日の選択をやめる。`day` は、ミニカレンダーから来たとき、その日のマスに印（accent の枠）を付けて画面内へスクロールするためだけに使う。日の一覧は出さない | v89 はマスのリンクから直接詳細へ移る |
| 表示の切り替え（`group`）との関係 | （決定 Q3）マスの日程と重ねるスケジュールは `group` に関係なく出す。`group` は右の「この月のセッション」の組だけに効かせる | 日程調整の卓を見ているときこそ、重ねる機能が役に立つ。ミニカレンダーのリンクが `group` を `scheduled` に書き換える処理も要らなくなる |
| 件数が多い日 | （決定 Q4）すべて出し、その週の行の高さを伸ばす（`minHeight` 118 相当、`grid-auto-rows: minmax(..., auto)`）。チップは1行で省略し、`title` は付けない（リンク名で全文が伝わる） | v89 は「件数分すべて」 |
| セマンティクス | `<table>`。`aria-labelledby` で見出し「2026年12月」につなぐ。`<th scope="col">` に曜日（`abbr` で「月曜日」）、`<td>` に日の数字と予定の `<ul>` を入れる。今日の数字には `aria-current="date"`。前後の月のマスは数字だけ（`aria-hidden` はしない） | ミニカレンダー（`MiniCalendar`）も表にしている。ARIA の grid はロービングタブ（矢印キーで動く）が要り、中にリンクがあると重くなる |
| キーボード操作 | Tab はマスの中のリンクを、週ごとに月曜から日曜の順にたどる。予定の無いマスにはフォーカスを止めない。矢印キーの移動は付けない | リンクだけを操作できるようにし、grid にしない |
| リンクの名前 | 見える文字は「13:00 タイトル」。前に見えない文字で日付を足し、「12月5日（土） 13:00 廃線ラストトレイン卓」と読ませる。重ねたチップはリンクにせず、見えない文字で「出したスケジュール」と前置きする | 表の中でも、読み上げで日付と種類が分かるようにする。色と塗り・枠線だけで種類を伝えない |
| 右の列「この月のセッション」 | h2「この月のセッション」。組は既存の名前を使い、「参加予定」（この月に日程がある卓。カレンダー API のデータ）と「日程調整・募集中」（`upcomingListQueryOptions(…, unscheduledGroup)` と既存の `SessionCompactGroup`）にする。どちらの組を出すかは `getUpcomingGroupVisibility(group)` に従う。行は `SessionCompactRow` を使う | consistency.md の「詳細の左の一覧」の行（3段）と同じ。組の名前は一覧のリスト表示とそろえる（モックの「日程が決まった卓」「日程を調整中の卓」は直す。下の「モック側を直す所」） |
| `SessionCompactRow` の型 | props を `UpcomingSession` から、行に要る列だけの Pick に絞る（`actionLabel` は省略できるようにする） | カレンダーの行は `UpcomingSession` を持たない。行の見た目は1つにする |
| リスト表示との切り替え | `UpcomingTab` はカレンダー表示のとき `CalendarView` だけを描く。下に「日程調整・募集中」のカードを出さない | 右の列に移したため |
| PC・タブレットの配置 | `xl`（1280px）以上でマスと右の列を横に並べる（右の列は 340）。それ未満では右の列をマスの下に置く | 一覧の面の幅が 900px を切ると、7列のマスと 340 の列が並ばない |
| スマホの形 | （決定 Q1）`md`（768px）未満では7列のマスを出さず、予定か重ねたスケジュールがある日だけを並べる日ごとの一覧にする。日付は日付ブロック（小）、中身はマスと同じチップ。右の列の「参加予定」の組は出さず（同じ中身になる）、「日程調整・募集中」だけを出す | 390px の7列では1マスが約 50px になり、「13:00 タイトル」が読めない。日付ブロック（小）は consistency.md の形 |
| 表と一覧の出し分け | CSS（`hideBelow`/`hideFrom` 相当）で出し分ける。`useMediaQuery` は使わない | hydration のずれを避ける。`display: none` は読み上げからも消える。テストでは `within` で範囲を絞る |
| 読み込み中 | 初回はマスの枠を出し、`aria-busy` と `SkeletonStatus`「カレンダーを読み込み中」を出す。右の列は `SessionCompactRowsSkeleton`。月を移すあいだは前の月の予定を出さない（今と同じ、`isPlaceholderData` で消す） | 既存の慣習 |
| エラー | カレンダーは `role="alert"`「カレンダーを取得できませんでした。」と「再試行」（今と同じ）。重ねる取得の失敗は、凡例の下に別の alert「出したスケジュールを取得できませんでした。」と「再試行」を出す。スイッチは入ったままにする | どちらが失敗したか分かるようにする |
| 空 | 凡例の下に「この月に日程が決まったセッションはありません」。スイッチが入っていて、この月に出したスケジュールが無ければ「この月に出したスケジュールはありません」。右の「参加予定」の組も同じ文を出す | 予定の無い月でも、表の形は残す |
| 凡例の卓名 | 重ねたスケジュールの卓名を「、」でつなぐ。3卓を超えたら「A、B、C ほか N卓」 | モックは1卓の場合しか描いていない |
| 過去の日 | 今日より前の当月の日は不透明度を下げる。リンクは残す。今日は `today`（サーバーで決め、`nextUpcoming` の `today` と同じもの）で判断する | モックどおり。クライアントの Date を使わない（hydration） |
| 面と色 | マス・チップの色はトークンを使う。無いもの（マスの地 `#f6f8f7` に当たるもの、重ねたチップの枠線）は PandaCSS MCP で探し、無ければ役割名で `semanticTokens.ts` に足す | styling-rules.md |
| 用語 | 参加者の空き時間は「スケジュール」（「出したスケジュール」）、開催日時は「日程」（「日程が決まったセッション」） | terminology.md |

## 要ユーザー判断

2026-12-05 にすべて推奨の案（Q1〜Q4 とも A）に決まった。

| # | 問い | 選択肢 | 推奨 |
|---|---|---|---|
| Q1 | スマホの形 | A. 予定のある日だけの日ごとの一覧（日付ブロック小＋チップ）。B. 7列のマスを残し、マスには印（点）だけを出す。押すと下にその日の一覧を出す（v89 では消した動き）。C. 7列のマスを横にスクロールさせる | A。B は PC と動きが変わり、v89 で消した日の選択が戻る。C は横スクロールが見つけにくい。モックにスマホのボードを足す（下の「モック側を直す所」） |
| Q2 | 日の選択（URL の `day`） | A. `day` は残し、ミニカレンダーから来たときに、その日のマスに印を付けてスクロールするだけにする。B. `day` を消す（ミニカレンダーの日付は `view=calendar&month=` だけにする） | A。スマホの日ごとの一覧では、押した日まで自動で動くと探さずに済む。PC で要らないと判断するなら B（原則2）で、`searchParams.ts`・`routeState.ts`・`SessionsSidePanel` から `day` を消す |
| Q3 | 表示の切り替え（すべて・参加予定・日程調整・募集中）とカレンダー | A. マスは常に日程を出し、切り替えは右の列だけに効かせる。B. 今と同じく「日程調整」「募集中」ではマスの日程を出さない | A。日程調整中の卓を見ているときに、重ねる機能がいちばん役に立つ。B なら、マスが空になる理由を文で出す必要がある |
| Q4 | 件数が多い日 | A. すべて出して行を伸ばす。B. 3件まで出し、残りは「ほか N件」（押すと右の列のその日の行へスクロール）。C. マスの中だけスクロールさせる | A（v89 どおり）。重ねたスケジュールが毎日3件ほど出ても週の行が伸びるだけで、操作は増えない。C はマスの中のスクロールに気づきにくい |

## 前提条件

- `sessions-mock-redesign.md` の一覧の Batch（左の列・`SessionsSidePanel`・`MiniCalendar`）がコミット済みであること。
- DB の変更は無い。`src/db/types.ts` の再生成も要らない。
- トークンは PandaCSS MCP で既存のものを探してから足す。
- Q1〜Q4 は決定済み（すべて A）。

---

## Batch 1: カレンダーのデータをセッション単位・時刻つきにする

API の形を変え、日への振り分けを純関数にする。今のカレンダーの見た目は変えずに、新しい形に合わせる（動いているものを壊さない）。

### Step 1-1. 型と adapter

- 対象ファイル: `src/app/(main)/sessions/interface.ts`、`src/app/(main)/sessions/adapter.ts`
- `CalendarSession` を `Pick<MySessionWithRole, 'gameSessionId' | 'sessionName' | 'sessionPhase' | 'schedulePhase' | 'scheduleDate' | 'scenario' | 'scheduleTimeBlocks' | 'myRole' | 'isOrganizer' | 'isHost'>` にする。`CalendarData = { sessions: CalendarSession[] }` にし、`unscheduledSessions` を消す。
- `getCalendarSessions`: 候補 ID の集め方（確定ブロックか `schedule_date` が範囲に重なるもの）はそのままにする。select に `schedule_phase`・`scenario:scenarios(name, system:scenario_systems(name))` を足し、日ごとの展開をやめて1件1行で返す。`scheduleTimeBlocks` には、月の範囲（`instantStart`〜`instantEnd`）と重なるブロックだけを入れる。`myRole` は `getUpcomingSessions` と同じく、キーパーなら `KEEPER` にする。`isOrganizer` は `managedRoles` から取る。

### Step 1-2. 日への振り分け（純関数）

- 新規: `src/app/(main)/sessions/calendarMonth.ts`
  - `getCalendarWeeks(year, month, today)`: 要る週の数（4〜6）のマス（`dateKey`・`day`・`isCurrentMonth`・`isToday`・`isPast`）。
  - `getCalendarSessionEntries(sessions, range)`: `Map<dateKey, { gameSessionId; title; timeLabel: string | null; startsAt }[]>`。開始の日は開始時刻、またいだ日は「〜HH:MM」、日付だけの日程はラベル無し。同じ日の中は時刻順に並べる。
  - `getCalendarMarkedDates(sessions, range)`: ミニカレンダーの印の日付。
- JST の扱いは `calendarRange.ts` の `getCalendarBlockDays`・`getCalendarRange` と `sessionSchedule.ts` の `toSessionSchedule` を使い、新しく書かない。
- 新規テスト: `src/app/(main)/sessions/__tests__/calendarMonth.test.ts`（月曜始まり、5行と6行の月、日をまたぐブロック、日付だけの日程、範囲の外のブロック、同じ日の並び、今日・過去）。

### Step 1-3. 使っている所を追随させる

- `src/app/(main)/sessions/_components/SessionsBrowse/useSessionsSidePanel.ts`: `selectMarkedDates` を `getCalendarMarkedDates` に置き換える。
- `src/app/(main)/sessions/_components/CalendarView/CalendarView.tsx`: 日ごとの Map を `getCalendarSessionEntries` から作る（見た目は Batch 4 で作り直す）。
- `src/app/(main)/sessions/__tests__/adapterWorkspace.test.ts`（`getCalendarSessions` の期待を1件1行・ブロックつきに直す）、`src/app/(main)/sessions/__tests__/adapter.test.ts`（DB 結合テストの `scheduleDate` の見方）、`src/app/(main)/sessions/_components/__tests__/CalendarView.test.tsx`（返す JSON の形）。
- Story: `src/app/(main)/sessions/SessionsPage.stories.tsx` の fetcher が返す `/api/sessions/calendar` の形を新しい形にする（カレンダーの UI の Story は Batch 4 で作る）。

### Review Checkpoint: Batch 1

- [ ] `pnpm check` 通過
- [ ] `pnpm vitest --maxWorkers=2 "src/app/(main)/sessions"` 通過
- [ ] `/review-diff`（9ファイル前後のため必須）
- [ ] 指摘修正
- [ ] コミット（`refactor(sessions): カレンダーの取得をセッション単位にし、日への振り分けを純関数にする`）

## Batch 2: 出したスケジュールを月の範囲で取る

### Step 2-1. adapter

- 対象ファイル: `src/app/(main)/sessions/adapter.ts`、`src/app/(main)/sessions/interface.ts`
- 型 `CalendarAvailabilityBlock = { gameSessionId; sessionName; startAt; endAt }`、`CalendarAvailabilityData = { blocks: CalendarAvailabilityBlock[] }` を足す。
- `getCalendarAvailability(userId, year, month)`: `isCalendarMonthInRange` で月を確かめる → `getSessionScope` の ID → `chunkIds` ごとに `session_availability_time_blocks` を `select('availability_time_block_id, session_id, start_at, end_at, session:game_sessions!inner(session_name, schedule_phase, session_phase)')`、`.in('session_id', chunk)`、`.eq('user_id', userId)`、`.lt('start_at', instantEnd)`、`.gt('end_at', instantStart)`、`.eq('session.schedule_phase', 'ADJUSTING')`、`.in('session.session_phase', upcomingSessionPhases)` で取る。`SCOPE_PAGE_SIZE` でページを送り、`start_at` → ID の順に並べる。
- テスト: `src/app/(main)/sessions/__tests__/adapterWorkspace.test.ts` に、絞り込み（自分の行だけ・調整中だけ・範囲）、空の範囲、エラーを足す。

### Step 2-2. API とキャッシュ

- 新規: `src/app/api/sessions/calendar/availability/route.ts`（`calendarQuerySchema` を使う。400 / 401 / 500、`Cache-Control: private, no-store`）。新規テスト: `src/app/api/sessions/calendar/availability/__tests__/route.test.ts`（`upcoming/__tests__/route.test.ts` の書き方に合わせる）。
- `src/app/(main)/sessions/listQueries.ts`: `sessionListKeys.calendarAvailability`、`buildCalendarAvailabilityUrl`、`calendarAvailabilityQueryOptions`（閲覧者が変わったら前の結果を引き継がない。`keepPreviousViewerData` を使う）。テスト: `__tests__/listQueries.test.ts`。

### Step 2-3. URL の状態

- `src/app/(main)/sessions/searchParams.ts`: `upcomingSearchParamsParsers` に `availability: parseAsBoolean.withDefault(false)` を足す。
- `src/app/(main)/sessions/routeState.ts`: `/sessions` の `PARAMS` に `availability` を足す。
- テスト: `__tests__/searchParams.test.ts`、`__tests__/routeState.test.ts`（詳細へのリンクと復帰先 `resolveSessionDetailReturnTo` で `availability` が残ること）。
- Story: UI の変更は無い。`SessionsPage.stories.tsx` の fetcher に `/api/sessions/calendar/availability` の返事（調整中の卓1つ、日をまたぐブロックを含む）を足す。

### Review Checkpoint: Batch 2

- [ ] `pnpm check` 通過
- [ ] `pnpm vitest --maxWorkers=2 "src/app/(main)/sessions" src/app/api/sessions` 通過
- [ ] `/review-diff`（必須）
- [ ] 指摘修正
- [ ] コミット（`feat(sessions): 出したスケジュールを月の範囲で取る API を足す`）

## Batch 3: 表示のオン・オフの部品を共通にする

### Step 3-1. LabeledSwitch

- 新規: `src/components/blocks/LabeledSwitch/LabeledSwitch.tsx`・`styles.ts`・`index.ts`・`LabeledSwitch.stories.tsx`（`Blocks/LabeledSwitch`。既定・オン・補足なし・押せない・長い名前・スマホ）・`LabeledSwitch.test.tsx`（`role="switch"` の名前と説明、切り替え）。
- props: `label`、`description?`、`checked`、`onCheckedChange`、`disabled?`、`appearance?`（`SessionVisibilitySwitch` の `default | setting` を引き継ぐ）。中の `Switch`（`src/components/elements/switch`）に `ariaLabelledBy`・`ariaDescribedBy` を渡す。

### Step 3-2. SessionVisibilitySwitch を載せ替える

- `src/components/blocks/SessionVisibilitySwitch/SessionVisibilitySwitch.tsx`・`styles.ts`: 中身を `LabeledSwitch` にする。見た目と名前は変えない。今の Story と、`sessions/new` の `SessionForm.test.tsx`・`BasicInfoSection` の動きが変わらないことを確かめる。

### Review Checkpoint: Batch 3

- [ ] `pnpm check` 通過
- [ ] `pnpm vitest --maxWorkers=2 src/components/blocks/LabeledSwitch "src/app/(main)/sessions/new" "src/app/(main)/sessions/[id]"` 通過
- [ ] `/review-diff`（ファイル数が5を超えたら）
- [ ] コミット（`refactor(ui): 名前つきのスイッチを LabeledSwitch に切り出す`）

## Batch 4: マス・凡例・重ねる切り替え（PC の表）

### Step 4-1. CalendarView を入れ物と表示に分ける

- `src/app/(main)/sessions/_components/CalendarView/CalendarView.tsx`: URL（`month`・`availability`・`day`）、2つの問い合わせ、月の移動を持つ入れ物にする。`sessions`・`remote` の props を消す（本番は常に `sessions={[]}` で取得していた。テストと Story は fetcher で渡す）。日の選択（押すと下に一覧）を消す。
- 見出しの行: h2「2026年12月」、`LabeledSwitch`（名前「出したスケジュールを重ねる」、補足「日程を調整中の卓に出した空き時間」）、区切り、「前の月」「次の月」（`IconButton`、範囲の端では `aria-disabled`）。

### Step 4-2. 表とマス

- 新規: `_components/CalendarView/CalendarMonthTable.tsx`（`<table>`・曜日の `<th>`・週の `<tr>`）、`_components/CalendarView/CalendarDayCell.tsx`（数字、日程のリンク「13:00 タイトル」、重ねたチップ、見えない日付の前置き、前後の月・過去・今日・`day` の印）。
- リンクは `/sessions/{id}{listQuery}`（`toListQuery` で `view`・`month`・`availability` を引き継ぐ）。`prefetch={false}`（マスの数だけ先読みしない）。
- `_components/CalendarView/styles.ts` を作り直す（`.cell` のホバーの枠、チップの塗りと枠線、行の伸び方）。

### Step 4-3. 凡例・空・読み込み中・エラー

- 新規: `_components/CalendarView/CalendarLegend.tsx`（塗りと枠線の見本は `aria-hidden`、文字で種類を伝える）。
- 状態の文と alert は決定事項の「読み込み中」「エラー」「空」のとおりにする。

### Step 4-4. テストと Story

- `src/app/(main)/sessions/_components/__tests__/CalendarView.test.tsx` を書き直す: 5行と6行の月、表の見出し、リンクの名前（日付つき）と href、時刻のラベル、すべての件数が出ること、前後の月に予定を出さないこと、スイッチで重ねる問い合わせが始まり URL に `availability=true` が付くこと、凡例の卓名（3卓を超えたとき）、重ねる取得の失敗と再試行、月の移動で前の月の予定を出さないこと（今あるテストを引き継ぐ）、一覧が隠れている間は取らないこと（`isListVisible`）。
- `_components/CalendarView/CalendarView.stories.tsx`（`Pages/Sessions/一覧/Components/CalendarView`）: 既定、重ねた状態、件数が多い日、日をまたぐ日程、空、読み込み中、取得失敗、重ねる取得の失敗。fetcher で返し、`NuqsTestingAdapter` で URL を渡す。PC の Story はこの Batch、スマホは Batch 6 で足す。

### Review Checkpoint: Batch 4

- [ ] `pnpm check` 通過
- [ ] `pnpm vitest --maxWorkers=2 "src/app/(main)/sessions/_components"` 通過
- [ ] `/review-diff`（必須）
- [ ] 指摘修正
- [ ] コミット（`feat(sessions): カレンダーのマスに日程を時刻つきで出し、出したスケジュールを重ねられるようにする`）

## Batch 5: 右の「この月のセッション」

### Step 5-1. 行の型を絞る

- `src/app/(main)/sessions/_components/SessionCompactList/SessionCompactRow.tsx`: `session` の型を行に要る列の Pick にする（`actionLabel` は省略可。無いときは状態の名前を出す）。`sessionCardLabels.ts` の引数の型も同じ Pick に絞る。
- テスト: `SessionCompactList.test.tsx` が通ること。`SessionCompactRow.stories.tsx` に「カレンダーの行」を足す。

### Step 5-2. CalendarMonthSessions

- 新規: `_components/CalendarView/CalendarMonthSessions.tsx`（`aside`、h2「この月のセッション」）。
  - 「参加予定」の組: カレンダーのデータから、この月に日程がある卓を最初の日の順に並べ、`SessionCompactRow` で出す。日付ブロックは月の中の最初の日にする。
  - 「日程調整・募集中」の組: `upcomingListQueryOptions(viewerId, upcomingSort, unscheduledGroup)` を `useInfiniteQuery` で取り、既存の `SessionCompactGroup` に渡す（「さらに読み込む」・エラー・空も既存のまま）。
  - 組を出すかどうかは `getUpcomingGroupVisibility(group)` に従う。
- `CalendarView.tsx` で表と並べる（`xl` 以上で横、未満で縦）。

### Step 5-3. UpcomingTab

- `src/app/(main)/sessions/_components/UpcomingTab/UpcomingTab.tsx`: カレンダー表示のときは `CalendarView` だけを描く。
- テスト: `_components/__tests__/UpcomingTab.test.tsx`（カレンダー表示でカードの組を出さないこと）、`CalendarView.test.tsx`（右の列の組・行のリンク・`group` での出し分け）。
- Story: `CalendarView.stories.tsx` に「日程調整・募集中が多い」「日程調整・募集中の取得失敗」を足す。`UpcomingTab.stories.tsx` にカレンダー表示を足す。

### Review Checkpoint: Batch 5

- [ ] `pnpm check` 通過
- [ ] `pnpm vitest --maxWorkers=2 "src/app/(main)/sessions/_components"` 通過
- [ ] `/review-diff`（必須）
- [ ] 指摘修正
- [ ] コミット（`feat(sessions): カレンダー表示の右に「この月のセッション」を出す`）

## Batch 6: スマホの形・日の印・ページの Story

### Step 6-1. スマホの日ごとの一覧（Q1 が A の場合）

- 新規: `_components/CalendarView/CalendarAgenda.tsx`（`md` 未満。予定か重ねたスケジュールがある日だけを `<ol>` で並べる。各日は `DateBlock size="small"` と、マスと同じチップのリスト。見出しは無く、日付ブロックの読み上げで日付を伝える）。
- 何も無い月は、空の文だけを出す。
- スマホでは右の列の「参加予定」の組を出さない。

### Step 6-2. 日の印とミニカレンダー（Q2 の答えに合わせる）

- A の場合: `CalendarView` が `day` のマス（スマホではその日の行）に印を付け、初回の描画で `scrollIntoView({ block: 'nearest' })` を呼ぶ。月を移したら `day` を消す（今と同じ）。
- `src/app/(main)/sessions/_components/SessionsSidePanel/SessionsSidePanel.tsx`: Q3 が A なら、`getDateHref` で `group` を書き換える処理を消す。
- テスト: `SessionsSidePanel.test.tsx`、`CalendarView.test.tsx`（印とスクロール）。

### Step 6-3. ページ全体の Story と Storybook のテスト

- `src/app/(main)/sessions/SessionsPage.stories.tsx` に足す: `カレンダー表示`、`カレンダー表示（スマホ）`、`出したスケジュールを重ねた状態`（PC・スマホ）、`カレンダーが空`（PC・スマホ）、`カレンダーの読み込み中`（PC・スマホ）、`カレンダーの取得失敗`（PC・スマホ）。URL は `nextjs.navigation` の searchParams で `view=calendar` を渡す。
- `CalendarView.stories.tsx` にスマホの Story（`（スマホ）`）を足す。
- `.storybook/tests/pages.spec.ts` の「カレンダー切り替えもStoryのモックで完結する」を直す（「次月」→「次の月」。ミニカレンダーと同じ名前になるので、本体の region に絞る。重ねるスイッチを入れても外への通信が無いこと）。

### Review Checkpoint: Batch 6

- [ ] `pnpm check` 通過
- [ ] `pnpm vitest --maxWorkers=2 "src/app/(main)/sessions"` 通過
- [ ] Storybook のテスト（`.storybook/tests/pages.spec.ts`）通過
- [ ] `/review-diff`（最終 Batch のため必須。計画全体を見る）
- [ ] 指摘修正
- [ ] コミット（`feat(sessions): スマホのカレンダーを日ごとの一覧にし、ページの Story を足す`）

---

## モック側を直す所

モックのボード（SessionsMain のカレンダー表示）を直すときは `mock-design` スキルで直し、`consistency.md` も合わせる。

1. 右の列の組の名前: 「日程が決まった卓」「日程を調整中の卓」を、一覧の組と同じ「参加予定」「日程調整・募集中」にする（同じ意味は同じ表示）。
2. 組の件数: 見出しの横の件数がただの文字になっている。件数バッジ（地 `#e5eae7`）にそろえるか、詳細の左の一覧と同じ形にする。
3. 重ねたチップの卓名: チップは短い名前「夜明けの図書館」、凡例は「夜明けのない図書館 タイマン」で食い違っている。本当の名前を入れ、CSS で省略する。
4. チップの並び: 日程は「13:00 タイトル」（時刻が先）、重ねたスケジュールは「卓名 20:00〜24:00」（名前が先）になっている。意味が違うので分けてもよいが、そろえるなら「20:00〜24:00 卓名」にする。決めた形を `consistency.md` に書く。
5. 今日の位置: 「次の開催まで 7日」（12月5日まで7日なので今日は11月28日）なのに、マスでは12月1日を過去として薄くしている。今日を1つに決め、薄くする規則（今日より前の当月の日）を書く。
6. スイッチの名前: `aria-labelledby="l-avail"` が名前と補足の両方を含んでいる。名前は `aria-labelledby`、補足は `aria-describedby` に分ける（consistency.md の「表示のオン・オフ」もそう書く）。
7. マスのセマンティクス: `div role="group" aria-label="12月5日 日程1件"` を、ミニカレンダーと同じ表（`th` に曜日、`td` に日）にする。日程のリンクの名前に日付を含める（「12月5日（土） 13:00 …」）。
8. 足りないボード: スマホのカレンダー表示（日ごとの一覧）、読み込み中・取得失敗・空、重ねる取得の失敗、件数の多い日。

## 調査で分かったこと

- `getCalendarSessions` は今、確定ブロックを日ごとに展開した行を返していて、開始時刻もシステム名も持たない。`unscheduledSessions` はいつも `[]`。
- `UpcomingTab` はカレンダー表示でも、`unscheduledGroup` のカード（`UpcomingSessionGroup`）をカレンダーの下に描いている。
- `CalendarView` は本番では `sessions={[]} remote` で使われ、`sessions`/`remote` の props はテストと Story のためだけにある。
- 左の列の `useSessionsSidePanel` も同じ `calendarQueryOptions` を使っている。そのため API の形を変えると、印の日付の取り方も変わる（Batch 1 に入れた）。
- `session_availability_time_blocks` には `(session_id, user_id)`・`(session_id, start_at)`・`(session_id, end_at)` の索引と、作成者・参加者が読める select の RLS がある。新しいマイグレーションは要らない。
- `.storybook/tests/pages.spec.ts` が本体の「次月」ボタンを名前で探している。ミニカレンダーは既に「前の月」「次の月」なので、名前をそろえたら範囲を絞る必要がある。

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---|---|
| `src/app/(main)/sessions/calendarMonth.ts` | 週のマスと、日ごとの日程・印の振り分け（純関数） |
| `src/app/(main)/sessions/__tests__/calendarMonth.test.ts` | 上のテスト |
| `src/app/api/sessions/calendar/availability/route.ts` | 出したスケジュールの月の範囲の API |
| `src/app/api/sessions/calendar/availability/__tests__/route.test.ts` | 上のテスト |
| `src/components/blocks/LabeledSwitch/LabeledSwitch.tsx`・`styles.ts`・`index.ts`・`LabeledSwitch.stories.tsx`・`LabeledSwitch.test.tsx` | 名前と補足つきのスイッチ |
| `src/app/(main)/sessions/_components/CalendarView/CalendarMonthTable.tsx` | 月の表 |
| `src/app/(main)/sessions/_components/CalendarView/CalendarDayCell.tsx` | 1日のマス |
| `src/app/(main)/sessions/_components/CalendarView/CalendarLegend.tsx` | 凡例 |
| `src/app/(main)/sessions/_components/CalendarView/CalendarMonthSessions.tsx` | 右の「この月のセッション」 |
| `src/app/(main)/sessions/_components/CalendarView/CalendarAgenda.tsx` | スマホの日ごとの一覧（Q1 が A の場合） |

### 変更ファイル

| ファイル | 変更内容 |
|---|---|
| `src/app/(main)/sessions/interface.ts` | `CalendarSession`・`CalendarData` の形、出したスケジュールの型 |
| `src/app/(main)/sessions/adapter.ts` | `getCalendarSessions` を1件1行・ブロックつきにする。`getCalendarAvailability` を足す |
| `src/app/(main)/sessions/listQueries.ts` | 出したスケジュールのキー・URL・問い合わせ |
| `src/app/(main)/sessions/searchParams.ts` | `availability` |
| `src/app/(main)/sessions/routeState.ts` | `/sessions` で引き継ぐキーに `availability` |
| `src/app/(main)/sessions/_components/CalendarView/CalendarView.tsx`・`styles.ts`・`CalendarView.stories.tsx` | 作り直す |
| `src/app/(main)/sessions/_components/UpcomingTab/UpcomingTab.tsx`・`UpcomingTab.stories.tsx` | カレンダー表示ではカードを出さない |
| `src/app/(main)/sessions/_components/SessionCompactList/SessionCompactRow.tsx`・`SessionCompactRow.stories.tsx` | 行の型を絞る |
| `src/app/(main)/sessions/sessionCardLabels.ts` | 引数の型を絞る |
| `src/app/(main)/sessions/_components/SessionsBrowse/useSessionsSidePanel.ts` | 印の日付を `calendarMonth.ts` から取る |
| `src/app/(main)/sessions/_components/SessionsSidePanel/SessionsSidePanel.tsx` | ミニカレンダーのリンク（Q2・Q3 による） |
| `src/components/blocks/SessionVisibilitySwitch/SessionVisibilitySwitch.tsx`・`styles.ts` | `LabeledSwitch` に載せ替える |
| `src/app/(main)/sessions/SessionsPage.stories.tsx` | API の形、カレンダー表示の Story |
| `src/app/(main)/sessions/_components/__tests__/CalendarView.test.tsx`・`UpcomingTab.test.tsx` | 書き直し・追随 |
| `src/app/(main)/sessions/__tests__/adapterWorkspace.test.ts`・`adapter.test.ts`・`listQueries.test.ts`・`searchParams.test.ts`・`routeState.test.ts` | 追随・追加 |
| `src/app/(main)/sessions/_components/SessionsSidePanel/SessionsSidePanel.test.tsx` | 追随 |
| `.storybook/tests/pages.spec.ts` | ボタンの名前と範囲 |
| `src/styles/semanticTokens.ts` | 無ければ、マスの地と重ねたチップの枠のトークン |

## 検証方法

### 自動テスト

```bash
pnpm check
pnpm vitest --maxWorkers=2 "src/app/(main)/sessions" src/app/api/sessions src/components/blocks/LabeledSwitch src/components/blocks/SessionVisibilitySwitch
pnpm exec playwright test .storybook/tests/pages.spec.ts
pnpm exec playwright test e2e/auth/sessions.spec.ts e2e/auth/session-routing.spec.ts
```

### 手動テスト

- [ ] PC（1920px）で `/sessions?view=calendar` を開き、モックと並べて、マス・凡例・スイッチ・右の列の配置と大きさが合っていること
- [ ] マスの「13:00 タイトル」を押すと詳細へ移り、「一覧に戻る」で同じ月・同じスイッチの状態に戻ること
- [ ] 日をまたぐ日程が2日に出て、翌日が「〜HH:MM」になっていること
- [ ] スイッチを入れると、日程を調整中の卓に出したスケジュールだけが枠線のチップで重なり、凡例に卓名が出ること。日程が確定した卓、他人のスケジュールは出ないこと
- [ ] スケジュールを提出・変更して一覧に戻ると、重ねた内容が新しくなっていること
- [ ] 前の月・次の月で、左のミニカレンダーと本体が一緒に動くこと。1900年1月・2100年12月の端で押せないこと
- [ ] スクリーンリーダー（NVDA など）で、表の見出し、リンクの名前に日付が入ること、スイッチの名前と補足が読まれること
- [ ] Tab がリンクだけを週の順にたどり、予定の無いマスに止まらないこと。フォーカスリングが見えること
- [ ] タブレット（1024px）で右の列がマスの下に回ること。スマホ（390px）で日ごとの一覧になり、横スクロールが出ないこと
- [ ] ミニカレンダーの日付を押すと、その日のマス（スマホでは行）に印が付き、見える位置まで動くこと（Q2 が A の場合）
- [ ] 1日に5件以上ある日で、行が伸びてすべて読めること（Q4 が A の場合）
- [ ] 文言で「スケジュール」（参加者の空き時間）と「日程」（開催日時）が混ざっていないこと
