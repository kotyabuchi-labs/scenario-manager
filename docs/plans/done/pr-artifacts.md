# PR の Artifacts タブを使う（画面の見比べ・構成図）

## Context

GitHub の PR に Artifacts タブが入った（2026-12-15 公開プレビュー。https://blog.github.com/changelog/2026-12-15-pull-request-artifacts-public-preview/ ）。Markdown か HTML の文書を、コミットに結び付けて PR に添付できる。HTML は操作できる。

このプロジェクトでは、次の2つを PR に付ける。

1. **画面の見比べ（Visual Diff）**: 変更で見た目が変わった Story を、比較元と PR の head で並べる。いまは見た目の変化をレビューで確かめる手段が無く、Storybook を手元で開くしかない。
2. **構成図（Architecture）**: データの流れや部品の分け方を変えた PR に、変更前後の構成を Mermaid の図で添える。

公式の手本: https://github.com/github/pr-artifacts-getting-started （`recipes/github.mjs` の公開手順、`recipes/visual-diff.mjs`、`publish-example-visual-diff.yml`）

計画のレビュー: `docs/reviews/pr-artifacts-review.md`（評価 C。必須6件・推奨11件・検討5件をこの版で反映した）

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| 見比べの対象 | Storybook の Story | 認証・DB なしで決まった状態を出せる（`react-rules.md` で全部品・全ページに Story が必須）。アプリ本体のスクリーンショットは fixture と DB が要り、CI の E2E と同じ重さになる |
| 対象の絞り込み | `storybook build --stats-json` が出す `preview-stats.json`（`{modules:[{id,name,reasons:[{moduleName}]}]}`。`@storybook/builder-vite@11.0.5` で確認）を逆にたどり、変更したファイルに依存する Story ファイルだけを撮る | 全 1,283 Story を2回撮ると重い。Chromatic の TurboSnap と同じ仕組み（原則6）。Storybook 11 の headless の change detection（`--changed <ref>`）は `@storybook/addon-vitest` が要り、テストの基盤ごと足すことになるため使わない |
| 比較の方法 | 撮影は Playwright、比較は `pixelmatch` + `pngjs` | `toHaveScreenshot` を比較元で `--update-snapshots`、head で比較、と2回に分ける形も考えたが、差の割合と画像を取り出して HTML に組むには結果の JSON と添付を読み直すことになり、間接になる。`pixelmatch` は Playwright の内部の比較器と同じもので、広く使われ保守されている |
| 撮る Story の範囲 | 変更に依存する Story のうち、**ページの Story（タイトルが `Pages/<機能名>/<画面名>` で `/Components/` を含まないもの）を撮る**。部品の Story は、その部品の変更がどのページの Story にも届かないときだけ補って撮る（部品ごとに、依存するページの Story が1つも無ければ、その部品に依存する部品の Story を撮る） | 見たいのは画面の変化（2026-12-16、こちゃぶちの選択）。部品を1つ直すと部品とそれを使う全ページが重なって出るのを避けつつ、ページに出ない部品の変化を見落とさない |
| 全件扱いにする変更 | 次のどれかに当たったら、全 Story を対象にする。(a) グラフで `.storybook/preview.ts`（とそこから import されるもの）に行き着いたファイル。`src/app/globals.css`・`sb.mock` の対象・`__mocks__/` を含む。(b) グラフに出ない入力: `.storybook/**`・`panda.config.ts`・`src/styles/**`・`postcss.config.cjs`・`public/**`・`next.config.ts`・`package.json`・`pnpm-lock.yaml` | トークン・レシピは CSS 生成を通り、preview 経由の変更は Story ファイルに届かないため、グラフだけでは「変化なし」と誤る |
| 件数の上限 | 1回に撮るのは最大 80 Story。全件扱いや上限超えのときはページの Story を優先し、残りはタイトル順。撮らなかった Story は件数と理由を冒頭に書く | CI の時間と本文の大きさを抑える |
| 画面の大きさ | Story ごとに `globals.viewport`（`value`・`isRotated`）と `parameters.viewport.options`（Story ごとの追加の大きさを含む）、旧形式の `defaultViewport` から幅・高さを解決し、`page.setViewportSize` で合わせる。指定の無い Story は 1280×800 | `iframe.html` の URL に `globals` を付けても preview は大きさを変えない（縮めるのは manager）。既存の `.storybook/tests` も `setViewportSize` を使っている |
| 撮る範囲 | ページ全体（`fullPage`）。高さは 3,000px で切る | ページの Story は縦に長く、ビューポートだけでは変化を見落とす |
| 撮影の安定 | `page.clock.setFixedTime` で時刻を固定、外部へのリクエストは `route` で止める、`reducedMotion: 'reduce'`・`animations: 'disabled'`、フォントの読み込みと `play` の終わり（`.storybook/tests` の待ち方に合わせる）を待つ。差の閾値は `pixelmatch` の `threshold: 0.1`（アンチエイリアスは数えない）と、変化した画素が 20 未満なら「差なし」。大きさが 1px でも違えば変化。割合で決めると縦に長いページで小さなアイコンの変化を見落とすため、画素数で決める（Batch 3 のレビューで変更） | 現在時刻を使う部品（8つ）、`Math.random` の Story、モックの待ち時間（800ms）で、同じ内容でも差が出る |
| 結果の分類 | 変化・追加（比較元の `index.json` に無い）・削除（head に無い）・撮れなかった（`.sb-errordisplay`・`play` の失敗・時間切れ。理由つき）・差なし | 削除・改名は head だけ見ても分からない |
| 画像の形式と大きさ | JPEG（品質 75）。画像は1枚あたり 200KB、本文全体で 8MB を上限にし、超えた分は画像を載せず、名前だけを本文の末尾の「載せなかった Story」に一覧する（実装では画像のアーティファクトは作らなかった）。実際に受け付けられる大きさは Step 1-1 で測り、上限を見直す | PNG の base64 を 80 件ぶん埋めると数十〜100MB を超えうる。本文の上限は公開されていない |
| 出力 | 画像を埋め込んだ1枚の HTML。**JavaScript を使わない**: 比較元/head/並べるの切り替えはラジオボタンと CSS の `:checked`、重ねて見比べるスライダーは CSS の `resize: horizontal` の枠で作り、PC/スマホの絞り込みも同じくラジオボタンで行う。外部の資源を読まない。Story 名・パス・ブランチ名はすべて HTML エスケープする | タブの HTML のプレビューでは JavaScript が動かない（2026-12-16、`<script>` の確認用 artifact で確認）。ラジオボタンはキーボードで操作でき、`resize` の枠はキーボードで動かせないため切り替えを主にする。PR から来る文字列を埋め込むため、エスケープが要る |
| 公開 | `gh api --method PUT repos/{repo}/pulls/{n}/artifacts/{name}`（`type`・`commit_oid`・`body`）。`type` は Markdown が `generic`、HTML が `embedded_html`（`markdown` は 422 になる。2026-12-16 に PR #89 で確認）。公開の直前に PR を読み直し、`state` が open で head が生成したときと同じなら公開する。違えば公開せず、ログに残して成功で終わる（新しい head の実行が公開する） | 古い結果で上書きしない。比較の基準は merge-base なので、main が進んだだけでは止めない |
| CI での位置づけ | 情報用。必須チェックにしない。失敗しても PR のマージを止めない | 見た目の差は不具合とは限らず、合否はレビューで判断する |
| ジョブの分け方 | **撮影のジョブ**（`contents: read` だけ。`persist-credentials: false`。PR のコードの install・ビルド・Story の実行はここだけ）と、**公開のジョブ**（`pull-requests: write`。リポジトリのコードを取り出さず、撮影のジョブの成果物を Actions のアーティファクトで受け取り、ワークフローに書いた `gh api` で head と状態を確かめて PUT する。PR のコードは実行しない）に分ける。`GH_TOKEN` は公開のステップにだけ渡す | 同じリポジトリのブランチでも、issue から LLM が書いたコードが来るので、書き込みのトークンを PR のコードに近づけない |
| 動かす条件 | `pull_request`（opened・synchronize・reopened・ready_for_review）、同じリポジトリのブランチのみ。画面に関わるかどうかはジョブの中で判定し（下の段1）、関わらない push では何も公開しない。ただし merge-base からの差分全体で画面に関わる変更が無くなったとき（画面の変更を取り除いた push）は、前に公開した `Visual Diff` を消す。Dependabot の PR も対象外 | タブは同じ名前の最後に公開した版を「N commit behind」と添えて表示し続ける（2026-12-16 確認）。画面に関わらない push では PR 全体の画面の変化は変わらないので、前の版がそのまま正しい。fork と Dependabot の PR はトークンが読み取り専用で公開できない。画面の変更を取り除いたあとに古い見比べが残ると、今の PR と食い違う |
| CI の時間 | 初回（キャッシュなし）は2つの Storybook のビルド（各 2〜3 分）＋撮影（80 Story で 3〜5 分）で 15 分前後。2回目以降の push は下の「同じ PR で繰り返し動くときのコスト」で減らす。`timeout-minutes: 30`。head は `.github/actions/setup` を使い、比較元の worktree の install は同じ pnpm の store を使う。Playwright のブラウザーはキャッシュする | |
| コードとテストの置き場所 | `scripts/e2e/pr-artifacts/` に置き、e2e-tools（`pnpm test:e2e-tools`）で流す | 既存の `vitest.config.ts` は `src/` のテストを分類して拾うだけで、e2e-tools は `scripts/e2e/` の下を1つの範囲として扱う（`E2E_TOOLS_TEST_RANGE`。related の絞り込みと照合がこの範囲を前提にしている）。別の置き場所にすると、品質ゲートの検査一覧（`qualityChecks.ts`）か e2e-tools の範囲の扱いを変えることになる。`scripts/e2e/` には Storybook のビルドの使い回し（`cachedBuild.ts`）など Storybook の検証の道具も既にあり、性質が近い。CI の Quality と `quality:changed` でそのまま流れる |
| 構成図 | スクリプトでは作らない。Claude が、構成が変わる PR にだけ変更前後の Mermaid を含む Markdown を `Architecture` として公開する。手順はスキル（`.skillshare/skills/pr-artifact/`）にまとめる | 構成の意味はコードから機械的に作れない。図が要るかどうかも判断が要る |
| 構成図の公開の経路 | 手元・クラウドのセッション: スキルに従い `pnpm pr-artifact:publish`（`scripts/e2e/pr-artifacts/publish.ts`）で公開する。issue の自動対応: Claude は `gh api` を禁じられているので、構成図を `test-results/pr-artifacts/architecture.md`（git の管理外）に書くだけにし、PR を作ったあとのワークフローのステップ（`GITHUB_TOKEN` に `pull-requests: write`）が公開する | 許可リストを広げず、公開の権限を Claude の手から離す |

