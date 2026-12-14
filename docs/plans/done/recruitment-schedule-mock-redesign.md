# 募集とスケジュール4画面をモック（淡い緑）に合わせる

## Context

ユーザーがデザインモック「画面モック（フロストトーン）」に4画面（`RecruitMain` / `RecruitDetail` / `ScheduleSubmit` / `ScheduleConfirm`）を足した。これを実アプリに反映する。トーン（淡い緑・OKLCH 色相155・ボーダーレス＋影・左に絞り込みや縮めた一覧の 312px 列）は、反映済みのシナリオ一覧・詳細（`ScenarioListPanel` / `ScenarioFilters` / `ScenarioCompactPane`）と同じにする。

現状の課題:
- 募集一覧（`/recruitments`）は `sessions/_components/PublicTab` と `SearchPanel` をそのまま使っている（開閉式の詳細フィルター、Select の並び替え、2列のカード）。モックは「左に常設の絞り込み＋右に1列の横長カード」。
- 募集詳細（`/recruitments/[id]`）はセッション詳細と同じ `SessionDetailContent`。参加申請はフッターのボタンからダイアログ（`ParticipationRequestDialog`）。モックは参加者でない人に向けて右に申請カードを常に出し、本文に「参加までの流れ」を置く。
- スケジュールの提出（`/sessions/[id]/schedule/availability`）と日程の確定（`/schedule/confirm`）は、カレンダーの印が生の16進色の点だけ。保存・確定のボタンはスマホ用の下のバーにしか無く、E2E はビューポートを切り替えて押している。他の人のスケジュールは時間帯ごとの一覧で、モックの「人ごと・未提出の表示」「日ごとのタイムライン」が無い。

