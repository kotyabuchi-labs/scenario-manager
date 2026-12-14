# セッション履歴の一覧・詳細をモックに合わせる

## Context

画面モック「画面モック（フロストトーン）」（https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 ）の SessionHistory（`docs/designs/mocks/frost/parts/SessionHistory.part.html`）と SessionHistoryDetail（`…/SessionHistoryDetail.part.html`）に合わせて、`/sessions/history` と `/sessions/history/[id]` を作り直す。表示のそろえ方は `docs/designs/mock-consistency-2026-12-02.md`（1-1・1-2・1-4・1-6・1-7、2章）と `.claude/skills/mock-design/references/consistency.md` に従う。

今の実装（調べた事実）:

- 一覧は `SessionPagePanel`（見出し「セッション履歴」と「セッション一覧に戻る」）の中に `HistoryTab` を置いている（`history/SessionHistoryRoute.tsx:26-39`）。`HistoryTab` は、Select 3つの `FilterPanel` と `SessionList`（2列のカード、`showMeta` で「レビュー済み・動画あり」）を出す（`_components/HistoryTab/HistoryTab.tsx:158-227`）。システムの選択肢は全システムの先頭5件だけ（`_components/FilterPanel/FilterPanel.tsx:45`）。
- 詳細は通常の詳細 `SessionDetailRoute` をそのまま出している（`history/[id]/page.tsx:20`）。左の列は縮めた一覧ではなく、一覧の本体（`HistoryTab`）がそのまま出ている。
- 履歴の対象は「主催（作成者または GM）＋辞退以外の参加」。申請中（PENDING）も入っている（`adapter.ts:301`, `:686-710`）。役割の「GM」で絞ると、作成しただけのセッションも入る（`adapter.ts:701-704`）。
- 年月区切りの行は、ユーザー詳細の `PlayHistoryRow`（`users/[id]/_components/PlayHistoryRow.tsx`）が統一ルール 1-2 の形で実装済み。容器クエリ名が `user-detail-content` に固定されている（`users/[id]/_components/styles.ts:94, 198, 237, 261`）。

モックは PC（1920px）だけを描いている。スマホ、読み込み中・失敗・空の状態は、セッション一覧（`SessionsBrowse`）と募集（`RecruitmentBrowse` / `RecruitmentCompactList`）の慣習に合わせる。ヘッダー、サイドメニュー、通知のベルは実装済みの共通部品なので対象外にする（`DesktopHeader.tsx:45-48` は履歴の一覧と詳細で「セッションを作成」をすでに出している）。

## モックと今の実装の差分

### 一覧（/sessions/history）

| 要素 | モック | 今の実装 | 対応 |
|---|---|---|---|
| 骨組み | 左の列 312 ＋ 本体 | 本体1枚（`SessionPagePanel`） | `SessionsBrowse` と同じ grid にする（`SessionsBrowse/styles.ts` の `browse_layout`・`browse_sideColumn`） |
| 左の列・上の段 | 「マイセッション」と、すべて・参加予定・日程調整・募集中（件数つき）・過去のセッション（`aria-current="page"`）のリンク | なし（`/sessions` の左の列に「過去のセッション」への行リンクがあるだけ。`SessionsSidePanel.tsx:77-89`） | 新しい `SessionGroupNav`（リンクの一覧）。見出しは実装済みのセッション一覧に合わせて「表示の切り替え」にする |
| 左の列・絞り込み | 役割（GM/PL/観戦）・状態（完了/中止）・システム。どれもチェックボックスで、右に件数 | Select の多重選択3つ。件数なし。システムは全システムの先頭5件 | `HistoryFilters`（`Checkbox` を `fieldset`/`legend` で並べる。件数は `FeedbackFilters` と同じ出し方） |
| 見出し | 「過去のセッション N件」 | 「セッション履歴」＋「セッション一覧に戻る」。件数は本文に「参加履歴: N件」 | 見出しを「過去のセッション」にし、件数は `UpcomingTab` と同じバッジにする。戻るリンクは外す（左の列のリンクが代わりになる） |
| 並び替え | 切り替えボタン（新しい順 / 古い順） | `Select variant="minimal"` | `ToggleGroup aria-label="並び替え"` |
| 今年のまとめ | 4枚（回・回・時間・人） | なし | 新しい `HistoryYearSummary`。サーバーで集計する |
| 一覧の行 | 年月の見出し＋`.surface` の中の行（日付ブロック小 / システム・名前 / 顔 / 時間（中止は「—」）/ 役割 / 状態） | `SessionCard` の2列のカード | `PlayHistoryRow` を blocks に移して使う |
| 条件に合わない空 | 「条件に合うセッションはありません」「左の絞り込みを外すと…」 | 履歴そのものが無いときの `EmptyState type="history"` だけ | 2種類に分ける。スマホでは「左の」が合わないので、文は「絞り込みを外すと、ほかの履歴も出ます」にする |
| 読み込み中・失敗・続きを読む | 描かれていない | あり（`SessionListSkeleton`・再試行・`SessionLoadMore`） | 引き継ぐ（スケルトンは行の形に変える） |

### 詳細（/sessions/history/[id]）