## 同じ PR で繰り返し動くときのコスト

push のたびに比較元と head を両方フルビルドして撮り直すと、1回 15 分前後かかる。次の順で、やらなくてよい作業を落とす。前の段で済めば後ろに進まない。

| 段 | 何を省くか | 仕組み | 2回目以降の見込み |
|----|-----------|--------|-----------------|
| 0. 古い実行の取り消し | 続けて push したときの前の実行 | `concurrency: { group: visual-diff-<PR番号>, cancel-in-progress: true }` | — |
| 1. 前回から画面に関わる変更が無い | ビルドと撮影のすべて | 前回公開した head（Actions のキャッシュ `visual-diff-state-<PR番号>` に、head の SHA・merge-base・依存グラフ・Story ごとの結果を保存）と今の head の差分を取り、決定事項の判定で Story に届くファイルが1つも無ければ、何も公開せずに終わる（タブは前回の版を「N commit behind」と添えて出し続ける）。ビルドの前、install もしない軽いジョブで判定する | 1 分弱 |
| 2. 比較元のビルドと撮影 | 比較元の Storybook のビルドと、撮影済みの Story | merge-base は main を取り込まない限り変わらないので、比較元の静的ビルドを `sb-base-<merge-baseのSHA>-<lockfileのハッシュ>` で、比較元の撮影を Story ごとに同じ鍵の下にキャッシュする。2回目以降は比較元をビルドせず、新しく対象に入った Story だけを撮る | 比較元は 0〜1 分 |
| 3. head の撮影 | 依存が変わっていない Story の撮り直し | Story ごとに「依存するファイル（グラフの推移閉包）の中身のハッシュ＋全件扱いの入力のハッシュ」を鍵にし、前回と同じ鍵の Story は前回の画像と結果を使う。head のビルドは段1で止まらなかった時点で必要（Vite の本番ビルドに使い回せる増分は無い） | 部品1つの変更で 4〜6 分 |
| 4. 下書きの PR | なし（下書きでも動かす） | 段1〜3で、画面に関わらない push は 1 分弱、見た目の push でも数分に収まるため。下書きを止めると、レビューに出す前に見た目を確かめられなくなる | — |

