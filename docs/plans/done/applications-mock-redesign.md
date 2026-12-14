# 参加申請の管理をモックにそろえる

## Context

参加申請の管理（`src/app/(main)/sessions/[id]/applications/`）は UI 刷新の前の形のまま残っている（`PageHeader` ＋白いカードのフィルターバー＋ Select ＋ページ送り）。ホーム・シナリオ・セッション・募集・フィードバック・日程は刷新済みで、この画面だけ面の形・余白・状態の表示がそろっていない。

- 正本のモック: 画面モック（フロストトーン）のアートボード `project/Applications.dc.html`（artifact `ce50a52b-7edc-44cc-ad93-eca2a8433f5d`、https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 ）
- 手本の実装: ホームの左右の面（`home/_components/HomePanels.tsx`・`home/styles.ts`）、セッション一覧の左パネル（`sessions/_components/SessionsSidePanel`）、フィードバック一覧の並べ替え（`feedback/_components/FeedbackBrowse`）、確認ダイアログ（`sessions/[id]/_components/WithdrawDialog.tsx`）

### モックと今の実装の差

| 箇所 | 今の実装 | モック | 対応 |
|------|---------|--------|------|
| 外枠 | `PageHeader`（戻る＋「参加申請管理」）＋ `maxW: 7xl` の中央寄せ | 左の面（312px）＋右の面の2枚。ヘッダーは共通の「セッション」 | `BrowsePanel layout="filter"` ＋ `layout="list"` をホームと同じ格子で並べる。`PageHeader` と画面側の px を外す |
| 戻る | `PageHeader` の戻るボタン | 左の面の先頭に「セッション詳細に戻る」のリンク | 左の面に置く（`detailReturnTo` を使う） |
| セッションの要約 | セッション名の文字だけ | 状態のチップ・セッション名・日程・プレイヤーの席（区切りの棒）・観戦者の人数 | 左の面に要約の面を足す。状態は `SessionPhaseBadge`、日程は `toSessionSchedule` ＋ `formatSessionDateLong` |
| 参加予定の人数 | 承認済みの人数 / 上限（`Progress`） | プレイヤーの席 n / 上限（席ごとの棒、`role="meter"`）。観戦者は席を使わない | 席の数は `max_participant_count - remaining_seat_count`（承認の可否を決めるサーバーの判定と同じ値）。上限 0（制限なし）は棒を出さず人数だけ |
| 状態の絞り込み | Select（すべて／承認待ち／承認済み、初期値すべて） | 左の面の縦の切り替え（件数付き、初期値「承認待ち」） | `RadioGroup variant="list"`（セッション一覧と同じ形）。初期値は承認待ち |
| 検索 | 白いバーの中の Input | 左の面の「申請者名で検索」 | 左の面に置く。名前・ユーザー名の部分一致は今のまま |
| 並べ替え | Select（申請日時の新しい順／古い順／名前順） | 見出しの右の切り替え（新しい順／古い順／名前順） | `ToggleGroup`（フィードバック一覧と同じ） |
| 状態の持ち方 | `useState` | — | 規約（`form-rules.md`）どおり nuqs で URL に持つ |
| 見出し | 「参加申請管理」（`PageHeader`） | 「参加申請 n件」（h1、件数は絞り込み後） | 右の面の見出しにする |
| 一覧 | 2列以上の自動の格子、6件ずつのページ送り | 2列の格子、ページ送りなし | ページ送りを外す（ユーザー確認済み） |
| 申請カード | 角形のアバター、表示名＋@ユーザー名、相対時刻（ツールチップで日時）、「セッション参加: -」「GM経験: -」、引用アイコン付きの申請文 | 丸いアバター、名前（ユーザー詳細へのリンク）、「11月28日 22:03に申請」、種別のチップ、申請文の引用 | モックにそろえる。未実装の「-」の統計は外す |
| 承認・拒否 | 拒否は確認なしで即実行、両ボタン横いっぱい | 右寄せの「拒否する」（補助）＋「承認する」（主）。拒否は確認のダイアログ | 拒否の確認は共通の `Modal`（`size="sm"`）で出す |
| 席が埋まったとき | 承認できるがサーバーでエラー | プレイヤーの申請は「承認する」を `aria-disabled` にし、「プレイヤーの席が埋まっています」 | モックにそろえる（観戦者は承認できる） |
| 承認済み | 横いっぱいの成功バッジ | 左寄せの「承認済み」のチップ | モックにそろえる |
| 操作の結果 | カードの中にエラーの文 | 成功は面の下の知らせ（`role="status"`） | 成功は知らせ、失敗はカードの中に `role="alert"` |
| 楽観的更新の拒否 | 拒否した申請が承認待ちに戻って見える（`REJECT` で上書きを消すため） | 拒否した申請は一覧から消える | 拒否した申請を楽観的に隠す |
| 空の状態 | 灰色の1行 | 面の中の見出し＋説明 | 「この状態の申請はありません」／「検索条件に一致する申請はありません」 |
| 読み込み中 | 旧レイアウトの骨組み | — | 新しい2枚の面の骨組みにする |

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| ページ送り | 外して全件並べる | モックどおり。1セッションの申請は多くても十数件で、状態の絞り込みと検索で足りる（ユーザー確認済み） |
| 拒否の確認の文言 | 「申請者に通知が届きます」は書かず「拒否したあとで取り消すことはできません。」だけにする | 今のアプリは拒否で申請の行を消すだけで通知を送らない。通知の機能は別の課題として起票する（ユーザー確認済み） |
| 一覧に出す人 | 今のまま（取り下げ以外の全員。GM本人や作成時に足したメンバーも承認済みとして並ぶ） | データの取り方は変えない（ユーザー確認済み） |
| 席の数え方 | `max_participant_count - remaining_seat_count`。承認したプレイヤーの分だけ楽観的に減らす | サーバーの承認の判定（`approveApplication` の残席チェック）と同じ値で、承認できるかの表示がずれない |
| 状態の初期値 | 承認待ち | モックどおり。この画面に来る目的は承認待ちの処理 |
| URL の状態 | `status`（all／pending／confirmed）・`sort`（newest／oldest／name）・`q` を nuqs で持つ。`shallow: true` | 絞り込みは取得済みの一覧の中で行う。サーバーに取り直させない |
| スマホ | 左の面を上、一覧を下に1列で積む（ホームと同じ格子） | 絞り込みは3つ＋検索で短い。別のシートを足すほどではない |
| 共通部品 | 変えない（`BrowsePanel`・`RadioGroup`・`ToggleGroup`・`Modal`・`SessionPhaseBadge`・`Avatar`・`Button` をそのまま使う） | 並行の画面のセッションとぶつからないようにする |
| 席の棒 | 画面の `_components` に `SeatMeter` として置く | 使うのはこの画面だけ（2つ目の使い手が出たら共通化） |

