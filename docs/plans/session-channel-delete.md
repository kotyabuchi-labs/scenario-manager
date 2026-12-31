# セッションのチャンネルの削除と作り直し 実装計画

## Context

いまは、`/channels` で作ったチャンネルを主催者が消す手段が無い（終了・中止の7日後に Bot が消すだけ）。Discord で手で消すと作成の記録が残り、`/channels` が「作成済みです」と断るので作り直せない。セッション詳細から消せるようにし、手で消したあとも作り直せるようにする。

- 要件: [requirements-sessions-channel-delete.md](../../.claude/requirements/requirements-sessions-channel-delete.md)
- 画面モック（2026-12-31 に承認）: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 の SessionChannelDelete。Discord のコマンドは SessionChannelDeleteCommand（2026-12-31 の要望で追加）

チャンネルテンプレートの紐付け（計画 session-channel-template の1本目の PR）が develop に入ってから、最新の develop で始める。PR は1本。

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| 削除の頼み方 | アプリは記録に依頼の時刻を書き、続けて Service Binding（`DISCORD_BOT`）で Bot の `SessionChannelsService.startRequestedDeletion(sessionId)` を呼ぶ | 押した瞬間に消え始める（2026-12-31 のユーザーの判断）。記録があるので、途中で止まっても続きから消せる |
| Bot の受け方 | 依頼の記録があるセッションだけを対象にし、`ctx.waitUntil` に渡してすぐ返す。権限の確認は依頼を書く RPC が済ませている | 画面を待たせない。`waitUntil` は応答のあと30秒までなので、残りは下の1分ごとの処理が拾う |
| Discord のコマンド | `/channels-delete`（`session` は必須、候補から選ぶ）。`default_member_permissions` は付けず、主催者かを実行時と「削除する」を押したときの両方で確かめる | 確認を出してから押すまでに、主催者でなくなることがある |
| コマンドの確認 | 遅延応答のあと、本人にだけ見える返信に、説明と「キャンセル」（Secondary）・「削除する」（Danger）のボタンを出す。`custom_id` にセッションの ID とカテゴリの ID を入れ、今の記録のカテゴリと違えば消さない | ボタンで承認して初めて消す（2026-12-31 のユーザーの判断）。返信は残り続けるので、作り直したあとに古い確認を押しても新しいチャンネルを消さない |
| コマンドからの消し方 | 「削除する」を受けたら、返信を「削除しています」に書き換えてボタンを消し、`waitUntil` の中で権限と記録を確かめ、依頼を記録してすぐ消し始める。その回で終わるか権限不足で止まったら、返信を書き換える。残ったら書き換えず、1分ごとの処理が続ける | アプリからの削除と同じ依頼と処理を使う。返信を書き換えられるのは15分までなので、あとの処理からは触らない。実行したチャンネルごと消えると返信も消えるが、消えたことで分かる |
| Bot からの依頼 | RPC `request_session_channel_deletion` はログイン中の利用者用なので、Bot は利用者の ID を渡す内部用の関数（service_role だけに許す）を呼ぶ。RPC も中でこの関数を使う | 主催者の判定と、記録なし・作成中・依頼済みの扱いを1か所にする |
| 呼び出しの失敗 | 結び付けが無い（開発・E2E の Next だけの環境）、`getCloudflareContext` が使えない、呼び出しが失敗した、のどれでも警告を記録して成功を返し、画面は「削除中」のままにする | 依頼は残っていて、1分ごとの処理が消す。利用者がすることは無い |
| 残りを拾う処理 | 1分ごとの Cron を1本足し（合計3本。無料プランの上限はアカウントで5本）、依頼から1分たっても残っている記録だけを消す | 1分あければ、すぐに始めた処理（最長30秒）と同時に動かない。別の実行にすると、呼び出しの上限（50回）を丸ごと使える。依頼が無い回は DB を1回読むだけ |
| 依頼の置き場 | `session_discord_channels` に `deletion_requested_at`（NULL 可）と `deletion_failed_at`（NULL 可）を足す | 記録と同じ行なら、消し終えて行を消すと状態も一緒に無くなる。今の本番のコードは適用後もそのまま動く |
| 依頼の書き方 | 主催者かを確かめる `SECURITY DEFINER` の RPC `request_session_channel_deletion`。記録が無いか作成中なら PT404。依頼済みなら何もせず成功 | 表は一般のロールに権限を付けていない |
| 状態の読み方 | `get_session_channel_template` に、削除中か・失敗したか・チャンネルの数を足す。戻り値が変わるので DROP して作り直す | 節の表示を1回で読める。列を足すだけなので、今の本番のコードは動く |
| 消す処理 | `deletion.ts` の「子チャンネル → カテゴリ → 記録」を取り出し、自動の削除と共用する。時間帯と使用中の確認は自動の側にだけ残す | 重複を作らない |
| 失敗の扱い | 権限不足（403）は、その回で依頼を取り下げて `deletion_failed_at` を書く。ほかの失敗は次の回に続け、依頼から10分で取り下げる。消えた分は記録から外す | 直しようのない失敗をいつまでも「削除中」にしない |
| 削除中の同期 | `fetchReadyRecords` から依頼済みの記録を除く | 消している最中に権限を付け替えない |
| 手で消したかの確認 | `/channels` が作成済みに当たったとき、記録のサーバーのチャンネル一覧を1回読む。記録のカテゴリもチャンネルも1つも無ければ、記録を作成中に取り直して作る。サーバーごと無い（404）なら何も残っていない扱い、ほかの理由で読めなければ、作らずに「時間をおいて」と返す | 残っているのに作ると二重になる |
| 取り直しの競合 | `is_ready`・`category_id`・依頼なしの条件を付けた UPDATE で取り直し、`delete_after`・`deletion_failed_at`・同期の記録も空に戻す | 同時に実行された別の `/channels` や削除と取り合わない |
| 手で消したあとの終了・中止 | お知らせの投稿が 404 なら一覧を読み、1つも残っていなければ記録を消す。残っていれば、無いチャンネルを記録から外し、次の回に残りのテキストチャンネルへ投稿する | 今は投稿に失敗し続けて記録が残る |
| 呼び出しの上限 | `MAX_MEMBER_CHECKS` を9から8に下げる。いまの25チャンネルの試験は、ふつうの作成が47回、記録を取り直して最後の記録に失敗した場合が50回で、一覧の1回を足す余地が無い | 上限を超えると、作成の途中で止まる |
| 終わったことの知り方 | 「削除中」のあいだだけ、状態を返す Server Action を5秒ごとに呼ぶ。画面が隠れているあいだは止め、12分で打ち切る。変わったら `router.refresh()` | ふつうは数秒で終わる。詳細ページ全体を取り直し続けると重い。12分は、失敗にする10分より長くするため |
| 削除したことの表示 | 終わりに気づいた画面だけが持つ状態にする。再読み込みで消える | 保存してまで見せ続けるものではない |
| 確認のダイアログ | 既存の `ConfirmDialog` の `tone: 'critical'` を使う | 入力・警告・失敗の表示がすでにある |

