# アプリからのセッションのチャンネルの作成（Issue #37）

## Context

主催者は今、チャンネルを作るのに Discord で `/channels` を打つ必要がある。セッション詳細の「Discordのチャンネル」で構成を選んだその場で作れるようにする。

- 要件定義書: `.claude/requirements/requirements-sessions-channel-create.md`（active 32件）
- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 （`docs/designs/mocks/frost/parts/SessionChannelCreate*.part.html`。2027-01-02 に承認）
- 合わせる先: チャンネル削除（PR 483）の Action・確認ダイアログ・確かめ直し・台帳・統合テスト・Story
- Bot の作成処理（作成中の記録、途中失敗の片付け、二重作成の防止）はできている。足すのは、アプリから呼ぶ口・画面・状態の読み出しの3つ

## 決定事項

### Bot の RPC（`SessionChannelsService`）

| 項目 | 方針 | 理由 |
|---|---|---|
| 分け方 | 下の4つ。`listManageableGuilds` は消して `listGuildChoices` に置き換える | 1回50回の上限を呼び出しごとに別に使える。前者はアプリが使っていない |
| `/channels` | `createChannelsIfEveryoneCanJoin`・`createSessionChannels` の動きは変えない。`loadCreationContext`・`planCreation`・`checkAttendance` を再利用する | 振る舞いを変えない |
| 確かめられないサーバー | 404・403（Bot が抜けた）は「参加していない」と同じで出さない。ほかの失敗（429・5xx・時間切れ）が1件でもあれば一覧全体を失敗にし「再試行」を出す | 黙って欠けさせない。「確かめられないサーバーがある」と返すと、他人のサーバーの存在が伝わる |
| サーバーが増えたとき | 1回20件、`guild_id` 順の続きの位置（`nextCursor`）を返し、Action が無くなるまで呼ぶ | 20件なら DB 2＋参加20＋サーバー20＝42回 |
| 参加者の確認 | 作成中の記録を取らない。1回 `MAX_CONFIRMATION_CHECKS`（36人）まで。残りは `nextOffset` で続ける | 記録を取ると、確認だけでほかの主催者に「作成中」と出る |
| 最後まで進める | RPC の中で作成の Promise を `waitUntil` に渡し、同じ Promise を返す | 呼び出し元が切れると RPC も打ち切られる。切断後は最大30秒続き、それでも切れた分は今の定期処理が片付ける |

```ts
listGuildChoices(appUserId, cursor) → { guilds: { guildId, guildName, canManage }[], nextCursor, botInvite }
checkBotPermissions(appUserId, guildId) → { missing: string[], botInvite } // DB 1 + Discord 3
findMissingMembers(input, offset) → { notInGuild: string[], notLinked: string[], nextOffset }
createSessionChannels(input) // 引数と戻り値は今のまま。waitUntil を足す
```

- `checkBotPermissions` は本人の参加と「チャンネルの管理」を先に確かめ、どちらか無ければ `FORBIDDEN` だけを返す（名前も足りない権限も返さない）。
- `src/lib/discordBot.ts` では関数ごとに `bot.〇〇(...)` を直接書く。関数を引数で受ける共通の口は作らない（台帳の抽出器が追えない）。

### Bot の権限

| 項目 | 方針 | 理由 |
|---|---|---|
| 上書き | `BOT_ALLOW` から `ManageRoles` を外す。既存のチャンネルは触らない | Discord の資料で、上書きに入れられるのは管理者だけ。サーバー全体の「ロールの管理」で付け替えはできる |
| 必要な権限 | 11個の `{ bit, name }` を `access.ts` の1か所に置き、`BOT_MISSING_PERMISSIONS` の文もここから作る。名前は今の文と同じ。構成によって変えない | allow と deny の両方に使う権限を Bot 自身が持つ必要がある |
| 判定 | `computeGuildPermissions` を Bot に使う | 新しい計算を足さない |
| 作成が 403 | Action が `checkBotPermissions` をもう1回呼び、足りない名前とリンクを付ける。呼べないか不足が無ければ名前なしで出す | 作成の処理は50回に割り当て済みで足せない |