範囲: 上の4画面と、それに伴う公開範囲の編集（Batch 8）。

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| 対象外 | TimeInput / TimeDial（時計型の入力）は対象外 | ユーザー判断（2026-11-28） |
| 時刻の単位 | 30分単位のまま。`hasThirtyMinuteBoundary`、DB の `*_30min_boundary_check` 制約（migration 0020）、おすすめ候補の算出（`src/lib/availability/recommendation.ts`）は変えない | 範囲外。モックの「30分単位 / 日跨ぎ可」とも一致 |
| 時間帯の入力部品 | `AvailabilityTimeBlockEditor`（datetime-local 2つ）を残し、開始・終了それぞれに「−30分」「+30分」のボタンを足す。見出し「{日付}に追加」、ボタン「スケジュールを追加」 | ユーザー判断（±30分ボタンを足す） |
| スキーマ | 変えない。初心者歓迎＝`game_sessions.is_beginner_friendly`、募集文＝`session_description`、残り席＝`remaining_seat_count`、並び替え（開催日／新着／残り席）＝既存の `publicSort`（`date_asc`/`created_desc`/`seats_desc`）。一覧 API の select に2列を足すだけ | すべて既にある |
| キーワード検索 | 対象をセッション名・募集文に広げる（モックどおり）。今のシナリオ名の一致も残す。プレースホルダーは「セッション名・募集文・シナリオ名」 | ユーザー判断。adapter の条件の変更だけで DB は変えない |
| 状態の絞り込み | 募集中・準備中の2つ。補足文は「参加を申請できる」「募集を締め切り、準備中」。モックの「補欠・追加募集」は、準備中は申請できない今の仕様と食い違うので使わない | ユーザー判断 |
| 主催者・参加確定者の遷移 | 主催者と参加が確定した人は、募集一覧のカードや `/recruitments/[id]` から `/sessions/[id]`（セッション詳細）へ行く。`RecruitmentDetailRoute` でその人の役割を見て `redirect` する（直接 URL を開いた場合も同じ）。参加者でない人（申請中・未ログインを含む）はモックの募集詳細を開く | ユーザー判断 |
| 募集内容の編集 | 個別の編集画面は作らない。セッション詳細の基本情報の編集で、募集に関わる項目をすべて変えられるようにする。今の編集フォームに無い「フォロワー限定公開」（`visibility`）を足す（Batch 8）。セッション名・募集文・定員・初心者歓迎・シナリオは既に編集でき、ツールは `ToolsSection`、日程は日程の確定で変える | ユーザー判断（詳細で全部変えられるなら画面追加は不要） |
| 文言「通知が届き」 | 申請後の案内に使わない。「承認されると、このセッションが『セッション』の参加予定に入ります」にする | 参加の承認は通知を作らない。無い機能を書かない |
| 一覧の絞り込み | PC（2ペインの基準幅 1072px 以上）は左に常設し、操作した時点で反映する（`ScenarioFilters` と同じ）。狭い画面は「絞り込み」ボタンからシート。キーワードは Enter で確定。値は既存の `publicSearchParamsParsers` の URL 状態と RHF＋Zod（`searchFormSchema`）で扱う | シナリオ一覧と操作を揃える。form-rules |
| 並び替え | Select をやめ、既存の `toggle-group`（Ark UI、単一選択）で3つのボタンにする | 既存部品で足りる |
| ゲームシステム・状態 | システムは既存の `Chip`（`selected` で aria-pressed）。状態は既存のチェックボックス部品に補足文を添える | 原則6 |
| 募集の部品の置き場 | 募集専用の UI は `src/app/(main)/recruitments/_components/` に移す。使われなくなる `PublicTab` / `SearchPanel` / `SessionCard` の public バリアント / `SessionList` の public バリアント / `EmptyState` の `public` は同じ計画の中で削除する。取得層（`sessions/adapter.ts`・`listQueries.ts`・`searchParams.ts`・`/api/sessions/search`）は共有のまま | 原則1・5 |
| 募集詳細の作り | `/recruitments/[id]` 専用の `RecruitmentDetailContent` を作る。`/sessions/[id]` の `SessionDetailContent` は変えない（Batch 8 の公開範囲を除く） | 見る人も目的も違う |
| 参加申請 | 募集詳細では右のカードの中で直接申請する。`/sessions/[id]` に残るダイアログとは参加タイプの選択肢の定義を共通化する。GM がいない募集では今と同じく「GM」の選択肢も出す | 2つ目の使い手ができたので共通化（原則2）。既存の挙動を壊さない（原則3） |
| 申請の楽観的更新 | 送信した時点で `useOptimistic` で「承認をお待ちください」に切り替え、失敗したら戻してエラーを出す。取り消しは既存の `CancelApplicationDialog`（確認つき） | react-rules |
| スケジュールの対象者 | 「確定済みの参加者＋主催者（参加者でなければ KEEPER 扱い）」を純関数 `buildScheduleMembers` にまとめ、提出画面・確定画面・おすすめ候補で同じものを使う | おすすめ候補は主催者を補っているのに、提出画面の adapter は主催者のスケジュールを落としている。食い違いをなくす |
| カレンダーの日の表示 | `ScheduleCalendar` の `markers`（生の16進色の点）を `days`（濃さの段階 0〜3＋セル内の短文＋読み上げ用の説明）に置き換え、色はトークンで指定する。日の描画は react-day-picker の `components.DayButton` を差し替える | styling-rules。既存の依存で描ける |
| 濃さの段階 | 提出画面: 自分の提出あり＝白い面、他の人2人以上＝2、1人＝1。確定画面: その日に参加できる必須参加者が「全員」＝3、「半数以上」＝2、「1人以上」＝1。凡例は「1人以上／半数以上／全員」 | 人数によらない段階にする |
| 日ごとのタイムライン | 確定画面に「{日付}の参加できる時間」を足す。表示範囲は既定で 12:00〜翌2:00。はみ出すときは2時間単位で広げる（最大 0:00〜翌6:00）。先頭に「全員（必須）」の帯（必須参加者の共通部分）、続けて1人1行の帯。帯は CSS の絶対配置 | 既存の部品に無い。表示だけなので自作 |
| おすすめ候補の表示 | グループの見出しをやめ、今の並び順のまま1列。カバレッジは「必須参加者 a/b」（見学者がいれば「・見学 c/d」）。補足は既存の `reasonLabels` を「・」でつなぐ | モックの見た目 |
| 他の人のスケジュール（提出画面） | 人ごとの面にし、選んだ日の時間帯をチップで出す。チップは今の「クリックで自分のスケジュールに追加／解除」を保ったボタン（aria-pressed）。「この日は参加できる時間がありません」「まだ提出していません」を出す | 動いているコピー機能は壊さない |
| 日程の自由追加 | 日程の確定の「日程を追加」は残し、タイムラインの下に置く | 既存機能を壊さない（モックに無いだけ） |
| 保存バー・確定バー | `SelectedTimeBlocksStickyBar` を PC でも出す（作業面の下に固定し、「キャンセル」リンクも置く）。PC の列の中にある重複した保存ボタンは消す | モックの保存バー。E2E のビューポート切り替えをなくす |
| ページの見出し | `PageHeader` に省略可能な `backLabel`（セッション名を戻るリンクの文字にする）と `description` を足す。h1 は「スケジュールの提出」「日程を確定する」 | 共通部品はバリアントで表す |
| アニメーション | 既存のスライドイン・ホバーの遷移はそのまま。`prefers-reduced-motion` で止める分岐は書かない | ユーザーの方針 |
| 用語 | 参加者個人の空き時間＝「スケジュール」、セッションの開催日時＝「日程」 | terminology.md |

## 画面ごとのモックと実装の差

### 募集一覧（RecruitMain）

| 観点 | モック | 現在の実装 | 対応 |
|------|------|------|------|
| レイアウト | 左に「絞り込み」の列（312px）を常設、右に一覧 | 一覧の面の中に開閉式の詳細フィルター | 左列を常設。狭い画面はシート（B2・B3） |
| 見出し | h1「募集」・補足・件数「N件」・並び替えの3連ボタン | h1・補足・作成 CTA・「N件の募集」・Select | 件数「N件」（aria-live）と toggle-group。CTA は残す（B3） |
| 適用中の条件 | 外せるチップ（aria-label「〜の条件を外す」） | 無い | 足す（B2・B3） |
| 絞り込みの項目 | キーワード・状態・ゲームシステム・開催日（から／まで＋補足）・条件をクリア | キーワード・状態4つ・システム・開催日 | 項目は publicSearchParamsParsers と同じ。状態は2つ（B2） |
| カード | 1列の横長。日付ブロック、バッジ、タイトル、募集文2行、GM、所要時間、残り席 | 2列 | `RecruitmentCard` を新規（B1） |
| 空の状態 | 「条件に合う募集はありません」＋補足 | `EmptyState type="public"` | 新しい文言（B3） |

### 募集詳細（RecruitDetail・参加者でない人の視点）