## 前提条件

- 要件定義書: 上の1本（新形式、確定）。`discord.channels.delete.notice-channel` は、対象を「残っているチャンネルの中で」に直す（Batch 2）
- 事前実装: 紐付けの PR が develop に入っていること。`ChannelTemplateSection`・`session_channel_templates`・`template_name` を使う
- 台帳: 足す入口は、Action `requestChannelDeletionAction` と `getChannelDeletionStatusAction`、RPC `request_session_channel_deletion`、Bot 用の内部の関数、Bot の `SessionChannelsService/startRequestedDeletion`、「チャンネルを削除」とダイアログの操作。契約はそれぞれを足す Step で書く
- fixture と actor: 紐付けの統合テストと同じ（`withScenarioSearchIntegrationFixture` と `scenarioSearchIntegrationPolicy.ts` への登録）。Bot は `maintenance.test.ts` と `channelsCreate.test.ts` の土台を使う
- リモートの DB への適用: この計画では適用せず、リリースのとき（`/release`）に適用する。列の追加と、戻り値の列が増える RPC の作り直しだけなので、今の本番のコードは適用後も動く
- 台帳の抽出: Service Binding のメソッドの呼び出しは、抽出器が行き先を決められず保留になるおそれがある。Step 3-1 の最初に呼び出しだけを書いて `pnpm e2e:ledger:update` を流し、保留が増えるなら `R2Bucket` と同じ形で `scripts/e2e/extractors/trustedCalls.ts` に足す
- 本番に出す順: DB → アプリ → Bot（アプリと Bot は `deploy-cloudflare.yml` がこの順に出す）。Bot が出るまでの数分に頼まれた削除は、呼び出しに失敗して依頼が残り、新しい Bot の1分ごとの処理が消す。Bot のデプロイが失敗すると「削除中」のまま進まないので、リリース Issue に書く
- ゲート: `pnpm quality:changed` は手元で流さず、PR の CI に任せる（2026-12-31 のユーザーの判断。`plan-mode.md` の「品質ゲートは区切りでまとめる」より優先する）。落ちたら直して push し直す
- 手元で流すもの: `pnpm check`・`pnpm typecheck`・変えたところのテスト・`pnpm e2e:ledger:update` と `e2e:ledger:check`（push の前のフックも流す）。DB を変える Batch 1 では、catalog の期待値を作る `pnpm e2e:environment:check` と、足した統合テストを確かめる `pnpm test:integration:local`（1ファイルだけを選べない）を流す
- PR の CI が流さないもの: 共有 seed E2E（develop に入ったあとの6時間ごとの全件だけ）。セッション詳細を開く `e2e/auth/session-flow.spec.ts` と `session-subpages.spec.ts` だけを、PR の前に手元で1回流す

