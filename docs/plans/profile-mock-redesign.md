# プロフィール設定・ユーザー詳細のモック刷新

## Context

全画面を画面モック（フロストトーン、Claude Design Artifact `ce50a52b-7edc-44cc-ad93-eca2a8433f5d`）に合わせて刷新している。ホーム・シナリオ・セッション・募集・フィードバック・日程は刷新済み。本計画はその続きで、次の2画面を作り直す。

- プロフィール設定 `/profile` … アートボード `project/Profile.dc.html`（サイドメニューの「設定」）
- ユーザー詳細 `/users/[id]` … アートボード `project/UserDetail.dc.html`（サイドメニューの「マイページ」は本人の `/users/[id]`）

どちらも旧デザインのままで、ユーザー詳細はプロフィールのカード1枚しかない（「将来実装」のコメントだけが並んでいる）。

### モックと今の実装の差

#### プロフィール設定

| 部位 | モック | 今の実装 | 対応 |
|---|---|---|---|
| 外枠 | 左パネル 312px（見え方のプレビュー）＋右パネル（フォーム） | 1列の中央寄せ | 2ペインに作り直す |
| 左パネル | 見出し「プロフィール設定」、入力中の値がそのまま映るカード（アバター・表示名・@ID・自己紹介）、「公開プロフィールを開く」、アイコンは Discord で変える旨の注記 | 無し（見出しの横に「公開プロフィールを見る」） | 新規 |
| 入力欄の順 | 表示名・ユーザーID（`@` 付き）を2列、自己紹介は全幅＋文字数 `N / 500` | ユーザーID・表示名・自己紹介の縦並び | 並べ替え、文字数を出す |
| 補足文 | 欄の下に説明、エラー時は説明の代わりにエラー | 説明とエラーを両方出す | モックに合わせる |
| アカウント欄 | ログイン方法（Discord とアカウント名）・権限・登録日の `dl`、ログアウトのボタン | 無し | 新規。ログアウトは既存の Server Action `logout` |
| 送信の段 | パネルの下に固定。状態（入力エラー/未保存/更新しました/変更なし）＋「変更を取り消す」＋「更新する」 | フォームの下に「更新する」、上に成功/失敗のメッセージ | 作り直す |
| 更新できない時 | 変更が無い・エラーがある間は「更新する」を `aria-disabled` | 送信中だけ disabled | モックに合わせる |

#### ユーザー詳細

