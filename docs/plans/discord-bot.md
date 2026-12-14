# Discord Bot（シナプレ管理くん）

## Context

シナプレ管理くん（Next.js 16 + OpenNext on Cloudflare Workers / Supabase）に Discord Bot を追加する。
ログインは Supabase の Discord OAuth で、`users.discord_account_id` に Discord のユーザーIDが既に紐づいている。

要件（2026-12-09 ユーザー回答）:

- 新着シナリオの通知
- セッションが迫っていることの通知
- 日程確定・スケジュール提出のリマインド
- **アプリでセッションを作成したとき、テンプレートに沿ったチャンネル（カテゴリ＋テキスト/ボイス）を Discord サーバーに自動作成する**（Discord からのセッション作成コマンドより優先）
- 自分のサーバー以外にも導入してもらう（マルチサーバー前提）
- 予算は可能な限り無料。Bot トークンは取得済み

チャンネルテンプレートの実例（ユーザー提供のスクリーンショットより）:

```
[12/19,20]シナリオ名（GM名など）   ← カテゴリ。先頭に開催日
├ # 一般
├ # 共通情報
├ # hoナイフ-／-美しきルルル      ← HO（ハンドアウト）ごとの個別チャンネル
├ # hoフォーク／-勤勉のルパ
├ # 観戦
├ # 解説
├ (VC) 全体会議
└ (VC) 密談場所1

[12/19,28]別シナリオ
├ # 一般 / # 共通情報 / # 日程調整
├ # pc1 〜 # pc4                    ← PC番号ごとの個別チャンネル
└ (VC) 全体会議
```

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| Bot の受信方式 | **HTTP Interactions（Webhook）**。Gateway（常駐 WebSocket）は使わない | 要件はすべて「スラッシュコマンド/ボタンを HTTP で受ける」か「Bot から REST で送る」で実現できる。常駐サーバー不要で Workers の無料枠に収まる |
| デプロイ先 | **Cloudflare Workers に Bot 専用 Worker を新設**（`src/workers/discord-bot/`）。既存の Next.js Worker とは分ける | OpenNext が生成する Worker に `scheduled` ハンドラや Interactions の受け口を混ぜるとビルド/デプロイが複雑になる。Bot トークンも Bot Worker だけに閉じ込められる |
| 定期実行 | Bot Worker の **Cron Triggers**（1本、例: 10分ごと）で全通知をまとめて判定 | 無料プランの Cron Triggers は**アカウントあたり5本**。1本に集約して枠を残す |
| アプリ → Bot の呼び出し | **Service Binding の RPC**（Next.js Worker の `env.DISCORD_BOT` から名前付きエントリポイント `SessionChannelsService` のメソッドを呼ぶ） | 公開 URL を経由せず、Bot トークンを Next.js 側に置かずに済む |
| 署名検証 | Workers の Web Crypto（`Ed25519`）で Discord の署名を検証。外部ライブラリは使わない | Workers が Ed25519 の verify をサポート済み |
| DB アクセス | Bot Worker は Supabase に **service role キー**で接続（Workers secret） | Cron には利用者のセッションがないため RLS を通せない。代わりに Bot 側のクエリを最小権限の RPC に限定する |
| マルチサーバー | `discord_guilds`（導入サーバーと通知先チャンネル）、`session_discord_channels`（作成したチャンネルの記録）を新設 | サーバーごとに通知先とテンプレートが違うため |
| 作成先サーバーの選択 | セッション作成画面で「Bot 導入済み かつ 作成者がそのサーバーで『チャンネルの管理』権限を持つ」サーバーだけを候補に出す。判定は Bot が `GET /guilds/{id}/members/{user}` で行う | 追加の OAuth スコープ（`guilds`）なしで判定できる。権限のない人が他人のサーバーにチャンネルを作れないようにする |
| 個別チャンネル（HO/PC）の権限 | 作成時は GM のみ閲覧可。参加者が **CONFIRMED になった時点**で該当チャンネルに閲覧権限を付与 | 募集中は参加者が確定していないため |
| カテゴリ名の日付 | 作成時は日付なし（または「[日程調整中]」）。**日程確定時にリネーム**して `[12/19,20]` 形式にする | 作成時点では開催日が決まっていない |
| 個人宛て通知 | Discord DM。DM できないユーザー（Bot と共通サーバーなし・DM 拒否）は送信失敗として記録し再送しない。アプリ内通知へのフォールバックは後回し | Bot からの DM は共通サーバーがないと失敗することが多い（要実地確認）。Discord も一斉 DM は非推奨としている |
| 失敗時の扱い | チャンネル作成に失敗してもセッション作成自体は成功させ、画面に「チャンネル作成を再試行」を出す | Discord 側の障害や権限不足でセッション作成をブロックしない |

