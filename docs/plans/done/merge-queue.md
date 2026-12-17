# マージキューへの切り替え

## Context

main のルールセットは「最新の main を取り込んでいること」（strict）を必須にしている。そのため、ほかの PR が main に入るたびに、CI を通した PR でも main を取り込み、CI を流し直している。さらに main への push で全件の CI（約15分）がもう一度流れる。

GitHub のマージキューに切り替え、次の形にする。

- PR の CI は PR のブランチ（head）だけで判定する。main の取り込みは要らない
- キューに入ると、GitHub が「main（または前に並ぶ組）＋その PR」のコミット（`gh-readonly-queue/main/pr-<番号>-<sha>`）を作り、`merge_group` イベントで CI を流す
- 通れば、検査したそのコミットが main になる。main への push の CI は同じ中身の再実行になるので外す

リポジトリは公開の Organization のものなので、マージキューは無料で使える。

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| キューの CI の範囲 | `merge_group` は全件（`full-required`）。今の main push と同じ | 今の main push の全件を、マージの前に移すだけにする。マージ1回あたりの CI の量は変えず、PR の流し直しの分だけ減らす |
| キューの組み方 | Build concurrency 1、1組に PR 1件（Merge limits の最小・最大とも 1） | 組は必ず「マージ済みの main の先端＋PR 1件」になり、`merge_group.base_sha` が main の先端か前の組かという、公式ドキュメントで確かめられない違いが効かなくなる。1人で回すリポジトリなので、直列でも待ちは増えない |
| PR の静的比較元 | `pull_request.base.sha` から、それと head の merge-base（PR の分岐点。今の `impactBase` と同じ）に変える | strict を外すと PR のブランチは main より古くなりうる。main の先端と比べると、main 側で増えた契約や旧テストが「PR が消した」ように見える。今は strict で base が分岐点に一致しているので、strict のうちは結果が変わらない |
| キューの静的比較元 | `merge_group.base_sha` を `comparison` にする。head の祖先であることを確かめる | push の `before` と同じ役割。組の中で増えた分だけを見る |
| 移行記録（`migrations.json`）を引く比較元 | push と `merge_group` で同じ規則にする。head がマージコミットで、第1親が比較元のときは、`merge-base(比較元, head の第2親)`（PR の分岐点）と完全に一致する `base` の記録を使う。それ以外は今までどおり比較元と完全一致。`UNRELATED_MIGRATION` と旧テスト移動の実行確認（`checkAppLegacyMoves`）も同じ値を使う | 移行記録は PR の分岐点の SHA で書く。キューの `base_sha` は PR の作者が前もって知り得ないので、今の「比較元と完全一致」のままだと、契約を縮める PR はキューで必ず落ちる。push も同じ規則にしないと、Batch 2 までの間、キューは通ったのに main push の CI だけ落ちる。strict の時代のマージは第2親が比較元を含むので、分岐点＝比較元となり今と同じ結果になる |
| 台帳の承認値（`E2E_LEDGER_REBASELINE_APPROVAL`） | 変えない | digest は「比較元に無く head にある保留キー」から作る。組が PR 1件なら、main が同じ保留を足していない限り PR の CI と同じ digest になる。食い違ったら、キューが落ちて承認依頼が出る（今の main push と同じ扱い） |
| キューの bootstrap | 用意しない。比較元に baseline が無ければ、理由を出して止める | main には baseline が既にあり、キューの比較元は必ず main。PR 用の bootstrap 承認（base と head の SHA を前もって書く）は、キューが作るコミットには書けない |
| main への push の CI と pre-push | このPRでは残す。ルールセットを切り替え、キューで1件通るのを確かめてから、別のPRで `test.yml` の `push` から `main` を外し、pre-push の「main の取り込み必須」を外し、規約を書き換える | 先に外すと、ルールセットを切り替えるまでの間、main で全件の CI がどこにも流れない |
| デプロイ | `deploy-cloudflare.yml` は main への push のまま。キューを通ったコミットだけが main に入る | ルールセットに bypass は無い |
| `merge_group` の ref | `refs/heads/gh-readonly-queue/(main\|develop)/pr-<番号>-<sha>` だけを受け付け、payload の `head_ref`・`head_sha`・`base_ref`・repository が `GITHUB_REF`・`GITHUB_SHA`・`GITHUB_REPOSITORY` と一致することを確かめる | push・PR と同じく、ref と repository の取り違えを先に拒否する |

## 前提条件

- 要件定義書: なし（CI の道具の変更）
- 台帳と fixture: なし（入口を足さない）
- リモートの DB への適用: なし
- ゲートの区切り: Batch ごと

---

## Batch 1: merge_group を受け付ける（PR 1つ目）