| 部位 | モック | 今の実装 | 対応 |
|---|---|---|---|
| 外枠 | 左パネル 312px（プロフィール）＋右パネル（3セクション＋右に目次） | `ProfileCard` 1枚 | 作り直す |
| 左パネル | アバター・表示名（h1）・@ID・自己紹介・GM回数/PL回数/レビュー件数・よく遊ぶシステム・「◯年◯月から利用・最終ログイン◯月◯日」 | 表示名・自己紹介・編集ボタン | 新規（本人なら「プロフィールを編集」→ `/profile`） |
| 主催中の募集 | 募集一覧と同じカードを2列、件数のバッジ | 無し | 新規。`RecruitmentCard` を使う |
| 遊んだセッション | すべて/GM/PL の切り替え、年月の見出しごとに行（日付ブロック・システム・タイトル・参加者の顔・時間・役割・状態） | 無し | 新規。行の部品を作る |
| 書いたレビュー | シナリオ名・星・「PLとして遊んだ・11月9日」・本文、ネタバレは隠して「表示する」 | 無し | 新規 |
| 目次 | 右に「主催中の募集/遊んだセッション/書いたレビュー」 | 無し | `SectionToc` |

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| ユーザー一覧 `/users` | **ページを削除**する。モバイルのヘッダー（`GlobalHeader`）のナビ項目「ユーザー」も外す | ユーザー確認（2026-12-03）。中身の無い空ページで、ナビからも使われていない |
| ユーザー詳細の範囲 | モックの全部（3セクションと左の数字）を作る。DB の変更はしない | ユーザー確認（2026-12-03） |
| 他人の「遊んだセッション」の範囲 | 見ている人が RLS で見られるものをそのまま出す（`createDbClient` の結果をそのまま使い、追加の絞り込みはしない）。GM/PL 回数も同じ集合から数える | ユーザー確認（2026-12-03） |
| 遊んだセッションの形 | モックの「年月で区切った行」の部品を新しく作る。セッション履歴画面（今はカード）を行にそろえるのは別の作業 | ユーザー確認（2026-12-03） |
| 遊んだセッションに入れる参加 | 参加状態が確定（CONFIRMED）の参加だけ。辞退・未確定は記録にも参加者の顔にも入れない（主催者は keeper_id で入る） | 辞退した人を「遊んだ」に数えない。セッション詳細の参加者と同じ集合 |
| GM/PL の数え方 | 完了（COMPLETED）したセッションで、KEEPER または主催（keeper_id）なら GM、PLAYER なら PL。観戦は数えない | モックの数字は「遊んだ回数」。中止は遊んでいない |
| 遊んだセッションの対象 | 完了・中止のセッション（セッション履歴と同じ）。中止は時間を「—」 | モックのデータと同じ。履歴と同じ集合 |
| よく遊ぶシステム | 完了したセッションのシナリオのシステムを回数の多い順に最大3つ | モックは2つ。上限を決めて長くならないようにする |
| レビューの役割 | `getScenarioReviews` と同じ判定（セッションの keeper_id が本人なら GM、それ以外は PL、セッション無しは役割を出さない） | 同じ意味は同じ表示。既存の判定を共通の関数に寄せて使う |
| レビューのカード | `ReviewCard` を `blocks/` へ移し、シナリオ詳細とユーザー詳細で共有する。ネタバレ（「隠しています＋表示する」の帯）と星（★5つ）はユーザー詳細のモックの形に両画面でそろえ、違いは見出し（レビューした人か、シナリオ名と役割・日付か）だけにする | ユーザー確認（2026-12-03）。同じ意味は同じ表示 |
| 遊んだセッションの切り替え | `ToggleGroup`（単一選択の radiogroup）に、項目を文字の幅に合わせるバリアント `itemWidth="hug"` を足して使う。項目は折り返さない（`whiteSpace: nowrap`） | モックは文字の幅のボタンで一覧を絞る形。`Tabs` の中を外から上書きしない |
| 募集カード | `RecruitmentCard` を `blocks/` へ移し、募集一覧とユーザー詳細で共有する | 2画面目で使う時点で共通の置き場へ（`react-rules.md`） |
| 星の表示 | 既存の `Rating`（`elements/rating`）を表示専用で使う。無ければシナリオ詳細の `ReviewCard` と同じ形 | 同じ意味は同じ表示 |
| 状態のチップ | `SessionPhaseBadge`（完了/中止） | 全画面で同じ形 |
| 日付ブロック | `DateBlock` | 全画面で同じ形 |
| ヘッダーの区分名 | `/profile` は「設定」に変える（`DesktopHeader` の `SECTION_LABELS`） | モックのヘッダーとサイドメニューの項目名に合わせる。h1 はページの「プロフィール設定」のまま |
| `blocks/Profile` | 使うのがこの2画面だけなので、`ProfileEditForm`・`schema.ts` は `profile/_components/` へ移し、`ProfileCard` は削除する | `react-rules.md` の置き場所（1画面だけの部品は `_components/`）、後方互換を残さない |
| 本人のユーザー行の取得 | `getUserByAuthUserId` の重複（profile と users/[id]）は、それぞれの画面で使う形のまま残す（今回は users/[id] 側を viewModel 経由に寄せるだけ） | 4か所の重複の整理は範囲外。別の Issue にする |
| Discord のアカウント名 | `authUser.user_metadata` の `custom_claims.global_name` → `full_name` → `name` の順で読む。無ければ「Discord」だけ | DB に名前の列が無い。layout と同じ読み方 |
| 外枠の部品 | 左右とも `BrowsePanel`。2列のグリッドは `TwoPaneLayout` の `twoPaneGrid` と同じ指定（`sizes.sidePanelWidth`）を画面の `styles.ts` に書く。左右の外側の余白は足さない | 一覧と詳細の画面ではないので `TwoPaneShell` は使わない。余白は共通の外枠に任せる |
| スマホ | 1列。左パネル → 右パネルの順に縦に積む。目次は `BrowsePanelToc` | 刷新済みの詳細画面と同じ |
| 設定画面の面 | 左右とも `BrowsePanel layout="list"`。スマホでは平らな面、PC は今の面。送信の段はスマホで下のナビの上に固定（`WorkspaceStickyBar` と同じ値） | スマホでページ全体を占める面は平らにする慣習（`phoneFlatSurface`）。共通部品の中を外から上書きしない |
| `phoneFlatSurface` の `overflow` | `visible` にする（共通部品の変更） | 角丸の無い平らな面は切り取る必要がなく、中の sticky をページのスクロールに効かせるため |