| 観点 | モック | 現在の実装 | 対応 |
|------|------|------|------|
| 左の列 | 縮めた一覧（h2「募集」・条件の要約・絞り込み・行、開いている行は aria-current） | 一覧そのまま | `RecruitmentCompactList`（B5） |
| 本文の先頭 | バッジ、h1、GM、シナリオ、募集開始日 | セッション詳細と同じ | 作り直す（B7） |
| 要点 | 開催日・時刻／空き／プレイ時間／ツール | 基本情報のセクション | 要点の面（B7） |
| セクション | 募集文・参加者（空き席の枠）・参加までの流れ | 基本情報など6つ | 3つにする（B7） |
| 右の列 | 申請カード→申請後は「承認をお待ちください」と「申請を取り消す」、その下に目次 | フッター→ダイアログ | `RecruitmentApplyCard`（B6）。目次は `SectionToc`（B7） |
| 主催者・参加確定者 | （モックに無い） | セッション詳細 | `/sessions/[id]` へ redirect（B7） |

### スケジュールの提出（ScheduleSubmit）

| 観点 | モック | 現在の実装 | 対応 |
|------|------|------|------|
| 見出し | 「← セッション名」、h1「スケジュールの提出」、補足 | 戻るアイコン＋h1 | `PageHeader` のバリアント（B10） |
| 作業面 | カレンダーと「{日付}に追加」の面が横並び、右に他の人（360px） | 左列にカレンダーと一覧、右に側面 | 組み直す（B10・B11） |
| カレンダーのセル | 自分の時間帯の文字・「他N人が参加可能」・濃さ | 生の色の点 | `days`（B9） |
| 追加の面 | 開始／終了（±30分ボタン）・長さ・エラー・「スケジュールを追加」・あなたのスケジュール | 同等の部品と別の面の一覧 | 部品は残して±30分ボタンと文言・配置（B11） |
| 他の人 | 人ごとの面、未提出の表示 | 時間帯ごとのボタン一覧 | 人ごと。コピー操作は残す（B11） |
| 保存バー | 合計・状態・キャンセル・提出を保存 | スマホだけ | PC でも出す（B10・B11） |

### 日程の確定（ScheduleConfirm・GM）

| 観点 | モック | 現在の実装 | 対応 |
|------|------|------|------|
| 見出し | 「← セッション名」、h1「日程を確定する」、補足「スケジュールの提出 4 / 5人（〜さんが未提出）」 | 戻るアイコン＋h1 | B9・B10・B13 |
| カレンダー | 必須参加者の数による濃淡＋数字 | 点 | `days`（B9・B13） |
| 日のタイムライン | 全員の帯と1人1行 | 無い | `DayTimeline`（B12・B13） |
| おすすめ候補 | 1列のカード | グループの見出しつき | 1列（B13） |
| 選択中の日程 | 一覧、空なら「日程がまだ選択されていません。」 | 「確定候補」 | 見出しを変える（B13） |
| 確定バー | 選択中 X / 最低 Y・キャンセル・日程を確定 | スマホだけ | PC でも出す（B10・B13） |

## 前提条件

- ブランチ `feature/ui-redesign-scenarios`。シナリオの2ペインとセッション・募集の2ペイン（`SessionBrowseShell`）がコミット済み。
- DB への接続・マイグレーションは無い。`src/db/types.ts` も再生成しない。
- トークンは PandaCSS MCP で既存を探し、無いときだけ役割名で `semanticTokens.ts` に足す。
- Codex への制約（codex-harness.md）: コミットしない。`.env*` を読まない。DB や外部に接続しない。`styled-system` を編集しない。`vitest.config` を変えない。`prefers-reduced-motion` の分岐を書かない。E2E は実行させない（page object と spec の更新まで）。

## Batch 1: 募集カード（一覧 API の項目追加と部品）

### Step 1-1. 一覧 DTO に募集文と初心者歓迎を足し、キーワード検索を広げる

- 対象: `src/app/(main)/sessions/interface.ts`、`adapter.ts`、`__tests__/adapter.test.ts`、`__mocks__/sessionMocks.ts`（必要なら `src/__tests__/helpers/fixtures.ts`）
- `PublicSession` に `sessionDescription: string` と `isBeginnerFriendly: boolean` を足し、`searchPublicSessions` の select に `session_description, is_beginner_friendly` を足す。
- キーワードの条件を、セッション名・募集文・シナリオ名のどれかに部分一致するものにする（今のシナリオ名の一致は残す）。PostgREST の `or()` で関連テーブルの列を混ぜられない場合は、シナリオ名に一致するシナリオ ID を先に取り、`or(session_name.ilike, session_description.ilike, scenario_id.in.(...))` にする。`%`・`_`・`,`・`(`・`)` のエスケープを既存と同じく行う。
- テスト: 2つの値が DTO に載る、キーワードの条件が3つの列にかかる。

### Step 1-2. `RecruitmentCard` を作る

- 新規: `src/app/(main)/recruitments/_components/RecruitmentCard/{RecruitmentCard.tsx, styles.ts, recruitmentCardLabels.ts, RecruitmentCard.stories.tsx, RecruitmentCard.test.tsx, index.ts}`
- Props: `{ session: PublicSession; href: Route; isSelected: boolean }`
- 構成: `<article>` に、左の日付ブロック（`scheduleTimeBlocks[0]` か `scheduleDate` から「12月」「13」「日」。無ければ「未定」＋「日程調整」）、上の行（システム名・初心者歓迎のバッジ・状態のバッジ）、h2 の中のタイトルのリンク（`aria-current` はリンクに付け、擬似要素でカード全体を押せるようにする）、募集文（2行で切る）、下の行（GM の頭文字アバター＋「GM {keeperName}」／「GM 未定」、所要時間、残り席）。
- `recruitmentCardLabels.ts`: `formatPlaytime`（`SessionCard.tsx` から移す）、`formatSeatLabel`（定員なし→「定員なし」、0→「満席」、それ以外→「残りN席」＋「/ M人」）、`formatDateBlock`。
- テスト: 日程未定・満席・定員なし・初心者歓迎の有無・`aria-current`・リンク先。
- Story: `Pages/Recruitments/一覧/Components/RecruitmentCard`（既定・日程未定・満席・初心者歓迎・長い募集文・選択中）。