### URL

| 項目 | 方針 |
|---|---|
| Bot と権限の追加 | Bot が `botInvite`（`DISCORD_APPLICATION_ID` と権限の合計）を返し、アプリの `botAuthorizationUrl(botInvite, guildId)` が URL にする（環境変数を足さず、行き先のホストはアプリのコードで決まる）。`https://discord.com/oauth2/authorize?client_id=…&scope=bot+applications.commands&permissions=<11個の合計>`。権限の追加は `&guild_id=…&disable_guild_select=true` も |
| 「Discordで開く」 | DB の関数がサーバーと最初のテキストチャンネルの ID を返し、`channelTemplateAdapter.ts` が `https://discord.com/channels/<guild>/<channel>` にする |
| 置き場所 | `src/lib/discordUrls.ts`。`DISCORD_CHANNEL_URL_BASE` も移す |

### 状態と失敗の出し方

| 項目 | 方針 | 理由 |
|---|---|---|
| 失敗の理由 | DB に残さず、頼んだ画面が Action の返事で受け取る。ほかの主催者には選ぶ欄に戻るだけ | criteria は「次に『チャンネルを作成』を押すまで」で、再読み込み後は求めていない |
| 作成中 | `get_session_channel_template` に `is_creating`（記録があり、作成から20分以内）・`created_guild_id`・`open_channel_id` を足す。`is_created` は作成済みだけ true | 表は変えない。列が増えるだけで今の本番のコードは動く |
| 確かめ直し | `isDeletingChannelsAction` を `getChannelProgressAction`（`none`・`creating`・`created`・`deleting`）に、`ChannelDeletionWatcher` を `ChannelProgressWatcher` に置き換える。上限は削除12分・作成20分 | 同じものを2つ作らない |
| 待つ形 | Action は作成の終わりまで待って返す。画面は `useTransition`＋`useOptimistic`。その間、同じ画面のほかの Server Action は順番を待つ（画面の移動は待たない） | 失敗の理由と「作成済み」が同時に届く |
| 返事が届かない | 作成は送り直さない。5秒おきに `getChannelProgressAction` を読む。`created`→取り直す、`none`→作成できなかった、`creating`→続ける、3回続けて読めない→確認できなかった | 二重に頼まない |
| `ALREADY_EXISTS` | 成功として扱い、画面を取り直す。参加者の確認も、始めに作成済みかを見て同じにする | `error.already-created` |
| `IN_PROGRESS` | 返事が届かないときと同じ流れ。`deleting` なら画面を取り直す | ほかの主催者が作成中なら「作成中」が正しい |
| 利用者に見せる文 | 失敗の種類ごとに `messages.ts` に置く。Bot の返信の文（コマンドの案内を含む）は出さない | アプリに合わない文が出る |

### 画面

- 部品は `ChannelTemplateSection/` に置く: `CreateChannelsDialog`（枠）・`GuildChoices`・`BotSetupSteps`（無いとき・「ほかのサーバー」共通）・`BotPermissionNotice`（ダイアログと節の下の両方）・`MissingMembers`・`CreationNotice`・`useChannelCreation`・`useBotPermissions`。
- `useChannelCreation` は `ChannelTemplateSection` で呼ぶ（ダイアログを閉じても結果を受け取るため）。
- 一覧と権限は TanStack Query（`gcTime: 0`・`retry: false`・`refetchOnWindowFocus: 'always'`）。権限のキーはサーバーごとにし、選び直したサーバーの結果だけを使う。確かめ直して失敗したら「作成」を押せる。
- サーバーの選択は今の `RadioGroup` を使い、頭文字の四角は共通部品の側に足す。
- `startTransition` の中の `await` のあとの状態の更新も `startTransition` で包む。作成中は `useOptimistic` で出す。入れない人の確認中は、途中でやめたらすぐ戻せるように通常の state で持ち、あとから届いた結果は番号で見分けて捨てる。