### 無料枠の見積もり（Workers Free）

| 制限 | 値 | 本計画での使用量 |
|------|----|----------------|
| リクエスト | 100,000/日 | コマンド・Cron・Service Binding 合計で数百〜数千/日の想定 |
| CPU 時間 | 10ms/呼び出し（Cron も同じ） | 署名検証と JSON 組み立てのみ。DB・Discord の待ち時間は CPU に含まれない |
| サブリクエスト | 50/呼び出し | チャンネル作成は 1 セッションあたり約10〜15回で収まる。**Cron の通知は1回あたり最大40件程度に制限**し、残りは次回に回す |
| Cron Triggers | 5/アカウント | 1本使用 |

> 導入サーバー数や通知件数が増えて 50 サブリクエスト/回 を常時超えるようになったら、Cloudflare Queues への分割を検討する（Batch 3 の外）。

## 前提条件

- 環境: Discord Developer Portal のアプリ（Bot トークン、Public Key、Application ID）。テスト用 Discord サーバー
- 環境: Cloudflare アカウント（既存の Next.js と同じアカウント）
- 事前実装: なし

---

## Batch 1: Bot の土台

Bot Worker を立て、Discord からの受け口・コマンド登録・サーバー初期設定を作る。

### Step 1-1. Bot Worker の雛形

- 対象ファイル: `src/workers/discord-bot/wrangler.jsonc`, `src/workers/discord-bot/index.ts`
- `fetch`（Interactions / Service Binding）と `scheduled`（Cron）の2ハンドラを持つ
- secrets: `DISCORD_BOT_TOKEN`, `DISCORD_PUBLIC_KEY`, `DISCORD_APPLICATION_ID`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
- `package.json` に `bot:dev` / `bot:deploy` スクリプトを追加（ルートの依存を共有し、ワークスペース化はしない）

### Step 1-2. 署名検証と Interactions ルーター

- 対象ファイル: `src/workers/discord-bot/verify.ts`, `src/workers/discord-bot/interactions.ts`
- `X-Signature-Ed25519` / `X-Signature-Timestamp` を検証、PING に PONG
- 3秒以内に返せない処理は deferred 応答（type 5）＋ `ctx.waitUntil` でフォローアップ

### Step 1-3. コマンド登録スクリプト

- 対象ファイル: `src/workers/discord-bot/scripts/registerCommands.ts`
- グローバルコマンドを `PUT /applications/{id}/commands` で一括登録

### Step 1-4. DB マイグレーション

- `discord_guilds`（guild_id, 新着通知チャンネル, リマインド有効/無効, 導入者の user_id）
- 型再生成（`/supabase-migrate`）

### Step 1-5. `/setup` コマンド

- 「サーバーの管理」権限を持つ人だけが実行可（`default_member_permissions`）
- 新着通知の投稿先チャンネル、リマインドの有効/無効を設定（リマインドフラグは Batch 3 のセッション用チャンネルへの投稿で使う。Batch 2 のリマインドは個人 DM のため対象外）

### Review Checkpoint: Batch 1

- [ ] `pnpm check` 通過
- [ ] `pnpm vitest` 関連テスト通過（署名検証・ルーターのユニットテスト）
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 2: 通知（Cron）

### Step 2-1. Cron ハンドラと送信済み管理