- キャッシュは GitHub Actions のキャッシュ（リポジトリで 10GB、7日使われないと消える）に置く。比較元のビルドは1つ数十 MB。PR のブランチで作ったキャッシュはその PR の中でしか使えない（GitHub の制限）ので、PR どうしでは共有されない。キャッシュが無い・壊れているときは作り直す（結果は同じで、時間だけが違う）。
- キャッシュに入れるのは撮影のジョブ（読み取りのトークン）の成果物だけで、公開のジョブは読まない。キャッシュは PR のブランチから書けるので、中身は「画像と結果」に限り、実行するコードを入れない。
- 段1の判定と段3の鍵は単体テストで確かめる（前回の状態を与えて、省く・省かないを分ける）。
- このリポジトリは公開なので、GitHub のホストのランナーの時間は課金されない。減らす主な目的は、結果が出るまでの待ち時間と、ほかの CI と取り合うランナーの数。

## 前提条件

- 要件定義書: なし（開発用の道具。criteria は無い）
- 台帳と fixture: なし（`scripts/e2e/pr-artifacts/` は台帳の入口を足さない。`scripts/e2e/` を変えるので、push の前に pre-push が台帳の静的検査を流す）
- リモートの DB への適用: なし
- ゲートの区切り: Batch 1〜4 はどれも criteria の無い準備の Batch で、`package.json`・`.github/` を触るため品質ゲートは全件（約45分）になる。Batch 1〜3 は `pnpm check`・`pnpm typecheck`・`pnpm test:e2e-tools`・`/review-diff` で締めてコミットし、区切りの Batch 4 で `pnpm quality:changed --base <Batch 1 の開始時の HEAD> --no-shadow` を流す（区切り: Batch 4）
- 下書きの PR: 先に作る（PR #89。作成済み）。Step 1-1 の公開の確かめはこの PR に対して行う
- 閲覧: Artifacts タブを見るには、各自が GitHub の Feature preview で「Pull Request Artifacts」を有効にする

