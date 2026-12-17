# Codex ハーネス（Codex CLI 経由の実装フロー）

実装を **Codex CLI** に委ね、メインの Claude（Opus）を中心に **計画 → 指示 → 自動ゲート → レビュー → 差し戻し** を回すハーネス方式。異なるモデル（Codex 実装 / Claude レビュー）のクロスチェックで単一モデルの盲点を消す。

> このルールは **Claude 運用系**（Codex には無関係）。`AGENTS.md` の目次の対象からは除外する。

## 役割とモデル

モデルIDは **`.claude/harness/models.json` を単一ソース**とする（本文に直書きしない。世代交代時は json のみ更新）。

| 役割 | 誰 | models.json キー | 責務 |
|------|----|------------------|------|
| オーケストレータ | メイン Claude | `orchestrator`（opus） | 計画・プロンプト作成・最終判断・**コミット** |
| Codex ドライバー | Sonnet サブエージェント | `codexDriver`（sonnet） | Codex 起動・自動ゲート実行・レビュー起動・差し戻し・ループ運行 |
| レビュアー | `/review-diff` の並列エージェント | `reviewer`（sonnet） | 6観点レビュー（品質判定の目） |
| 実装 | Codex CLI | `implementer`（`default` / `light` / `maxCoding`） | コード実装 |

**ドライバーは「品質の判定者」ではなく「運行管理者」**。品質の目は決定論ツール（Biome/テスト）＋ `/review-diff` が担う。

### モデルの世代確認（ハーネス起動のたびに必須）

モデルは世代交代が速く、`models.json` が古いまま古い世代で実装を回しがちになる。**ハーネスを起動する前に毎回**、各 ID がその時点の最新世代かを確かめる。

1. **Claude 側**（`orchestrator` / `codexDriver` / `reviewer`）: セッションの環境情報に示される最新の Claude モデル ID（Opus / Sonnet の最新版）と比べる。
2. **Codex 側**（`implementer.*`）: Codex CLI が提供するモデルの一覧・リリース情報と比べ、同じ系列（`sol` / `terra` 等）の新しい版が出ていないか確かめる。
3. 新しい世代があれば、**起動前に `models.json` を更新**し（`_updated` も更新）、ユーザーにどの ID からどの ID へ変えたかを伝える。確認できなかった ID（最新か判断できないもの）は推測で書き換えず、その旨をユーザーに伝える。
4. サブエージェント（ドライバー）を `Agent` で起動するときの `model` は別名（`sonnet` / `opus`）しか指定できない。別名がその時点の最新版に解決されることを前提とし、`models.json` の ID は記録として揃えておく。
5. 実行中の Codex セッション（`codex exec resume`）は起動時のモデルのまま続く。世代を変えたら、差し戻しではなく新しいセッションで実装し直すかをオーケストレータが判断する。

## いつ使う / 使わない

| 使う | 使わない（Claude が直接実装） |
|------|------|
| 要件定義書の無い、まとまった実装（開発用スクリプト・ツール、機械的な移行・置き換え） | **要件定義書の criteria から作る実装**（`tdd-workflow.md` の流れで、Claude が受け入れテスト → 内側の TDD を回す） |
| 明確な受け入れ基準（テスト）が書ける | 1行修正・typo・軽微なスタイル調整、往復オーバーヘッドが利得を上回る些細な変更 |
| Batch に分割できる中〜大規模変更 | 対話的な調査・設計（`/serena` 等） |

criteria から作る実装を除外するのは、内側の TDD がテストを書きながら設計を学ぶループで、書き手を Codex に分けると成り立たないため（Codex はテストを流さない制約もある）。

### トリガー: 該当タスクは既定でハーネス（明示指示を待たない）

**「使う」基準に該当する実装タスクは、ユーザーの明示指示（`/codex-implement` 等）が無くても、オーケストレータが既定でハーネスを起動する**（2026-07-20 ユーザーの恒久承認。2026-12-12 に、要件定義書の criteria から作る実装を対象から外した）。

- これは「サブエージェントはユーザーが求めない限り起動しない」という標準ガイダンスに対する、本ハーネスに限った**恒久的な起動承認**。該当タスクごとに「ハーネスで回すか」を確認する必要はない。
- 「使わない」側（軽微・調査・設計）は従来どおり Claude が直接。判断に迷う境界例のみ確認する。
- ハーネスを回さず直接実装する場合は、その理由を一言添える（例: ハーネス不調・外部依存でCodex不可）。

## 全体フロー