- `discord_notification_log`（notification_key, is_delivered, created_at）で二重送信を防ぐ。送信に失敗した通知も記録し、再送しない（DM 拒否で毎回失敗し続けるのを防ぐ）
- 1回の Cron で Discord API は最大34回（DM は2回、チャンネル投稿は1回と数える）。残りは次回へ
- 送信済みキーを取得できないときは何も送らない（二重送信防止）。参加者・提出状況を取得できないときは個人宛てを送らない
- 429・5xx・通信エラーは記録せず次回に再送する（429 を受けたらその回の送信を打ち切る）。403 などの恒久的な失敗は記録して再送しない
- 送る順番は「まもなく」→ リマインド → 「前日」→ 新着シナリオ（時間に敏感な個人宛てを優先）
- 今後の課題: `discord_notification_log` の古い行の削除（保持期間の決定と定期削除）

### Step 2-2. 新着シナリオ通知

- 直近2時間に登録された `scenarios`（Cron は10分ごとなので取りこぼし対策の余裕を持たせた範囲） を、各サーバーの通知先チャンネルに Embed で投稿
- サーバーで `/setup` した日時より前に登録されたシナリオは流さない（初回設定時の大量投稿を防ぐ）

### Step 2-3. セッション開始前の通知

- 確定した日程（`game_schedule_time_blocks`）ごとに、開始24時間以内で「前日」、1時間以内で「まもなく」の DM を CONFIRMED の GM・PL に1回ずつ送る（観戦者は除く）
- Batch 3 でチャンネルを作ったセッションは、チャンネル投稿に切り替える

### Step 2-4. 日程確定・スケジュール提出リマインド

- 日本時間 20 時台に1日1回だけ送る
- 「スケジュール提出リマインド」: `schedule_phase = ADJUSTING` かつ進行前のセッションで、CONFIRMED の GM・PL のうち空き時間未提出の人に DM
- 「日程確定リマインド」: 全員提出済みで `ADJUSTING` のままのセッションの GM に DM
- 文言は `terminology.md`（スケジュール＝参加者の空き時間 / 日程＝セッション開催日時）に従う
- DM できない人へのアプリ内通知フォールバックは、`notification_type` enum の追加が必要なため後回し（現状は送信失敗として記録のみ）

### Review Checkpoint: Batch 2

- [ ] `pnpm check` 通過
- [ ] `pnpm vitest` 関連テスト通過（通知対象の抽出ロジック）
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 3: チャンネル自動作成（Bot 側）

> 2026-12-09: 規模が大きいため旧 Batch 3 を Batch 3（Bot 側）/ Batch 4（アプリ組み込み）/ Batch 5（状態変化への追従・削除）に分割した。

### Step 3-1. テンプレートと展開（純関数）

- 既定テンプレートはコード内の定数（DB テーブルは作らない）: `standard`（一般・共通情報・PC別・観戦・解説・VC全体会議・VC密談場所1）/ `simple`（一般・PC別・VC全体会議）/ `text_only`（一般・共通情報・PC別）
- チャンネルの公開範囲（role）: `players`（GM・PL）/ `members`（GM・PL・観戦者）/ `per_player`（GM と割り当てた PL のみ）
  - 観戦者に見せるのは観戦・解説・全体会議（未決事項1の既定案を採用）
- `per_player` は「PC1〜PCn」で展開。n は `recruited_player_count`（未設定なら `max_participant_count`）、上限8（サブリクエスト予算のため）
- 作成時点で CONFIRMED の PL は参加確定順に PC1 から割り当てる
- カテゴリ名は日程確定済みなら `[12/19,20]シナリオ名`、未確定なら `[日程調整中]シナリオ名`
- 権限上書き（permission overwrites）も純関数で組み立てる。`@everyone` は閲覧不可、Bot と GM は全チャンネル閲覧可

### Step 3-2. 作成記録テーブル

- マイグレーション: `session_discord_channels`（session_id PK, guild_id, category_id, template_id, status `CREATING`/`READY`, channels jsonb, delete_after, created_at, updated_at）。RLS 有効・ポリシーなし
- 二重作成防止: 先に `CREATING` で insert（PK 衝突なら作成済み/作成中）。失敗時は作ったチャンネルを消して行も消す。10分以上 `CREATING` のままの行は再試行で上書き可

### Step 3-3. アプリからの呼び出し口（Service Binding RPC）

