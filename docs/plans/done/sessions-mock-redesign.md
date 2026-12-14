# セッションの一覧・詳細・作成をモックに合わせる

## Context

画面モック「画面モック（フロストトーン）」（https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92）の SessionsMain・SessionsDetail（主催者の表示）・SessionNew に合わせて、自分が参加・主催しているセッションの一覧・詳細・作成を作り直す。これらのモックは募集・スケジュールの計画（`recruitment-schedule-mock-redesign.md`）やホーム・フィードバックの計画（`home-feedback-mock-redesign.md`）を立てた後にモックへ足されたため、どちらの計画にも入っていない。前の計画で作り直したのは、もとはセッション一覧の「公開」タブだった募集一覧（`/recruitments`）だけ。

あわせて、2ペインの外枠を `TwoPaneShell` に統一する。今はシナリオ（`ScenarioBrowseShell`）とフィードバック（`TwoPaneShell`）が詳細を `ScrollArea` でスクロールさせ、セッション・履歴・募集（`SessionBrowseShell`）だけが詳細の `<section>` そのものをスクロールさせている。見た目はどちらもモックどおり（PC では左右が別々にスクロール）だが、作りが2種類ある。

モックは PC（1920px）だけを描いている。スマホ・タブレット、読み込み中・エラー・空の状態は、実装済みの募集・フィードバックの慣習に合わせる。

## 決定事項

`★` はユーザーに確認して決めたもの（2026-11-30）。それ以外は推奨の案で決めている（変えたい点があれば指摘してもらう）。