### Review Checkpoint: Batch 1

- [ ] `pnpm check` / 関連 vitest 通過
- [ ] `/review-diff`
- [ ] コミット（`feat(recruitments): 募集カードと、募集文・初心者歓迎の一覧項目を追加する`）

## Batch 2: 募集の絞り込みパネル

### Step 2-1. スキーマを募集側へ移す

- `git mv src/app/(main)/sessions/_components/SearchPanel/schema.ts src/app/(main)/recruitments/_components/RecruitmentFilters/schema.ts`。`SearchPanel.tsx` と `PublicTab.tsx` の import を直す（この2つは Batch 3 で削除）。
- 状態の値を `RECRUITING` / `PREPARATION` の `z.enum` にする。`publicSearchParamsParsers` の状態も同じ2つに絞る（URL に古い値があれば無視する）。

### Step 2-2. `RecruitmentFilters` を作る

- 新規: `src/app/(main)/recruitments/_components/RecruitmentFilters/{RecruitmentFilters.tsx, styles.ts, activeFilters.ts, RecruitmentFilters.stories.tsx, RecruitmentFilters.test.tsx, index.ts}`
- Props: `{ systems; values: SearchFormValues; onChange: (next) => boolean; onClear: () => void }`（`onChange` が false なら長すぎる条件として反映しない。今の `prefetchSearch` の戻り値を使う）
- 構成: `<section aria-labelledby>` に h2「絞り込み」と「条件をクリア」（条件があるときだけ）、キーワード（`type="search"`・Enter で確定・プレースホルダーは決定事項）、`<fieldset>` の「状態」（チェック＋補足文）、「ゲームシステム」（`Chip`）、「開催日」（既存の `DatePicker` 2つ＋補足「日程が未定の募集は、開催日を指定すると外れます」）。
- RHF＋`zodResolver(searchFormSchema)`。チェック・チップ・日付は変えるたびに `trigger()` し、通ったら `onChange`。
- `activeFilters.ts`: `getRecruitmentFilterChips(values, systems)` と `removeChip`。テストを付ける。
- Story: `Pages/Recruitments/一覧/Components/RecruitmentFilters`（既定・条件あり・範囲エラー）。

### Review Checkpoint: Batch 2

- [ ] `pnpm check` / 関連 vitest 通過
- [ ] `/review-diff`
- [ ] コミット（`feat(recruitments): 募集一覧の左に常設する絞り込みパネルを追加する`）

## Batch 3: 募集一覧の組み替えと PublicTab の削除

### Step 3-1. `RecruitmentBrowse` を作る

- `git mv src/app/(main)/sessions/_components/__tests__/PublicTab.test.tsx src/app/(main)/recruitments/_components/RecruitmentBrowse/RecruitmentBrowse.test.tsx`
- 新規: `RecruitmentBrowse/{RecruitmentBrowse.tsx, RecruitmentFilterSheet.tsx, styles.ts, RecruitmentBrowse.stories.tsx, index.ts}`
- 取得・URL 状態・長すぎる条件・追加読み込み・再試行は `PublicTab` のロジックをそのまま移す。
- 1072px 以上（`two-pane-shell` のコンテナクエリ）: 左に `RecruitmentFilters`、右に `SessionPagePanel`（title「募集」・description・作成 CTA）。中に件数「N件」（`aria-live="polite"`）、`ToggleGroup`（aria-label「並び替え」・開催日順／新着順／残り席順）、条件のチップの行、`RecruitmentCard` の1列、空の状態、末尾、追加読み込み。
- 狭い画面: 見出しの横の「絞り込み」ボタンで `RecruitmentFilterSheet`（`ScenarioFilterSheet` と同じ作り）。
- カードのリンク先は `/recruitments/[id]`（主催者・参加確定者は Batch 7 の redirect でセッション詳細へ移る）。

### Step 3-2. レイアウトと Story をつなぎ替える

- `src/app/(main)/recruitments/layout.tsx`、`__mocks__/RecruitmentsStoryFrame.tsx`、`RecruitmentsPage.stories.tsx`、`RecruitmentDetailPage.stories.tsx`
- ページ全体の Story `Pages/Recruitments/一覧`: 既定、スマホ、条件あり、空、読み込み中、失敗、ログイン済み、詳細を開いた状態。

### Step 3-3. 置き換えた部品を削除する

- 削除: `sessions/_components/PublicTab/`、`sessions/_components/SearchPanel/`。

### Review Checkpoint: Batch 3

- [ ] `pnpm check` / `pnpm build` / 関連 vitest 通過
- [ ] `/review-diff`
- [ ] コミット（`refactor(recruitments): 募集一覧をモックの絞り込み列と1列のカードに組み替える`）

## Batch 4: 使われなくなった公開カードの整理と一覧の E2E

### Step 4-1. public バリアントを消す

- `SessionCard`（`PublicSessionCard` と `formatPlaytime` を削除）、`SessionList`（`variant` が要らなくなれば prop ごと）、`EmptyState`（`'public'`）、`SessionListPageMock.stories.tsx`。`getSeatWarning` が使われなくなれば消す。