- Bot Worker に名前付きエントリポイント `SessionChannelsService`（`WorkerEntrypoint`）を追加し、RPC メソッドで公開する。公開 URL からは呼べないため、`/internal/...` の HTTP パスより安全（共有シークレット不要）
- `listManageableGuilds(appUserId)`: `/setup` 済みサーバーのうち、その人が「チャンネルの管理」権限を持つものを返す（1サーバーあたり Discord API 2回、最大20サーバー）
- `createSessionChannels({ sessionId, guildId, templateId, appUserId })`: セッションの GM/作成者であること・そのサーバーでの権限を Bot 側でも再確認してから作成
- 必要な Bot 権限: チャンネルを見る、メッセージを送信、メッセージ履歴を読む、接続、発言、チャンネルの管理、ロールの管理（参加者に上書きで付ける権限は Bot 自身も持っている必要があるため）
- サーバー未参加の人を権限上書きに含めないよう、作成前に参加を確認する（最大10人。依頼者は確認済み）。権限を付けられなかった人数（未連携・未参加）と PC チャンネル数を結果で返し、アプリで案内する
- カテゴリは作成直後に `category_id` を記録する。途中で処理が打ち切られて残ったカテゴリ・子チャンネルは Batch 5 の削除 Cron が片付ける
- 既知の制約: 作成先候補は `/setup` 済みサーバーのうち更新が新しい20件だけを確認する（1サーバーあたり Discord API 最大2回）。導入先が増えたら、利用者の所属サーバーを絞り込む方法（OAuth の `guilds` スコープ等）を検討する

## Batch 4: 作成の入口（Discord の `/channels` コマンド）