## 前提条件

- 環境: worktree `ui-redesign-profile-58ce5a`（ブランチ `claude/ui-redesign-profile-58ce5a`）。Storybook は 6206 番で起動する。
- データ: DB の変更なし。E2E は流さない（マージ後に元のセッションが流す）。
- 事前実装: なし

---

## Batch 1: プロフィール設定

### Step 1-1. フォームを画面の部品に移し、作り直す

- `src/components/blocks/Profile/` を削除し、`ProfileEditForm` と `schema.ts`（とテスト）を `src/app/(main)/profile/_components/` へ移す。`ProfileCard` は削除（Batch 3 で作り直す）。
- `ProfilePage`（`page.tsx`）は viewModel を呼んで描画するだけにする。`profile/viewModel.ts` で「ユーザー行・Discord のアカウント名・権限の表示名・登録日」を組み立てる。
- 画面の構成（新規 `_components/`）:
  - `ProfileSettings`（クライアント。RHF のフォームを持ち、左のプレビューと右のフォームに同じ値を渡す）
  - `ProfilePreview`（左パネル。`useWatch` の値で見え方を出す。空の表示名は「表示名」、空の自己紹介は「自己紹介はまだありません」）
  - `ProfileBasicSection`（表示名・ユーザーID・自己紹介、文字数）
  - `ProfileAccountSection`（ログイン方法・権限・登録日の `dl`、ログアウトのボタン）
  - `ProfileFormFooter`（状態・取り消す・更新する）
- 状態の文言: エラーあり「入力内容を直すと更新できます」／変更あり「未保存の変更があります」／更新直後「プロフィールを更新しました」／それ以外「変更はありません」。サーバーのエラーは状態の位置に出す。
- 「更新する」: 変更が無い・エラーがある・送信中は `aria-disabled`。「変更を取り消す」は `reset()`。
- 更新は Server Action `updateProfile` を部品から直接 import する（`react-rules.md`）。楽観的更新: 成功前に左のプレビューは既に入力値なので追加の処理は不要。成功後は `reset(values)` で「変更はありません」に戻す。
- ログアウトは `src/app/(auth)/logout/actions.ts` の `logout` を `useTransition` で呼ぶ。
- 対象ファイル: `src/app/(main)/profile/**`、`src/components/blocks/Profile/**`（削除）

### Step 1-2. 区分名・ユーザー一覧の削除・読み込み中

- `DesktopHeader` の `SECTION_LABELS` で `profile` を「設定」にし、テストを直す。
- `src/app/(main)/users/page.tsx` を削除。`GlobalHeader` のナビ項目「ユーザー」を外し、関係するテスト・Story（`GlobalHeader.*`、`DesktopHeader.test.tsx`、`SideMenu.test.tsx` の `/users`）を直す。
- `profile/loading.tsx` を新しい外枠のシルエットに作り直す（左パネル・右パネルの面と送信の段）。

### Step 1-3. Story と E2E のセレクタ