| 項目 | 方針 | 理由 |
|------|------|------|
| ★ 2ペインの外枠 | セッション・履歴・募集・シナリオをすべて `TwoPaneShell` に載せ替え、`SessionBrowseShell`・`SessionBrowseDetailPane`・`ScenarioBrowseShell`・`ScenarioBrowseDetailPane`・`DetailScrollContext` を削除する。詳細は `ScrollArea` でスクロールし、狭い画面ではページ全体でスクロールする（シナリオ・フィードバックの作り） | ユーザー判断。作りを1つにする。TwoPaneShell はシナリオの作りを汎用にしたもので、違うのはセッションの系統だけ |
| 目次のスクロール先 | `TwoPaneShell` が詳細の `ScrollArea` の viewport を Context で配り、`SectionToc` はそれを使う（無ければ window）。セッション詳細・募集詳細・シナリオ詳細で同じ仕組みにする | 今は `DetailScrollContext` がセッションの系統だけにある |
| 面と余白 | すべて `BrowsePanel`（白の内側の線・角丸28・見出しまで上28/左24・面の見出し16px/600）。モックの padding や見出しの大きさ（26px・32px）には合わせない | 募集で決めた慣習（メモリ `layout-gutter-consistency`） |
| 一覧の左の列 | `BrowsePanel layout="filter"` に「表示の切り替え（すべて・参加予定・日程調整・募集中、件数）」「過去のセッション」「次の開催まで」「月のカレンダー」を置く | モックどおり |
| 表示の切り替えの状態 | URL の `group`（`searchParams.ts`・`routeState.ts` の引き継ぐキーに足す） | 詳細を開いて戻っても保つ |
| 次の開催まで | `/api/sessions/upcoming` に直近1件（日本時間の今日以降）を返す口を足し、`sessionListKeys` の下のキーで取る。「あと N日」の基準の今日はサーバーで決めて渡す | 作成・確定のあと `markSessionListsDirty` で一緒に更新される。クライアントの Date だと hydration がずれる |
| 月のカレンダー | ホームの `MiniCalendar` を `src/components/blocks/` に移して共用する。日付を押すと本体を `view=calendar&day=` にする。本体のカレンダー表示（`CalendarView`）は残し、週の始まりを月曜に揃える | 2つ目の使い手ができた。カレンダー表示を消すのは機能の削除になる |
| 並び替え・表示の切り替え | 一覧の面の見出しの行（`BrowsePanelHeader` の actions）に移す。並び替えの aria-label「各グループ内の並び替え」は保つ | モックの配置。E2E を変えずに済む |
| 「セッションを作成」 | 一覧の面の見出しの行に置く | ヘッダーに画面ごとの操作の枠が無い（ホームの計画と同じ） |
| グループ | 見出しを折りたたみのボタンにする（ローカル state）。h2 の id `scheduled-title`・`unscheduled-title` と region 名は保つ | モックどおり。E2E が見ている |
| カード | 2列。日付の箱（直近はアクセント、未定は破線）・システム・タイトル・役割・人数「確定 / 上限」・時間帯（未定なら「約N時間」）・状態・行動ラベル。タイトルだけをリンクにし、`::after` でカード全体を押せるようにする | モックどおり。フィードバックのカードと同じ作り（操作要素を入れ子にしない） |
| 人数の数え方 | 確定の参加者（観戦を除く）/ `max_participant_count`。上限が0なら「N人」 | 詳細の `confirmedCount` と揃える。今は申請中・辞退も数えている不具合を直す |
| 行動ラベル | 「詳細を見る / 申請を確認（主催の申請待ち）/ スケジュールを提出（未提出）/ 承認待ち（自分が申請中）」の4種類。申請待ちと提出状況は、ページ分の ID でまとめて取る。ホームの `getHomeTodos` の問い合わせと共通の関数にする | モックどおり。カードごとに取ると N+1 |
| 詳細の左の列 | 縮めた一覧 `SessionCompactList`（募集の `RecruitmentCompactList` と同じ作り）。h2「セッション」、行のリンク名にセッション名、`aria-current="page"` | モックどおり。E2E が見ている |
| 詳細の外枠 | `BrowsePanel layout="detail" detailLayout="withToc"`（シナリオ詳細と同じ）。右の列に目次（rows）と「開催まで」のカード | モックどおり |
| 詳細の戻り導線 | 2ペインでは左の列の「一覧に戻る」だけ。一覧が隠れる狭い画面では詳細の上端に出す | PC で2つ見えると E2E の strict mode に当たる（募集詳細と同じ） |
| 見出し部 | 「あなたが主催」のチップ（manager のとき）とシナリオのリンクを足す | モックどおり |
| ★ キャンセルの操作 | 「セッションの操作」メニューの中に残し、項目の名前を「セッションを取り消す」にする。「確定日程を編集」など主な操作だけをボタンで出す | ユーザー判断。取り消せない操作なので押し間違えにくい場所に置き、名前で何が起きるかを伝える |
| 数値の行 | 開催日・時間・参加者「確定 / 上限」・想定時間（シナリオの `min_playtime`・`max_playtime` を時間に直す） | モックどおり。DB 変更は不要 |
| 基本情報 | dl の6項目（シナリオ・システム・最大人数・公開範囲（「公開」も常に出す）・GM・作成日）。開催日程は数値の行へ移す。aria-label「基本情報を編集」は保つ | モックどおり |
| 参加者 | 2列のカード、役割、キャラシの状態、空き枠のカード（破線「空き N人」） | モックどおり |
| ★ キャラシ | モックどおり出す。確定したプレイヤー（`participant_type = PLAYER`）は全員キャラシを出すものとみなし、未提出を赤で出す。赤の「未提出」は manager と本人にだけ出し、他の人には「キャラシあり / なし」を中立に出す。右の列の「キャラシ提出 n/m人」は manager にだけ出す | ユーザー判断。未確定の情報や他人の状況を guest に出さない（`toSessionDetailView` の出し分けに沿う） |
| 会場・ツール | リンクのカード。補足には種類（Discord / ココフォリア / その他）と URL のホスト名を出す | DB に説明の列が無い。足すほどの要件ではない |
| GMメモ | 「主催者だけに表示」のバッジ | モックどおり。出し分けは今のまま |
| ★ タイムラインの日程確定 | `game_sessions.schedule_confirmed_at`（timestamptz, NULL 可）を足し、日程を確定したときに記録する。既存の行は NULL のままにし、その場合は日付の欄を出さない。マイグレーションはオーケストレータが作り、適用前にユーザーに確認する | ユーザー判断。原則4（暫定案を入れない） |
| タイムラインの並びと文言 | 新しい順。文言はモックに揃える（「セッションを作成」「○○さんの参加を承認」「日程を○月○日（○）○:○に確定」） | モックどおり。E2E の文言も直す |
| 参加者・ゲストの詳細 | 操作（スケジュールの提出・辞退・申請の取り消し・参加申請）は右の列の目次の上の操作カードにする（footer をやめる） | モックは主催者だけ。募集詳細の申請カードと同じ置き方 |
| 作成の外枠 | 左の列（一覧に戻る・h1「セッションを作成」・目次（完了のチェック・必須/任意）・説明の面）と右の面（フォーム＋右に固定のプレビュー＋下端の送信バー）。列の幅は2ペインと同じ | モックどおり。h1 は1つ（E2E と axe） |
| 作成のセクション | 基本情報 → シナリオ → 参加者 → 日程と募集の設定 の順。募集文に文字数（「58 / 500」）。シナリオは画像・HO の種類（`handout_type`）。作成者の参加種別は3枚のラジオカードで、ラベルは `ParticipantTypes`（キーパー・プレイヤー・観戦者） | モックどおり |
| 招待メンバーの役割 | 変えられるまま残す（見た目だけ揃える） | 機能の削除になる |
| 作成の目次の完了 | 基本情報は名前と募集文が入力済み、シナリオは選択済みで完了。参加者と日程は「任意」とだけ出し、チェックは付けない | 任意の項目にチェックが付かないと誤解されやすい |
| プレビュー | 募集一覧のカード（`RecruitmentCard`）に、フォームの値から作った値を渡す。GM 名は自分の nickname | 本物の見え方と一致する |
| 送信バー | PC は面の下端に固定。狭い画面はフォームの末尾に置く（BottomNav と重ねない）。文言は参加種別に合わせる（「作成すると、あなたはキーパーとして参加します」） | モックどおり |
| 用語 | 参加者個人の空き時間は「スケジュール」、開催日時は「日程」 | terminology.md |
| アニメーション | 既存の遷移はそのまま。`prefers-reduced-motion` で止めない | ユーザーの方針 |

