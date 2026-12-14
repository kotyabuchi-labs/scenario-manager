# ホームとフィードバックをモックに合わせる

## Context

画面モック「画面モック（フロストトーン）」（https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92）の Home・FeedbackMain・FeedbackDetail に合わせて、ホームとフィードバック（一覧・詳細）を作り直す。募集・スケジュールの4画面（`recruitment-schedule-mock-redesign.md`）で作った共通部品（`BrowsePanel`・`BrowsePanelHeader`・`FilterSheet`・2ペインの外枠）を使い、面と左右の余白をシナリオ・募集と揃える。

モックは PC（1920px）だけを描いている。スマホ・タブレット、読み込み中・エラー・ページ送りは、実装済みの募集の慣習に合わせる。

## 決定事項

`★` はユーザーに確認して決めたもの（2026-11-30）。それ以外は推奨の案で決めている（変えたい点があれば指摘してもらう）。

| 項目 | 方針 | 理由 |
|------|------|------|
| 面と余白 | すべて `BrowsePanel`（白の内側の線・角丸28・見出しまで上28/左24・面の見出し16px/600）。モックの padding（24/20・32）や見出しの大きさ（26px）には合わせない | 募集で決めた慣習。モックは画面ごとに食い違う（メモリ `layout-gutter-consistency`） |
| SideMenu | モックの SideMenu（通知・マイページ・設定）は採らない。下のグループに「フィードバック」を足し、`findCurrentNavItem` が下の項目も探すようにする | 3つのモックで SideMenu が食い違い、通知などの実装も無い。今 `/feedback` は画面名がヘッダーに出ない |
| 2ペインの外枠 | `TwoPaneLayout` に汎用の `TwoPaneShell`（一覧と詳細のラベル、詳細ルートの判定、list、children）を作り、フィードバックで使う。セッション・シナリオの載せ替えは別の計画にする | 同じ作りの外枠が3つ目になる（原則2の「2つ目の使い手」を超える）。載せ替えは E2E への影響が大きいので切り離す |
| 一覧のデータ取得 | 一覧を layout に置き、`page.tsx` は preload だけにして、`/api/feedback/search` でクライアント側で取得する（募集と同じ） | 詳細を開いても一覧を保つため |
| ★ カテゴリ名 | モックの「不具合 / 機能要望 / 画面・操作性 / その他」にする。`db/enum.ts` のラベルだけを変え、DB の値は変えない | ユーザー判断。一覧・詳細・投稿モーダルで揃う |
| 状態の初期表示 | 新規・検討中・対応予定・対応中の4つ（完了・対応しない・重複は OFF） | モックの初期値。完了の確認はチェック1つでできる |
| 「自分の投稿だけ」 | 種類と独立したスイッチ（今の排他チップをやめる） | モックどおり。adapter はすでに併用できる |
| 条件をクリア | 左の列の見出しに `BrowseFilterClearButton` を置く | 募集と揃える（モックには無い） |
| 並び替え | `ToggleGroup`（投票数順・新着順・コメント数順） | 募集と同じ部品 |
| 件数バッジ（種類・状態ごと） | Supabase の RPC（SQL 関数）1本で数える。マイグレーションはオーケストレータが作る | head カウント×11本はページを開くたびに重い |
| カードのリンク | タイトルだけをリンクにし、`::after` でカード全体を押せる見た目にする。投票ボタンは前面に置く | 今はリンクの中にボタンが入っている（操作要素の入れ子で a11y 上の問題） |
| 日付 | 当年は「11月18日」、前年以前は「2025年11月18日」 | モックは年が無いが、年をまたぐ投稿がある |
| 投稿モーダル | 見た目と注記をモックに揃える（別の Batch）。動かない「スクリーンショットを添付」は削除する | 原則1。モーダルは BottomNav からも使うので影響範囲が別 |
| 詳細の戻り導線 | 2ペインでは左の列の「一覧へ」。一覧が隠れる狭い画面では、詳細の上端に「一覧へ」リンクを出す | モックは PC だけ。E2E の戻るリンクも保つ |
| 優先度の表示 | 運営にだけ出す | 公開すると約束に見え、運営の対応が縛られる |
| コメントの並び | 古い順に固定し、新しい順/古い順の切り替えは削除する | モックどおり（原則1） |
| ★ 対応の状況の日付 | 状態の履歴テーブル `feedback_status_history`（feedback_id・status・changed_at・changed_by）を作り、状態を変えたときに記録する。既存の投稿は、新規＝`created_at`、完了＝`resolved_at` で補う | ユーザー判断。原則4（暫定案を入れない）。後の通知の実装にも使える |
| 「通知が届きます」の文言 | 出さない（投稿完了の文の「通知でお知らせします」も外す） | 通知機能が無く、事実と違う |
| 作者の編集・削除 | 残す。記事の見出しの下に小さいボタンの行として置く（NEW・TRIAGED のとき） | 機能の削除になるので勝手に消さない |
| 管理者設定 | ステータス・優先度はセグメント。保存結果は面の中の aria-live で出す（トーストをやめる）。動かない「他の投稿と統合する」は削除 | モックどおり。原則1 |
| ★ ホームの「あなたの番」 | 参加申請とスケジュール提出の2種類で作る。キャラシ提出は、必要かどうかと期限を決めるまで見送る | ユーザー判断。キャラシの要否・期限の情報が DB に無い |
| 「セッションを作成」の置き場所 | 「予定されているセッション」の見出し行（「すべて見る」の隣） | ホームの面には見出し行が無く、ヘッダーに画面ごとの操作の枠も無い |
| 予定されているセッション | 未来の予定（完了・中止を除く）を日付の昇順で4件と総数。主催だけのセッションも含める | モックどおり。今は作成日の降順で完了も含み、「次のセッション」が直近にならない不具合がある |
| ★ 新着おすすめシナリオのカード | 既存の `ScenarioCard` を4件。`ScenarioCard` / `ScenarioCardAlt` の A/B が決まったら、そちらに揃える | ユーザー判断。シナリオ一覧と見た目が揃う |
| アクティビティ | 右の枠付きの面に移し、タブ（すべて・セッション・シナリオ）を付ける。タブごとに5件ずつ取る。文面はモックの二人称に揃える。お気に入りの更新は対象外 | 全体で5件に絞ってからタブで分けると0件になる |
| 幅が足りないとき | ホームのメインの面に container query を置き、狭いときはアクティビティを本体の下に回し、「あなたの番」を1列にする | 1280px では本体の3列と380pxの面が並ばない |
| 用語 | 参加者個人の空き時間は「スケジュール」、開催日時は「日程」 | terminology.md |
| アニメーション | 既存の遷移はそのまま。`prefers-reduced-motion` で止めない | ユーザーの方針 |