---

## Batch 1: 公開の仕組み

### Step 1-1. 公開の手順を確かめる

- [x] 完了

PR #89 に対して次を確かめ、結果を決定事項に書き戻す。2026-12-16 にクラウドのセッションの `gh api` で確かめた分:

- 本文の大きさ: 14MB までは受け付け、16MB は `422 body exceeds the size limit`（上限は 14〜16MB の間）。決定事項の 8MB は余裕がある
- 同じ名前で `type` は変えられない（`409 artifact type cannot change`）。→ `Visual Diff` は「変化なし」「対象外」の通知も含めて常に `embedded_html` にする
- `DELETE .../artifacts/{name}` で消せる（204）
- `GET .../artifacts` は既定で PR の今の head の commit に結び付いた artifact だけを返す（古い commit のものは `?commit_oid=<sha>` で引ける）。同じ名前に新しい head で PUT すると同じ ID のまま上書きされる
- ただしタブは、同じ名前の最後に公開した版を「N commit behind」と添えて表示し続ける（2026-12-16、こちゃぶち確認）。→ push のたびに付け直す必要は無い。古い版を探すときに API の一覧を使わない

- タブでの見え方（2026-12-16、こちゃぶち確認）: `Architecture` の Mermaid は図として描かれる。`embedded_html` はソースとプレビューを切り替えて表示され、プレビューでも JavaScript は動かない（→ 見比べは CSS だけで作る）。古い commit の版は「N commit behind」と添えて出続ける

- 満たす criteria: なし（準備）

### Step 1-2. テストの置き場所と公開スクリプト

- [x] 完了

- 対象ファイル: `scripts/e2e/pr-artifacts/publish.ts`、`scripts/e2e/pr-artifacts/publish.test.ts`、`scripts/e2e/pr-artifacts/publishCli.ts`、`package.json`（`pr-artifact:publish`）
- 変更内容: PR を読み、`state` が open で head が生成時と同じことを確かめてから PUT する。違えば公開しないで正常終了。`gh` の呼び出しは引数配列で渡す（シェルを通さない）。名前は `encodeURIComponent`。`type` は拡張子から決める

