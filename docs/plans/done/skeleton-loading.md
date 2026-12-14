# 読み込み中の表示をスケルトンにそろえる

## Context

セッション一覧の Loading Story で、一覧が「読み込み中」の文字だけになっていると分かった。棚卸しすると、ほかの画面にも次の問題がある。

- 一覧（セッション・履歴・募集・フィードバック）は、データの取得中に文字だけを出している。
  - 再取得のときも、すでに出ているカードの上に「読み込み中」を重ねている。
- ページの読み込み境界（`loading.tsx`）が無い画面がある。
  - 募集・フィードバック・シナリオ詳細・フィードバック詳細・作成系・プロフィールなど。
  - これらの画面に移っても、読み込み中であることが何も出ない。
- `sessions/loading.tsx` は文字だけで、しかも `/sessions` 以下のすべて（作成・日程・履歴）で同じものが出る。
- 既存のスケルトンには、刷新後の画面と形が合っていないものがある。
  - `SessionDetailSkeleton`: 2列のカード配置のまま。募集詳細でも流用している。
  - ホームの `loading.tsx`: やること（TodoSection）が無く、活動履歴が1つの塊になっている。
  - 応募一覧の `loading.tsx`: 共通の `Skeleton` を使っておらず、読み上げ用の属性も無い。

シナリオ一覧の `ScenarioCardSkeleton` のように、本物のカードと同じ形のスケルトンにそろえる。読み込みが終わったときに配置が動かないようにするため。

## 決定事項

| 項目 | 決定 |
|---|---|
| 部品 | 共通の `Skeleton`（`src/components/elements/skeleton`）を組み合わせて作る。画面ごとに独自の CSS の塊を作らない |
| 形 | 本物のカード・行と同じ外枠（`Card` のレシピ・角丸・余白）と同じ並びにする。カードのスケルトンは本物の部品の隣に `XxxSkeleton.tsx` として置く |
| 読み上げ | 一覧のスケルトンの外側に `role="status"` と `aria-label`（例:「セッションを読み込み中」）を付ける。中のカードは `aria-hidden` |
| 再取得 | データが既にあるときはスケルトンにも文字にも置き換えず、一覧に `aria-busy` を付けるだけにする。スケルトンは最初の読み込み（データが無いとき）だけ |
| 件数 | 一覧のスケルトンは、画面の高さを埋める程度の固定件数（PC 2列なら4〜6件）。シナリオは今の20件のまま |
| ルートの読み込み境界 | `sessions/loading.tsx`（全体共通の文字）をやめ、画面ごとに置く（一覧・履歴・作成・日程など）。境界が無い画面には足す |
| 古いスケルトン | 今の画面の形で作り直す。不要になったスタイル（`sessions/[id]/styles.ts` の `pageGrid` など）は同じ変更で消す |
| もっと見る | ボタンの「読み込み中…」はボタンの状態表示なので、そのまま残す |
| テスト | 文字の「読み込み中」を確かめているテストは、`role="status"` とその名前で確かめる形に直す。「出ていないこと」だけのテストも、同じく role で確かめる |

## 前提条件

- 先に、セッション一覧の刷新（`sessions-mock-redesign.md` の S4）をコミットしておく。
  - カードの形（`SessionCard`）がこのスケルトンの手本になるため。

## Batch 1: セッション一覧・履歴

### Step 1-1. SessionCardSkeleton
- `SessionCard` と同じ並び（日付の箱・本文3行・右の列）の `SessionCardSkeleton` を作る。
- `SessionListSkeleton` を作る。`SessionList` と同じグリッドで並べ、`role="status"` を付ける。

### Step 1-2. 一覧と左の列
- `UpcomingSessionGroup`: 最初の読み込みでスケルトンを出す。再取得では `aria-busy` だけにする。
- `HistoryTab`: 同じ扱いにする。
- `SessionsSidePanel`: 「次の開催まで」の面に、数字・日時・卓名の形のスケルトンを出す。
- `CalendarView`: 「カレンダーを読み込み中」の文字をやめ、`aria-busy` にする。

### Step 1-3. ルートの読み込み境界
- `sessions/loading.tsx` は、`/sessions` 以下の画面（作成・日程・詳細）でも使われるため、汎用の形（見出しの行と面の塊）の `Skeleton` にして残す。Batch 4 で画面ごとの境界を置いたあとも、境界の無い画面の受け皿として使う。
- 一覧と履歴の layout は async のため、`loading.tsx` では layout 自身のデータ待ちを包めない。
  - そこで layout を同期の処理にし、データ取得を `SessionsBrowseRoute` / `SessionHistoryRoute` に切り出す。
  - それを `<Suspense fallback={<SessionBrowseSkeleton />}>` で包み、左の列と一覧の形を出す。
- 作成と日程の境界は Batch 4 で置く。

### Step 1-4. テストと Story
- `UpcomingTab.test.tsx`・`HistoryTab.test.tsx`・`e2e/auth/session-routing.spec.ts` を、`role="status"` で確かめる形に直す。
- Loading の Story（`SessionsPage`・`UpcomingTab`・`SessionsSidePanel`・`HistoryTab`・`SessionHistoryPage`）がスケルトンを出すことを確かめる。