### `sessions.channel-delete.done.reselect` の入れ替え

旧 ID を `retired` にし、`sessions.channel-delete.done.create-again`（「セッション詳細を開いたまま削除が終わると、再読み込みしなくても、削除したことだけが表示され、前に選んでいた構成のまま、構成を選ぶ欄と『チャンネルを作成』に戻る」）を足す。`ChannelResultNotice.tsx` の文は常に「チャンネルを削除しました。」にする。Bot の返信は変えない。

## 前提条件

- 要件定義書: 上のとおり（確定・新形式）
- リモートの DB への適用: この計画では適用せず、リリースのとき（`/release`）に適用する。関数の戻り値の列が増えるだけなので、今の本番のコードは適用後も動く
- CI の区切り: Batch 4・7・10。最初の区切りでドラフトの PR を作る
- 契約待ち: 触る部品の本番の入口は0件（抽出器で数えた）。新しい要素には、足す Batch の中で契約を書く
- 環境変数・secrets: なし

### 足す入口と契約

| 入口 | 観点 | Step |
|---|---|---|
| `SessionChannelsService/listGuildChoices`・`checkBotPermissions`・`findMissingMembers`（support） | 共通要件の判定（`common-criteria/discord.json`） | 1-2・1-3・2-1 |
| `createSessionChannels`（既存） | 「呼び出し元が切れても続く」を足す | 2-2 |
| `rpc:get_session_channel_template`（既存） | 作成中と開くチャンネルを足す（移行記録） | 3-1 |
| `getChannelProgressAction` | response・authorization（`isDeletingChannelsAction` から付け替え） | 3-2 |
| `listChannelGuildsAction` | response・authorization | 5-1 |
| `checkBotPermissionsAction` | response・authorization・validation | 6-1 |
| `createSessionChannelsAction` | persist・authorization・validation | 7-1 |
| `findMissingMembersAction` | response・authorization・validation | 8-1 |
| 画面の操作 | render（Storybook）。共通要件は `common-criteria/sessions-channel-create.json`（新規） | 足す Batch |

### fixture と actor

- 統合テストは通知の fixture（`withNotificationIntegrationFixture`）と偽の Discord（`discordBotNetwork.ts`）を使う。偽の Discord は「全員参加・役職なし・サーバー1つ」しか表せないので、サーバーごとの名前・役職・参加者を渡せるようにする（Step 2-1）。省略時は今の動き。
- Action の統合テストは、`getCloudflareContext` を本物の `SessionChannelsService` を持つ env に差し替え、Action → Bot → 専用 DB まで通す。
- `NOTIFICATION_CASES` に足す case（セッションは `USER_ROW_SESSION`）:

| case | variant | criteria |
|---|---|---|
| `discord-channel-create-checks` | `keeper-only` | なし（Bot の3つの確認の共通要件） |
| `discord-channel-create-survives` | `keeper-only` | `rule.survives-close` |
| `session-channel-create-guilds` | `keeper-only` | `access.own-guilds` |
| `session-channel-create-guild-denied` | `keeper-only` | `access.guild-permission`・`access.guild-not-joined` |
| `session-channel-create-denied` | `anonymous`・`confirmed-player`・`outsider` | `access.manager-only` |
| `session-channel-create-once` | `two-managers`（keeper-only と creator-only） | `rule.once` |

---

## Batch 1: Bot — 作成先の一覧と Bot の権限

### Step 1-1. 必要な権限を1か所に置き、上書きから「ロールの管理」を外す

- [x] 完了
- 満たす criteria: なし（準備）
- 対象ファイル: `channels/access.ts`・`service.ts`・`__tests__/access.test.ts`・`layout.test.ts`
- 変更内容: `BOT_ALLOW` に `ManageRoles` が無いこと、READ・WRITE の allow と deny がすべて11個に入ることを単体テストで確かめる