## 画面ごとのモックと実装の差

### フィードバック一覧（FeedbackMain）

| 観点 | モック | 今の実装 | 対応 |
|------|------|------|------|
| 全体 | 左の絞り込みの列（312px）＋右の一覧の面 | 戻る＋タイトル＋「新規投稿」の下に1列 | 募集と同じ構造（F1・F2） |
| 種類 | 左の縦リスト（色の四角・件数） | 上のチップ列（「自分の投稿」と排他） | 縦リストにし、件数を出す（F1・F2） |
| 状態 | 7つのチェック＋件数 | 「見送り・統合済みも表示」の1つ | 7つにする（F2） |
| 見出し | h1「みんなのフィードバック」＋補足、並び替え | 一覧の見出しなし、Select | `BrowsePanelHeader`、`ToggleGroup`（F2） |
| 検索 | 検索欄の右に「N件」（aria-live） | 別の行に「N件のフィードバック」 | 件数を検索欄に移す（F2） |
| カード | 投票（64x72）・状態・種類・「あなたの投稿」・本文2行・名前・日付・コメント数 | カード全体がリンクで、その中に投票ボタン | 作り直す（F2） |
| 空の状態 | 「条件に合うフィードバックはありません / 見つからなければ、新しく送ってください」 | 2種類 | 文言を揃え、1件も無いときの表示は残す（F2） |