---

## Batch 1: 依頼の DB

### Step 1-1. マイグレーションと型

- [ ] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `supabase/migrations/<番号>_request_session_channel_deletion.sql`、`src/db/types.ts`、`scripts/e2e/environmentCatalogExpected.ts`
- 変更内容: 列2つ、RPC の追加と作り直し。`search_path = ''` とスキーマ修飾で書き、`PUBLIC`・`anon` から EXECUTE を外す

### Step 1-2. 権限の統合テスト

- [ ] 完了

- 満たす criteria: `sessions.channel-delete.access.manager-only`
- 対象ファイル: `src/app/(main)/sessions/[id]/__tests__/sessionChannelDeletion.integration.test.ts`、`scripts/e2e/db-test-files.json`、`scripts/e2e/scenarioSearchIntegrationPolicy.ts`、台帳
- 変更内容: 作成者・GM は通り、参加者・部外者・未ログインは拒否されること。記録なし・作成中・依頼済みの扱い

### Review Checkpoint: Batch 1

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] 前提条件の「手元で流すもの」が通過
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 2: Discord Bot

### Step 2-1. 頼まれた削除を行う

- [ ] 完了

- 満たす criteria: `sessions.channel-delete.rule.removes-created`、`sessions.channel-delete.rule.keeps-added`、`sessions.channel-delete.rule.converges`、`sessions.channel-delete.rule.starts-without-call`、`sessions.channel-delete.rule.no-sync`、`sessions.channel-delete.limit.requests`（削除の分）
- 対象ファイル: `src/workers/discord-bot/{wrangler.jsonc,schedules.ts,index.ts}`、`channels/{deletion,requestedDeletion,maintenanceRepository,budget}.ts`、`channels/__tests__/requestedDeletion.test.ts`
- 変更内容: 1つのセッションを消す関数を、`startRequestedDeletion`（すぐに始める）と1分ごとの Cron（依頼から1分たった記録を、古い順に予算の続く限り）の両方から使う。`startRequestedDeletion` は、依頼の無いセッションでは何も消さないことも確かめる。取り下げる条件（403・10分）は `requestedDeletion.test.ts` で確かめ、画面の表示（`error.stopped`）は Batch 3 で結ぶ

### Step 2-2. 手で消したあとの作り直し

- [ ] 完了

- 満たす criteria: `sessions.channel-delete.recreate.after-manual`、`sessions.channel-delete.recreate.remaining`、`sessions.channel-delete.recreate.deleting`、`sessions.channel-delete.limit.requests`（作り直しの分）
- 対象ファイル: `channels/{repository,service,types,guildAccess}.ts`、`commands/__tests__/channelsCreate.test.ts`
- 変更内容: `acquireCreationLock` に「削除中」を足し、作成済みのときは残りを確かめて取り直す。リンクは `APP_BASE_URL` から作る

### Step 2-3. 手で消したあとの終了・中止

- [ ] 完了

- 満たす criteria: `sessions.channel-delete.rule.closed-after-manual`
- 対象ファイル: `channels/deletion.ts`、`channels/__tests__/maintenance.test.ts`、`.claude/requirements/requirements-discord-channels.md`

### Step 2-4. `/channels-delete`

- [ ] 完了

- 満たす criteria: `sessions.channel-delete.access.command`、`sessions.channel-delete.access.command-submit`、`sessions.channel-delete.command.choices`、`sessions.channel-delete.command.confirm`、`sessions.channel-delete.command.cancel`、`sessions.channel-delete.command.stale`、`sessions.channel-delete.command.result`、`sessions.channel-delete.error.command-none`、`sessions.channel-delete.limit.requests`（コマンドの分）
- 対象ファイル: `interactions.ts`（ボタンの振り分け）、`discordApi.ts`（返信にボタンを付ける）、`commands/{definitions,channelsDelete,channelsRepository}.ts`、`commands/__tests__/channelsDelete.test.ts`、`commands/__tests__/registration.test.ts`
- 変更内容: `commands/channels.ts` の実行者の ID・候補・未連携の案内は、両方のコマンドで使う分だけ取り出す。返信の文言はモックに合わせる。コマンドは Bot を出したあとの定期処理が登録する