| 要素 | モック | 今の実装 | 対応 |
|---|---|---|---|
| 左の列 | 「一覧に戻る」、「過去のセッション」＋件数＋「絞り込み」、今の条件の要約、年月区切りの3段の行（選んでいる行は accent） | 一覧の本体（`HistoryTab`）がそのまま出る | 新しい `HistoryCompactList`（`RecruitmentCompactList` と同じ作り） |
| 見出しのチップ | 完了・システムの色・「あなたはPL」 | システム名の文字・状態・初心者歓迎・「あなたが主催」 | `SessionPhaseBadge`・システムのチップ（`systemTint`/`systemText`）・「あなたは{GM/PL/観戦}」（作成しただけのときは「あなたが主催」）。チェックのアイコンは付けない（ほかの画面の状態チップに無いため） |
| 補足の行 | GM（アバターとユーザー詳細へのリンク）・シナリオのリンク・「11月22日に完了」 | シナリオのリンクだけ | 3つとも出す。完了日は `completed_at` から出す。中止のときは出さない |
| 数値の行 | 開催日 / プレイ時間 / 参加者 / 結果 | 開催日 / 時間 / 参加者 / 想定時間 | 開催日・プレイ時間・参加者の3つ。**結果は作らない** |
| 振り返りメモ | あり | なし | **作らない** |
| いっしょに遊んだ人 | 参加者カード4列 | `ParticipantsSection`（キャラシ・空き席・申請管理） | `ParticipantCard`（確定の参加者だけ。空き席とキャラシは出さない）。カードのリンクは作らない（1-6） |
| シナリオのレビュー | 投稿フォーム | なし | **作らない**（Issue #17） |
| 右の列 | 遊んだシナリオのカードと目次 | 操作カード・目次・開催までのカード | `PlayedScenarioCard` と「セッション詳細を開く」。目次は出さない |
| 基本情報・会場とツール・GMメモ・タイムライン・段階・操作 | 無い | ある | 出さない（「セッション詳細を開く」から通常の詳細へ） |
| 狭い画面の戻る導線 | 描かれていない | `SessionDetailBackLink` | 引き継ぐ。2ペインのときは隠す |

モックにあって今回作らないもの: 振り返りメモ（目次の項目も含む）、数値の行の「結果」、シナリオのレビュー（投稿フォームと投稿後の表示）、目次。このほか、プレイ時間の補足「予定より1時間長め」（実際の終了時刻を記録していないため、想定時間を出す）、参加者カードのリンク、完了チップのチェックのアイコンも作らない。

## 決定事項

`★` はユーザーが決めたもの（2026-12-06）。それ以外は推奨の案。