- ページ全体の Story `Pages/Profile/設定`（`profile/ProfilePage.stories.tsx`）: PC/スマホ × 既定・入力エラー・未保存・送信中・更新失敗・読み込み中。`PageStoryFrame` を使う。`updateProfile` と `logout` は `sb.mock`（どちらも `__mocks__/actions.ts` と `.storybook/preview.ts` の登録が既にある）。
- 部品の Story: `ProfilePreview`・`ProfileFormFooter` は `Pages/Profile/設定/Components/...`。
- E2E のページオブジェクト `e2e/pages/profile-page.ts` を新しい名前に追随（リンク名「公開プロフィールを開く」、入力欄の id）。`e2e/auth/navigation.spec.ts` の見出しの確認を確かめる。実行はしない。

### Review Checkpoint: Batch 1

- [x] `pnpm check` 通過
- [x] `pnpm exec tsc --noEmit -p .` 通過（既存の3件のみ）
- [x] `pnpm vitest --maxWorkers=2 "src/app/(main)" src/components` 通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] Storybook（6206）で PC/スマホを目で確認
- [x] レビュー通過後にコミット作成

## Batch 2: ユーザー詳細のデータ

### Step 2-1. adapter

`src/app/(main)/users/[id]/adapter.ts` に足す（すべて `createDbClient`、Result 型）。

- `getUserById`（既存）
- `getUserPlayRecords(userId)`: 対象ユーザーが参加（session_participants）または主催（keeper_id）した、完了・中止のセッションを、シナリオ（タイトル・システム名）・開催日時・所要時間・参加者（ユーザーID・表示名・画像）と一緒に返す。役割は GM（KEEPER または keeper_id）/ PL（PLAYER）/ 観戦。新しい順。件数の上限は最新 100 件（ページ送りは付けない）。
- `getHostedRecruitments(userId)`: 主催（keeper_id）している募集中・準備中の公開セッションを `PublicSession` の形で返す。`sessions/adapter.ts` の `searchPublicSessions` に主催者の条件（`keeperId`）を足して使う。
- `getUserReviews(userId)`: `user_reviews` を user_id で、シナリオ（ID・タイトル）とセッション（keeper_id・開催日時）付きで新しい順に返す。役割の判定は `getScenarioReviews` と共通の関数（`src/lib/reviewRole.ts` 等）に切り出して両方で使う。
- テスト: `__tests__/adapter.test.ts`（既存の profile の adapter テストの書き方に合わせて Supabase をモック）。

### Step 2-2. viewModel と集計

- `users/[id]/viewModel.ts`: 上の結果と「見ている人が本人か」を合わせ、表示用の形にする。
- 集計の純粋関数（`users/[id]/playStats.ts` など）: GM/PL 回数（完了のみ）、よく遊ぶシステム（完了のみ、回数の多い順に最大3つ、同数はシステム名順）、年月ごとのグループ化（「2026年11月」の見出し、新しい順）。テストを書く。

### Review Checkpoint: Batch 2

- [x] `pnpm check`・`tsc`・`vitest` 通過
- [x] `/review-diff` 実行・指摘修正
- [x] レビュー通過後にコミット作成

## Batch 3: ユーザー詳細の画面

### Step 3-1. 部品

`users/[id]/_components/` に作る。

- `UserProfilePanel`（左パネル。アバター・h1 表示名・@ID・自己紹介・3つの数字の `dl`・よく遊ぶシステムのチップ・利用開始/最終ログイン。本人なら「プロフィールを編集」→ `/profile`）
- `HostedRecruitmentsSection`（`RecruitmentCard` を2列。0件は「主催中の募集はありません」）
- `PlayHistorySection`（すべて/GM/PL の切り替え。状態は nuqs ではなく画面内の表示切り替えなので `useState`。年月ごとに `PlayHistoryRow` を並べる。0件は「この役割で遊んだセッションはまだありません。」）
- `PlayHistoryRow`（`DateBlock`・システム名・タイトル（リンクは `/sessions/[id]`）・参加者の顔（`Avatar` を重ねる、`aria-label="参加者 N人"`）・時間・役割・`SessionPhaseBadge`）
- `UserReviewsSection` / `UserReviewCard`（シナリオ名のリンク・星・「PLとして遊んだ・11月9日」・本文。ネタバレはモックどおり隠して「表示する」）
- 右の目次は `BrowsePanel` の `detailLayout="withToc"` と `SectionToc`、スマホは `BrowsePanelToc`。