### Step 4-2. 一覧の E2E を合わせる

- `e2e/pages/sessions-page.ts`（`resultCount` を「N件」に、並び替えを toggle-group に）、`e2e/sessions/public.spec.ts`（空の文言）、`e2e/sessions/tabs.spec.ts`。

### Review Checkpoint: Batch 4

- [ ] `pnpm check` / 関連 vitest 通過
- [ ] `/review-diff`
- [ ] コミット（`refactor(sessions): 募集へ移した公開カードと一覧の分岐を削除する`）
- [ ] オーケストレータが `pnpm test:e2e e2e/sessions` を実行

## Batch 5: 募集詳細の左の列（縮めた一覧）

### Step 5-1. `RecruitmentCompactList` を作る

- 新規: `recruitments/_components/RecruitmentCompactList/{RecruitmentCompactList.tsx, RecruitmentCompactRow.tsx, filterSummary.ts, styles.ts, *.stories.tsx, *.test.tsx, index.ts}`
- 構成: `<nav aria-labelledby>` に h2「募集」（E2E `session-routing.spec.ts` が見ている）、「一覧に戻る」、「絞り込み」ボタン（シートを開く）、条件の要約（例「募集中・準備中 / 12月1日から / 開催日順」）、行（日付・システム・タイトル・残り席、開いている行は `aria-current="page"`、見える位置へスクロール）。

### Step 5-2. 詳細を開いたら切り替える

- `RecruitmentBrowse.tsx`: `useTwoPaneState().isDetailOpen` のとき `RecruitmentCompactList` を出す（同じクエリのキャッシュ。`ScenariosContent` と同じ作り）。

### Review Checkpoint: Batch 5

- [ ] `pnpm check` / 関連 vitest 通過
- [ ] `/review-diff`
- [ ] コミット（`feat(recruitments): 募集詳細を開いている間の左に縮めた一覧を出す`）

## Batch 6: 参加申請カード

### Step 6-1. 参加タイプの選択肢を共通化する

- 新規: `sessions/[id]/_components/participantTypeOptions.ts`（`getParticipantTypeOptions(hasKeeper)`。説明文: プレイヤー「キャラクターを操作して参加します」、観戦者「席は使わず、見学として参加します」、GM「このセッションの GM を担当します」）。`ParticipationRequestDialog.tsx` をこれを使う形に。

### Step 6-2. `RecruitmentApplyCard` を作る

- 新規: `recruitments/[id]/_components/RecruitmentApplyCard/{RecruitmentApplyCard.tsx, RecruitmentApplyPending.tsx, styles.ts, *.stories.tsx, *.test.tsx, index.ts}`
- Props: `{ sessionId, sessionPhase, hasKeeper, isLoggedIn, participantStatus, onApply: (values) => Promise<Result<void>> }`
- 未申請: h2「参加を申請する」、補足「GMが承認すると参加が決まります」、`radio-group`（参加タイプ）、`textarea`（「GMへのメッセージ」＋「任意」、200文字）、「{タイプ名}として申請する」。RHF＋`participationRequestSchema`。未ログインなら送信時に AuthPrompt（「参加申請にはログインが必要です。」）。`sessionPhase !== 'RECRUITING'` なら「募集を締め切りました」。
- 申請中: `role="status"`・h2「参加申請の承認をお待ちください」・決定事項の文言・「申請を取り消す」（`CancelApplicationDialog`）。
- 楽観的更新: `useOptimistic` で送信時に `PENDING`。失敗時は戻して role=alert。成功時は `markSessionListsDirty()`。
- Story: `Pages/Recruitments/詳細/Components/RecruitmentApplyCard`（未申請・未ログイン・送信失敗・申請中・締め切り・GM 募集中）。

### Review Checkpoint: Batch 6

- [ ] `pnpm check` / 関連 vitest 通過
- [ ] `/review-diff`
- [ ] コミット（`feat(recruitments): 募集詳細の右に置く参加申請カードを追加する`）

## Batch 7: 募集詳細の本文と組み立て

### Step 7-1. 詳細の DTO に募集開始日を足す

- `sessions/interface.ts`（`SessionDetailView` に `createdAt`）、`sessions/[id]/viewModel.ts` と test、`__mocks__/detailMocks.ts`

### Step 7-2. `RecruitmentDetailContent` を作る

- 新規: `recruitments/[id]/_components/RecruitmentDetailContent/{RecruitmentDetailContent.tsx, RecruitmentSummary.tsx, RecruitmentMembers.tsx, RecruitmentJoinSteps.tsx, styles.ts, *.stories.tsx, *.test.tsx}`
- 本文: `SessionDetailBackLink`（狭い画面用）、先頭（システム・初心者歓迎・申請中のバッジ・h1・GM・シナリオ・「募集開始 M月D日」）、`RecruitmentSummary`（開催日と時刻は `toSessionSchedule`、空き「残りN席」と「PL M人まで」、プレイ時間、ツール名）、セクション「募集文」「参加者」（確定済みの参加者＋残り席の数の「空き席」の枠、見出しに「N / M人」）「参加までの流れ」（3段階の `<ol>`。今の段階は `aria-current="step"`、済んだ段階は「済」）。
- 右（幅が足りるときは 380px の sticky、狭いときは要点の直後）: `RecruitmentApplyCard`、その下に `SectionToc`（名前「目次」）。
- Story: `Pages/Recruitments/詳細/Components/RecruitmentDetailContent`（未ログイン・未申請・申請中・満席・日程未定・長い募集文）。

### Step 7-3. ルートをつなぎ替える