### Review Checkpoint: Batch 1

- [x] `pnpm check` 通過
- [x] `pnpm typecheck`・`pnpm test:e2e-tools` 通過
- [x] `/review-diff` 実行（ファイル数 > 5 or 変更行数 > 100 の場合）
- [x] 指摘修正
- [x] レビュー通過後にコミット作成（区切りでまとめる（区切り: Batch 4））

## Batch 2: 構成図

### Step 2-1. 構成図のスキル

- [x] 完了

- 対象ファイル: `.skillshare/skills/pr-artifact/SKILL.md`（`pnpm skills:sync` で `.claude/skills/`・`.agents/skills/` に配る）、`CLAUDE.md` のスキルの表、`.claude/rules/tdd-workflow.md` の⑥（PR を作るときに構成図を付けるか判断する）
- 変更内容: 構成図を付ける条件（データの流れ・層・部品の分け方が変わる、3ファイル以上にまたがる）、図の書き方（変更前/変更後の Mermaid、変わった所の表）、`pnpm pr-artifact:publish` のコマンド。Codex は PR を作らないので `.skillshare/config.yaml` で Codex には配らない

### Step 2-2. issue の自動対応から付ける

- [x] 完了

- 対象ファイル: `.github/workflows/issue-pipeline.yml`
- 変更内容: 実装の段のプロンプトに「構成が変わる場合は `test-results/pr-artifacts/architecture.md` に構成図を書く」を足す。PR を作ったあと、そのファイルがあればワークフローのステップが構造化出力の PR 番号を引き、PR のブランチが作業ブランチと一致することを確かめて `gh api` で公開する。作業ブランチのコード（公開スクリプトを含む）は Claude が書き換えうるので実行しない。失敗しても issue の処理は止めない（`continue-on-error`）

### Review Checkpoint: Batch 2

- [x] `pnpm check` 通過
- [x] `/review-diff` 実行（ファイル数 > 5 or 変更行数 > 100 の場合）
- [x] 指摘修正
- [x] レビュー通過後にコミット作成（区切りでまとめる（区切り: Batch 4））

## Batch 3: 見比べの組み立て（撮影なしで確かめられる部分）

### Step 3-1. 撮る Story の選び方

- [x] 完了

- 対象ファイル: `scripts/e2e/pr-artifacts/visual-diff/affectedStories.ts`（+ test）
- 変更内容: `git diff --name-status <merge-base>...HEAD` と head の `preview-stats.json` から、変わったファイルに（間接に）依存する Story ファイルを集める。全件扱いの判定（決定事項のとおり）。比較元と head の `index.json`（`type === 'story'` だけ）で Story ID に引き、追加・削除を分ける。ページ優先・部品は補う範囲の絞り込み（決定事項のとおり）。上限と優先順

### Step 3-2. 画面の大きさの解決

- [x] 完了

- 対象ファイル: `scripts/e2e/pr-artifacts/visual-diff/resolveViewport.ts`（+ test）
- 変更内容: Story の globals・parameters と preview の viewport の定義から幅・高さを出す。`isRotated`、Story ごとの options、旧 `defaultViewport`、指定なしの既定

### Step 3-3. 比較と HTML

- [x] 完了

- 対象ファイル: `scripts/e2e/pr-artifacts/visual-diff/compare.ts`、`scripts/e2e/pr-artifacts/visual-diff/report.ts`（+ test）、`package.json`（`pixelmatch`・`pngjs` を devDependencies に）、`pnpm-lock.yaml`
- 変更内容: 差の割合と分類。HTML は変化した Story をタイトル順にスライダーで並べ、追加・削除・撮れなかった・載せなかった・撮らなかった Story の一覧を載せる。エスケープのテスト（`<script>` を含む Story 名など）、`<script>` を含まないこと、切り替えのキーボード操作と `alt`、比較元/head を色以外（ラベル）でも区別する。本文の上限を超えたら残りを一覧へ回す

### Review Checkpoint: Batch 3

- [x] `pnpm check` 通過
- [x] `pnpm typecheck`・`pnpm test:e2e-tools` 通過
- [x] `/review-diff` 実行（ファイル数 > 5 or 変更行数 > 100 の場合）
- [x] 指摘修正
- [x] レビュー通過後にコミット作成（区切りでまとめる（区切り: Batch 4））