```
[Opus] タスク受領
  → (3ファイル/100行超なら Plan で計画・Batch 分割: plan-mode.md)
  → コーディングプロンプト作成（受け入れ基準=テストを明記）
  ↓ Agent(subagent_type=codexドライバー, model=sonnet)
[Sonnet ドライバー]
  → codex exec で実装指示（Codex は AGENTS.md で規約を参照）
  ↓
[Codex] 実装（in-place。コミットはしない）
  ↓
[自動ゲート] pnpm quality:changed --base <開始時に固定した比較元>
  │  ├─ NG → 失敗内容を Codex に差し戻し（同一セッション継続）※LLMレビューは回さない
  │  └─ OK ↓
[レビュー] /review-diff（未コミット差分を6観点。small=シリアル/large=並列を自動判定）
  │  ├─ blocking(必須) あり → 指摘を Codex に差し戻し（同一セッション）
  │  └─ blocking なし ↓
[Sonnet ドライバー] → [Opus] へ構造化レポート（変更点/テスト結果/レビュー結果/残 non-blocking）
  ↓
[Opus] 最終判断 → コミット（レビュー通過後にコミットする既存規約と一致）
```

## 各ステップ詳細

### Step 1. 計画（Opus）
- 3ファイル or 100行を超える見込みなら `Plan`（`plan-mode.md`）。Batch 単位に分割し、**Batch ごとに 実装→ゲート→レビュー→コミット**（`plan-mode.md` の Batch チェックポイント）。

### Step 2. コーディングプロンプト作成（Opus）
Codex に渡すプロンプトのテンプレート（Codex は `AGENTS.md` を自動参照するので規約は全文再掲しない。**タスク固有の要点のみ**）:

```
## タスク
<何を実装するか。1機能=1タスク>

## 対象ファイル / 配置
<新規・変更するファイルパスと責務。既存パターン（page.tsx/adapter.ts/interface.ts/styles.ts）に従う>
<テストの配置を明示する（既存の配置規約に従わせ、vitest.config を勝手に編集させない）>

## 受け入れ基準（必須）
- <通すべきテスト。既にあるなら パス、無ければ TDD で先に書く>
- pnpm quality:changed --base <固定比較元> が通ること（ゲートはドライバーが実行し、unique receiptを確認）

## 特に注意する規約（AGENTS.md 参照。該当分を強調）
- <例: Result型・isNil / 楽観的更新 / styles.ts分離 / @phosphor-icons/react/ssr / LogTape / トークンは semantic 参照>

## 制約
- テスト・型チェック・biome・vitest を自分で実行しない（ゲートはドライバーが実行する）
- 反例（拒否する・未解決のままにする）のテストは、1つの条件だけに当たる形で書く（Codex は Red を見ないので、ほかの条件でも落ちる反例はどの規則も確かめない。確かめるのはレビュー）
- コミットはしない（差分は未コミットのまま残す）
- 生成物（styled-system 等）は編集しない。トークン変更時は pnpm prepare
- `.env*` を読まない。DB（psql・Supabase CLI・REST）や外部のサービスに接続しない。DB の確認が必要なら作業を止めて報告する
```

> **秘密情報と外部接続（必須）**: Codex のサンドボックス（`workspace-write`）は書き込みを作業フォルダーに限るだけで、**読み取りは制限しない**。2026-11 に Codex が `.env` の DB 接続情報を読み、psql で共有 DB に直接接続した（読んだ内容はモデルの提供元へ送られうる）。プロンプトの「制約」に上の1行を必ず入れ、起動時は外部接続も止める（Step 3 のコマンド）。DB のマイグレーション作成・適用・確認はオーケストレータが行う。

### Step 3. ドライバー起動（Opus → Sonnet subagent）
- `Agent` で Codex ドライバーを起動（model は `models.json` の `codexDriver`）。
- 初回実装: `codex exec -s workspace-write -c approval_policy="never" -c sandbox_workspace_write.network_access=false -m <models.json.implementer.default> -c model_reasoning_effort="<models.json.implementer.reasoningEffort>" <prompt>`（`-s workspace-write` でワークスペース書込を許可、`network_access=false` で外部接続を止める、`approval_policy="never"` でサンドボックス外での実行の申請自体をさせない。プロンプトは引数 or stdin）。
  - `approval_policy="never"` は必須。利用者の `~/.codex/config.toml` は `approval_policy = "on-request"` と `approvals_reviewer = "guardian_subagent"` で、Codex の「サンドボックス外で実行したい」申請を Codex 側の審査役が自動で承認しうる（2026-11 の psql 直接接続はこの経路と考えられる）。
  - 起動時に「Loaded only N of M bytes from ... AGENTS.md」の警告が出ていないことを確かめる。出ていたら AGENTS.md が Codex の読み込み上限（`project_doc_max_bytes`、既定 32KB）を超えて切り捨てられている。上限を引き上げてしのがず、AGENTS.md（目次）を小さくする。
- **差し戻し（同一セッション継続）**: `codex exec resume <SESSION_ID> -m <models.json.implementer.default> -c model_reasoning_effort="<models.json.implementer.reasoningEffort>" -c sandbox_mode="workspace-write" -c approval_policy="never" -c sandbox_workspace_write.network_access=false <prompt>` を使う。
  - **`-m` は必須**。resume はセッションの文脈を引き継ぐが、モデルは引き継がず `~/.codex/config.toml` の既定に戻る（2026-11 に、初回は `models.json` のモデルで、差し戻しだけ config の既定の別モデルで動いていた）。
  - セッションは `--last` ではなく、初回の起動ログに出る SESSION_ID で指定する（並行して別の Codex が動いていると、`--last` は別のセッションを拾う）。