### Step 1-2. 作成先の一覧

- [x] 完了
- 満たす criteria: なし（準備。5-1 で満たす）
- 対象ファイル: `channels/guildChoices.ts`（新規）とテスト・`repository.ts`・`types.ts`・`index.ts`・`src/lib/discordUrls.ts`（新規）・`service.test.ts`・`common-criteria/discord.json`
- 変更内容: 内側のテストは、権限なしは `canManage: false`／未参加と 403 は返さない／429 が1件でもあれば失敗／21件目は次のページ／20件で50回以内

### Step 1-3. Bot の権限の確認

- [x] 完了
- 満たす criteria: なし（準備。6-2・7-1 で満たす）
- 対象ファイル: `channels/guildAccess.ts`・`guildChoices.ts`・`index.ts`・各テスト。共通要件の証拠のため、統合テスト `guildChoices.integration.test.ts`（case `discord-channel-create-checks`）と偽の Discord の拡張（2-1 の予定）もここで足した
- タイムアウト中の人は、アプリからも作れないように権限を計算する

### Review Checkpoint: Batch 1

- [x] 手元の検査: `pnpm check`・`pnpm typecheck`・`pnpm check:deps`・`pnpm check:unused`・`pnpm check:unused-prod`・変えたところのテスト（`channels`・`commands`）・`pnpm e2e:ledger:update` と `pnpm e2e:ledger:check --base $(git merge-base origin/develop HEAD)`。区切りでまとめる（区切り: Batch 4）
- [x] `/review-diff` → 指摘修正 → コミット

## Batch 2: Bot — 参加者の確認と、最後まで進む作成

### Step 2-1. 参加者の確認と、偽の Discord の拡張

- [x] 完了
- 満たす criteria: なし（準備。8-2 で満たす）
- 対象ファイル: `channels/service.ts`・`types.ts`・`index.ts`・`service.test.ts`・`src/__tests__/helpers/discordBotNetwork.ts`・`common-criteria/discord.json`
- 変更内容: 内側のテストは、未参加と未連携を分ける／37人目は次の `offset`／作成中の記録を取らない／50回以内

### Step 2-2. 呼び出し元が切れても続く作成

- [x] 完了
- 満たす criteria: `sessions.channel-create.rule.survives-close`
- 対象ファイル: `index.ts`・`channels/__tests__/createSurvives.integration.test.ts`（新規）・`scripts/e2e/db-test-files.json`・`notificationIntegrationPolicy.ts`・台帳（`discord-bot.json`・`common-criteria/discord.json`）
- 変更内容: 返事を待たず `waitUntil` の Promise だけを待って、チャンネルと記録がそろうこと、カテゴリまで作って切れた記録は11分後の定期処理で消えることを確かめる。`waitUntil` を外すと落ちることも見る

### Review Checkpoint: Batch 2

- [x] Batch 1 と同じ手元の検査。統合テストは Docker が使えれば `pnpm test:integration:local`、使えなければ区切りの CI。区切りでまとめる（区切り: Batch 4）
- [x] `/review-diff` → 指摘修正 → コミット

## Batch 3: 状態の読み出し

### Step 3-1. 状態を返す DB の関数

- [x] 完了
- 満たす criteria: なし（準備）
- 対象ファイル: `supabase/migrations/<最新より後>_return_session_channel_progress.sql`（新規）・`src/db/types.ts`・`scripts/e2e/environmentCatalogExpected.ts`・`sessionChannelTemplate.integration.test.ts`（作成中・20分を過ぎた記録・開くチャンネル）・`contracts/session-channel-template.json`・`migrations.json`
- 変更内容: `open_channel_id` は最初の `kind = 'text'` の `channel_id`。無ければ NULL にし、ボタンを出さない
- 検証: `pnpm e2e:environment:check`（Docker が使えなければ区切りの CI で確かめ、PR に書く）