## 画面ごとのモックと実装の差

### セッション一覧（SessionsMain）

| 観点 | モック | 今の実装 | 対応 |
|------|------|------|------|
| 全体 | 左の列（312px）＋右の一覧の面 | 一覧の面1枚（`SessionPagePanel`） | 募集と同じ構造（S3） |
| 表示の切り替え | すべて・参加予定・日程調整・募集中と件数 | なし | 新規。URL の `group`（S3） |
| 過去のセッション | 左の列の行のリンク | 一覧の面の中のリンク | 左に移す。名前「過去のセッション」は保つ（S3） |
| 次の開催まで | 「あと7日」・日時・卓名 | なし | 新規（S2・S3） |
| 月のカレンダー | 開催日の印・前の月・次の月 | 本体のカレンダー表示だけ | `MiniCalendar` を共用（S2・S3） |
| 見出し | 並び替え・表示の切り替えが見出しの行 | 本体の上 | 見出しの行に移す（S4） |
| グループ | 折りたためる見出し・件数 | h2 と注記 | 折りたたみを足す（S4） |
| カード | 2列・日付の箱・人数「3 / 4人」・時間帯・行動ラベル4種類 | 1列・カード全体がリンク・「参加者 N人」・行動ラベル3種類 | 作り直す（S1・S4） |

### セッション詳細（SessionsDetail、主催者の表示）

