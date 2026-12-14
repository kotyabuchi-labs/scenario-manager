# 保留一覧（surface-pending）の承認付き作り直し

## Context

デザイン刷新で UI の書き方が大きく変わり、`e2e/ledger/surface-pending.json` のキー（構文ハッシュと設置経路を含む）が基準の main とほぼ一致しなくなった（658件中1件）。静的ゲートは「現在の保留 ⊆ 比較元コミットの保留」を求める（`checkSurfacePending`）ため、刷新後の正しい観測でも `UI_SURFACE_PENDING_ADDED` で止まる。

解析器の拡張とテスト追加で、刷新後の保留は契約不足0件・未解決の結びつき66件（すべて台帳でテストに結びついている）・描画の診断278件まで減った。利用者は 2026-12-12 に「保留一覧を1回だけ作り直す」方針を承認した。残る解析器の拡張は Issue で別途進める。

作業ブランチのファイルを書き換えるだけでは、main へ取り込むときの CI（比較元は push 前の main）が同じ理由で止める。そのため、初回 baseline の外部承認（`E2E_LEDGER_BOOTSTRAP_APPROVAL`）と同じ考え方で、管理者がリポジトリ変数に書いた承認と一致するときだけ保留の入れ替えを許す経路を設ける。

## 決定事項

| 項目 | 決定 | 理由 |
|------|------|------|
| 承認の置き場所 | 環境変数 `E2E_SURFACE_REBASELINE_APPROVAL`（CI では `vars.E2E_SURFACE_REBASELINE_APPROVAL`） | PR の中のファイルに承認を書けると、作者が自分で例外を足せる。既存の bootstrap 承認と同じ置き場所 |
| 承認の内容 | `{ base, head, pendingDigest }`（`pendingDigest` は `surfacePendingDigest(head の保留)`） | 承認後に保留を1件でも変えるとハッシュが変わり、承認が無効になる |
| 承認があっても拒否するもの | 比較元に無い `deficiency`（契約不足）キー、移行記録（`surface-migration.json`）の変更、保存した保留と現在の観測の不一致 | 目的は解析しきれない診断の入れ替えで、テスト不足の容認ではない |
| 承認が無いとき | 従来どおり `SurfacePendingSubsetError`（`UI_SURFACE_PENDING_ADDED`） | 既定の挙動を変えない |
| 承認が一致しないとき | 専用のエラーで止める（部分集合の検査に戻さない） | 承認の誤りを見落とさない |
| 書き出し | `ledgerRefresh.ts rebaseline-surface` を追加。部分集合の検査をせず、現在の観測で保留を書く。それ以外の検査（core baseline・移行記録・規則）は `update` と同じ | 書き出しは無害で、許可はゲートが承認で判定する |

## 前提条件

- 比較元は固定の main `e9427ba2fb1fbeb8ead90970d45bd24c47bf9fa0`。
- `.env*` を読まない。DB・外部サービスに接続しない。

## Batch 1: 承認付きの作り直しの経路

### Step 1-1. 承認の検証

- `scripts/e2e/surfaceRebaseline.ts` を新設する。承認の zod スキーマ（`base`・`head` は既存の `gitShaSchema`、`pendingDigest` は64桁の16進）と、`verifySurfaceRebaselineApproval(expected, raw)` を置く。
- `checkSurfacePending` に省略可能な `rebaseline?: { base: string; head: string; approval: string | undefined }` を足す。比較元に無いキーがあり `approval` が空なら、従来どおり `SurfacePendingSubsetError`。`approval` があれば、`{ base, head, pendingDigest: surfacePendingDigest(head.pending) }` と一致することを確かめ、さらに増えたキーに `deficiency` が無いことを確かめて通す。移行記録の不変と保存した保留の一致の検査は常に行う。

### Step 1-2. ゲートと受領証への受け渡し

- 移行済みの比較元を使う通常経路（`surfaceGate.checkSurfaceState` の末尾、`surfaceReceipt` の `previous` がある経路）に承認を渡す。初期移行の経路（`checkHistoricalMigration`、承認済み bootstrap の経路）には渡さない。
- `bootstrapApproval` と同じ経路で環境変数を読む: `ledgerCheck.ts`・`prepareChangedVerification.ts`・`ciPlan.ts`・`ciShard.ts`・`ciAggregate.ts`・`ciStaticReport.ts`・`staticGate.ts`。
- `.github/workflows/test.yml` の env に `E2E_SURFACE_REBASELINE_APPROVAL: ${{ vars.E2E_SURFACE_REBASELINE_APPROVAL }}` を足す。