### Step 3-2. 状態を読む Action と、確かめ直しの部品の統一

- [x] 完了
- 満たす criteria: なし（準備。`sessions.channel-delete.*` のテストが通り続けること）
- 対象ファイル: `sessions/interface.ts`・`channelTemplateAdapter.ts`・`channelTemplateViewModel.ts`（`status: 'creating'` と `channelUrl`）・`actions.ts`・`ChannelProgressWatcher.tsx`（改名）とテスト・`__mocks__/actions.ts`・`sessionDetailActions.ts`・`sessionDetailIntegration.ts`・`DeletionFlowPreview.tsx`・既存の削除のテスト・台帳
- `git grep isDeletingChannels` で残りを探す

### Review Checkpoint: Batch 3

- [x] Batch 1 と同じ手元の検査。区切りでまとめる（区切り: Batch 4）
- [x] `/review-diff` → 指摘修正 → Step ごとにコミット（機械的な付け替えでファイル数が上限に近いため）

## Batch 4: 「作成中」の札と「Discordで開く」

### Step 4-1. 札とボタン

- [x] 完了
- 満たす criteria: `sessions.channel-create.progress.other-screen`, `sessions.channel-create.done.open-discord`
- 対象ファイル: `ChannelTemplateSection.tsx`・`ChannelStateBadge.tsx`・`styles.ts`・両方の Story・`channelTemplateMocks.ts`・`SessionDetailPage.stories.tsx`・`_components/sessionDetailChannelCreate.test.tsx`（新規）・`.storybook/tests/session-channel-create.spec.ts`（新規）・台帳（`session-channel-create-stories.json` を新規。リンクは共通要件の対象にならないので `common-criteria/` は足さない）・台帳の抽出器（`hrefFunctions.ts`・`callbacks.ts`。外のサイトの URL を返す関数を追えるようにする）
- 変更内容: 「Discordで開く」は作成済みのときだけ（削除中・一部が残ったときは出さない）

### Review Checkpoint: Batch 4（区切り）

- [x] 受け入れテスト・手元の検査・`/review-diff`（必須）・コミット
- [x] push してドラフトの PR を作り、CI が通過

## Batch 5: 作成先の選択

### Step 5-1. 一覧の Action

- [x] 完了
- 満たす criteria: `sessions.channel-create.access.own-guilds`
- 対象ファイル: `src/lib/discordBot.ts` とテスト・`channelCreationAdapter.ts`（新規）・`actions.ts`・モック3か所・`__tests__/sessionChannelCreate.integration.test.ts`（新規）・`db-test-files.json`・`notificationIntegrationPolicy.ts`・台帳（`session-channel-create.json` を新規）
- 変更内容: 4つの Action で使う確認（ID の形 → ログイン → 主催者か）を1つにまとめる。未参加のサーバーと、503 を返すサーバーの名前・ID が応答全体に含まれないことを確かめる

### Step 5-2. ボタンと一覧

- [x] 完了
- 満たす criteria: `sessions.channel-create.open.button`, `sessions.channel-create.guild.choices`, `sessions.channel-create.guild.preselected`
- 対象ファイル: `ChannelTemplatePicker.tsx`・`ChannelTemplateSection.tsx`・`CreateChannelsDialog.tsx`・`GuildChoices.tsx`・`RadioGroup`・`styles.ts`・Story

### Step 5-3. サーバーが無い・未連携・取得できない

- [x] 完了
- 満たす criteria: `sessions.channel-create.guild.none`, `sessions.channel-create.guild.other`, `sessions.channel-create.guild.unlinked`, `sessions.channel-create.error.guilds`
- 対象ファイル: `BotSetupSteps.tsx`・`CreateChannelsDialog.tsx`・Story・spec・台帳
- 変更内容: 未連携のときは `/settings#discord` へ移る操作を出す