| 観点 | モック | 今の実装 | 対応 |
|------|------|------|------|
| 左の列 | 縮めた一覧 | 一覧と同じカード | `SessionCompactList`（S5） |
| 外枠 | 記事＋右の列（280px） | 独自の外枠と横向きの目次 | `BrowsePanel detail withToc`（S6） |
| 見出し部 | チップ「あなたが主催」・シナリオのリンク | system・h1・状態・初心者歓迎 | 足す（S6） |
| 進行 | 4段のステップと主な操作 | `SessionPhaseStepper` とメニュー | 見た目を合わせ、キャンセルの名前を変える（S6） |
| 数値の行 | 開催日・時間・参加者・想定時間 | なし | 新規 `SessionStats`（S6） |
| 基本情報 | dl の6項目 | 開催日程など | 並べ替え・作成日（S7） |
| 参加者 | 2列・キャラシ・空き枠 | 一覧 | 作り直す（S7） |
| 会場・ツール | リンクのカードと補足 | ラベルと URL | 種類とホスト名（S7） |
| タイムライン | 新しい順・確定した日 | 古い順・開催日を日付に表示 | 列を足して記録（S7） |
| 右の列 | 目次・開催までのカード（キャラシ提出 n/m） | 横向きの目次 | 新規 `SessionCountdownCard`（S6） |

### セッション作成（SessionNew）

| 観点 | モック | 今の実装 | 対応 |
|------|------|------|------|
| 全体 | 左の列（目次・説明）＋右の面（フォーム・プレビュー・送信バー） | `PageHeader` とフォーム1枚 | 作り直す（S9） |
| セクションの順番 | 基本 → シナリオ → 参加者 → 日程と募集 | 基本 → 参加者 → シナリオ → その他 | 並べ替える（S9） |
| 募集文 | 文字数 | なし | 足す（S10） |
| シナリオ | 画像・HO の種類 | 名前・人数・時間 | 足す（S10） |
| 参加種別 | 3枚のラジオカード | Select（ラベルが enum と食い違う） | 作り直す（S10） |
| プレビュー | 募集での見え方 | なし | 新規（S10） |

## 前提条件

- ブランチ `feature/ui-redesign-scenarios`。ホーム・フィードバックの計画の Batch がコミット済みであること（`TwoPaneShell` の props が固まってから着手する）。
- DB の変更（`schedule_confirmed_at`）は、オーケストレータが `apply_migration` で行い、`src/db/types.ts` を再生成する。適用前にユーザーに確認する。Codex には DB に触らせない。
- トークンは PandaCSS MCP で既存を探し、無いものだけ役割名で `semanticTokens.ts` に足す（日付の箱のアクセント・破線の枠など）。
- Codex への制約は `codex-harness.md` のとおり。vitest は `--maxWorkers=2`。

---

## Batch S0a: TwoPaneShell に目次のスクロール先を足し、シナリオを載せ替える

### Step S0a-1. スクロール先の Context

- `src/components/blocks/TwoPaneLayout/`（`TwoPaneDetailPane` が `ScrollArea` の viewport を Context で配る。`useTwoPaneDetailScroller` を足す）、`SectionToc`（スクロール先を Context から取り、無ければ window）、テスト。

### Step S0a-2. シナリオを載せ替える

- `scenarios/(browse)/layout.tsx` を `TwoPaneShell` にし、`ScenarioBrowseShell`・`ScenarioBrowseDetailPane` を削除する。テスト（`ScenarioBrowseShell.test.tsx` の中身は `TwoPaneShell` のテストへ移すか、重なる分は消す）・Story。

### Review Checkpoint: Batch S0a

- [x] `pnpm check` / 関連 vitest / `/review-diff`
- [x] E2E: `e2e/scenarios`、`.storybook/tests/pages.spec.ts` のシナリオ
- [x] コミット（`refactor(ui): シナリオの2ペインを TwoPaneShell に載せ替える`）

## Batch S0b: セッション・履歴・募集を TwoPaneShell に載せ替える

### Step S0b-1. 外枠の載せ替え

- `sessions/(browse)/layout.tsx`・`sessions/history/layout.tsx`・`recruitments/layout.tsx` を `TwoPaneShell` にする。一覧の位置の復元（`getScroller`）は TwoPaneShell の慣習（一覧の viewport → window）にする。
- `SessionBrowseShell`・`SessionBrowseDetailPane`・`DetailScrollContext` を削除し、`SessionDetailContent`・`RecruitmentDetailContent` の目次を S0a の Context に切り替える。

### Step S0b-2. テストの追随