### Step 1-3. 書き出しのコマンド

- `ledgerRefresh.ts` に `rebaseline-surface` を足す（`--base <sha>` を受ける既存の引数の扱いに合わせる）。

### Step 1-4. テストと文書

- 単体テスト: 承認なし→部分集合の失敗、一致→通る、base・head・digest のどれかが違う→承認の不一致、承認があっても契約不足が増える→拒否、移行記録の変更→拒否。
- `docs/testing/e2e-surface.md` に「保留一覧の作り直し」の節を足す（承認の作り方、ローカルと CI の手順、拒否されるもの）。

## Batch 2: 作り直しの実行

### Step 2-1. 保留一覧を書き出してコミットする

- `rebaseline-surface` で書き出し、差分（658件→344件、契約不足0件）を確かめてコミットする。

### Step 2-2. 承認を付けて全体を検証する

- コミット後の HEAD で承認を組み立て、`pnpm e2e:ledger:check --base e9427ba2…` と `pnpm quality:changed --base e9427ba2… --all` を流す。

## 追記（2026-12-12）: core 不足一覧の食い違い

Batch 2 の書き出しは、保留一覧より前の core 不足一覧（`e2e/ledger/pending-baseline.json`）の比較で止まった。core 不足一覧も main のままで、刷新後の観測と比べて新しい項目が337件（契約不足13・`UNRESOLVED_CALL` 324）、もう無い項目が210件ある。利用者は 2026-12-12 に「契約不足13件はテストを書いて解消し、未解決の呼び出しだけを承認で入れ替える」と決めた。Batch 2 は Batch 3〜6 のあとに行う。

## Batch 3: 既存のテストに結ぶ（Storybook・app）

### Step 3-1. 既存の case に check を足す

- `layout:src/app/(main)/feedback/layout.tsx`: `legacy-feedback-list-detail-link`（`/feedback` の一覧と詳細を開く）。
- `page:src/app/(main)/scenarios/(browse)/[id]/page.tsx`: `scenario-routing-direct-detail`（詳細の URL を直接開く）。
- `page:src/app/(main)/sessions/history/page.tsx`: `legacy-guest-session-history-login`（未ログインの案内）と `auth-session-personal-routes`（ログイン済み）。
- `api`・`route:src/app/api/sessions/history/overview/route.ts`: `auth-session-personal-routes` で履歴を開いたときの概要の応答（200・`private, no-store`・JSON の形）を待って確かめる。

### Step 3-2. セッションの loading の Story

- `src/app/(main)/sessions/loading.stories.tsx`（`Pages/Sessions/共通/Components/SessionsLoading`）を足し、`route-loading-stories.spec.ts` の forms 群に加えて `loading:src/app/(main)/sessions/loading.tsx` を結ぶ。

## Batch 4: 新しい app の E2E（配信 API の応答）

- `api`・`route:src/app/api/avatars/[...key]/route.ts`: 形式に合わないキーに 404 を返す。R2 は `next start` に無いため、成功の応答は単体テストで確かめる（無ければ足す）。
- `api`・`route:src/app/api/feedback/screenshots/[...key]/route.ts`: 未ログインに 401、ログイン済みでも形式に合わないキーに 404 を返す。成功の応答は単体テストで確かめる。

## Batch 5: isolated の E2E（終わったセッションの履歴詳細）

- `createSessionFixture` の `phase: 'COMPLETED'` と過去の `startAt` で終わったセッションを作り、確定した参加者が `/sessions/history/<id>` を開くと終わったセッションの見出しを表示する。終わっていないセッションは `/sessions/<id>` に移る。`page:src/app/(main)/sessions/history/[id]/page.tsx` に結ぶ。

## Batch 6: integration（お気に入り・遊んだの Action）

- `setFavoriteForCurrentUserAction` と `togglePlayedForCurrentUserAction` を write として、保存（本人の行だけが変わる）・権限（未ログインは拒否し行を作らない）・入力検証（存在しないシナリオは拒否し行を作らない）を、実 DB の integration テスト（`verifiedFiles`）で確かめる。