## 前提条件

- 環境: worktree に `.env` をコピー済み、`pnpm install`・`pnpm prepare` 済み
- データ: DB の変更なし（`game_sessions` の `session_phase`・`schedule_date`・`remaining_seat_count` と `game_schedule_time_blocks` を読むだけ）
- 事前実装: なし

---

## Batch 1: データと2枚の面の骨組み

左の面（戻る・セッションの要約・状態の絞り込み・検索）と右の面（見出し・並べ替え・一覧・空の状態）を作る。カードの見た目は Batch 2。

### Step 1-1. セッションの要約を取る

- 対象ファイル: `applications/adapter.ts`、`applications/interface.ts`（新規）
- `getSessionBasicInfo` を `getApplicationSessionSummary` に置き換え、`session_name`・`session_phase`・`schedule_date`・`max_participant_count`・`remaining_seat_count` と、確定日程の枠（`game_schedule_time_blocks` の `start_at`・`end_at`）を返す。型は Supabase 生成型から導出する
- `computeApplicationStats` は使われていないので消す

### Step 1-2. URL の状態

- 対象ファイル: `applications/searchParams.ts`（新規）
- `status`（既定 `pending`）・`sort`（既定 `newest`）・`q`（既定 `''`）の nuqs パーサー

### Step 1-3. 左の面

