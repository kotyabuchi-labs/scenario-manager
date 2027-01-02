# Agent Strategy

## サブエージェントの活用

独立して並行に進められる作業、または多くのファイルを読んで結論だけが要る調査は、サブエージェントに任せる。数回の検索や読み取りで済むもの、前後の文脈が要るものは自分で行う。

| サブエージェント | 用途 | 使用タイミング |
|-----------------|------|---------------|
| `Explore` | コードベース探索・検索 | ファイル構造把握、実装箇所の特定 |
| `Plan` | 実装計画の設計 | **100行以上**または**3ファイル以上**の変更。詳細は`plan-mode.md` |
| `ui-expert` | UI の改善・実装 | 要件定義書の無い UI の分析・改善・実装（criteria から作る実装には使わない。`tdd-workflow.md`） |
| `playwright-test-fixer` | 機能テスト＆修正 | UIの動作確認と問題の自動修正 |

## Worktree運用（概要）

このプロジェクトでは `git worktree` + `/vibe` コマンドで複数のClaude Codeが並行作業可能。

**詳細は `/vibe` スキルを参照。**

主なコマンド:
- `/vibe start feature/xxx` - worktree作成
- `/vibe clean` - worktree削除
- `/vibe list` - worktree一覧

worktree の依存（`node_modules`）は `scripts/e2e/ensureDeps.mjs` が自動でそろえる（Claude Code のセッション開始時と、lefthook の `post-merge`・ブランチを切り替えた `post-checkout`）。その worktree で品質ゲートが動いている間は install せず警告だけ出すので、そのときや手で直すときは `pnpm install --frozen-lockfile` を流す。Claude Desktop ではフックの完了を待たずに会話が始まるため、新しいセッションの最初の1〜2分は install が裏で走っていることがある。

## タスク完了時のコミット（必須）

**タスクが完了したら、コミットの計画を示し、ユーザーの承認を得てからコミットすること。**

1. `pnpm check` でlint/format確認
2. `pnpm build` でビルド確認（必要に応じて）
3. `commit` スキルの手順で、メッセージ全文を含む計画を示し、承認を得てからコミット

## バックグラウンドプロセスの終了（必須）

**開発サーバーやその他のバックグラウンドプロセスは、使用後に必ず終了すること。**

```bash
# ポート使用状況の確認（Windows）
netstat -ano | findstr :3000

# プロセスの強制終了（Windows）
cmd //c "taskkill /PID <PID> /F"
```

## agent-browserの終了（必須）

**agent-browserを使用したら、作業完了後に必ず`agent-browser close`で終了すること。**

理由: ヘッドレスChromeを起動するため、閉じずに放置するとメモリを大量消費する。

## Claude Codeプロセスの定期チェック（必須）

サブエージェントのプロセスがセッション終了後も残り、メモリを大量消費する場合がある。

```bash
# プロセス数の確認
tasklist | findstr "claude" | find /c /v ""

# PID ごとに起動元を確かめる（いまのセッションと、ほかに動いているセッションを除く）
powershell.exe -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='claude.exe'\" | Select-Object ProcessId,ParentProcessId,CreationDate,CommandLine"
```

`taskkill /IM claude.exe` のような名前での一括停止は使わない（いまのセッションと、ほかに動いているセッションまで止まる）。残留と確かめた PID だけを `taskkill /PID <PID>` で止める。

**チェックタイミング**:
- サブエージェントを3回以上使った後
- メモリ使用量が高いと感じた時
- セッション終了前

## 開発サーバー起動時のポート管理（必須）

**`pnpm dev` は 3000 番（Next.js）と 3001 番（Vite）に固定で、どちらかが使用中なら起動せずに止まる（`scripts/check-port.mjs`）。画面は 3000 番で開く。止まったら:**

1. 既存のNext.jsサーバーがあれば再利用する
2. 再利用できなければ、3000 番の持ち主を確かめる。自分が起動したものなら止めて起動し直し、ほかのセッションやユーザーのものなら止めずにユーザーに伝える

```bash
# 3000番ポートの使用状況を確認
netstat -ano | findstr ":3000" | findstr "LISTENING"

# 該当プロセスを停止
cmd //c "taskkill /PID <PID> /F"

# サーバーを再起動
pnpm dev
```

**理由**: 複数の開発サーバーを起動するとSupabaseの接続プールを使い果たし、`MaxClientsInSessionMode`エラーが発生する。

## タスクの細分化

- 複雑なタスクは小さなサブタスクに分解する
- 各サブタスクに最適なサブエージェントを選定

## 継続的最適化

- 永続的・基盤的な指示を受けた場合、CLAUDE.mdに追記して知識を蓄積
- プロジェクト固有のパターンや方針を学習し、より効率的な開発を目指す