## Batch 7: core 不足一覧も同じ承認で入れ替える

### Step 7-1. 承認を台帳全体の作り直しにする

- 承認は保留一覧だけのものではなくなるため、名前を台帳の作り直しに揃える（後方互換は残さない）。環境変数 `E2E_LEDGER_REBASELINE_APPROVAL`、`surfaceRebaseline.ts` → `ledgerRebaseline.ts`、失敗コード `LEDGER_REBASELINE_APPROVAL_MISMATCH`、コマンド `pnpm e2e:ledger:rebaseline --base <sha>`（`ledgerRefresh.ts rebaseline`）。
- 承認の内容に `baselineDigest`（`baselineDigest(head の core 不足一覧)`）を足す: `{ base, head, pendingDigest, baselineDigest }`。

### Step 7-2. 静的ゲートで core の新しい未解決の呼び出しを許す

- `checkStaticState` の通常の比較（比較元に core 不足一覧がある経路）で、承認が一致するときだけ、`NEW_PENDING_ITEM` のうち `source-diagnostic` のものを外す。`deficiency` の `NEW_PENDING_ITEM`、`MISSING_BASELINE_ITEM`、`STALE_BASELINE_ITEM`、重複は承認があっても残す。承認が無ければ従来どおり。bootstrap と初期移行の経路には渡さない。
- 承認の照合は、core に入れ替えがあるときにも保留一覧と同じ値で行う（片方だけ入れ替えるときも、承認は両方のハッシュを含む）。

### Step 7-3. 書き出し

- `rebaseline` は、比較元の core 不足一覧と保留一覧に無い `deficiency` を含むときは保存しない。それ以外は通常更新と同じ検査のあと、core 不足一覧と保留一覧を両方書き、出力に `base`・`pendingDigest`・`baselineDigest` を出す。

### Step 7-4. 失敗の記録から core の結果が消えないようにする

- `checkStaticState` で、core の issues を積んだあと保留一覧の検査が例外で止まると、`static-gate.json` には保留一覧の詳細しか残らない。両方の結果が記録に残るようにする。

### Step 7-5. テストと文書

- 単体テスト: 承認ありで core の新しい `source-diagnostic` が通る／新しい `deficiency` は承認があっても失敗する／承認の `baselineDigest` が違えば不一致／承認なしは従来どおり／保留一覧の例外があっても core の issues が記録に残る。
- `docs/testing/e2e-surface.md` の「保留一覧の作り直し」を台帳全体の作り直しの手順に直す。

## ファイル一覧

| ファイル | 種別 | 内容 |
|---------|------|------|
| `scripts/e2e/surfaceRebaseline.ts` | 新規 | 承認のスキーマと検証 |
| `scripts/e2e/surfaceRebaseline.test.ts` | 新規 | 承認の単体テスト |
| `scripts/e2e/surfaceMigration.ts` | 変更 | `checkSurfacePending` に承認を足す |
| `scripts/e2e/surfaceGate.ts` | 変更 | 通常経路へ承認を渡す |
| `scripts/e2e/surfaceReceipt.ts` | 変更 | 受領証の通常経路へ承認を渡す |
| `scripts/e2e/staticGate.ts` ほか CI・検証の入口 | 変更 | 環境変数の受け渡し |
| `scripts/e2e/ledgerRefresh.ts` | 変更 | `rebaseline-surface` |
| `.github/workflows/test.yml` | 変更 | 変数の受け渡し |
| `docs/testing/e2e-surface.md` | 変更 | 手順の文書 |
| `e2e/ledger/surface-pending.json` | 変更（Batch 2） | 作り直した保留 |

## 検証方法

- `pnpm -s exec vitest run --config scripts/e2e/vitest.config.ts --maxWorkers=2`（全件）と `pnpm exec tsc --noEmit`。
- 承認なしの `pnpm e2e:ledger:check --base e9427ba2…` が従来どおり `UI_SURFACE_PENDING_ADDED` で止まること、承認ありで通ること。
- main へ取り込んだあと、利用者が push イベントの `before`・`head` と保留のハッシュでリポジトリ変数を設定し、CI を流し直す。