| 項目 | 方針 | 理由 |
|---|---|---|
| ★ 振り返りメモ | 出さない。目次からも外す | completion_note は完了ダイアログで「非公開」として集めている |
| ★ 数値の行 | 開催日・プレイ時間・参加者の3つ | 結果を記録する場所が無い |
| ★ シナリオのレビュー | 入れない | Issue #17 で別に作る |
| ★ 今年のまとめ | サーバーで集計する。マイグレーションはしない | |
| ★ 絞り込みの選び方 | 「選んでいない＝すべて」。チェックを入れると絞る。既定は全部外れた状態。「条件をクリア」（`BrowseFilterClearButton`）を置く | URL のキーと意味（空＝制限なし）を保てる。募集・フィードバックの絞り込みと同じ操作 |
| ★ 主催者の操作 | 履歴の詳細には GMメモ・リンク・基本情報の編集・会場とツール・タイムラインを出さない。右の列に「セッション詳細を開く」（`/sessions/{id}`）を、閲覧できる人全員に出す | 機能は消さず、通常の詳細から今までどおり編集できる。履歴の詳細に Server Action を入れずに済む |
| ★ 目次 | 履歴の詳細には出さない（PC の右の列と、スマホの `BrowsePanelToc` のどちらも） | 節が1つだけになる。レビュー（#17）を足すときに戻す |
| ★ 今年遊んだセッションの回数 | 観戦を含む | 一覧を「完了」で絞った今年の行の数と一致させる |
| 履歴の対象 | 主催（`keeper_id` か `created_by_id` が自分）か、**確定（CONFIRMED）の参加**で、状態が完了か中止のもの。申請中は外す | 今は申請しただけのセッションも入っている（`adapter.ts:301`）。ユーザー詳細の遊んだセッション（`users/[id]/adapter.ts:84-86`）と、まとめ・件数と同じ集合にそろえる |
| 役割の決め方（行・絞り込み・件数の共通） | `keeper_id` が自分か、参加の種別が KEEPER なら GM。そうでなければ確定の参加の種別（PL・観戦）。作成しただけで参加していないものは「主催」 | 行の役割チップと絞り込みの結果を一致させる |
| 「主催」だけのセッションの絞り込み | 役割を1つも選んでいないときだけ出す。件数はどの役割にも数えない | 選択肢は GM/PL/観戦の3つ（モック） |
| URL の状態 | `roles`・`statuses`・`historySystems`・`historySort` をそのまま使う（`searchParams.ts:87-93`、`routeState.ts:22`） | 旧 URL の移行（`resolveLegacySessionUrl`）も変えずに済む |
| 件数の出し方 | 自分の過去のセッション全体（絞り込みをかける前）について、役割・状態・システムごとに数える | モックの件数も絞り込む前の全体で数えている。フィードバックの件数（`FeedbackBrowseRoute.tsx:20`）と同じ考え方 |
| システムの選択肢 | 自分の過去のセッションに出てくるシステムだけを、件数の多い順（同数なら名前順）にすべて出す | 先頭5件だけを出す今の作りでは、選べないシステムがある |
| 集計の口 | 新しい `GET /api/sessions/history/overview` が `{ year, summary, facets }` を返す。query key は `sessionListKeys.historyOverview(viewerId)` | 条件で変わらないので一覧のページとは別にキャッシュする。`sessionListKeys.all` の下に置き、`markSessionListsDirty()` で一緒に無効になる |
| 作成・完了のあとの無効化 | 新しい呼び出しは足さない。既存の `markSessionListsDirty()`（`CompleteSessionDialog.tsx:105`・`CancelSessionDialog.tsx:65`・`SessionFormContainer.tsx:33`・`WithdrawDialog.tsx:77`・`BasicInfoEditForm.tsx:105`）が上の key も無効にする | key を `sessions` の下に置くだけで済む |
| サーバーでの取得の置き場所 | layout の RSC でまとめを取らず、クライアントの query で取る。`page.tsx` で一覧と一緒に `preload` する | layout はクライアントの遷移で取り直されないため、完了したあとに古い値が残る |
| 並び替えの置き場所 | 一覧の見出しの行の actions に `ToggleGroup`（「新しい順」「古い順」、`aria-label="並び替え"`） | 募集（`RecruitmentBrowse.tsx:146`）とフィードバック（`FeedbackBrowse.tsx:175`）が同じ形。セッション一覧が Select なのは、表示形式の ToggleGroup と並ぶのを避けたため（`UpcomingTab.tsx:84-111`）で、履歴には当たらない |
| 行の部品 | `users/[id]/_components/PlayHistoryRow*` を `src/components/blocks/PlayHistoryRow/` に移す。props は表示に要る値（`href`・`date`・`systemName`・`title`・`participants`・`durationMinutes`・`roleLabel`・`sessionPhase`）にする。容器クエリは行の一覧自身の容器（名前 `play-history`）に変える | 2つ目の使い手ができた（react-rules「置き場所」）。統一ルール 1-2 |
| 年月の見出しの一覧 | 年月の `section` と見出し、`.surface` の `ul` も同じ block に入れる（`PlayHistoryMonth`。見出しの段は props で渡す） | ユーザー詳細（h3）と履歴の一覧（h2）で同じ形 |
| 年月の分け方 | `src/lib/groupByJstMonth.ts`（日本時間の `YYYY-MM-DD` を受け取り、来た順のまま年月でまとめる。日付が無いものは「開催日未定」）。`users/[id]/playStats.ts` の `groupPlayRecordsByMonth` もこれを使う | 3か所で使う |
| 行に要るデータ | 履歴の API に、確定の参加者の顔（`userId`・`nickname`・`image`）と `durationMinutes`（完了で確定日程があるときだけ）を足す。`isReviewed`・`hasVideo` と、それを取る問い合わせ（`adapter.ts:771-795`）は消す | レビュー済み・動画ありは新しい行に出ないので、使い手が無くなる（原則1） |
| 詳細の作り分け | 履歴の詳細は振り返りの読むだけの画面として、`history/[id]/_components/` に別に作る。通常の詳細から使い回すのは、`SessionDetailFrame`、`SessionDetailBackLink`、`browseDetailTitle`、`SessionPhaseBadge`、`ParticipantCard`、`DateBlock`、数値の面（`SessionStats` から切り出す `StatTiles`）、`getSessionDetail`、閲覧者の役割の判定（`[id]/viewModel.ts` から切り出す） | 通常の詳細の中身は進行中のセッションを動かすためのもの |
| 終わっていないセッションを履歴の URL で開いたとき | `redirect('/sessions/{id}')` | 履歴の詳細は終わったセッションを前提にしている |
| 参加者の数 | 確定の参加者（GM・PL・観戦すべて）の人数「N人」。補足は「GM 1・PL 3・観戦 1」（0 の役割は省く） | 「いっしょに遊んだ人」のカードの数と一致させる |
| プレイ時間 | 完了で確定日程があれば、その合計を `formatMinutesToHours` で出す。補足はシナリオの想定時間を「想定 4〜5時間」と出す。中止や確定日程が無いときは「—」 | 実際の終了時刻は記録していない。一覧の行の時間と同じ値になる |
| 遊んだシナリオのカード | `scenario_image_url`（無ければ `systemTint` の地）、名前、「レビュー N件・平均 X.X」（0件なら「レビューはまだありません」）。レビューの集計は `scenarios/[id]/adapter.ts:49-60` を `getScenarioReviewStats` に切り出して両方から使う | 同じ集計を2か所に書かない |
| 見出しの大きさ・余白 | `BrowsePanel`・`BrowsePanelHeader`・`browseDetailTitle` の今の値に従う | `sessions-mock-redesign.md` の「面と余白」と同じ |
| 見出しの言葉 | 一覧の h1（詳細を開いているときは h2）と縮めた一覧の h2 を「過去のセッション」にする。`metadata.title` も「過去のセッション」。未ログインの文「参加履歴を確認するにはログインが必要です」は変えない | モックとセッション一覧の行リンクに合わせる。未ログインの文は E2E（`tabs.spec.ts:28-31`）が見ている |
| 置き場所 | 履歴だけで使う部品は `sessions/history/_components/` と `history/[id]/_components/` に置く。今の `sessions/_components/HistoryTab`・`FilterPanel` は消す | ルートの近くに置く |

## 今年のまとめの集計の定義

| 指標 | 定義 |
|---|---|
| 対象の集合 | 履歴の対象のうち、状態が**完了**で、自分の役割が GM・PL・観戦のどれかのもの（作成しただけのものは入れない）。中止は入れない |
| 「今年」 | 開催日（一覧の行と同じく `toSessionSchedule(blocks, schedule_date)[0].date`。日本時間の `YYYY-MM-DD`）の年が、`getTokyoDate()` の年と同じもの。開催日が無いものは入れない。問い合わせでは `schedule_date` を前後1日広げた範囲で候補を絞り、正確な判定は上の関数で行う |
| 今年遊んだセッション（回） | 対象の件数（観戦を含む） |
| GMをした回数（回） | 対象のうち、役割が GM の件数 |
| 遊んだ時間（時間） | 対象の確定日程の分の合計（`calcTotalTimeBlockMinutes`）を、時間に四捨五入する。確定日程が無いものは 0 分 |
| いっしょに遊んだ人（人） | 対象のセッションの確定の参加者（種別は問わない）と `keeper_id` の、自分を除いた重なりの無い人数。作成しただけで参加していない作成者は入れない |