### Review Checkpoint: Batch 5

- [x] 受け入れテスト・手元の検査（新しい操作の契約も同じ Batch で書く）。区切りでまとめる（区切り: Batch 7）
- [x] `/review-diff` → 指摘修正 → Step ごとにコミット

## Batch 6: Bot の権限の事前の確認

### Step 6-1. 権限を確かめる Action

- [x] 完了
- 満たす criteria: なし（準備。拒否は 7-1 で満たす）
- 対象ファイル: `discordBot.ts`・`channelCreationAdapter.ts`・`actions.ts`・モック3か所・統合テスト・台帳

### Step 6-2. 確認中・不足・確かめ直し

- [x] 完了
- 満たす criteria: `sessions.channel-create.bot-permissions.missing`, `sessions.channel-create.bot-permissions.checking`, `sessions.channel-create.bot-permissions.recheck`, `sessions.channel-create.bot-permissions.unknown`
- 対象ファイル: `BotPermissionNotice.tsx`・`useBotPermissions.ts`・`CreateChannelsDialog.tsx`・Story・受け入れテスト・spec・台帳
- 変更内容: 確認中にサーバーを選び直し、先の返事が後から届いても出ないことを確かめる

### Review Checkpoint: Batch 6

- [x] Batch 5 と同じ。区切りでまとめる（区切り: Batch 7）

## Batch 7: 作成

「作成」ボタンは作成の処理が無いと置けないので、Batch 6 と一緒に実装・レビュー・コミットした。共通要件（返事が届かないとき）を満たすため、Step 9-2 の `error.answer-lost`・`error.no-answer` もここで実装した。

### Step 7-1. 作成の Action と権限

- [x] 完了
- 満たす criteria: `sessions.channel-create.access.manager-only`, `sessions.channel-create.access.guild-permission`, `sessions.channel-create.access.guild-not-joined`, `sessions.channel-create.rule.once`
- 対象ファイル: `discordBot.ts`・`channelCreationAdapter.ts`・`actions.ts`・`messages.ts`・モック3か所・統合テスト・`notificationIntegrationPolicy.ts`・台帳
- 変更内容: `templateId: null` で呼び、セッションに選ばれている構成で作る。`rule.once` は2人の Action と `/channels` を同時に動かし、カテゴリが1つだけできることを確かめる

### Step 7-2. 「作成」から「作成済み」まで

- [x] 完了
- 満たす criteria: `sessions.channel-create.submit.created`, `sessions.channel-create.error.already-created`, `sessions.channel-create.error.failed`
- 対象ファイル: `useChannelCreation.ts`・`CreateChannelsDialog.tsx`・`ChannelTemplateSection.tsx`・Story・`.storybook/components/CreationFlowPreview.tsx`（新規）・受け入れテスト・台帳

### Review Checkpoint: Batch 7（区切り）

- [x] 受け入れテスト・手元の検査・`/review-diff`・コミット
- [x] push して PR の CI が通過

## Batch 8: 入れない人の確認

### Step 8-1. 参加者を確かめる Action

- [x] 完了
- 満たす criteria: なし（準備）
- 対象ファイル: `discordBot.ts`・`channelCreationAdapter.ts`・`actions.ts`・モック3か所・統合テスト（`-denied`・`-guild-denied` に足す）・台帳

### Step 8-2. 確認と、そのまま作成

- [x] 完了
- 満たす criteria: `sessions.channel-create.submit.missing`, `sessions.channel-create.submit.proceed`, `sessions.channel-create.submit.back`, `sessions.channel-create.progress.shown`
- 対象ファイル: `MissingMembers.tsx`・`useChannelCreation.ts`・`CreateChannelsDialog.tsx`・Story・受け入れテスト・spec・台帳

### Review Checkpoint: Batch 8

- [x] Batch 5 と同じ。区切りでまとめる（区切り: Batch 10）