- `SessionBrowseShell.test.tsx` の中身のうち、TwoPaneShell に無い確認だけを移す。E2E の `session-routing.spec.ts`（スライド・位置）、`.storybook/tests/pages.spec.ts`（詳細の section の `scrollTop` を、ScrollArea の viewport に）を直す。

### Review Checkpoint: Batch S0b

- [x] `pnpm check` / 関連 vitest / `/review-diff`
- [x] E2E: `e2e/sessions`、`e2e/auth/session-*.spec.ts`、募集
- [x] コミット（`refactor(ui): セッション・履歴・募集の2ペインを TwoPaneShell に載せ替える`）

## Batch S1: 一覧のデータ

### Step S1-1. カードに要る項目

- `sessions/adapter.ts`（`getScopedSessionPage` の select に `max_participant_count`・シナリオの `min_playtime`/`max_playtime`、参加者に `participant_status`・`participant_type`）、確定の参加者だけを数える、`interface.ts`、テスト（履歴と共用なので履歴のテストも回す）。

### Step S1-2. 行動ラベルの材料

- 申請待ちの件数と、自分のスケジュールを提出したかを、ページ分の ID でまとめて取る関数（ホームの `getHomeTodos` と共通にする）。`getUpcomingSessions` から使う。テスト。

### Review Checkpoint: Batch S1

- [x] `pnpm check` / 関連 vitest / `/review-diff`
- [x] コミット（`feat(sessions): 一覧のカードに人数の上限・所要時間・行動の材料を取る`）

## Batch S2: 次の開催と月のカレンダーを共通にする

### Step S2-1. 部品と取得

- `home/_components/MiniCalendar.tsx` を `src/components/blocks/MiniCalendar/` に移し、月の範囲と印の日付を props にする。ホームを追随させる。
- `/api/sessions/upcoming` に直近1件の口、schema・テスト、`listQueries.ts` のキーと options。
- `CalendarView` の週の始まりを月曜にする。

### Review Checkpoint: Batch S2

- [x] `pnpm check` / 関連 vitest / `/review-diff`
- [x] コミット（`refactor(ui): 月のカレンダーと次の開催の取得を共通にする`）

## Batch S3: 一覧の左の列

### Step S3-1. 左の列

- 新規 `SessionsSidePanel`（表示の切り替えと件数・過去のセッション・次の開催まで・月のカレンダー）、`searchParams.ts`（`group`）、`routeState.ts`、`(browse)/layout.tsx`、`SessionPagePanel`（過去のセッションのリンクを外す）、スマホでは `FilterSheet`、Story・テスト。

### Review Checkpoint: Batch S3

- [x] `pnpm check` / 関連 vitest / `/review-diff`
- [x] E2E: `e2e/auth/sessions.spec.ts`
- [x] コミット（`feat(sessions): セッション一覧に表示の切り替え・次の開催・カレンダーの列を足す`）

## Batch S4: 一覧の本体とカード

### Step S4-1. 見出しとグループ

- `UpcomingTab.tsx`（並び替えと表示の切り替えを見出しの行へ、グループの折りたたみ、`group` での絞り込み）。

### Step S4-2. カード

- `SessionCard` の作り直し（日付の箱・タイトルのリンク・人数・時間帯・行動ラベル4種類）、`SessionList`（2列）、Story・テスト、`.storybook/tests/pages.spec.ts` の一覧の確認。

### Review Checkpoint: Batch S4

- [x] `pnpm check` / 関連 vitest / `/review-diff`
- [x] E2E: `e2e/auth/sessions.spec.ts`・`session-routing.spec.ts`
- [x] コミット（`feat(sessions): セッション一覧の本体とカードをモックの形にする`）

## Batch S5: 詳細の左の縮めた一覧

### Step S5-1. 縮めた一覧

- 新規 `SessionCompactList` と行（日付の箱・タイトル・時間と役割）、詳細を開いたときの切り替え（`RecruitmentBrowse` と同じ）、Story・テスト。

### Review Checkpoint: Batch S5