取得の口:

- adapter: `sessions/adapter.ts` に `getHistoryOverview(userId, today)` を足す。集計そのものは、副作用の無い `sessions/historyOverview.ts` の `aggregateHistoryOverview(entries, details, userId, today)` にしてテストする。
- 共通の土台: `getHistoryEntries(supabase, userId)`。`getSessionScope` の結果から、確定の参加と主催に絞る。対象のセッションを ID の塊ごとに取り、`{ id, role, phase, system }` を作る。`getHistorySessions` の絞り込みと件数の両方がこれを使う。今のシステム絞り込みの2段の問い合わせ（`adapter.ts:717-750`）は、これに置き換える。
- 今年の対象だけ、`getScheduleBlocks` と `session_participants`（CONFIRMED、`user_id`）を ID の塊ごとに取る。
- API: `src/app/api/sessions/history/overview/route.ts`（未ログインは 401、`Cache-Control: private, no-store`。`history/route.ts` と同じ作り）。
- クライアント: `listQueries.ts` に `buildHistoryOverviewUrl()` と `historyOverviewQueryOptions(viewerId, fetcher)`。
- 型: `interface.ts` に `HistoryOverview = { year; summary: { sessionCount; keeperCount; playMinutes; companionCount }; facets: { roles: Record<RoleFilterValue, number>; statuses: Record<StatusFilterValue, number>; systems: { systemId; name; count }[] } }`。

## スマホ（390px）の形

- 一覧: セッション一覧と同じく、容器の幅が狭いときは左の列を出さない（`browse_sideColumn`）。見出しの行の下の段に `FilterSheet`（「絞り込み」、`activeFilterCount` は roles・statuses・historySystems の数の合計、`totalCount` は絞り込んだ後の件数）を置く。シートの中は `HistorySidePanel variant="sheet"`（表示の切り替えのリンクと絞り込み。リンクを押したらシートを閉じる）。並び替えは見出しの行の右に残す。
- 今年のまとめ: 狭いときは 2×2、広いときは 4 列（容器クエリ）。
- 行: `PlayHistoryRow` の今の2段をそのまま使う。
- 詳細: `TwoPaneShell` が一覧を隠すので、縮めた一覧は出ない。`SessionDetailBackLink` を出す。数値の面は折り返す。参加者カードは1列。
- 2ペインのときの重複: `SessionDetailBackLink` の `narrowOnly` を `/sessions/history` でも効くようにする（今は `listPath === '/sessions'` のときだけ。`SessionDetailBackLink.tsx:26`）。

## 前提条件

- DB の変更とマイグレーションは無い。
- 推測していること: 同じセッションの確定の参加者と、そのユーザーの `nickname`・`image` は RLS で読める（`users/[id]/adapter.ts:78-86` が同じ読み方をしているため）。Batch 1 の adapter のテストで確かめる。
- `storybook build` と `test:storybook`、E2E は実行しない（Storybook の確認は起動中の 6006 で目で見る）。

---

## Batch 1: 履歴の対象と役割を1か所で決める

adapter の土台を作り、一覧の API が行に要るデータを返すようにする。画面はまだ変えない。

### Step 1-1. `getHistoryEntries` を作る

- `src/app/(main)/sessions/adapter.ts`。`getSessionScope` の結果を、確定の参加と主催に絞る。状態が完了か中止のセッションの `{ id, role: 'KEEPER'|'PLAYER'|'SPECTATOR'|'host', phase, systemId, systemName, scheduleDate, keeperId }` を返す。

### Step 1-2. `getHistorySessions` を entries の上に作り直す

- 役割・状態・システムの絞り込みは entries の上で行う。今のシステム絞り込みの問い合わせ（`:717-750`）は消す。並び順とページは `getScopedSessionPage` のまま。
- `myRole` は entries の役割を使う（host なら `null`）。
- ページ分の ID について、確定の参加者と `users(nickname, image)` を1回の問い合わせで取り、`participants` を足す。完了のセッションには `durationMinutes` を足す。
- `isReviewed`・`hasVideo` は Batch 7 まで残す。

### Step 1-3. 型

- `interface.ts` に `HistorySession = MySessionWithRole & { participants; durationMinutes: number | null }` を足し、`historyListQueryOptions` の型にする。

### Step 1-4. テスト

- `__tests__/adapterWorkspace.test.ts`（`:427-460`）と `__tests__/adapter.test.ts`（`:484-570`）を新しい定義に合わせる。

### Review Checkpoint: Batch 1

- [ ] 申請中（PENDING）だけの参加は、履歴に出ない
- [ ] `roles=['keeper']` では GM のセッションだけが返る。作成しただけのものは入らない
- [ ] 役割を指定しないときは、作成しただけのものも `myRole: null`・`isHost: true` で返る
- [ ] 確定の参加者の顔と、完了のときだけ `durationMinutes` が載る。中止と確定日程なしは `null`
- [ ] システムの絞り込みが今と同じ結果になる
- [ ] `pnpm check` / 関連 vitest / `/review-diff` / コミット

## Batch 2: 今年のまとめと件数の集計、取得の口

### Step 2-1. 集計の純関数

- 新規: `sessions/historyOverview.ts`（`aggregateHistoryOverview`）と `__tests__/historyOverview.test.ts`

### Step 2-2. adapter と API