### フィードバック詳細（FeedbackDetail）

| 観点 | モック | 今の実装 | 対応 |
|------|------|------|------|
| 全体 | 左に縮めた一覧、右に詳細（記事＋380px の aside） | 1列の縦積み | `BrowsePanel layout="detail" detailLayout="withIntro"`（F3） |
| 左の列 | 票数の箱・種類と状態・タイトル。「一覧へ」と条件の要約 | なし | `FeedbackCompactList`（募集と同じ作り。F3） |
| 見出し部 | 投票（76x88）・状態・種類・優先度・h1・「名前・投稿日・最終更新」 | 投票は別の欄、ID 表示あり | 作り直し、ID 表示を消す（F3） |
| 統合 | 統合された投稿のタイトルをリンクで出す | 件数だけ | 統合された投稿の一覧を取る（F3） |
| コメント | 古い順、運営は「運営チーム」バッジ | 並びの切り替えあり | 切り替えを消す（F3） |
| 対応の状況 | 5段階のステップと日付 | なし | `StatusProgress`（F4） |
| 管理者設定 | セグメント・運営メモ・保存結果を面の中に表示 | Select・トースト・動かない統合ボタン | 作り直す（F4） |

### ホーム（Home）

| 観点 | モック | 今の実装 | 対応 |
|------|------|------|------|
| 全体 | 左の面（あいさつ・次のセッション・カレンダー・お知らせ）＋メインの面（本体＋アクティビティ） | 1列のヒーロー＋12列のグリッド | 作り直す（H1・H2） |
| 次のセッション | アクセント色のカード、「あと7日」 | 作成日の降順の先頭（直近にならない） | 取得を直す（H1） |
| あなたの番 | 3種類のカード | なし | 新規。参加申請とスケジュール提出の2種類（H3） |
| 予定されているセッション | 2列×4件、日付の箱・役割・時間帯・状態 | リスト3件 | 作り直す（H2） |
| 新着おすすめシナリオ | 4列×4件 | `ScenarioCard` 3件 | `ScenarioCard` を4件（H2） |
| アクティビティ | 右の面、タブ3つ | 本体の中、タブなし | 移してタブを付ける（H2） |

## 前提条件

- ブランチ `feature/ui-redesign-scenarios`。募集・スケジュールの計画と、スケジュールの部品の整理がコミット済みであること。
- DB の変更（件数の RPC、状態の履歴テーブル）は、オーケストレータが `apply_migration` で行い、`src/db/types.ts` を再生成する。Codex には DB に触らせない。
- トークンは PandaCSS MCP で既存を探し、無いものだけ役割名で `semanticTokens.ts` に足す（アクセントの面、種類・状態の色、枠付きの内側の面）。
- Codex への制約は `codex-harness.md` のとおり。vitest は `--maxWorkers=2`。並行は2本まで。

## Batch 0: 共通の前提

### Step 0-1. カテゴリ名とナビ

- `src/db/enum.ts`（カテゴリのラベルを「不具合 / 機能要望 / 画面・操作性 / その他」に）、`SideMenu/navItems.ts`・`SideMenu.tsx`（下のグループに「フィードバック」、`findCurrentNavItem` の対象を広げる）、テストと Story。

### Step 0-2. 汎用の2ペインの外枠

- `src/components/blocks/TwoPaneLayout/TwoPaneShell.tsx`（一覧・詳細のラベル、`isDetailRoute`、list、children、一覧の位置の保存）とテスト・Story。セッション・シナリオは載せ替えない。