- 新規: `recruitments/[id]/_components/RecruitmentDetailRoute.tsx`（`loadSessionDetailView` を呼ぶ。見つからなければ `notFound()`。閲覧者が主催者か参加確定者なら `redirect('/sessions/[id]')`。それ以外は `onApply` に `applyToSessionAction` を束ねて `RecruitmentDetailContent` を描く）
- 変更: `recruitments/[id]/page.tsx`、`RecruitmentDetailPage.stories.tsx`（`Pages/Recruitments/詳細`: PC・スマホ・未ログイン・申請中）。
- テスト: 主催者・参加確定者で redirect、申請中・未ログインでは募集詳細。
- E2E: `e2e/auth/session-subpages.spec.ts` の募集側の確認と `session-routing.spec.ts` の募集の直接 URL（E2E ユーザーが主催者なら `/sessions/[id]` に移ることを期待に変える）。

### Review Checkpoint: Batch 7

- [ ] `pnpm check` / `pnpm build` / 関連 vitest 通過
- [ ] `/review-diff`
- [ ] コミット（`feat(recruitments): 募集詳細を参加者でない人向けに組み直し、主催者と参加者はセッション詳細へ移す`）
- [ ] オーケストレータが `pnpm test:e2e e2e/auth/session-subpages.spec.ts e2e/auth/session-routing.spec.ts` を実行

## Batch 8: セッション詳細で公開範囲を編集できるようにする

### Step 8-1. 基本情報の編集に「フォロワー限定公開」を足す

- 対象: `sessions/[id]/_components/BasicInfoSection/{BasicInfoEditForm.tsx, BasicInfoSection.tsx, BasicInfoSection.stories.tsx}`、編集のスキーマ、`sessions/[id]/actions.ts`（基本情報の更新で `visibility` も保存）、関連テスト
- 作成フォーム（`sessions/new`）と同じ部品・文言（「フォロワー限定公開」「フォロワー限定に切り替えると非フォロワーには表示されません」）を使う。主催者だけが編集できる今の権限チェックをそのまま通す。楽観的更新。
- 詳細の表示にも、フォロワー限定のときはその旨を出す（既に出ていれば変えない）。

### Review Checkpoint: Batch 8

- [ ] `pnpm check` / 関連 vitest 通過
- [ ] `/review-diff`
- [ ] コミット（`feat(sessions): セッション詳細の基本情報で公開範囲を変えられるようにする`）

## Batch 9: スケジュールの対象者のデータと、日のセルを持つカレンダー

### Step 9-1. 対象者を出す純関数

- 新規: `src/lib/availability/scheduleMembers.ts` と test
- `buildScheduleMembers({ participants, hostUserId, userNames, submittedUserIds, currentUserId })` → `{ userId, userName, participantType, isHost, isCurrentUser, hasSubmitted, isRequired }[]`（`isRequired` は SPECTATOR 以外）。主催者を（いなければ KEEPER として）補う。並び順は主催者→GM→PL→見学→名前。退会済みは「退会済みユーザー」。

### Step 9-2. adapter から対象者と最終提出日を返す

- `availability/interface.ts`（`ScheduleMember`、`AvailabilityWorkspaceData` に `members` と `myLastSubmittedAt`。`CalendarDayBadge` を消す）、`availability/adapter.ts`（対象者の時間帯を使い、主催者が参加者でなくても落とさない）、`confirm/adapter.ts`（`buildScheduleMembers` に置き換え。結果は今と同じ）

### Step 9-3. `ScheduleCalendar` を `days` 指定にする

- `src/components/blocks/ScheduleCalendar/{ScheduleCalendar.tsx, styles.ts, ScheduleCalendar.stories.tsx}`、新規 `ScheduleCalendar.test.tsx`
- `markers` を消し、`days?: Record<string, { level: 0|1|2|3; lines?: string[]; caption?: string; label: string }>`。`components.DayButton` で描き、`data-level` と `cva` で背景をトークンから出す。`aria-label` は「M月D日 {label}」。Story の title を `Components/ScheduleCalendar` に。

### Step 9-4. 日ごとの表示を組み立てる純関数

- 新規: `availability/_components/calendarDays.ts` と test（`buildSubmitCalendarDays` / `buildConfirmCalendarDays`）。`BaseAvailabilityCalendar.tsx` と両ワークスペースを `days` を渡す形にし、生の色と凡例チップを消す。

### Review Checkpoint: Batch 9

- [ ] `pnpm check` / 関連 vitest 通過
- [ ] `/review-diff`
- [ ] コミット（`refactor(schedule): カレンダーの日に段階と短文を出し、スケジュールの対象者を共通化する`）

## Batch 10: スケジュール画面の共通の外枠（見出し・作業面・下のバー）

### Step 10-1. `PageHeader` のバリアント

- `src/components/blocks/PageHeader/{PageHeader.tsx, styles.ts}`、新規 `PageHeader.stories.tsx`（`Components/PageHeader`）。`backLabel?`（「← {backLabel}」の文字のリンク）と `description?`。既存の使い手の見た目は変えない。

### Step 10-2. 2画面の見出し

- `schedule/availability/page.tsx`（h1「スケジュールの提出」・補足「参加できる時間を出すと、GMが日程を決めやすくなります」・`backLabel=sessionName`）、`schedule/confirm/page.tsx`（h1「日程を確定する」・`backLabel`）

### Step 10-3. 作業面とバー