- `adapter.ts` に `getHistoryOverview(userId, today)`。
- 新規: `src/app/api/sessions/history/overview/route.ts` と `__tests__/route.test.ts`（`upcoming/__tests__/route.test.ts` と同じ作り）。
- `interface.ts` に `HistoryOverview`。

### Step 2-3. query

- `listQueries.ts` に `sessionListKeys.historyOverview`、`buildHistoryOverviewUrl`、`historyOverviewQueryOptions`。`__tests__/listQueries.test.ts` に key と無効化を足す。

### Review Checkpoint: Batch 2

- [ ] 中止は回数・時間・人数に入らない。観戦は回数に入る。GM の回数は GM だけ
- [ ] 時間は確定日程の合計を時間に四捨五入する。確定日程が無いものは 0 分
- [ ] いっしょに遊んだ人は、自分を除き重なりなく数える。`keeper_id` は入り、作成しただけの作成者は入らない
- [ ] 日本時間の年の境目: `2026-12-31T15:30Z` は 2027年、`2026-12-31T14:30Z` は 2026年
- [ ] facets: 役割・状態・システムの件数が entries と一致する。host はどの役割にも入らない。システムは件数の多い順（同数なら名前順）
- [ ] API: 未ログインは 401、成功は `private, no-store`
- [ ] `pnpm check` / 関連 vitest / `/review-diff` / コミット

## Batch 3: 年月区切りの行を共通部品にする

### Step 3-1. blocks へ移す

- `git mv` で `users/[id]/_components/PlayHistoryRow.tsx`・`PlayHistoryRowContent.tsx`・`PlayHistoryRowSkeleton.tsx` と stories を `src/components/blocks/PlayHistoryRow/` に移す。
- 新規: `styles.ts`（`users/[id]/_components/styles.ts` の行と月の分を移し、容器を `play-history` にする）、`PlayHistoryMonth.tsx`、`index.ts`、`PlayHistoryRow.test.tsx`。Story の title は `Blocks/PlayHistoryRow` など。

### Step 3-2. 年月の分け方

- 新規: `src/lib/groupByJstMonth.ts` と `src/lib/__tests__/groupByJstMonth.test.ts`。`users/[id]/playStats.ts` の `groupPlayRecordsByMonth` はこれを使う。

### Step 3-3. ユーザー詳細を付け替える

- `users/[id]/_components/PlayHistorySection.tsx` は `PlayHistoryMonth` と `PlayHistoryRow` を使う。`users/[id]/_components/styles.ts` から移した分を消す。

### Review Checkpoint: Batch 3

- [ ] `PlayHistorySection.test.tsx` と `playStats.test.ts` が変更なしで通る
- [ ] `PlayHistoryRow.test.tsx`: 中止と時間なしは「—」、顔の `aria-label` が「参加者 N人」、渡した `href` へのリンク
- [ ] `groupByJstMonth`: 来た順を保つ。日付なしは「開催日未定」
- [ ] `pnpm exec panda cssgen --outfile <一時ファイル>` に `@container play-history` の規則が出る
- [ ] `pnpm check` / 関連 vitest / `/review-diff` / コミット

## Batch 4: 左の列（表示の切り替えのリンクと絞り込み）

### Step 4-1. 予定の件数を共通にする

- 新規: `sessions/_components/SessionsBrowse/useUpcomingGroupCounts.ts`（`useSessionsSidePanel.ts:41-74, 100-124` の件数の部分を切り出す）。

### Step 4-2. `SessionGroupNav`

- 新規: `sessions/_components/SessionsSidePanel/SessionGroupNav.tsx` と stories。`nav` の中の `ul` に、すべて・参加予定・日程調整・募集中（件数。`serializeUpcomingSearchParams` でリンクを作る）と、過去のセッション（`aria-current="page"`）を並べる。

### Step 4-3. `HistoryFilters`

- 新規: `history/_components/HistoryFilters/*`。役割・状態・システムの3つの `fieldset`。`Checkbox` を使い、件数は `FeedbackFilters.tsx:120-130` と同じ出し方。件数が無いときは出さない。「条件をクリア」。`variant: 'panel'|'sheet'`。

### Step 4-4. `HistorySidePanel`

- 新規: `history/_components/HistorySidePanel/*`。`BrowsePanel layout="filter"` の中に、`BrowsePanelHeader`「表示の切り替え」、`SessionGroupNav`、区切り線、`HistoryFilters`。

### Review Checkpoint: Batch 4

- [ ] `HistoryFilters.test.tsx`: チェックを入れると `onChange` が選んだ値の配列（決まった順）で呼ばれ、外すと抜ける
- [ ] 件数が読み上げ用の「N件」で入る。件数が無いときはチェックボックスだけ
- [ ] 選んだものがあるときだけ「条件をクリア」が出て、押すと全部を空にする
- [ ] `SessionsSidePanel.test.tsx` が変更なしで通る
- [ ] `pnpm check` / 関連 vitest / `/review-diff` / コミット

## Batch 5: 一覧の本体

### Step 5-1. 条件の扱いをまとめるフック

- 新規: `history/_components/HistoryBrowse/useHistoryFilters.ts`。roles・statuses の検証、API の文字列、`listQuery`、先読みと長さの確認（`HistoryTab.tsx:68-75, 106-148`）を移し、`setFilters`・`setSort`・`clear` を返す。

### Step 5-2. `HistoryYearSummary`

- 新規: `history/_components/HistoryYearSummary/*`。`section aria-label="今年のまとめ"` の中に `dl`。読み込み中はスケルトン、失敗は「今年のまとめを取得できませんでした」。

### Step 5-3. `HistoryList`