## Batch 2: 募集・フィードバックの一覧

### Step 2-1. カードと行のスケルトン
- 募集: `RecruitmentCardSkeleton` と `RecruitmentCompactRowSkeleton` を作る。
- フィードバック: `FeedbackCardSkeleton` と `FeedbackCompactRowSkeleton` を作る。

### Step 2-2. 一覧の分岐
- `RecruitmentBrowse`・`RecruitmentCompactList`・`FeedbackBrowse`・`FeedbackCompactList` の文字をスケルトンに置き換える。
- 再取得の扱いは決定事項のとおりにする。

### Step 2-3. ルートの読み込み境界
- `recruitments/layout.tsx` と `feedback/layout.tsx` は async のため、Batch 1 と同じ形にする。
  - layout を同期の処理にし、データ取得を Route 部品に切り出す。
  - それを `<Suspense>` で包み、絞り込みの列と一覧の形のスケルトンを出す。
- 詳細の `children` 側の境界（`loading.tsx`）は Batch 3 で置く。

### Step 2-4. テスト
- `RecruitmentBrowse.test.tsx`（128・139・335行）を `role="status"` の形に直す。

## Batch 3: 詳細画面

### Step 3-1. セッション詳細
- `SessionDetailSkeleton` を今の `SessionDetailContent` の形に作り直す。
  - 戻るリンク、導入（システム・見出し・チップ・段階・操作）、目次、縦に並ぶ区画。
- 不要になったスタイルを消す。

### Step 3-2. 募集詳細
- `RecruitmentDetailSkeleton` を作り、`recruitments/[id]/loading.tsx` から使う。
- 形は、導入・概要・目次・説明・メンバー・参加の流れ・申し込みの面。

### Step 3-3. シナリオ詳細・フィードバック詳細
- `scenarios/(browse)/[id]/loading.tsx` と `feedback/[id]/loading.tsx` を足し、それぞれの詳細の形にする。

## Batch 4: ホーム・作成系・その他

### Step 4-0. 読み上げの修正
- Batch 1〜3 のスケルトンは、`role="status"` に `aria-busy="true"` を付け、中身をすべて `aria-hidden` にしていた。この作りでは、支援技術が読み上げを保留し、読み上げる文も無いため「読み込み中」が伝わらない。
- 共通部品 `SkeletonStatus` を作り、`role="status"`・`aria-label`・画面には見えない文で伝え、`aria-busy` は付けない。すべてのスケルトンの入れ物と、共通の `Skeleton` の `withA11y` をこの形にそろえる。

### Step 4-1. ホーム
- `home/loading.tsx` に、やること（TodoSection）のカードを足す。
- 活動履歴を、時系列の行の形にする。

### Step 4-2. 応募一覧
- `applications/loading.tsx` を、共通の `Skeleton` と実際の `ApplicationCard` の形で作り直す。
- `role="status"` を付ける。

### Step 4-3. 作成・日程・プロフィール
- 読み込み境界を足す。形はフォームの見出しと入力欄の並びにする。
  - `sessions/new`
  - `sessions/[id]/schedule/availability`
  - `sessions/[id]/schedule/confirm`
  - `scenarios/new`
  - `scenarios/import`
  - `profile`
  - `users/[id]`

## ファイル一覧

| 種別 | ファイル |
|---|---|
| 新規 | `sessions/_components/SessionCard/SessionCardSkeleton.tsx`、`SessionList/SessionListSkeleton.tsx` |
| 新規 | `recruitments/_components/RecruitmentCard/RecruitmentCardSkeleton.tsx`、`RecruitmentCompactList` の行スケルトン |
| 新規 | `feedback/_components/FeedbackCard/FeedbackCardSkeleton.tsx`、`FeedbackCompactList` の行スケルトン |
| 新規 | `recruitments/[id]/_components/RecruitmentDetailSkeleton.tsx` |
| 新規 | `loading.tsx` を足す画面: `sessions/(browse)`、`sessions/history`、`recruitments`、`feedback`、`feedback/[id]`、`scenarios/(browse)/[id]`、`sessions/new`、`schedule/availability`、`schedule/confirm`、`scenarios/new`、`scenarios/import`、`profile`、`users/[id]` |
| 変更 | `UpcomingSessionGroup`、`HistoryTab`、`SessionsSidePanel`、`CalendarView`、`RecruitmentBrowse`、`RecruitmentCompactList`、`FeedbackBrowse`、`FeedbackCompactList` |
| 変更 | `SessionDetailSkeleton`、`home/loading.tsx`、`applications/loading.tsx` |
| 削除 | `sessions/loading.tsx`、使われなくなった詳細のスタイル |
| 変更（テスト） | `UpcomingTab.test.tsx`、`HistoryTab.test.tsx`、`RecruitmentBrowse.test.tsx`、`e2e/auth/session-routing.spec.ts`、`.storybook/tests/pages.spec.ts` |

## 検証方法

- Batch ごとに次を行う。
  - Biome、`tsc`、関連する vitest を通す。
  - `/review-diff` を通す。
  - Loading の Story を PC とスマホで開き、本物の画面と見比べる。読み込みが終わったときに配置が大きく動かないことを確かめる。
- 最後に `pnpm test:e2e` と Storybook のテストを回す。