- `AvailabilityWorkspaceLayout.tsx`（主面＝カレンダーと追加の面を横並び、その下に `stickyBar`、右に `sidebarSection`。狭い画面は今のドロワー）と stories、`SelectedTimeBlocksStickyBar.tsx`（全幅、PC では主面の下に sticky、`cancelHref` と `statusText`（aria-live））と stories、`_components/styles.ts`。PC の列の中の保存ボタン（`desktopOnly`）を消す。

### Step 10-4. E2E の page object

- `e2e/pages/availability-page.ts`（h1、`save()` のビューポート切り替えと `dispatchEvent` をやめる）、`e2e/pages/schedule-confirm-page.ts`（`confirm()` も同じ）

### Review Checkpoint: Batch 10

- [ ] `pnpm check` / `pnpm build` / 関連 vitest 通過
- [ ] `/review-diff`
- [ ] コミット（`refactor(schedule): スケジュールと日程の画面の見出しと保存バーをモックの配置にする`）

## Batch 11: スケジュールの提出の画面

### Step 11-1. 追加の面（±30分ボタン）と、あなたのスケジュール

- `AvailabilityTimeBlockEditor.tsx`: 見出し「{M月D日（曜）}に追加」、補足「30分単位 / 日跨ぎ可」、ボタン「スケジュールを追加」。開始・終了それぞれの入力欄の横に「−30分」「+30分」のボタン（aria-label「開始を30分早める」など）を足し、押すと30分ずらす（日をまたいでもよい。開始が終了以降になる場合は既存の検証エラーで止める）。入力欄・30分の検証・丸めは変えない。
- `SelectedTimeBlocksPanel.tsx`（見出し「あなたのスケジュール N件」、削除の aria-label「{日付} {開始}から{終了}を削除」）と stories、`SubmitAvailabilityWorkspace.tsx`（追加の面の中に一覧、区切りは `<hr>`。保存バーに「合計 X / N件」・状態（未保存の変更があります／スケジュールを保存しました。／M月D日に提出済み）・キャンセル）

### Step 11-2. 他の人のスケジュール

- `SubmitSidebarContent.tsx` と stories: h2「他の人のスケジュール」、補足「{日付} / 提出 N / M人」。人ごとの `<li>`（頭文字・名前・役割）に、選んだ日の時間帯のチップ（aria-pressed、押すと自分へ追加／解除）。無ければ「この日は参加できる時間がありません」か「まだ提出していません」。自分は出さない。

### Step 11-3. ページの Story とテスト

- 新規: `schedule/availability/SubmitAvailabilityPage.stories.tsx`（`Pages/Sessions/スケジュールの提出`: 既定・未提出・未保存の変更・保存失敗・重複のエラー・他の人が未提出・スマホ）
- 変更: `AvailabilityWorkspaces.test.tsx`（±30分ボタン、追加→一覧→保存、チップで追加／解除、状態の文言）と stories
- E2E: `e2e/pages/availability-page.ts` の `addButton` を「スケジュールを追加」（exact）に。

### Review Checkpoint: Batch 11

- [ ] `pnpm check` / 関連 vitest 通過
- [ ] `/review-diff`
- [ ] コミット（`feat(schedule): スケジュールの提出をモックの構成にし、他の人を人ごとに出す`）

## Batch 12: 日ごとのタイムライン部品

### Step 12-1. 帯を組み立てる純関数

- 新規: `availability/_components/dayTimeline.ts` と test。`buildDayTimeline({ date, members, blocks })` → `{ windowStart, windowEnd, ticks, commonBars, lanes }`。範囲は決定事項のとおり。`commonBars` は必須参加者の共通部分。`label` は「{名前} 19:00から23:00」、翌日は「翌2:00」。

### Step 12-2. `DayTimeline` を作る

- 新規: `availability/_components/DayTimeline.tsx`、`DayTimeline.stories.tsx`（`Pages/Sessions/日程の確定/Components/DayTimeline`）。h2「{日付}の参加できる時間」、補足「濃い帯は全員がそろう時間」、目盛り（aria-hidden）、行（帯は `role="img"` と `aria-label`。無ければ「この日は参加できません」「まだ提出していません」「全員がそろう時間はありません」）。色は必須／見学／全員で分け、トークンを使う。

### Review Checkpoint: Batch 12

- [ ] `pnpm check` / 関連 vitest 通過
- [ ] `/review-diff`（閾値以下ならスキップ可）
- [ ] コミット（`feat(schedule): 日程の確定で使う日ごとのタイムラインを追加する`）

## Batch 13: 日程の確定の画面

### Step 13-1. おすすめ候補と選択中の日程

- `ConfirmSidebarContent.tsx` と stories、`timeBlockPresentation.ts` と test。候補を1列のボタン（`aria-pressed`。一部選択は `"mixed"`）。中身はチェックの印（aria-hidden）、`formatCoverageLabel`（「必須参加者 a/b」＋「・見学 c/d」）、`formatCandidateSum`、日付と時間の行、補足（`reasonLabels` を「・」でつなぐ）。h2「おすすめ候補」と補足「クリックで確定候補に追加 / 解除」。エラーは role=alert。その下に h2「選択中の日程」（空なら「日程がまだ選択されていません。」）。

### Step 13-2. ワークスペースと見出し