- 新規: `history/_components/HistoryList/*`。`SessionPagePanel`（title「過去のセッション」、件数バッジ、actions に並び替えの `ToggleGroup` と `filterAction`）の中に、`SearchQueryLengthAlert`、まとめ、`groupByJstMonth` で分けた `PlayHistoryMonth`（h2）と `PlayHistoryRow`（`href` は `/sessions/history/{id}{listQuery}`）、空（2種類）、失敗と再試行、`SessionLoadMore`。
- 役割のラベル: `myRole` があれば `getParticipantRoleLabel(myRole)`、無ければ「主催」。

### Step 5-4. `HistoryBrowse`（一覧のとき）

- 新規: `history/_components/HistoryBrowse/{HistoryBrowse.tsx, styles.ts, index.ts}`。`SessionsBrowse` と同じ grid。広い画面は `HistorySidePanel`、狭い画面は `FilterSheet`。overview の query をここで1回だけ読み、件数とまとめに渡す。

### Review Checkpoint: Batch 5

- [ ] URL の条件で、最初のページを1回だけ取る
- [ ] 最初の取得中は空を出さない。条件があるときは「条件に合うセッションはありません」、無いときは履歴の空
- [ ] 詳細を開いて一覧が見えない間は取らず、見えると取る
- [ ] 年月の見出し（h2「2026年11月」）ごとに行が並び、行のリンク先が `/sessions/history/{id}?roles=…`
- [ ] 並び替えを押すと `historySort=date_asc`、`date_desc` のときは URL から消える
- [ ] まとめの4つの値と単位が出る。失敗のときは案内が出る
- [ ] `pnpm check` / 関連 vitest / `/review-diff` / コミット

## Batch 6: 一覧の経路を差し替え、ページの Story を作り直す

### Step 6-1. 経路

- `history/SessionHistoryRoute.tsx`: `getAllSystems` をやめて `<HistoryBrowse viewerId={userId} />` を返す（`LoginPrompt` は今のまま）。
- `history/page.tsx`: `buildHistoryOverviewUrl()` も `preload`。`metadata.title` を「過去のセッション」に。
- `history/layout.tsx`: fallback を新しい `history/_components/HistoryBrowseSkeleton.tsx` に。
- `sessions/_components/SessionBrowseSkeleton.tsx` から `variant="history"` を消す。stories の履歴の Story も消す。

### Step 6-2. ページの Story

- `history/SessionHistoryPage.stories.tsx`（title `Pages/Sessions/履歴`）を、`HistoryBrowse` に `fetcher` のモックを渡す形に作り直す。Story: 既定、スマホ、絞り込み中、条件に合わない空、履歴なし、読み込み中、取得失敗、まとめの取得失敗、未ログイン。

### Review Checkpoint: Batch 6

- [ ] `pnpm vitest run src/app/(main)/sessions` が通る
- [ ] 型チェックが通る。起動中の Storybook で各 Story が描画される
- [ ] `/review-diff` / コミット

## Batch 7: 使われなくなった部品を消す

### Step 7-1. 削除

- `sessions/_components/HistoryTab/`、`sessions/_components/__tests__/HistoryTab.test.tsx`、`sessions/_components/FilterPanel/`

### Step 7-2. レビュー済み・動画ありを消す

- `SessionList.tsx` の `showMeta` と関連する表示、`SessionList.test.tsx` の該当する場合、`interface.ts` の `isReviewed`・`hasVideo`、`adapter.ts` のレビュー・動画の問い合わせ、`__tests__/adapter.test.ts` の該当する期待

### Review Checkpoint: Batch 7

- [ ] `rg "HistoryTab|showMeta|isReviewed|hasVideo|_components/FilterPanel" src` が0件（`components/blocks/FilterPanel` は別物）
- [ ] `pnpm check` / vitest / `/review-diff` / コミット

## Batch 8: 詳細の左の縮めた一覧

### Step 8-1. 条件の要約

- 新規: `history/_components/HistoryCompactList/filterSummary.ts` と test。例: 「すべての役割・完了と中止 / 新しい順」「GM・PL・完了 / クトゥルフ神話TRPG / 古い順」。

### Step 8-2. 行と一覧

- 新規: `HistoryCompactRow.tsx`（`browseCompactRow` と `BrowseCompactRowContent`。日付は `DateBlock`、選んでいる行は `aria-current="page"`。3段目は「{役割}・{状態}」）
- 新規: `HistoryCompactList.tsx`（`BrowsePanel as="nav" layout="compact"`。「一覧に戻る」、h2「過去のセッション」、件数バッジ、actions に `FilterSheet`、summary に要約。年月ごとに h3。続きを読む、失敗、空）と styles・index・test・stories
- 一覧と同じ `historyListQueryOptions` を使い、キャッシュを共有する。

### Step 8-3. `HistoryBrowse` で切り替える

- 詳細を開いているときは `HistoryCompactList` を出す（`SessionsBrowse.tsx:39-47` と同じ）。

### Review Checkpoint: Batch 8

- [ ] 要約の文が、役割・状態・システム・並び順の組み合わせで期待どおり
- [ ] 選んでいる行だけが `aria-current="page"`
- [ ] 「一覧に戻る」のリンク先が `/sessions/history?…`（今の条件を保つ）
- [ ] 年月の h3 で区切られる。一覧と同じ query key で二重に取らない
- [ ] `pnpm check` / 関連 vitest / `/review-diff` / コミット

## Batch 9: 終わったセッションの詳細のデータと経路

### Step 9-1. 共通の部分を切り出す