- 対象ファイル: `_components/ApplicationsSidePanel.tsx`（新規）、`_components/SessionSummaryCard.tsx`（新規）、`_components/SeatMeter.tsx`（新規）
- 戻るのリンク、要約の面（状態のチップ・名前・日程・席の棒・観戦者の人数）、状態の切り替え（`RadioGroup variant="list"`、件数付き）、検索（`Input type="search"`、ラベル「申請者名で検索」）

### Step 1-4. 右の面と組み立て

- 対象ファイル: `_components/ApplicationApprovalContent.tsx`、`page.tsx`、`styles.ts`
- ホームと同じ格子で2枚の面を並べる。見出し「参加申請 n件」＋並べ替え（`ToggleGroup`）、2列の格子、空の状態の面
- `PageHeader`・ページ送り・`FilterBar` を外す（`FilterBar.tsx`・`FilterBar.stories.tsx` を削除）

### Step 1-5. ページ全体の Story

- 対象ファイル: `ApplicationsPage.stories.tsx`（新規、`Pages/Sessions/参加申請管理`）。`ApplicationsLoading.stories.tsx` は削除し、読み込み中はこの Story に入れる
- 各 Batch で画面全体を目で確かめられるよう、Batch 3 から前倒しした。申請あり・すべて・席が埋まった・空・検索に一致なし・承認の失敗・読み込み中、それぞれ PC とスマホ

### Step 1-6. テスト

- 対象ファイル: `_components/__tests__/ApplicationApprovalContent.test.tsx`（新規）、`__tests__/adapter.test.ts`（あれば更新）
- 初期は承認待ちだけ、状態の切り替え・検索・並べ替え・件数、席の数、空の状態の文

### Review Checkpoint: Batch 1

- [x] `pnpm check` 通過
- [x] `pnpm exec tsc --noEmit -p .` 通過
- [x] `pnpm vitest --maxWorkers=2 "src/app/(main)" src/components` 通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 2: 申請カードと拒否の確認

> Batch 1 の確認でユーザーから「モックの申請カードと全然違う」と指摘があり、ページ全体の Story（Step 3-2）・読み込み中（Step 3-1）と合わせて Batch 1 と同じコミットで実装した。残りは Step 3-3（E2E のセレクタ）だけ。

### Step 2-1. 申請カード

- 対象ファイル: `_components/ApplicationCard.tsx`、`styles.ts`
- 丸いアバター、名前（`/users/{userId}` へのリンク）、「M月D日 HH:mmに申請」、種別のチップ、申請文の引用、承認待ちは「拒否する」＋「承認する」、承認済みは「承認済み」のチップ
- プレイヤーの席が埋まっているときは、プレイヤーの申請の「承認する」を `aria-disabled` にして理由の文を出す

### Step 2-2. 拒否の確認

- 対象ファイル: `_components/RejectApplicationDialog.tsx`（新規）
- 共通の `Modal size="sm"`。題「{名前}さんの申請を拒否しますか？」、本文「拒否したあとで取り消すことはできません。」、「やめる」＋「拒否する」（`status="danger"`）

### Step 2-3. 楽観的更新と結果の知らせ

- 対象ファイル: `_components/ApplicationApprovalContent.tsx`
- 承認は承認済みに、拒否は一覧から隠す。席の数も楽観的に増やす。成功は面の下の `<output>`（暗黙の `role="status"`）で、一覧の見出しへフォーカスを移す。失敗は該当カードの `role="alert"`
- 件数・席の数・満席の判定は `applicationOverview.ts` の純関数で組み立てる

### Step 2-4. テスト