- [x] `pnpm check` / 関連 vitest / `/review-diff`
- [x] E2E: `session-routing.spec.ts`（h2「セッション」・リンク名・`aria-current`・「読み込み中」0件・API の呼び出し回数）
- [x] コミット（`feat(sessions): セッション詳細の左に縮めた一覧を出す`）

## Batch S6: 詳細の外枠・見出し・進行・右の列

### Step S6-1. 外枠と見出し部

- `SessionDetailContent.tsx` を `BrowsePanel detail withToc` にする。「あなたが主催」のチップとシナリオのリンク。戻り導線の出し分け。`[id]/styles.ts` の使われなくなった定義を削除する。

### Step S6-2. 進行と数値と右の列

- `SessionPhaseStepper` の見た目、キャンセルの項目名「セッションを取り消す」、新規 `SessionStats`・`SessionCountdownCard`（開催までの日数・参加確定の割合・キャラシ提出 n/m（manager だけ））、目次を右の列に（狭い画面は上）。E2E の menuitem「キャンセル」を直す。

### Review Checkpoint: Batch S6

- [x] `pnpm check` / 関連 vitest / `/review-diff`
- [x] E2E: `session-subpages.spec.ts`・`session-lifecycle.spec.ts`・`session-flow.spec.ts`、`.storybook/tests/pages.spec.ts` の詳細
- [x] コミット（`feat(sessions): セッション詳細の外枠・進行・右の列をモックの形にする`）

## Batch S7: 詳細の各セクションと日程確定の記録

### Step S7-1. 日程確定の日時（オーケストレータ）

- マイグレーション（`game_sessions.schedule_confirmed_at`）、型の再生成。適用前にユーザーに確認する。

### Step S7-2. 各セクション

- `BasicInfoSection`（dl・公開範囲・作成日）、`ParticipantsSection`・`ParticipantCard`（2列・キャラシの状態・空き枠）、`ToolsSection`（種類とホスト名）、`GMNotesSection`（バッジ）、`TimelineSection` と `buildSessionTimeline`（新しい順・文言・確定した日）、日程の確定の処理で `schedule_confirmed_at` を記録、テスト。E2E の文言（「セッション作成」→「セッションを作成」など）を直す。

### Review Checkpoint: Batch S7

- [x] `pnpm check` / 関連 vitest / `/review-diff`
- [x] E2E: `session-flow.spec.ts`・`session-lifecycle.spec.ts`
- [x] コミット（`feat(sessions): セッション詳細の各セクションをモックの形にし、日程を確定した日時を記録する`）

## Batch S8: 参加者・ゲストの詳細

### Step S8-1. 操作カード

- 右の列の操作カード（スケジュールの提出・辞退・申請の取り消し・参加申請）、footer の削除、`sessionActionsModel` の配置、Story（participant・guest・申請中）。`e2e/pages/session-detail-page.ts` の `[class*="sessionActions"]` を role ベースにする。

### Review Checkpoint: Batch S8

- [x] `pnpm check` / 関連 vitest / `/review-diff`
- [x] コミット（`feat(sessions): 参加者とゲストの操作を詳細の右の列にまとめる`）

## Batch S9: 作成の外枠

### Step S9-1. 外枠と順番

- `new/page.tsx`（自分の nickname を取る）、新規の外枠（左の列・目次・説明の面）、`SessionForm.tsx`（セクションの順番・送信バー・プレビューの枠）、`new/styles.ts`。

### Review Checkpoint: Batch S9

- [x] `pnpm check` / 関連 vitest / `/review-diff`
- [x] E2E: `e2e/auth/sessions.spec.ts`（h1・axe）、`session-new-page.ts` を使う spec
- [x] コミット（`feat(sessions): セッション作成を目次とプレビューのある2列にする`）

## Batch S10: 作成の各セクション

### Step S10-1. 各セクション

- 募集文の文字数、参加種別のラジオカード、招待メンバーの見た目、シナリオの画像と HO の種類（検索の select と `ScenarioSummary` に `handout_type`）、日程と募集の説明、プレビュー（`RecruitmentCard`）、テスト。

