# ログイン中の利用者を引けなかった理由を分ける（#221）

## Context

ログイン中の利用者を引く処理は、通信や DB の障害も「未ログイン」として扱う。そのため、障害のときに「ログインが必要です」と案内してしまう。

- 課題は [#221](https://github.com/kotyabuchi-labs/scenario-manager/issues/221)、エラー処理全体の追跡は [#232](https://github.com/kotyabuchi-labs/scenario-manager/issues/232)。
- 前提だった重複の整理は main に入った（PR 222）。`src/lib/currentUser.ts` は `getUser()` の `error` を見ず、利用者の行が無いときも DB の失敗も `null` にする。
- `src/app/(main)/sessions/adapter.ts` の `getCurrentUserId` は、さらに例外も `null` にする。これを使う画面・API・Action が、障害を未ログインとして扱う。
- この計画は 共通要件の検証基盤（#232 の B。計画は `feat/issue-232-review-common-evidence` の `docs/plans/common-criteria-shared-test-evidence.md`）より先に実装し、main から切ったブランチで単独の PR にする。検証基盤の未マージの変更には依存しない。

### Server Action の文言は本番で届かない

React の本番ビルドは、Server Action の戻り値に入れた `Error` を文言なしで送る（`react-server-dom-turbopack-server.node.production.js` は `"$Z"` だけを返し、受け手は汎用の Error を作る）。開発ビルドでは文言も送るので、開発中は気づけない。`throw` した Error も同じく文言が落ちる。

したがって `err(new Error('ログインが必要です'))` のまま理由を増やしても、本番の画面では区別できない。`profile/actions.ts` と、日程確定の Action の片方は、既に文言を素のオブジェクトで返している。この計画で触る Action はこの形にそろえる。

ここまではライブラリのソースで確かめた。本番ビルドでの実際の表示は Step 3-1 の受け入れテストで確かめる。

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| 戻り値 | `getCurrentUserId` は `Result<string, CurrentUserFailure>` を返す。`CurrentUserFailure` は `{ reason, message }` の素のオブジェクト | 型が変わるので、直し忘れた呼び出し元を型検査が見つける。素のオブジェクトなら Action の戻り値として本番でも届く |
| 理由 | `unauthenticated`（未ログイン・失効）、`unregistered`（利用者の行が無い）、`unavailable`（認証・DB の障害）の3つ | 認証の障害と DB の障害は、利用者の取れる行動も HTTP の応答（503）も同じ。どちらかはログに残す |
| 認証エラーの分け方 | `isAuthSessionMissingError` と、`isAuthApiError` のうちログインが無い・切れていることを表すコード（`bad_jwt`・`refresh_token_not_found`・`session_expired` など）を `unauthenticated` にする。残りは、通信の失敗（`AuthRetryableFetchError`）も投げられた例外も含めて `unavailable` | 分からない失敗を未ログインと案内しないため。期限切れの更新の拒否は 400 で返りうるので、status では分けられない |
| 利用者の行 | `resolveCurrentAppUserIdByAuthUid` は、行が無いときに `ok(null)`、DB の失敗のときに `err` を返す | 使うのは `currentUser.ts` だけなので、ここで区別を作れる |
| 文言の置き場所 | 理由から文言を引く表を `src/lib/currentUser.ts` に1つ置き（`satisfies Record<CurrentUserFailureReason, string>`）、`CurrentUserFailure` の `message` に入れる。呼び出し側は `err(user.error)` を返すだけにする | 「ログインが必要です」は main に36か所ある。理由を増やして文言を書き忘れると型検査で落ちる |
| 文言を集める範囲 | 全画面で意味が同じ「理由」の文言だけ。画面固有の文言は使う場所の近く、入力チェックの文言は `schema.ts` のままにする | エラー系の文言158種類のうち111種類は1回しか使わない。すべて集めると、消した画面の文言が残りやすく、要件定義書との二重管理にもなる |
| HTTP の応答 | 未ログイン 401、未登録 403、障害 503 | 共通要件の表（`requirements-common.md` の 7）と同じ |
| 画面 | 未ログインだけをログインの案内にする。障害は各ルートの既存の `error.tsx`（`RouteError` と再試行）に任せる | 取得失敗の表示と再試行は既にあり、部品を足さずに済む。ただし再試行は境界の状態を戻すだけの `reset` を呼んでいて、サーバーから取り直さなかったので、4画面とも `retry` に替える（Batch 1 のレビューで見つけた。台帳の抽出器も `retry` を読む） |
| 公開の画面 | 募集の詳細・公開プロフィール・セッション詳細は、障害なら同じエラー画面にする。募集の一覧は未ログインの人と同じ表示を続け、障害はログに残す | 本人の状態で表示が変わる画面を確かめられないまま描くと、参加済みの人に申請ボタンを出すなど、誤った操作を案内する。募集の一覧は誰が見ても内容が同じで、利用者の ID はキャッシュの区別にしか使っていない |
| 握りつぶす関数 | `sessions/adapter.ts` の `getCurrentUserId` は、最後の呼び出し元を直した Batch で消す | 旧名の別名や包む関数を残さない（`engineering-principles.md` の1） |
| Action の失敗 | 触る Action は、利用者の確認以外の失敗も含めて素のオブジェクトで返す | 同じ関数の中で、届く文言と届かない文言が混ざらないようにする |

### 文言と約束

正本は `requirements-auth-viewer.md`（理由の3分類、理由ごとの文言、403・503、未登録の扱い）。画面ごとの失敗の表示は、機能ごとの要件定義書の 7 が持つ。

- 未登録の人には、閉じられない初回の登録のダイアログがどの画面でも開く。画面の側には案内を足さず、今の表示のままにする。画面で分けるのは「障害かどうか」だけになる。
- お気に入り・プレイ済み・既読の保存の失敗は、今の文に続けて理由を出す。

### 登録のダイアログとの重なり

共通レイアウトと `auth-context` は、利用者情報の取得の失敗も未登録として扱う。DB の障害では登録済みの人にも初回の登録のダイアログが開き、この計画で出すエラー画面を隠すので、一緒に直す（#218 の一部）。

## 範囲

| 対象 | この計画 |
|------|------|
| `getCurrentUserId` を使う通知・セッション・募集・公開プロフィール（画面、API 6本、Action） | 直す |
| `scenarios/[id]/actions.ts` のお気に入り・プレイ済み | 直す |
| 共通レイアウトと `auth-context` が、取得の失敗で初回の登録のダイアログを開く | 直す（#218 の一部） |
| ログイン直後の処理（認証コールバック）の取得の失敗 | #218 に残す |
| 未ログインのホームをランディングへ移す middleware が、認証の障害でも移す | 一覧に書き、#232 の E の Issue に分ける |
| `getUser()` を直接呼ぶ所（プロフィール、フィードバック、ホーム、シナリオの検索・登録・詳細、セッション作成、アップロード、サインアップなど） | 一覧を #221 に書き、#232 の E の Issue に分ける |
| `isSessionManager` などの権限の確認が、DB の失敗を「権限なし」にする | 同上。原因が利用者の取得ではないため。「この操作を行う権限がありません」（12か所）の文言も、そのときに理由から引く形にする |
| `scenarios/import` | 対象外。機能をいったん外す Issue（#224）がある |

## 前提条件

- 要件定義書: `requirements-auth-viewer.md`（新規）、`requirements-notifications.md`、`requirements-sessions.md`、`requirements-sessions-{list,detail,participation,schedule}.md`、`requirements-users.md`、`requirements-scenarios-detail.md`、`requirements-recruitments.md`（新規。一覧の約束だけ）
- 共通要件（`common.error.*`）には結ばない。`scope` は検証基盤のブランチにしか無く、main の検査では読めない。ここで書くテストは、検証基盤の最初の登録例にする。
- 台帳: 新しい入口は足さない。触るファイルに残る契約の不足は、セッション詳細の Action 6件、申請管理 2件、日程 3件、セッションの API 4件、利用者のページ 1件。操作の契約待ちは、セッション詳細の部品 20件、申請管理 8件、日程 6件、シナリオ詳細 3件、お気に入りのボタン 2件、通知 2件。
- 触る範囲: 契約待ちの操作の要素の行は変えず、失敗を受け取る処理だけを直す。行を変えないと直せない所が出たら、その操作の契約とテストも同じ Batch で書く。
- fixture: 実 DB のテストは、既にある `notification`・`schedule`・`session-application` で書ける範囲にする。足りないものは不足として残す。
- リモートの DB への適用: なし
- ゲートの区切り: Batch 1〜3 は Batch 3 でまとめる
- 環境: main から `feat/issue-221-current-user-reasons` を切る。この計画書と、通知の criteria 3件だけを検証基盤のブランチから移した。

---

## Batch 1: 理由を返す土台と通知

### Step 1-1. 要件を足す

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: 前提条件に挙げた要件定義書、`e2e/ledger/criteria-pending.json`（生成）
- 既存の「ログインしていない呼び出しでは拒否する」criteria は意味が変わらないので、そのまま使う。

### Step 1-2. `getCurrentUserId` が理由を返す

- [x] 完了

内側の TDD で、次を1本ずつ書く: セッション無し、401 の API エラー、通信の失敗、想定外の例外、行が無い、DB の失敗、成功。障害はログに残し、認証情報は書かない。理由から文言を引く表と、HTTP の応答に変える関数もここに置く。

`sessions/adapter.ts` の同名の関数は、Batch 3 まで今の動き（失敗は `null`）を保つ。

- 満たす criteria: `auth.viewer.unregistered-denied`（初回の登録を終えていない利用者を作る fixture が無く、統合の受け入れテストは書けない。理由の分け方は単体テストで確かめ、統合は不足として残す。最終確認で Issue の案と PR の本文に書く）
- 対象ファイル: `src/lib/currentUser.ts`、`src/lib/__tests__/currentUser.test.ts`（新規）、`src/db/helpers.ts`、`src/app/(main)/sessions/adapter.ts`

### Step 1-3. 登録のダイアログを障害で開かない

- [x] 完了

- 満たす criteria: `auth.viewer.signup-closed-on-failure`
- 対象ファイル: `src/app/(main)/layout.tsx`、`src/context/auth-context.tsx`、関連するテスト
- 変更内容: 利用者の行が無いと確認できたときだけ、登録の情報を渡す。取得に失敗したときはログに残し、ダイアログを開かない。

### Step 1-4. 通知の画面・Action・要約 API・ベル

- [x] 完了

ベルは、取得に失敗しても `data?.unreadCount ?? 0` で未読0件と表示している。初回の失敗と、取り直しの失敗を分けて表示する。

- 満たす criteria: `notifications.error.list-load`、`notifications.error.viewer-check`、`notifications.error.bell-initial-load`、`notifications.error.bell-refresh`、`notifications.error.bell-mark`、`notifications.error.bell-retry`、`notifications.read.error-reason`。`auth.viewer.api-*` の扱いは Step 2-1
- 対象ファイル: `src/app/(main)/notifications/{viewModel,actions}.ts`、`src/app/(main)/notifications/page.tsx`、`src/app/api/notifications/summary/route.ts`、`src/components/blocks/NotificationBell/*`、関連するテストと Story
- 変更内容: 要約 API は 401・403・503 を分け、既存の読み出し失敗の 500 も 503 にする。ベルの見た目が増えるので、先に画面モックで表示を決める。

### Review Checkpoint: Batch 1

- [x] この Batch の criteria の受け入れテストがすべて通る
- [x] `pnpm check`・`pnpm typecheck`・`pnpm test:e2e-tools`・関係するテスト・`pnpm e2e:ledger:check --base <Batch 1 開始時の HEAD>` 通過（区切りでまとめる。区切り: Batch 3）
- [x] `/review-diff` 実行、指摘修正、コミット

## Batch 2: セッション・募集・公開プロフィールの読み取り

### Step 2-1. API 5本

- [x] 完了

- 満たす criteria: `sessions.list.error.api-message-hidden`（#163 の一部）。既存の「ログインしていない呼び出しは拒否」が通ったままであること
- 対象ファイル: `src/app/api/sessions/{calendar,calendar/availability,history,history/overview,upcoming}/route.ts` と各テスト
- 変更内容: 401・403・503 を分ける。今は `result.error.message`（DB の生の文言）を 500 で返しているので、通知の要約 API と同じ 503 と固定の文言に替え、原因はログに残す。
- `auth.viewer.api-unregistered` と `auth.viewer.api-unavailable` は、テストを書くが結ばず、不足として残す。約束はログインを必要とするデータの取得すべてにかかるが、範囲外のフィードバックの検索と画像の API がまだ障害でも 401 を返すため。その Issue で結ぶ。

### Step 2-2. 画面

- [x] 完了

- 満たす criteria: `sessions.list.error.viewer-check`、`sessions.access.viewer-check-error`、`sessions.access.history-viewer-check-error`、`users.page.viewer-check-error`、`recruitments.list.viewer-check-keeps`
- 対象ファイル: `sessions/(browse)/{page,SessionsBrowseRoute}.tsx`、`sessions/history/{page,SessionHistoryRoute}.tsx`、`sessions/history/[id]/viewModel.ts`、`sessions/[id]/viewModel.ts`、`recruitments/RecruitmentsBrowseRoute.tsx`、`users/[id]/viewModel.ts`、関連するテスト
- 変更内容: `page.tsx` の先読みは、障害のときも何もせずに返し、エラーの表示は本体に任せる。

### Review Checkpoint: Batch 2

- [x] この Batch の criteria の受け入れテストがすべて通る
- [x] Batch 1 と同じ軽い検査が通る（区切りでまとめる。区切り: Batch 3）
- [x] `/review-diff` 実行、指摘修正、コミット

## Batch 3: 更新の Action と後片付け

### Step 3-1. セッションの Action 17個と、その画面

- [x] 完了

最初に1つの Action で、本番ビルドを使う isolated の受け入れテストを書く。「画面に理由の文言が出る」ことを確かめ、今の実装で落ちる（汎用の文言になる）のを見てから広げる。落ちなければ「本番では届かない」という前提が誤りなので、Action の戻り値の決定を見直す。

- 満たす criteria: `sessions.detail.error.viewer-reason`、`sessions.participation.error.viewer-check`、`sessions.participation.error.viewer-reason`、`sessions.schedule.error.viewer-check`、`sessions.schedule.error.viewer-reason`
- 対象ファイル: `sessions/[id]/actions.ts`（12個）、`sessions/[id]/applications/{actions.ts,page.tsx}`（2個）、`sessions/[id]/schedule/availability/{actions.ts,page.tsx}`（1個）、`sessions/[id]/schedule/confirm/{actions.ts,page.tsx}`（2個）、戻り値の文言を出す部品、`__mocks__/actions.ts`、関連するテスト

### Step 3-2. シナリオのお気に入り・プレイ済み

- [x] 完了

- 満たす criteria: `scenarios.detail.error.preference-reason`、`scenarios.detail.access.preference-requires-login`
- 対象ファイル: `scenarios/[id]/actions.ts`、`scenarios/_components/ScenarioFavoriteButton/*`、シナリオ詳細の呼び出し側、`__mocks__/actions.ts`、関連するテスト
- 変更内容: `throw` をやめて `Result` を返す。画面は失敗のとき、保存前の表示に戻し、今の文に続けて理由を出す。

### Step 3-3. 後片付けと、残りの一覧

- [ ] 完了

- `sessions/adapter.ts` の `getCurrentUserId` を消す。
- 「範囲」の表で別にしたものを、ファイルと利用者に見える影響を添えて #221 に書く。レビューで見つけた、募集の検索 API が DB の文言を返すこと（#163）と、エラー画面の再試行の間に取り直し中だと分からないことも載せる。機能ごとの Issue の案も作る（起票はユーザーの承認のあと）。Server Action が `Error` を返していて、画面が `error.message` を出す所（フィードバックのコメント、シナリオの登録など）も含める。

### Review Checkpoint: Batch 3

- [x] この計画の criteria の受け入れテストがすべて通る（テストを書けず不足のまま残すものは #221 に書く）
- [x] `pnpm check` 通過
- [x] `pnpm quality:changed --base <Batch 1 開始時の HEAD> --no-shadow` 通過
- [x] `/review-diff` 実行（必須）、指摘修正、コミット

Batch 3 は対象が15ファイルを超えそうなら、Step 3-1 の終わりでコミットを分ける。

---

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---------|------|
| `src/lib/__tests__/currentUser.test.ts` | 理由の分け方のテスト |
| `src/lib/pageViewerId.ts` | 画面を開いた利用者の ID。障害なら投げて `error.tsx` に任せる |
| `src/lib/saveFailureMessage.ts` | 保存の失敗の文に理由を続ける |
| `src/app/api/sessions/loadFailureResponse.ts` | セッションの取得の失敗の応答とログ |
| `src/__tests__/helpers/{renderRoute.tsx,unavailableViewer.ts}` | 画面の取得の失敗を確かめるテストの準備 |
| `.claude/requirements/requirements-auth-viewer.md` | 機能をまたぐ約束 |
| `.claude/requirements/requirements-recruitments.md` | 募集の一覧の約束 |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `src/lib/currentUser.ts`、`src/db/helpers.ts` | 失敗の理由を返す |
| `src/app/(main)/sessions/adapter.ts` | 握りつぶす関数を消す |
| `src/app/(main)/layout.tsx`、`src/context/auth-context.tsx` | 障害で登録のダイアログを開かない |
| `src/app/(main)/notifications/*`、`src/components/blocks/NotificationBell/*` | 理由ごとの表示 |
| `src/app/api/notifications/summary/route.ts`、`src/app/api/sessions/**/route.ts`（5本） | 401・403・503 |
| `src/app/(main)/{sessions,recruitments,users/[id]}` の画面と viewModel | 障害をエラー画面にする |
| `src/app/(main)/sessions/[id]/**/actions.ts`、`src/app/(main)/scenarios/[id]/actions.ts` | 理由を素のオブジェクトで返す |
| 対象の要件定義書、台帳の生成物 | criteria の追加 |

## 検証方法

### 自動テスト

```powershell
pnpm quality:changed --base <Batch 1 開始時の HEAD> --no-shadow
```

- 理由ごと（未ログイン・認証の障害・利用者の行が無い・DB の障害）に、土台の UT がある。
- API は、理由ごとのステータスと、本文に内部の文言が無いことを route の UT で確かめる。
- 画面は、障害のときにログインの案内が出ないことと、再試行があることを確かめる。

### 手動テスト

- [ ] 認証サーバーに届かない状態でセッション一覧・通知を開き、エラーと再試行が出る
- [ ] 未ログインで開くと、今までどおりログインの案内が出る