- 対象ファイル: `_components/__tests__/ApplicationApprovalContent.test.tsx`、`__tests__/applicationOverview.test.ts`（新規、席の計算）
- 拒否は確認してから実行、やめると実行しない、席が埋まると承認できない、成功・失敗の知らせ

### Review Checkpoint: Batch 2

- [x] `pnpm check` 通過
- [x] `pnpm exec tsc --noEmit -p .` 通過
- [x] `pnpm vitest --maxWorkers=2 "src/app/(main)" src/components` 通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 3: 読み込み中・Story・E2E のセレクタ

### Step 3-1. 読み込み中

- 対象ファイル: `loading.tsx`、`_components/ApplicationCardSkeleton.tsx`、`loading.test.tsx`
- 2枚の面の骨組みにする

### Step 3-2. Story

- 対象ファイル: `ApplicationsPage.stories.tsx`（新規、`Pages/Sessions/参加申請管理`）、`ApplicationsLoading.stories.tsx`、`_components/*.stories.tsx`
- `PageStoryFrame` で PC（1920）とスマホ（390）。申請あり・空・席が埋まった・読み込み中・エラー（承認の失敗）。部品の Story は `Pages/Sessions/参加申請管理/Components/...`

### Step 3-3. E2E のセレクタ

- 対象ファイル: `e2e/pages/applications-page.ts`、`e2e/auth/session-subpages.spec.ts`
- Select から `radio`（状態の切り替え）へ。見出しは「参加申請」、初期値は承認待ち。実行はマージ後に元のセッションが行う

### Review Checkpoint: Batch 3

- [x] `pnpm check` 通過
- [x] `pnpm exec tsc --noEmit -p .` 通過
- [x] `pnpm vitest --maxWorkers=2 "src/app/(main)" src/components` 通過
- [x] Storybook（6106）で PC とスマホを目で確かめる
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

---

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---------|------|
| `applications/interface.ts` | 申請・セッションの要約の型 |
| `applications/searchParams.ts` | 状態・並べ替え・検索の nuqs パーサー |
| `applications/_components/ApplicationsSidePanel.tsx` | 左の面 |
| `applications/_components/SessionSummaryCard.tsx` | セッションの要約の面 |
| `applications/_components/SeatMeter.tsx` | プレイヤーの席の棒 |
| `applications/_components/RejectApplicationDialog.tsx` | 拒否の確認 |
| `applications/ApplicationsPage.stories.tsx` | ページ全体の Story |
| `applications/_components/__tests__/*.test.tsx` | 部品のテスト |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `applications/page.tsx` | `PageHeader` を外し、要約を渡す |
| `applications/adapter.ts` | 要約の取得、未使用の関数の削除 |
| `applications/styles.ts` | 2枚の面・カードの形 |
| `applications/loading.tsx` | 新しい骨組み |
| `applications/_components/ApplicationApprovalContent.tsx` | 組み立て・URL の状態・楽観的更新 |
| `applications/_components/ApplicationCard.tsx` | カードの形・拒否の確認 |
| `applications/_components/ApplicationCardSkeleton.tsx` | カードの骨組み |
| `e2e/pages/applications-page.ts`・`e2e/auth/session-subpages.spec.ts` | セレクタの追随 |

### 削除ファイル

| ファイル | 理由 |
|---------|------|
| `applications/_components/FilterBar.tsx`・`FilterBar.stories.tsx` | 左の面に置き換え |

## 検証方法

### 自動テスト

```bash
pnpm check
pnpm exec tsc --noEmit -p .
pnpm vitest --maxWorkers=2 "src/app/(main)" src/components
```

E2E（`pnpm test:e2e`）はマージ後に元のセッションが1回だけ流す。

### 手動テスト

- [x] Storybook の `Pages/Sessions/参加申請管理` で PC とスマホの各状態がモックと合う
- [x] 左右の端が他の画面（セッション一覧）と同じ位置にある
- [x] 拒否で確認のダイアログが出て、やめると何も起きない
- [x] 席が埋まるとプレイヤーの「承認する」が押せず、理由が出る