## Batch 9: 閉じたあと・失敗・返事が届かないとき

### Step 9-1. 閉じても続く表示と、閉じたあとの失敗

- [x] 完了
- 満たす criteria: `sessions.channel-create.progress.close`, `sessions.channel-create.error.failed-after-close`, `sessions.channel-create.error.bot-permissions`
- 対象ファイル: `useChannelCreation.ts`・`ChannelTemplateSection.tsx`・`CreationNotice.tsx`（新規。読み上げの領域を先に置く）・`BotPermissionNotice.tsx`・Story・受け入れテスト・台帳
- 変更内容: 失敗のあとに戻って権限を確かめ直したら、失敗の帯の代わりに確かめた結果を出す（2つ並べない）

### Step 9-2. 返事が届かないとき

- [x] 完了
- 満たす criteria: `sessions.channel-create.error.answer-lost`, `sessions.channel-create.error.no-answer`
- 対象ファイル: `useChannelCreation.ts`・`messages.ts`・Story・受け入れテスト・共通要件
- 変更内容: 2つの criteria は Batch 7 で実装済み。ここでは下の2点を決めて実装する
- Batch 7 のレビューから: Bot が作れなかったと答えたあとも、片付けの途中の記録が残ると、押し直し（`IN_PROGRESS`）や開き直しで「作成中」に見え、記録が消えると黙って選ぶ欄に戻る。「作成中」から `none` に変わったときに、作成できなかったことを知らせる
- Batch 3・4 のレビューから: 20分を過ぎて止まった作成中の記録が残ると、Bot は `IN_PROGRESS` を返し続けるが画面は作成中に見えない。このときの文と操作を決めてテストする。ほかの画面で頼まれた作成が、この画面を開いている間に終わったときも、作成済みになったことを読み上げる

### Review Checkpoint: Batch 9

- [x] Batch 5 と同じ。区切りでまとめる（区切り: Batch 10）
- 決めたこと: 作成中だった画面で作成が止まったら、だれが頼んだかによらず「チャンネルを作成できませんでした」と出す。20分を過ぎて止まった記録は Bot の10分ごとの処理が片付けるので、その間の `IN_PROGRESS` も同じ文にする
- 受け入れること（レビュー）: Discord の `/channels` が入れない人を確かめる数秒の間にこの画面を取り直し、そのまま作られなかったときも同じ文が出る。返事が途切れて「作成中」と読んだ直後に作成が止まると、知らせずに選ぶ欄に戻る

## Batch 10: キーボード操作・削除の文言・文書

### Step 10-1. キーボードと読み上げ

- [ ] 完了
- 満たす criteria: `sessions.channel-create.a11y.dialog`
- 対象ファイル: `session-channel-create.spec.ts`・`session-channel-create-stories.json`・必要なら部品

### Step 10-2. 削除したあとの文言の入れ替え

- [ ] 完了
- 満たす criteria: `sessions.channel-delete.done.create-again`（新規）
- 対象ファイル: `requirements-sessions-channel-delete.md`・`ChannelResultNotice.tsx`・`sessionDetailChannelDelete.test.tsx`・`session-channel-delete.spec.ts`・`criteria-pending/`・`migrations.json`（`CRITERION_DOWNGRADED`）

### Step 10-3. 文書と移行記録

- [ ] 完了
- 満たす criteria: なし（準備）
- 変更内容: 要件の decisions に、一覧の一部を確かめられないときは全体を失敗にすること・失敗の理由を残さないこと・11個の権限・上書きに「ロールの管理」を入れないことを足す。移行記録を分岐点の1件にまとめる。計画全体の差分で重複を見る。計画書を消す

### Review Checkpoint: Batch 10（最終・区切り）

- [ ] 32件＋1件の受け入れテストがそろう
- [ ] 手元の検査・`/review-diff`（必須）・コミット
- [ ] push して PR の CI が通過。`/pr-artifact` で構成図を付ける