2026-12-10 決定: アプリのボタンは E2E 静的台帳の解析器が新しい UI・RPC 呼び出しを受け付けないため保留し、当面は Discord のスラッシュコマンドから作る。アプリのボタンは [Issue #37](https://github.com/kotyabuchi/scenario-manager/issues/37) で TODO 化（作業差分は保存済み）。

### Step 4-1. `/channels` コマンド

- サーバー内で GM（またはセッション作成者）が `/channels session:<セッション> template:<テンプレート>` を実行する
- セッションはオートコンプリートで、実行者が GM・作成者の未終了セッションから選ぶ（Discord ID → `users.discord_account_id` で対応付け）
- サーバーと権限は Interaction から取る（`guild_id`、実行者の権限に「チャンネルの管理」が必要）
- 作成は3秒を超えうるため、まず遅延応答（type 5）を返し、`cloudflare:workers` の `waitUntil` で作成を続けて結果を編集して返す（ctx を引き回すと E2E 台帳の解析器が UNRESOLVED_CALL にするため import 版を使う）
- コマンド追加後は `pnpm bot:register` で再登録が必要
- 中身は Batch 3 の `createSessionChannels` を再利用する

## Batch 5: 状態変化への追従と削除（Cron 2本目）

- Cron を2本目（`5,15,25,35,45,55 * * * *`）に分け、通知と別にサブリクエスト上限（50/回）を使う
- 作成済みの記録を同期が古い順に最大20件見る。1回の予算（DB と Discord 合計45回）に収まらない分は次回に回す
- 参加確定・参加取り消し・GM 交代に合わせて、カテゴリとチャンネルの閲覧権限を付け外しする。空いている PC チャンネルには参加確定順に割り当てる
- 日程確定時にカテゴリ名を `[12/19,20]シナリオ名` 形式に変える
- 終了・中止したら「一般」チャンネルに削除予定を告知し、7日後に子チャンネル → カテゴリの順に削除して記録も消す。再開されたら削除予定を取り消す
- 削除予定は告知を投稿できたときだけ入れる。予告先が無い・投稿に失敗したときは入れず、次の定期処理で投稿をやり直し、投稿できた時点から改めて7日を数える（#38）
- 削除は日本時間の早朝（4:00〜5:59）だけ行う。直近1時間に投稿があるチャンネル、またはこのカテゴリのボイスチャンネルに参加者がいる場合は延期する（2026-12-10 追加。Bot は常時接続しないため「入力中」は検知できず、最終投稿時刻で代える）
- 作成途中で打ち切られた（作成中のまま30分経った）カテゴリと子チャンネルを片付ける
- サーバーにいない人には付与できないため、記録から外して次回付け直す（後からサーバーに参加した人にも権限が付く）
- 将来: 削除前にログをアプリ側へアーカイブできるようにする（容量を食うため有料機能の候補。本計画の範囲外）

### 既知の制限

- アプリでセッションを削除すると記録も消えるため、そのセッションのチャンネルは自動では消えない（手動で削除）
- Bot がサーバーから外されると、そのサーバーのチャンネルは同期・削除できない
- 1回の予算を超える大きな変更（GM 交代と多数の参加者変更が同時など）は警告ログを出して先送りになる
- `/channels` は1回の実行で最大約40サブリクエストを使う（標準テンプレート・PC8枠・メンバー確認10人）。作成途中の失敗で後片付けが重なると上限50を超え、結果の返信が「考え中…」のまま残ることがある。その場合も作成途中のカテゴリは定期処理が10〜20分後に片付け、その後に再実行できる

### Review Checkpoint: Batch 3〜5

- [ ] 各 Batch ごとに `pnpm check` / `pnpm vitest` / `/review-diff` / 指摘修正 / コミット

---

## 確定事項（2026-12-09 ユーザー回答）

1. テンプレート: 最初は**既定テンプレート数種から選ぶだけ**。アプリ上での編集は後回し
2. 個別チャンネル名: **「PC1」形式**を既定（HO 名形式は後回し）
3. セッション終了後: **削除**（猶予期間あり）。アーカイブ機能は将来の有料機能候補

## 未決事項

0. ~~作成の入口~~ → 当面 `/channels` コマンド。アプリのボタンは Issue #37
1. ~~観戦者（SPECTATOR）に見せるチャンネルの範囲~~ → 既定案（観戦・解説・全体会議のみ）で実装。変更が必要なら指示をもらう
2. DM の実地確認: Bot と共通サーバーがないユーザーへの DM 可否

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---------|------|
| `src/workers/discord-bot/wrangler.jsonc` | Bot Worker 設定（Cron、secrets） |
| `src/workers/discord-bot/index.ts` | エントリ（fetch / scheduled） |
| `src/workers/discord-bot/verify.ts` | Ed25519 署名検証 |
| `src/workers/discord-bot/interactions.ts` | スラッシュコマンドのルーティング |
| `src/workers/discord-bot/commands/setup.ts` | `/setup` |
| `src/workers/discord-bot/notifications/*.ts` | 各通知（plan=対象の抽出、repository=DB、run=送信） |
| `src/workers/discord-bot/channels/*.ts` | テンプレート展開・チャンネル作成 |
| `src/workers/discord-bot/scripts/registerCommands.ts` | コマンド登録 |
| `supabase/migrations/*_discord_bot.sql` | Bot 用テーブル |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `wrangler.jsonc` | Service Binding `DISCORD_BOT` を追加 |
| `package.json` | `bot:dev` / `bot:deploy` / `bot:register` スクリプト |
| `src/app/(main)/sessions/new/*` | Discord チャンネル作成オプション |
| `src/db/types.ts` | 型再生成 |

## 検証方法

### 自動テスト

```bash
pnpm vitest src/workers/discord-bot
```

### 手動テスト

- [ ] テスト用サーバーに Bot を招待し、`/setup` で通知先を設定できる
- [ ] Developer Portal で Interactions Endpoint URL の保存（PING 検証）が通る
- [ ] アプリでセッション作成 → テスト用サーバーにテンプレート通りのカテゴリとチャンネルができる
- [ ] 参加者を確定 → その人だけが自分の PC チャンネルを見られる
- [ ] 日程確定 → カテゴリ名に日付が入る
- [ ] シナリオ追加 → 次の Cron で通知先チャンネルに投稿される
- [ ] `wrangler tail` で CPU 時間とサブリクエスト数が無料枠内に収まっている

## 参考

- [Workers の制限](https://developers.cloudflare.com/workers/platform/limits/)
- [Workers Web Crypto（Ed25519）](https://developers.cloudflare.com/workers/runtime-apis/web-crypto/)
- [Discord User リソース（Create DM）](https://docs.discord.com/developers/resources/user)