- `sessions/[id]/viewModel.ts`: 役割の判定とフォロワー限定の扱い（`:152-170`）を `resolveSessionViewer(session, currentUserId)` に切り出す。
- `scenarios/[id]/adapter.ts`: レビューの集計（`:49-60`）を `getScenarioReviewStats(scenarioId)` に切り出す。

### Step 9-2. 履歴の詳細の viewModel

- 新規: `history/[id]/interface.ts`（`EndedSessionView`）、`history/[id]/viewModel.ts`（`loadEndedSessionView(id)`。完了でも中止でもなければ `{ kind: 'redirect' }`）、`history/[id]/__tests__/viewModel.test.ts`

### Step 9-3. 経路

- `history/[id]/page.tsx`: 終わっていなければ `redirect('/sessions/{id}')`、見つからなければ `notFound()`。描画は Batch 10 の部品にするので、Batch 9 と 10 は同じコミットにしてよい。

### Review Checkpoint: Batch 9

- [ ] 進行中のセッションで redirect、完了と中止では view を返す
- [ ] 参加者は確定だけ
- [ ] GM の表示名と画像は参加者の行から引く。無ければ `userName`
- [ ] フォロワー限定で関係の無い人には見つからない扱い（今の詳細と同じ）
- [ ] `[id]/__tests__/viewModel.test.ts` とシナリオの adapter のテストが変更なしで通る
- [ ] `pnpm check` / 関連 vitest / `/review-diff` / コミット

## Batch 10: 詳細の画面

### Step 10-1. 数値の面を切り出す

- `sessions/[id]/_components/SessionStats/`: 表示だけの `StatTiles`（`items: { label; value; note? }[]`）を切り出す。Story は `Pages/Sessions/共通/Components/StatTiles`。

### Step 10-2. 部品

- 新規: `history/[id]/_components/EndedSessionDetailContent.tsx`（`SessionDetailFrame` に backBar・aside・intro・本文を渡す。mobileToc は無し）、`EndedSessionHeader.tsx`、`CompanionsSection.tsx`（名前は自分なら「〇〇（あなた）」）、`PlayedScenarioCard.tsx` と「セッション詳細を開く」、`styles.ts`、`EndedSessionDetailContent.test.tsx`
- `sessions/[id]/_components/SessionDetailBackLink.tsx`: `narrowOnly` を `/sessions/history` でも効くようにする。test に場合を足す。
- `history/[id]/page.tsx`: `EndedSessionDetailContent` を描く。

### Review Checkpoint: Batch 10

- [ ] 完了: 「完了」、システム、「あなたはPL」、「11月22日に完了」、数値3つが出る
- [ ] 中止: 「中止」、完了日なし、プレイ時間は「—」
- [ ] 作成しただけのときは「あなたが主催」
- [ ] 振り返りメモ・結果・レビュー・目次・GMメモ・編集のボタンが無い
- [ ] 「セッション詳細を開く」のリンク先が `/sessions/{id}`
- [ ] 2ペインのときは `SessionDetailBackLink` が隠れる
- [ ] `SessionStats.test.tsx` が変更なしで通る
- [ ] `pnpm check` / 関連 vitest / `/review-diff` / コミット

## Batch 11: 詳細の読み込み中と Story

### Step 11-1. 読み込み中

- 新規: `history/[id]/_components/EndedSessionDetailSkeleton.tsx` とテスト。`history/[id]/loading.tsx` をこれに替える。

### Step 11-2. Story

- 新規: `history/[id]/SessionHistoryDetailPage.stories.tsx`（title `Pages/Sessions/履歴の詳細`。左に `HistoryCompactList`、右に `EndedSessionDetailContent`）。Story: 完了（既定）、中止、主催者、観戦、確定日程なし、シナリオなし、スマホ、読み込み中。
- 部品の Story: `Pages/Sessions/履歴の詳細/Components/{EndedSessionHeader, CompanionsSection, PlayedScenarioCard, EndedSessionDetailSkeleton}`。Server Action を使わないので `sb.mock` の追加は無い。

### Review Checkpoint: Batch 11

- [ ] スケルトンが読み込みの状態を持ち、見出しの位置が本物と同じ
- [ ] 起動中の Storybook で、1920 と 390 でモックと見比べる
- [ ] 全体の最終レビュー `/review-diff` / コミット

---

## テストへの影響

### vitest

| ファイル | 影響 |
|---|---|
| `sessions/_components/__tests__/HistoryTab.test.tsx` | 消す。3件は `HistoryList.test.tsx` に移す（Batch 5・7） |
| `sessions/_components/SessionList/SessionList.test.tsx:203-220` | レビュー・動画の場合を消す（Batch 7） |
| `sessions/__tests__/adapter.test.ts:484-570` | 申請中を外すことと役割の定義に合わせる。`isReviewed`・`hasVideo` を消す（Batch 1・7）。DB を使うテスト |
| `sessions/__tests__/adapterWorkspace.test.ts:427-460` | 履歴のモックの問い合わせを直す（Batch 1） |
| `sessions/__tests__/listQueries.test.ts` | overview の key を足す（Batch 2） |
| `users/[id]/__tests__/playStats.test.ts`・`PlayHistorySection.test.tsx` | 変えずに通ること（Batch 3） |
| `SessionsSidePanel.test.tsx` | 変えずに通ること（Batch 4） |
| `sessions/[id]/__tests__/viewModel.test.ts`・`SessionStats.test.tsx`・`SessionDetailBackLink.test.tsx` | 切り出しの後も通ること。BackLink には場合を足す |

### E2E（こちらでは回さない。壊れうる spec とセレクタ）