### Review Checkpoint: Batch S10

- [x] `pnpm check` / 関連 vitest / `/review-diff`
- [x] コミット（`feat(sessions): セッション作成の各セクションとプレビューをモックの形にする`）

## Batch S11: 仕上げ

- ページ全体の Story（`Pages/Sessions/一覧`・`詳細`・`作成`、PC とスマホ、主催者・参加者・ゲスト・空・読み込み中・エラー）を揃える。1366px と 1920px で目視する。
- [x] `pnpm build` / E2E 全体 / コミット（`test(sessions): セッションの3画面の Story と E2E を仕上げる`）

---

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---------|------|
| `src/components/blocks/MiniCalendar/` | ホームとセッション一覧の月のカレンダー |
| `src/app/(main)/sessions/_components/SessionsSidePanel/` | 一覧の左の列 |
| `src/app/(main)/sessions/_components/SessionCompactList/` | 詳細の左の縮めた一覧 |
| `src/app/(main)/sessions/[id]/_components/SessionStats.tsx`・`SessionCountdownCard.tsx` | 詳細の数値の行と右の列のカード |
| `src/app/(main)/sessions/new/_components/`（外枠・目次・プレビュー） | 作成の2列 |
| `supabase/migrations/0031_*.sql` | `schedule_confirmed_at` |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `src/components/blocks/TwoPaneLayout/*`・`SectionToc` | スクロール先の Context |
| `scenarios/(browse)/layout.tsx`・`sessions/(browse)/layout.tsx`・`sessions/history/layout.tsx`・`recruitments/layout.tsx` | TwoPaneShell へ |
| `sessions/adapter.ts`・`interface.ts`・`listQueries.ts`・`searchParams.ts`・`routeState.ts`・`/api/sessions/upcoming` | 一覧のデータ |
| `UpcomingTab`・`SessionCard`・`SessionList`・`SessionPagePanel` | 一覧 |
| `SessionDetailContent`・`SessionPhaseStepper`・各セクション・`buildSessionTimeline`・`[id]/styles.ts` | 詳細 |
| `schedule/confirm` の確定の処理 | `schedule_confirmed_at` の記録 |
| `new/page.tsx`・`SessionForm` と各セクション | 作成 |
| `home/adapter.ts`・`home/_components/*` | 共通にした問い合わせとカレンダーの追随 |
| `e2e/pages/*`・`e2e/auth/session-*.spec.ts`・`e2e/auth/sessions.spec.ts`・`.storybook/tests/pages.spec.ts` | 新しい構造と文言 |

### 削除ファイル

| ファイル | 理由 |
|---------|------|
| `SessionBrowseShell/`（`SessionBrowseDetailPane`・`DetailScrollContext` を含む）、`ScenarioBrowseShell.tsx`・`ScenarioBrowseDetailPane.tsx` | TwoPaneShell に統一 |
| `SessionDetailBackLink` の PC 用の出し方、詳細の footer | 戻り導線・操作カードに置き換え |

## 検証方法

### 自動テスト

```bash
pnpm vitest src/app/(main)/sessions src/app/(main)/recruitments src/app/(main)/scenarios src/app/(main)/home src/components/blocks/TwoPaneLayout src/components/blocks/MiniCalendar
pnpm test:e2e e2e/sessions e2e/scenarios e2e/auth/sessions.spec.ts e2e/auth/session-routing.spec.ts e2e/auth/session-subpages.spec.ts e2e/auth/session-lifecycle.spec.ts e2e/auth/session-flow.spec.ts
```

### 手動テスト

- 1366px と 1920px、スマホ幅で、一覧・詳細・作成の左右の端の余白がシナリオと揃っていること。
- 詳細の目次を押すと、PC では詳細の面の中が、スマホではページ全体がスクロールすること（シナリオ・募集・セッション）。
- 主催者・参加者・ゲストで、キャラシの赤の「未提出」と提出数の出し分けが決定事項どおりであること。
- 日程を確定すると、タイムラインに確定した日が出ること（既存のセッションは日付の欄が無いこと）。