### Review Checkpoint: Batch 0

- [ ] `pnpm check` / 関連 vitest / `/review-diff`
- [ ] コミット（`refactor(ui): フィードバックをナビに足し、2ペインの汎用の外枠を用意する`）

## Batch 1: フィードバックの件数とデータ

### Step 1-1. 件数の RPC（オーケストレータ）

- マイグレーション（種類別・状態別の件数を返す SQL 関数）、`src/db/types.ts` の再生成。

### Step 1-2. adapter と API

- `feedback/adapter.ts`（`getFeedbackCounts`、統合された投稿の一覧を `getFeedbackById` に足す、`mergedCount` を配列に）、`interface.ts`、`/api/feedback/search`（`userId` を返す）、テスト。

### Review Checkpoint: Batch 1

- [ ] `pnpm check` / 関連 vitest / `/review-diff`
- [ ] コミット（`feat(feedback): 種類と状態ごとの件数と、統合された投稿の一覧を取得する`）

## Batch 2: フィードバック一覧

### Step 2-1. 左の列と一覧

- `feedback/layout.tsx`（`TwoPaneShell`）、`FeedbackFilters`（種類の縦リスト・状態のチェック・自分の投稿のスイッチ・条件をクリア）、`FeedbackBrowse`、`FeedbackCard`、`VoteButton` の見た目（`useVoteToggle` は流用）、`searchParams.ts`（既定の状態）、`page.tsx` を preload に。
- 旧 `FeedbackContent`・`FeedbackList`・`NewFeedbackButton` と旧スタイルは削除する。

### Step 2-2. Story とテスト

- `Pages/Feedback/一覧`（既定・条件あり・空・読み込み中・失敗・ログイン済み・スマホ）、部品のテスト。

### Review Checkpoint: Batch 2

- [ ] `pnpm check` / `pnpm build` / 関連 vitest / `/review-diff`
- [ ] コミット（`feat(feedback): フィードバック一覧をモックの絞り込み列と1列のカードにする`）

## Batch 3: フィードバック詳細の本体

### Step 3-1. 縮めた一覧と詳細の面

- `FeedbackCompactList`・`FeedbackCompactRow`、`[id]/page.tsx` を詳細だけに、`BrowsePanel layout="detail" detailLayout="withIntro"`、見出し部（投票・バッジ・タイトル・投稿者の行）、本文（段落）、統合のバナー、作者の操作の行、狭い画面の「一覧へ」。

### Step 3-2. コメント

- 古い順に固定、運営のバッジ、入力欄の文言。並びの切り替えを削除。

### Review Checkpoint: Batch 3

- [ ] `pnpm check` / 関連 vitest / `/review-diff`
- [ ] コミット（`feat(feedback): フィードバック詳細を2ペインにし、左に縮めた一覧を出す`）

## Batch 4: 対応の状況と管理者設定

### Step 4-1. 状態の履歴（オーケストレータ）

- マイグレーション（`feedback_status_history` ＋ RLS）、型の再生成、`updateFeedbackStatus` で履歴を書く。

### Step 4-2. aside

- `StatusProgress`（5段階、外れた状態の表示）、管理者設定（セグメント・優先度・運営メモ・面の中の保存結果）。動かない統合ボタンを削除。

### Review Checkpoint: Batch 4

- [ ] `pnpm check` / 関連 vitest / `/review-diff`
- [ ] コミット（`feat(feedback): 詳細に対応の状況と、作り直した管理者設定を出す`）

## Batch 5: 投稿モーダル

- `FeedbackModal`（4つのタイル・「詳しく」・公開の注記・完了の文言）。「スクリーンショットを添付」を削除。Batch 2〜4 と並行できる。
- コミット（`style(feedback): 投稿モーダルをモックの見た目にする`）

## Batch 6: フィードバックの E2E