- `ConfirmAvailabilityWorkspace.tsx`（主面＝カレンダー＋`DayTimeline`＋「日程を追加」、右＝おすすめ候補と選択中の日程、確定バー＝「選択中 X / 最低 Y」と達成バッジ・キャンセル・「日程を確定」）、`schedule/confirm/page.tsx`（補足「スケジュールの提出 N / M人（{名前}さんが未提出）」。3人以上なら「{名前}さんほかK人が未提出」。整形は純関数にしてテスト）
- 新規: `schedule/confirm/ScheduleConfirmPage.stories.tsx`（`Pages/Sessions/日程の確定`: 既定・候補なし・選択済み・最低時間不足・重複のエラー・未提出者あり・スマホ）
- 変更: `AvailabilityWorkspaces.test.tsx` と stories

### Step 13-3. E2E

- `e2e/pages/schedule-confirm-page.ts`（見出しと「日程がまだ選択されていません。」）、`e2e/auth/session-lifecycle.spec.ts`（`/全員参加可/` を `/必須参加者 \d+\/\d+/` に）

### Review Checkpoint: Batch 13

- [ ] `pnpm check` / `pnpm build` / 関連 vitest 通過
- [ ] `/review-diff`（最終。全体のレビューも）
- [ ] コミット（`feat(schedule): 日程の確定にタイムラインと1列のおすすめ候補を出す`）
- [ ] オーケストレータが `pnpm test:e2e e2e/auth/session-lifecycle.spec.ts` を実行

## ファイル一覧

### 新規

| ファイル | 用途 |
|---------|------|
| `recruitments/_components/RecruitmentCard/*` | 募集カード |
| `recruitments/_components/RecruitmentFilters/*`（schema は移動） | 絞り込み・条件のチップ |
| `recruitments/_components/RecruitmentBrowse/*`（test は移動） | 募集一覧の本体・シート |
| `recruitments/_components/RecruitmentCompactList/*` | 縮めた一覧 |
| `recruitments/[id]/_components/RecruitmentApplyCard/*` | 参加申請カード |
| `recruitments/[id]/_components/RecruitmentDetailContent/*`、`RecruitmentDetailRoute.tsx` | 募集詳細 |
| `sessions/[id]/_components/participantTypeOptions.ts` | 参加タイプの選択肢 |
| `src/lib/availability/scheduleMembers.ts` と test | スケジュールの対象者 |
| `ScheduleCalendar.test.tsx`、`PageHeader.stories.tsx` | 共通部品のテスト・Story |
| `availability/_components/{calendarDays, dayTimeline}.ts` と test、`DayTimeline.tsx` と stories | 日の表示・タイムライン |
| `SubmitAvailabilityPage.stories.tsx`、`ScheduleConfirmPage.stories.tsx` | ページの Story |

### 変更

| ファイル | 変更内容 |
|---------|---------|
| `sessions/{interface, adapter}.ts` と test・mocks | 一覧の2列・キーワード・`createdAt` |
| `sessions/searchParams.ts` | 状態を2つに |
| `sessions/[id]/viewModel.ts` と test | `createdAt` |
| `recruitments/{layout.tsx, [id]/page.tsx}`、mocks・stories | つなぎ替え |
| `sessions/_components/{SessionCard, SessionList, EmptyState}/*` | public バリアントの削除 |
| `sessions/[id]/_components/ParticipationRequestDialog.tsx` | 選択肢の共通化 |
| `sessions/[id]/_components/BasicInfoSection/*`、`sessions/[id]/actions.ts` | 公開範囲の編集 |
| `components/blocks/{ScheduleCalendar, PageHeader}/*` | `days`・`backLabel`/`description` |
| `schedule/availability/*`、`schedule/confirm/*` | 画面の組み替え（検証は変えない） |
| `e2e/pages/*`、`e2e/sessions/public.spec.ts`、`e2e/auth/{session-lifecycle, session-subpages, session-routing}.spec.ts` | 新しい構造と文言 |

### 削除

| ファイル | 理由 |
|---------|------|
| `sessions/_components/PublicTab/*` | `RecruitmentBrowse` に置き換え |
| `sessions/_components/SearchPanel/*`（schema は移動） | `RecruitmentFilters` に置き換え |

## 検証方法

### 自動テスト

```bash
pnpm check
pnpm vitest run src/app/(main)/recruitments src/app/(main)/sessions src/lib/availability src/components/blocks/ScheduleCalendar src/components/blocks/PageHeader
pnpm build
pnpm test:e2e e2e/sessions e2e/auth/session-routing.spec.ts e2e/auth/session-subpages.spec.ts e2e/auth/session-lifecycle.spec.ts
```

### 手動テスト（PC 1920×1080 とスマホ 390×844 でモックと並べて比べる。Playwright でスクリーンショットを撮って比べてよい）

- [ ] 募集一覧: 絞り込みの即時反映、チップ、条件をクリア、並び替え、カードの各状態、空・失敗・追加読み込み、狭い画面のシート、長すぎる条件
- [ ] 募集詳細: 縮めた一覧の aria-current と要約、申請カード（未ログイン→AuthPrompt、申請→すぐ申請中、取り消しは確認）、締め切り後、目次。主催者・参加確定者はセッション詳細へ移る
- [ ] セッション詳細で公開範囲を変えられ、一覧の表示が変わる
- [ ] キーボードとフォーカスリング
- [ ] スケジュールの提出: セルの文字と濃さ、±30分ボタン、30分単位のエラー、重複、チップの追加／解除、保存バーの状態、PC で保存
- [ ] 日程の確定: 濃淡と凡例、タイムライン（日跨ぎ・範囲の拡張・全員の帯）、候補、選択中の日程、達成バッジ、PC で確定、提出状況の補足
- [ ] 主催者が参加者でないセッションで、提出・確定画面に主催者のスケジュールが出る
- [ ] 用語（スケジュール／日程）。「通知が届き」が出ない