### Step 3-2. ページ・読み込み中・見つからない

- `page.tsx` は viewModel を呼んで描画するだけにする。`generateMetadata` は今のまま。
- `loading.tsx` を新しい外枠のシルエットに作り直す。取得の失敗は `error.tsx`（セッションの `error.tsx` と同じ形）を足す。存在しない ID は `notFound()` のまま。

### Step 3-3. Story

- ページ全体 `Pages/Users/詳細`（`users/[id]/UserDetailPage.stories.tsx`）: PC/スマホ × 本人・他人・空（募集もセッションもレビューも無い）・読み込み中・エラー。
- 部品の Story は `Pages/Users/詳細/Components/...`。

### Review Checkpoint: Batch 3

- [x] `pnpm check`・`tsc`・`vitest` 通過
- [x] `/review-diff` 実行・指摘修正
- [x] Storybook（6206）で PC/スマホを目で確認
- [x] レビュー通過後にコミット作成

---

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---------|------|
| `src/app/(main)/profile/viewModel.ts` | 設定画面の表示データ |
| `src/app/(main)/profile/_components/{ProfileSettings,ProfilePreview,ProfileBasicSection,ProfileAccountSection,ProfileFormFooter}.tsx` | 設定画面の部品 |
| `src/app/(main)/profile/ProfilePage.stories.tsx` | ページ全体の Story |
| `src/app/(main)/users/[id]/viewModel.ts`・`playStats.ts` | 詳細画面の表示データ・集計 |
| `src/app/(main)/users/[id]/_components/*` | 詳細画面の部品 |
| `src/app/(main)/users/[id]/UserDetailPage.stories.tsx`・`error.tsx` | Story・エラー |
| `src/lib/reviewRole.ts`（仮） | レビューの役割の判定（シナリオ詳細と共有） |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `src/app/(main)/profile/{page,actions,adapter,loading,styles}.ts(x)` | 作り直し・import 先の変更 |
| `src/app/(main)/users/[id]/{page,adapter,interface,loading,styles}.ts(x)` | 作り直し・データ取得の追加 |
| `src/app/(main)/sessions/adapter.ts`・`interface.ts` | `searchPublicSessions` に主催者の条件 |
| `src/app/(main)/scenarios/[id]/adapter.ts` | レビューの役割の判定を共通の関数へ |
| `src/app/(main)/_components/DesktopHeader/DesktopHeader.tsx`（とテスト） | `profile` の区分名を「設定」に |
| `src/components/blocks/GlobalHeader/*` | ナビ項目「ユーザー」を外す |
| `src/components/blocks/SideMenu/SideMenu.test.tsx` | `/users` の例を外す |
| `e2e/pages/profile-page.ts` ほか | セレクタの追随 |

### 削除ファイル

| ファイル | 理由 |
|---------|------|
| `src/components/blocks/Profile/**` | 画面の `_components/` へ移す／作り直す |
| `src/app/(main)/users/page.tsx` | ユーザー一覧を削除 |

## 検証方法

### 自動テスト

```bash
pnpm check
pnpm exec tsc --noEmit -p .
pnpm vitest --maxWorkers=2 "src/app/(main)" src/components
```

E2E（`e2e/auth/profile*.spec.ts`・`navigation.spec.ts`）はマージ後に元のセッションが流す。

### 手動テスト（Storybook 6206）

- [ ] 設定: 入力するとプレビューが変わる、エラーで「更新する」が押せない、取り消すで元に戻る、更新後に「プロフィールを更新しました」
- [ ] 設定: 1920 と 390 でモックと見比べる、左右の外側の余白が他の画面と同じ
- [ ] 詳細: 本人と他人、空、GM/PL の切り替え、ネタバレの表示、目次の移動
- [ ] 詳細: 1920 と 390 でモックと見比べる