## Batch 4: 撮影とワークフロー

### Step 4-1. 撮影

- [x] 完了

- 対象ファイル: `scripts/e2e/pr-artifacts/visual-diff/capture.ts`、`scripts/e2e/pr-artifacts/visual-diff/run.ts`
- 変更内容: 比較元と head の静的ビルドを別のポートで配信し、`iframe.html?id=<id>&viewMode=story` を決定事項の安定の手当てをして撮る。続けて撮った2枚が比較で差なしになるまで撮り直す（最大5回。画面の大きさを変えた後のレイアウトの揺れと、角の描画の数画素の揺れを拾ったため）。JPEG で保存し、分類・HTML の組み立てまでを `run.ts` でつなぐ

### Step 4-2. ワークフロー

- [x] 完了

- 対象ファイル: `.github/workflows/pr-visual-diff.yml`
- 変更内容: 判定のジョブ（依存を入れずに `skipCheck.ts` で前回の結果から撮り直しが要るかを決める）、撮影のジョブ（head を `fetch-depth: 0`・`persist-credentials: false` で取得 → `.github/actions/setup` → merge-base の worktree を作って install・`pnpm prepare` → 両方で `storybook build --test --stats-json` → 対象の判定 → 撮影・比較 → HTML と summary.json を Actions のアーティファクトに）と、公開のジョブ（コードを取り出さず、HTML を受け取ってワークフローの `gh api` で `Visual Diff` に公開。main のスクリプトを取り出す形は install が要り、この PR がマージされるまで main に無いため、やめた）。`concurrency`・`timeout-minutes: 30`・Playwright のキャッシュ

### Review Checkpoint: Batch 4（区切り）

- [x] `pnpm check` 通過
- [x] `pnpm quality:changed --base <Batch 1 の開始時の HEAD> --no-shadow` 通過（クラウドでは lint・型・単体・e2e-tools 全件まで通過。package.json の変更で full-required になった E2E の段は、PATH の先頭の git がシェルスクリプトのため環境の検査で止まり実行できず、PR の CI で確かめる）
- [x] 比較元どうしを比べて、全 Story が「差なし」になる（`workflow_dispatch` か手元で確かめる）（手元で 80 件を3回、すべて差なし）
- [x] 検証用のブランチ（この PR のブランチから切り、見た目を変える小さな差分を入れる）の下書き PR で `Visual Diff` が公開されることを確かめ、その PR は閉じる（PR #90。見出しを変えた Feedback 一覧の7件だけが「変化」になった）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 5: 繰り返し実行のコストを減らす

### Step 5-1. 前回の状態と、省く判定

- [x] 完了

- 対象ファイル: `scripts/e2e/pr-artifacts/visual-diff/incremental.ts`・`skipCheck.ts`・`shotStore.ts`（+ test）
- 変更内容: 前回の状態（head の SHA・merge-base・Story が依存するファイルの一覧・全件扱いの入力の正規表現）を `state.json` に書く。撮影の道具（`scripts/e2e/pr-artifacts/visual-diff/`・ワークフロー）の変更と、前回に撮れなかった Story があったときは省かない（2026-12-16 の検証で、配信の不具合で全件撮れなかった結果が残り、直した push が省かれたため）。段1の判定は、依存を入れる前に `node` で直接動かすため、組み込みモジュールだけの `skipCheck.ts` に置く。段3の鍵は、Story が依存するファイルの blob（`git ls-files -s`）・全件扱いの入力・撮り方（撮影の道具と lockfile）から作り、撮影を鍵ごとに `shotStore.ts` で読み書きする（使った撮影だけを次のキャッシュに書き出す）

### Step 5-2. ワークフローにキャッシュをつなぐ

- [x] 完了

- 対象ファイル: `.github/workflows/pr-visual-diff.yml`、`scripts/e2e/pr-artifacts/visual-diff/run.ts`
- 変更内容: 判定のジョブ（install なし）を先に置き、省けるときは何もせずに終わる。比較元のビルドと撮影のキャッシュ、head の Story ごとの使い回し。状態は公開のジョブが公開まで済んだときだけ保存する（取り消された実行の状態で次の push を省かないため）

### Review Checkpoint: Batch 5