---

## リリースの注意

1. DB → Bot → アプリの順に出す。新しい Bot は古いアプリのままで動く。今の自動デプロイはアプリが先なので、リリースのときに `deploy-discord-bot.yml` を main で先に起動する。間に合わない数分は「サーバーを取得できませんでした」と出るだけで、作りかけはできない。develop に入ったら、マイグレーションとこの手順をリリース Issue に足す
2. ほかの人が自分のサーバーに Bot を追加するには、Discord の開発者ポータルで「Public Bot」がオンである必要がある（ユーザーの確認）

## ファイル一覧

`[id]/` は `src/app/(main)/sessions/[id]/`、`CTS/` はその下の `_components/ChannelTemplateSection/`。

### 新規ファイル

| ファイル | 用途 |
|---|---|
| `src/lib/discordUrls.ts` | Discord の URL |
| `src/workers/discord-bot/channels/guildChoices.ts` とテスト・`__tests__/createSurvives.integration.test.ts` | 一覧・Bot の権限・切れても続く作成 |
| `supabase/migrations/…_return_session_channel_progress.sql` | 状態を返す関数 |
| `[id]/channelCreationAdapter.ts` | Bot の結果を画面向けに直す |
| `CTS/` の8つの部品・フックと Story | 画面 |
| `[id]/_components/sessionDetailChannelCreate.test.tsx`・`[id]/__tests__/sessionChannelCreate.integration.test.ts` | 受け入れテスト |
| `.storybook/tests/session-channel-create.spec.ts`・`.storybook/components/CreationFlowPreview.tsx` | Storybook |
| `e2e/ledger/` の `session-channel-create{,-stories}.json`・`common-criteria/sessions-channel-create.json` | 台帳 |

### 変更ファイル

| ファイル | 変更内容 |
|---|---|
| `src/workers/discord-bot/index.ts`・`channels/{access,guildAccess,repository,service,types}.ts` | RPC・権限・ページ分け |
| `src/lib/discordBot.ts`・`[id]/{actions,messages,channelTemplateAdapter,channelTemplateViewModel}.ts`・`sessions/interface.ts` | 呼び出し・状態 |
| `CTS/` の既存の部品・`src/components/elements/radio-group/` | 画面 |
| `[id]/__mocks__/`・`src/__tests__/helpers/{sessionDetailActions,sessionDetailIntegration,discordBotNetwork}.ts` | モックと補助 |
| `src/db/types.ts`・`scripts/e2e/{environmentCatalogExpected,notificationIntegrationPolicy}.ts`・`db-test-files.json`・`e2e/ledger/` | DB の型・照合・台帳 |
| `.claude/requirements/requirements-{sessions-channel-create,sessions-channel-delete,discord-channels}.md` | 要件 |

## 検証方法

### 自動テスト

- 手元: 各 Review Checkpoint のとおり。Storybook は `pnpm test:storybook .storybook/tests/session-channel-create.spec.ts --output <別フォルダー>`（delete の spec も）
- 手元に残す検査: `src/__tests__/helpers/`・`__mocks__` を変えた Batch では、それを使うテスト。共有 seed E2E は対象なし
- 全体: PR の CI と、develop の6時間ごとの全件

### 手動テスト（リリース後。テストは偽の Discord なので本物で確かめる）

- [ ] 管理者の権限を持たない Bot（11個の権限だけ）で作成でき、あとから足した参加者にも権限が付く
- [ ] 権限を1つ外すと名前が出て、「Botの権限を追加」で足して戻ると「作成」を押せる。権限の名前が Discord の画面と同じ
- [ ] 「Botをサーバーに追加」→ `/setup` → 戻ると一覧に出る
- [ ] 作成中にタブを閉じて開き直すと「作成中」から「作成済み」に変わる。ほかの主催者の画面も同じ
- [ ] 「Discordで開く」で最初のテキストチャンネルが開く（PC・スマホ）