| spec | セレクタ | 壊れる理由 |
|---|---|---|
| `e2e/auth/fixed-routes.spec.ts:87-100` | h1「セッション履歴」 | 見出しが「過去のセッション」になる |
| `e2e/auth/sessions.spec.ts:44-51` | h1「セッション履歴」、リンク「セッション一覧に戻る」 | 見出しが変わり、戻るリンクが無くなる |
| `e2e/auth/sessions.spec.ts:61-75` | h1「セッション履歴」 | 見出しが変わる |
| `e2e/auth/session-routing.spec.ts:214-236` | listPane の h2「セッション履歴」、`toHaveURL('/sessions/history/{id}')` | h2 が「過去のセッション」になる。使っているセッションは募集中なので `/sessions/{id}` へ redirect され、URL の確認が落ちる。完了のフィクスチャを使うか、redirect を確かめる内容に変える |
| `e2e/sessions/tabs.spec.ts:26-40` | 未ログインの文 | 変えないので通るはず |

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---|---|
| `src/app/(main)/sessions/historyOverview.ts`・test | 今年のまとめと件数の集計 |
| `src/app/api/sessions/history/overview/route.ts`・test | 集計の API |
| `src/components/blocks/PlayHistoryRow/*` | 年月区切りの行（ユーザー詳細から移す） |
| `src/lib/groupByJstMonth.ts`・test | 年月で分ける |
| `src/app/(main)/sessions/_components/SessionsBrowse/useUpcomingGroupCounts.ts` | 予定の件数（切り出し） |
| `src/app/(main)/sessions/_components/SessionsSidePanel/SessionGroupNav.tsx`・stories | 表示の切り替えのリンク |
| `src/app/(main)/sessions/history/_components/{HistoryFilters,HistorySidePanel,HistoryBrowse,HistoryList,HistoryYearSummary,HistoryCompactList}/*`・`HistoryBrowseSkeleton.tsx` | 一覧と縮めた一覧 |
| `src/app/(main)/sessions/history/[id]/{interface.ts,viewModel.ts,__tests__/viewModel.test.ts}` | 履歴の詳細のデータ |
| `src/app/(main)/sessions/history/[id]/_components/*` | 履歴の詳細の画面 |
| `src/app/(main)/sessions/history/[id]/SessionHistoryDetailPage.stories.tsx` | `Pages/Sessions/履歴の詳細` |

### 変更ファイル

| ファイル | 変更内容 |
|---|---|
| `src/app/(main)/sessions/adapter.ts`・`interface.ts`・`listQueries.ts` | 履歴の対象・集計・query |
| `src/app/(main)/sessions/history/{SessionHistoryRoute.tsx,page.tsx,layout.tsx,SessionHistoryPage.stories.tsx}` | 新しい一覧へ |
| `src/app/(main)/sessions/history/[id]/{page.tsx,loading.tsx}` | 履歴の詳細へ、redirect |
| `src/app/(main)/sessions/_components/SessionsBrowse/useSessionsSidePanel.ts` | 件数の切り出し |
| `src/app/(main)/sessions/_components/SessionBrowseSkeleton.tsx`・stories | 履歴の variant を消す |
| `src/app/(main)/sessions/_components/SessionList/*` | `showMeta` を消す |
| `src/app/(main)/sessions/[id]/viewModel.ts` | `resolveSessionViewer` の切り出し |
| `src/app/(main)/sessions/[id]/_components/SessionStats/*` | `StatTiles` の切り出し |
| `src/app/(main)/sessions/[id]/_components/SessionDetailBackLink.tsx`・test | 履歴でも2ペインのときは隠す |
| `src/app/(main)/scenarios/[id]/adapter.ts` | `getScenarioReviewStats` の切り出し |
| `src/app/(main)/users/[id]/{playStats.ts,_components/PlayHistorySection.tsx,_components/styles.ts}` | 共通の行へ付け替える |

### 削除ファイル

`sessions/_components/HistoryTab/*`、`sessions/_components/__tests__/HistoryTab.test.tsx`、`sessions/_components/FilterPanel/*`、`users/[id]/_components/PlayHistoryRow*.tsx`（blocks へ移す）

## 検証方法

### 自動テスト

```bash
pnpm check
pnpm vitest --maxWorkers=2 "src/app/(main)/sessions" "src/app/(main)/users" "src/app/(main)/scenarios" src/components/blocks/PlayHistoryRow src/lib src/app/api/sessions
# E2E はユーザーが回す: e2e/auth/fixed-routes.spec.ts, e2e/auth/sessions.spec.ts, e2e/auth/session-routing.spec.ts, e2e/sessions/tabs.spec.ts
```

### 手動テスト（起動中の Storybook と dev サーバー）

- [ ] PC 1920: 左の列（表示の切り替えのリンクと件数、役割・状態・システムのチェックボックスと件数）、見出しと件数、並び替え、今年のまとめ、年月の行が、モックの並びで出る
- [ ] チェックを入れると URL の `roles`・`statuses`・`historySystems` が変わり、戻る・進むで状態が戻る。並び替えで `historySort` が変わる
- [ ] 行を押すと2ペインになり、左に縮めた一覧（選んでいる行が accent）、右に履歴の詳細。「一覧に戻る」で条件と位置が戻る
- [ ] 通常の詳細でセッションを完了にした後、履歴の一覧に来ると、まとめと件数が更新されている
- [ ] スマホ 390: 「絞り込み」のシートに表示の切り替えと絞り込みが入る。まとめが 2×2。詳細では「一覧に戻る」から戻れる
- [ ] 進行中のセッションの `/sessions/history/{id}` は `/sessions/{id}` へ移る
- [ ] キーボード: チェックボックス・並び替え・行・「セッション詳細を開く」を Tab で順に操作でき、フォーカスリングが見える