- [x] `pnpm check` 通過
- [x] `pnpm quality:changed --base <Batch 5 の開始時の HEAD> --no-shadow` 通過（クラウドでは Batch 4 と同じく E2E の段を回せないため、`pnpm check`・`pnpm typecheck`・`pnpm test:e2e-tools` 全件で代え、E2E は PR の CI で確かめる）
- [x] 検証用の PR で、(a) 画面に関わらない push で段1が効き、何も公開しない、(b) 部品1つの push で比較元のビルドが省かれ、対象の Story だけ撮り直す、(c) キャッシュを消しても同じ結果になる、を確かめる（PR #90 で (a) 全体 14 秒、(b) 比較元のビルドを省き撮影 20 枚・使い回し 140 枚でジョブ 2 分 10 秒（キャッシュなしは 6 分半）。(c) はクラウドから Actions のキャッシュを消せないため、キャッシュなしの初回と同じ7件が「変化」になることで代えた）
- [x] `/review-diff` 実行（最終 Batch は必須）
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

---

## ファイル一覧

| ファイル | 新規/変更 | 内容 |
|---------|----------|------|
| `scripts/e2e/pr-artifacts/publishCli.ts` | 新規 | 公開の CLI（`pnpm pr-artifact:publish`） |
| `scripts/e2e/pr-artifacts/publish.ts`（+ test） | 新規 | 公開（PUT）と head の確認 |
| `scripts/e2e/pr-artifacts/visual-diff/affectedStories.ts`（+ test） | 新規 | 撮る Story の選択 |
| `scripts/e2e/pr-artifacts/visual-diff/resolveViewport.ts`（+ test） | 新規 | Story ごとの画面の大きさ |
| `scripts/e2e/pr-artifacts/visual-diff/compare.ts`（+ test） | 新規 | 画素の比較 |
| `scripts/e2e/pr-artifacts/visual-diff/classify.ts`（+ test） | 新規 | 両側の撮影結果から報告の項目への分類 |
| `scripts/e2e/pr-artifacts/visual-diff/report.ts`（+ test） | 新規 | HTML の組み立て |
| `scripts/e2e/pr-artifacts/visual-diff/capture.ts` | 新規 | Playwright での撮影 |
| `scripts/e2e/pr-artifacts/visual-diff/run.ts` | 新規 | 選択から HTML までの入口 |
| `scripts/e2e/pr-artifacts/visual-diff/incremental.ts`（+ test） | 新規 | 前回の状態の組み立てと、Story ごとの鍵 |
| `scripts/e2e/pr-artifacts/visual-diff/skipCheck.ts`（+ test） | 新規 | 段1の省く判定（依存なしで動く） |
| `scripts/e2e/pr-artifacts/visual-diff/shotStore.ts`（+ test） | 新規 | 撮影の鍵ごとの読み書き |
| `.github/workflows/pr-visual-diff.yml` | 新規 | 撮影と公開の2つのジョブ |
| `.github/workflows/issue-pipeline.yml` | 変更 | 構成図を書かせ、ステップで公開する |
| `.skillshare/skills/pr-artifact/SKILL.md` | 新規 | 構成図の作り方と公開 |
| `.claude/skills/pr-artifact/SKILL.md` | 新規（生成） | `pnpm skills:sync` の生成物 |
| `.skillshare/config.yaml` | 変更 | Codex に配らない |
| `CLAUDE.md` | 変更 | スキルの表に `/pr-artifact` |
| `.claude/rules/tdd-workflow.md` | 変更 | ⑥で構成図を付けるか判断する |
| `package.json` / `pnpm-lock.yaml` | 変更 | `pixelmatch`・`pngjs`、`pr-artifact:publish` |

## 検証方法

- 単体: 選択・大きさの解決・比較・HTML（エスケープとキーボード操作を含む）・公開の各テスト（`pnpm test:e2e-tools`。CI の Quality でも流れる）
- 安定性: 比較元どうしの比較で差が 0 になること
- 結合: 検証用の PR で `Visual Diff` が、この PR で `Architecture` が Artifacts タブに出ること（Feature preview を有効にして確認）
- 繰り返し: 2回目以降の push で、段1〜3がそれぞれ効くこと（Batch 5 の Review Checkpoint）
- 失敗時: 撮影のジョブが落ちても他の必須チェックに影響しないこと。head が進んだ後の古い実行が公開しないこと