### Step 1-1. イベントの読み取りと方針

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/githubEventSchema.ts`, `scripts/e2e/githubEvent.ts`, `scripts/e2e/fixtures/githubEvents.json`, `scripts/e2e/githubEvent.test.ts`
- 変更内容:
  - `githubMergeGroupSchema`（`merge_group.{head_sha, head_ref, base_sha, base_ref}`・`repository`）と、キューの ref のスキーマを足す
  - `githubEventPolicySchema` に `event: 'merge_group'`・`staticBase: comparison`・`impactBase: null`・`execution: 'full-required'` を足す
  - `resolveGithubEventPolicy`: PR の `staticBase` を merge-base にする。`merge_group` は `base_sha` を実在のコミットに固定し、head の祖先であることを確かめる
  - テスト: JSON 契約（ref の偽装・repository 違い・`base_ref` とキューの ref の食い違いを拒否）、実 Git（PR が main より古いとき比較元が分岐点になる、キューの祖先でない base を拒否、全件の方針になる）

### Step 1-2. 静的検査の移行記録と bootstrap

- [x] 完了

- 対象ファイル: `scripts/e2e/staticGate.ts` と、そのテスト
- 変更内容:
  - 移行記録を引く比較元（`migrationBase`）を、上の決定事項の規則で決める（push と `merge_group`。PR・schedule・ローカルは比較元のまま）。記録の選択・`UNRELATED_MIGRATION`・`checkAppLegacyMoves` に渡す
  - `merge_group` で比較元に baseline が無ければ、PR 用の承認に落とさず理由を出して止める
  - `event === 'push'` / `'pull_request'` のほかの分岐（`ciStaticReport`・`surfaceReceipt`・`surfaceMigrationObservation`・`ciPartition`・`ciPlan`・`ciContext`・`ciSnapshotOptions`）は、`merge_group` が schedule と同じ全件の経路に入ることを計画レビューで確かめ済み

### Step 1-3. ワークフローと手順書

- [x] 完了

- 対象ファイル: `.github/workflows/test.yml`, `docs/testing/e2e-ledger-howto.md`, `docs/testing/e2e-quality.md`
- 手順書に足すこと: 移行記録の `base` と `legacy-execution` の `origin.revision` は PR の分岐点、main を取り込んだら書き直す、同じ分岐点から出た2つの PR は記録がぶつかる（後から入る方を分岐点を変えて書き直す）
- 変更内容:
  - `test.yml` に `merge_group: types: [checks_requested]` を足す。checkout の ref は今の式（PR 以外は `github.sha`）でキューの head になる
  - 手順書: 移行記録の `base` は PR の分岐点（`git merge-base origin/main HEAD`）であること、キューでの扱い、CI の判定の表に `merge_group` を足す

### Review Checkpoint: Batch 1

- [ ] `pnpm check` 通過
- [ ] `pnpm typecheck`・`pnpm test:e2e-tools` 通過
- [ ] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過（クラウドで Docker 段が回せない場合は理由を PR に書き、CI で確かめる）
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## ルールセットの切り替え（Batch 1 のマージ後にユーザーが行う）

1. Settings → Rules → Rulesets →「Main E2E verification gate」
2. 「Require merge queue」を有効にする
   - Merge method: Merge commit（今の PR と同じ）
   - Build concurrency: 1
   - Minimum / Maximum pull requests to merge: 1 / 1
   - Only merge non-failing pull requests: 有効
   - Status check timeout: 90 分（`e2e-legacy-local` のジョブの上限 60 分と待ち合わせを見込む）
3. 「Require status checks to pass」の「Require branches to be up to date before merging」を外す
4. 必須チェック「E2E verification gate」は残す（PR と `merge_group` の両方で報告される）

## Batch 2: キュー前提の後片付け（PR 2つ目。キューで1件通ってから）

### Step 2-1. main push の CI・pre-push・規約

- [x] 完了

- 対象ファイル: `.github/workflows/test.yml`, `.github/workflows/deploy-cloudflare.yml`, `scripts/pre-push-check.mjs`, `lefthook.yml`, `.claude/rules/coding-standards.md`, `.claude/rules/tdd-workflow.md`
- 変更内容:
  - `test.yml` の `push` から `main` を外す（`develop` と週1の schedule は残す）
  - `deploy-cloudflare.yml` にキュー前提のコメント
  - pre-push: 「最新の origin/main が入っているか」を外し、台帳検査の比較元を `git merge-base origin/main <sha>` にする
  - 規約: 「push 前に最新の main を取り込む」をキューの運用（取り込み不要、キューに入れる）に書き換える。tdd-workflow ⑥の比較元も同じ

### Review Checkpoint: Batch 2

- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## ファイル一覧

| ファイル | 種別 | Batch |
|---------|------|-------|
| `scripts/e2e/githubEventSchema.ts` | 変更 | 1 |
| `scripts/e2e/githubEvent.ts` | 変更 | 1 |
| `scripts/e2e/fixtures/githubEvents.json` | 変更 | 1 |
| `scripts/e2e/githubEvent.test.ts` | 変更 | 1 |
| `scripts/e2e/staticGate.ts` とテスト | 変更 | 1 |
| `.github/workflows/test.yml` | 変更 | 1, 2 |
| `docs/testing/e2e-ledger-howto.md`, `docs/testing/e2e-quality.md` | 変更 | 1 |
| `.github/workflows/deploy-cloudflare.yml` | 変更 | 2 |
| `scripts/pre-push-check.mjs`, `lefthook.yml` | 変更 | 2 |
| `.claude/rules/coding-standards.md`, `.claude/rules/tdd-workflow.md` | 変更 | 2 |

## 検証方法

- `pnpm test:e2e-tools` の githubEvent・ciPartition・staticGate まわり
- PR の CI（pull_request）が今までどおり通ること（strict のうちは比較元が変わらない）
- ルールセット切り替え後、最初の PR をキューに入れ、`merge_group` の run の「E2E verification gate」が通り、main が検査したコミットになることを確かめる。payload の `base_sha` が main の先端であることも run のログで確かめる
- 切り替え後しばらくは、移行記録を含む PR と、main より古いままの PR がキューで通るかを見る