- `e2e/pages/feedback-page.ts`・`feedback-detail-page.ts`、`e2e/auth/feedback.spec.ts`・`feedback-detail.spec.ts`。PandaCSS のクラスに頼るセレクタを role・aria・`data-testid` に直す。
- オーケストレータが `pnpm test:e2e e2e/auth/feedback.spec.ts e2e/auth/feedback-detail.spec.ts` を回す。
- コミット（`test(e2e): フィードバックの一覧と詳細の E2E を新しい画面に合わせる`）

## Batch H1: ホームの外枠と左の面

- `home/page.tsx`・`styles.ts`・`loading.tsx`、あいさつ（h1 は sr-only の「ホーム」、あいさつは h2）、次のセッションのカード（アクセントの面のトークン）、`MiniCalendar`・`SystemNotice` の見た目、`getUpcomingSessions` を「未来・日付の昇順」に直す。Batch 0〜6 と並行できる。
- コミット（`feat(home): ホームを左の面とメインの面の2面にし、次のセッションを直近にする`）

## Batch H2: ホームのメインの面

- 予定されているセッション（2列・役割・時間帯・状態、「セッションを作成」と「すべて見る」）、新着おすすめシナリオ（`ScenarioCard` を4件）、アクティビティ（右の面・タブ・タブごとの取得・文面）、幅が足りないときの落とし方。
- コミット（`feat(home): 予定・新着・アクティビティをモックの配置にする`）

## Batch H3: あなたの番

- `TodoSection`（参加申請＝自分が主催で PENDING の申請がある、スケジュール提出＝日程調整中で自分が未提出）と取得の adapter、テスト。
- コミット（`feat(home): ホームに返事や提出を待たれている卓を出す`）

## Batch H4: ホームの E2E

- `e2e/pages/home-page.ts`、`e2e/auth/home.spec.ts`。オーケストレータが E2E を回す。

## ファイル一覧

### 新規

| ファイル | 内容 |
|---|---|
| `src/components/blocks/TwoPaneLayout/TwoPaneShell.tsx` | 汎用の2ペインの外枠 |
| `src/app/(main)/feedback/layout.tsx` | フィードバックの2ペイン |
| `src/app/(main)/feedback/_components/{FeedbackFilters,FeedbackBrowse,FeedbackCard}/` | 一覧 |
| `src/app/(main)/feedback/[id]/_components/{FeedbackCompactList,StatusProgress}/` | 詳細 |
| `src/app/(main)/home/_components/TodoSection/` | あなたの番 |
| `supabase/migrations/*`（件数の RPC、状態の履歴テーブル） | DB |

### 変更

`src/db/enum.ts`、`SideMenu/*`、`feedback/{adapter,interface,searchParams,page}.ts(x)`、`feedback/[id]/*`、`FeedbackModal/*`、`home/*`、`e2e/pages/{feedback-page,feedback-detail-page,home-page}.ts`、`e2e/auth/{feedback,feedback-detail,home}.spec.ts`

### 削除

`feedback/_components/{FeedbackContent,FeedbackList,NewFeedbackButton}`、コメントの並び切り替え、管理者設定の統合ボタン、モーダルのスクリーンショット添付、使われなくなったホームのスタイル

## 検証方法

### 自動テスト

- 各 Batch で `pnpm check`・関連 vitest（`--maxWorkers=2`）・`/review-diff`。
- Batch 2・H2 で `pnpm build`。
- Batch 6・H4 で E2E。最後に全体の vitest と E2E を1回ずつ回す。

### 手動テスト

- PC（1600px）とスマホ（390px）で、各面の位置（見出しまで上28/左24、面の縁、角丸）をシナリオ・募集と並べて測る。
- フィードバックの一覧→詳細→一覧で、条件と一覧の位置が保たれるか。
- 運営と一般ユーザーで、優先度・管理者設定・運営のバッジの出し分け。
- ホームの 1280px で、アクティビティが本体の下に回るか。