- ドライバーは Codex の出力に `.env` の読み取りや DB・外部への接続が見えたら、その場で Codex を止めてエスカレーションする。
  - 注意: `resume` サブコマンドは `-s` を受け付けない。sandbox は **`-c sandbox_mode="..."`** で指定する（`--last` は直近セッション、`SESSION_ID` 指定も可）。
  - resume はセッションの文脈（前回何を実装したか）を保持するため、レビュー/ゲートの指摘だけを渡せば足りる。

### Step 4. Codex 実装
- リポジトリの作業ツリー上で **in-place** に実装（既定。worktree は使わない）。
- **Codex はコミットしない**。差分は未コミットで残す（後段の `/review-diff` が HEAD からの未コミット差分を見るため）。

### Step 5. 自動ゲート（ドライバー、決定論）
- `pnpm quality:changed --base <開始時に固定した比較元>` を実行する。readonly lint → 型 → pure/unit/tools → 全体台帳 → 関連runner → unique receipt照合を共通コマンドに任せ、ハーネス独自の合否を追加しない。
- **ゲートはドライバーが実行する**。整形は検査前に `pnpm check` で行い、検査中は入力を書き換えない。品質範囲・required/例外・assertionレビューの正本は `testing-patterns.md`。サンドボックスによる実行失敗は実装不具合と区別して扱う。
- **1つでも失敗 → LLM レビューを回さず、失敗ログを Codex に差し戻す**（lint/型/テストが拾う問題に高価なレビュー往復を使わない）。
- 全通過 → Step 6。

### Step 6. レビュー（ドライバー → `/review-diff`）
- 未コミット差分を `/review-diff` でレビュー（`code-reviewer` は非推奨・使わない）。
- 判定は `/review-diff` が最終行に出力する **`REVIEW_RESULT ... blocking=<N>`** をパースする。`blocking>0` → 必須指摘をCodexに差し戻し、`blocking=0` → 通過。**推奨/検討(non-blocking)** ではループしない。

### Step 7. ループ制御
- **1ラウンド = ゲート＋レビュー**。差し戻しは同一 Codex セッションへ、指摘（ゲート失敗ログ or 必須findings）を具体的に渡す。
- **最大3ラウンド**。3ラウンドで blocking が収束しない、または指摘が振動（A直すとB壊れる）する場合は **Opus へエスカレーション**（残 findings と経緯を添えて）。Opus が「自分で直す / 再スコープ / non-blocking として受容」を判断。
- 各ラウンドの diff とレビュー verdict を記録し、Opus の最終判断材料にする。

### Step 8. 完了報告とコミット
- ドライバーは Opus へ**構造化レポート**（変更ファイル / テスト結果 / レビュー結果 / 残 non-blocking / ラウンド数）を返す。
- **コミットは Opus が行う**（レビュー通過後にコミットする既存規約 `plan-mode.md` と一致）。Conventional Commits。

## Codex への規約供給
- Codex はリポジトリルートの **`AGENTS.md`** を自動参照する。これは `.claude/rules/` の**目次**（各ルールの読むとき・ファイルの場所・節の見出し）を載せた生成物（`scripts/gen-agents-md.mjs`、lefthook で自動同期）。本文は載せず、Codex に該当ファイルを読ませる（全文を埋め込むと読み込み上限を超えて切り捨てられるため）。
- コーディングプロンプトの「特に注意する規約」では、該当するルールファイルを名指しして読ませる。
- 規約を変えるときは `.claude/rules/*.md` を編集 → `AGENTS.md` は自動再生成される。**Codex 用に別途規約を書かない**（単一ソース）。

## 実行環境
- **既定は in-place**（現ブランチの作業ツリーで直接実行）。本ハーネスは順次実行（Opus が待つ）で並行編集の衝突が起きないため、worktree の隔離は不要。
- **worktree はオプトイン**（本当に Codex を並列で複数走らせる時のみ）。その場合は `.env*` 等の非追跡ファイルをコピーする setup を明示的に行う。

## プロセス後始末（`agent-strategy.md` 準拠）
- Codex CLI / dev server 等のバックグラウンドプロセスを使用後に終了する。
- ドライバー（サブエージェント）多用後は Claude/Codex の残留プロセスを確認・終了。

## 参照
- モデルID: `.claude/harness/models.json`
- Codex 規約の目次: `AGENTS.md`（生成器 `scripts/gen-agents-md.mjs` / `pnpm gen:agents`）
- レビュー: `/review-diff`（正本は `.skillshare/skills/review-diff/`）
- 計画・Batch: `plan-mode.md` / プロセス管理: `agent-strategy.md`