### Review Checkpoint: Batch 2

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] 前提条件の「手元で流すもの」が通過
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 3: セッション詳細と PR

### Step 3-1. 確認と削除中の表示

- [ ] 完了

- 満たす criteria: `sessions.channel-delete.request.confirm`、`sessions.channel-delete.request.shown-at-once`、`sessions.channel-delete.request.persists`、`sessions.channel-delete.error.request-failed`、`sessions.channel-delete.error.already-gone`、`sessions.channel-delete.a11y.dialog`
- 対象ファイル: `wrangler.jsonc`（`services` に `DISCORD_BOT`）、`src/lib/discordBot.ts`（呼び出し）とテスト、`src/app/(main)/sessions/[id]/{actions,channelTemplateAdapter,messages}.ts`、`__mocks__/actions.ts`、`_components/ChannelTemplateSection/`（`DeleteChannelsDialog.tsx`・Story・テスト）、台帳
- 変更内容: Action は依頼を書いたあとに Bot を呼ぶ。依頼に失敗したら Bot を呼ばないことと、呼び出しに失敗しても成功を返すことを、結び付けの代わりを渡して確かめる。画面は、実行すると `useOptimistic` で「削除中」にし、失敗したら戻して確認の中にエラーを出す。`persists` は isolated で確かめる

### Step 3-2. 終わりと失敗の表示

- [ ] 完了

- 満たす criteria: `sessions.channel-delete.done.reselect`、`sessions.channel-delete.done.closed`、`sessions.channel-delete.error.stopped`
- 対象ファイル: 上と同じ、`_components/ChannelTemplateSection/useChannelDeletion.ts` とテスト
- 変更内容: 状態の確かめ直し。終了・中止したセッションでは節ごと消えないように、消したことの表示を残す。カテゴリだけが残ったときは、数の代わりに「カテゴリを削除できませんでした」と出す

### Step 3-3. モックと文書をそろえ、PR を出す

- [ ] 完了

- 満たす criteria: なし
- 対象ファイル: `docs/designs/mocks/frost/parts/SessionChannelDelete.part.html`、`SessionChannelTemplate.part.html`（作成後のカードに「チャンネルを削除」を足す）、`requirements-sessions-channel-template.md` からのリンク
- 変更内容: ファイルどうしの重複を見る。移行の記録をまとめ、この計画書を消して PR を作る。データの流れが変わるので `/pr-artifact` で構成図を付ける

### Review Checkpoint: Batch 3

- [ ] active な criteria すべてに受け入れテストがある
- [ ] `pnpm check` 通過
- [ ] 前提条件の「手元で流すもの」と、共有 seed E2E の2本が通過
- [ ] `/review-diff` 実行（必須）
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

---

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---------|------|
| `supabase/migrations/<番号>_request_session_channel_deletion.sql` | 依頼の列と RPC |
| `src/workers/discord-bot/channels/requestedDeletion.ts` | 頼まれた削除の処理 |
| `src/workers/discord-bot/commands/channelsDelete.ts` | `/channels-delete` |
| `src/lib/discordBot.ts` | アプリから Bot を呼ぶ |
| `_components/ChannelTemplateSection/DeleteChannelsDialog.tsx`・`useChannelDeletion.ts` | 確認と、終わりの確かめ直し |
| 上の Story とテスト、統合テスト1本 | 受け入れテスト |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `src/workers/discord-bot/` | すぐに始める口、Cron、作り直し、終了後の片付け |
| `wrangler.jsonc` | Bot との結び付け |
| `src/app/(main)/sessions/[id]/` | Action と節の表示 |
| `src/db/types.ts`・`environmentCatalogExpected.ts`・`e2e/ledger/` | DB と台帳の追随 |
| `.claude/requirements/` | お知らせの約束の書き直しとリンク |

## 検証方法

### 自動テスト

```bash
pnpm e2e:ledger:check --base $(git merge-base origin/develop HEAD)
pnpm test:e2e:shared-seed:local --project chromium-auth --spec e2e/auth/session-flow.spec.ts
pnpm test:e2e:shared-seed:local --project chromium-auth --spec e2e/auth/session-subpages.spec.ts
```

関連するテスト全体は PR の CI、全件は develop の6時間ごとの全件で確かめる。

### 手動テスト

- [ ] Storybook の PC とスマホの幅で、モックと見比べる
- [ ] リリース後に、実際の Discord で「削除 → 作り直し」と「手で消す → `/channels`」、`/channels-delete` での削除を試す（本番の Bot が要るため、ユーザーに頼む）
