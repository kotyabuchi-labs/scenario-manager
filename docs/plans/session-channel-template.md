# セッションへのチャンネル構成の紐付けと、テンプレートの共有 実装計画

## Context

いまは `/channels` を実行するたびにテンプレートを選ぶ。使えるのは既定の3種と、実行した本人のテンプレートだけ。準備の画面で構成を決めておけるようにし（紐付け）、テンプレートをリンクか ID で渡せるようにする（共有）。

- 要件: [紐付け](../../.claude/requirements/requirements-sessions-channel-template.md)、[共有](../../.claude/requirements/requirements-profile-channel-templates-share.md)
- 画面モック（2026-12-31 に承認）: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 の SessionChannelTemplate・ChannelTemplateShare

PR は2本に分ける。1本目は Batch 1〜6（紐付け）、2本目は Batch 7〜9（共有）。2本目は1本目が develop に入ってから、最新の develop で始める。

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| 紐付けの置き場 | 新しい表 `session_channel_templates`（`session_id` が主キー。`preset_id` か `template_id` のどちらか一方だけを持つ） | `game_sessions` は列ごとに SELECT の権限を付けていて、主催者にだけ見せる列を置けない |
| 選んでいないとき・消えたとき | 行が無ければ標準。`template_id` の外部キーを `ON DELETE CASCADE` にし、テンプレートが消えたら行も消す | 「消えたら標準」を DB だけで保証でき、消し忘れが起きない |
| 読み書きの権限 | 表は RLS を有効にし、一般のロールに権限を付けない。読むのも書くのも `SECURITY DEFINER` の RPC に限る | ほかの主催者のテンプレートは、名前と作った人だけを見せたい。表の RLS を広げると中身まで読める |
| 選べるもの | 書く RPC が、主催者であること・既定の3種か自分のテンプレートであること・チャンネルが作成済みでないことを確かめる | 画面を通さない呼び出しも拒否するため |
| 作成時の保存 | `create_session_transaction` に `p_channel_template TEXT DEFAULT NULL` を足し、中から書く RPC を呼ぶ | 作成と紐付けを1つの処理にし、片方だけ成功するのを防ぐ。既定値があるので、今の本番のコードの呼び出しも通る |
| Bot の読み取り | `fetchCreationSession` の SELECT に、紐付けとテンプレートの中身を埋め込む | 外部への呼び出し（1回の処理で50回まで）を増やさない。読めなければ既存の「通信できませんでした」になり、標準で代用しない |
| `/channels` の省略 | `templateId` を null 可にし、null のときだけ紐付けを使う。`DEFAULT_TEMPLATE_ID` は消し、標準への読み替えは service に1か所だけ置く | 選んだときの優先と、省いたときの既定を1か所で決める |
| 作成済みの表示名 | `session_discord_channels` に `template_name`（NULL 可）を足し、作成時に記録する。既存の行は、同じマイグレーションで既定の名前といまのテンプレートの名前から埋める | 使ったテンプレートがあとで消えても名前を出せる。NULL 可にするのは、適用後も今の本番の Bot が行を作れるようにするため。名前が無い行は「作成済み」だけを出す |
| 削除の確認の件数 | 自分のテンプレートごとの件数を返す RPC を足し、一覧と一緒に読む | ほかの主催者のセッションで選ばれていても数える必要があり、RLS の範囲では数えられない |
| 詳細画面の失敗 | 構成の取得に失敗しても詳細の取得は失敗にせず、節の中に失敗と再試行を出す | 画面のほかの部分を使えるようにする要件のため |
| 選ぶ欄 | 共通の `Select` に、見出し付きのグループと、選択肢の2行目の説明を足す | モックの見た目。専用の部品を作らず共通部品を広げる（`react-rules.md`） |
| 共有の置き場 | 新しい表 `discord_channel_template_shares`（`template_id` が主キー、`share_id` が一意）。共有を止めるときは行を消す | テンプレートの表に列を足すと、共有のたびに `updated_at` が進み、編集中の画面が「別の画面で変更された」になる |
| ID の作り方 | DB の `extensions.gen_random_bytes` で12文字を作る（32種なので1文字5ビット、合計60ビット） | 推測できず、クライアントが ID を選べない |
| 共有の内容の読み取り | ID を渡すと名前・作った人の名前・中身を返す RPC。ログイン済みの利用者だけが呼べる。止めた ID も存在しない ID も0件を返す | テンプレートの RLS を広げずに、ID を知る人にだけ見せる |
| 取り込み | 内容を読み直し、既存の `insertChannelTemplate` で自分のテンプレートとして保存する | 上限20件・中身の検査・二重送信の扱いを、既存の保存とそろえる |
| 共有リンクの形 | `/settings/channel-templates?share=<ID>`。モックの `/s/<ID>` は仮の表示だった | 新しいページを増やさずに、ログイン後に元の URL へ戻る既存の仕組みを使える。長さは欄の中で切れるだけで、コピーには影響しない |

## 前提条件

- 要件定義書: 上の2本（新形式、確定）
- 既存の約束の置き換え（移行の記録 `migrations.json` に書く）:
  - `discord.channels.select.default` は retired にし、`sessions.channel-template.rule.used-by-default` に置き換える（Batch 2）
  - `profile.channel-templates.access.own-only-read` は retired にし、中身は本人だけ、名前と作った人の名前は選ばれているセッションの主催者にも返る、という新しい ID を足す（Batch 1）。共有で範囲がもう一度広がるので、Batch 7 で共有中のテンプレートの分を直す
  - `profile.decision.channel-templates-private` は、紐付けと共有の decision に置き換える（Batch 1・7）
  - `discord.channels.access.template-own-only`（他人のテンプレートを指定したときの拒否）と `profile.channel-templates.delete.confirm` は変えない
- 台帳: 足す入口は、Action `updateSessionChannelTemplateAction`（Batch 4）、共有の開始・停止・内容の取得・取り込みの Action（Batch 8）、上の RPC、画面の操作。契約は、それぞれを足す Step で書く。新しい RPC には共通要件の証拠か理由も要る
- fixture と actor: 統合テストはシナリオ検索の fixture（`withScenarioSearchIntegrationFixture`。既存のテンプレートの統合テストと同じ）を使う。足した case は `scenarioSearchIntegrationPolicy.ts` に登録する。Bot の業務ルール（invariant）と他人のテンプレートの拒否は、通知の fixture と専用 DB の統合テスト（`sessionTemplate.integration.test.ts`）で、返信と読み込みの失敗は既存の unit の土台（`channelsCreate.test.ts`）で確かめる
- リモートの DB への適用: この計画では適用せず、リリースのとき（`/release`）に適用する。表・列・関数の追加と、既定値のある引数の追加だけなので、今の本番のコードは適用後も動く
- ゲートの区切り: Batch 1〜4 は Batch 4、Batch 5〜6 は Batch 6、Batch 7〜9 は Batch 9 でまとめる
- 環境: クラウドでは `scripts/cloud/prepare-docker-gate.sh` で Docker と専用の Supabase を用意する。用意できず流せない検査があれば、通ったことにせず PR に書き、CI で確かめる

---

## Batch 1: 紐付けの DB

### Step 1-1. マイグレーションと型

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `supabase/migrations/<番号>_add_session_channel_templates.sql`、`src/db/types.ts`、`scripts/e2e/environmentCatalogExpected.ts`、`e2e/fixtures/fixtureCleanupRelations.ts`、`scripts/e2e/fixtureCleanupRelations.test.ts`
- 変更内容: 表、`template_name` の列と既存の行の埋め込み、RPC 3つ（`get_session_channel_template`・`set_session_channel_template`・`count_channel_template_sessions`）、`create_session_transaction` の引数。関数は `search_path = ''` とスキーマ修飾で書き、`PUBLIC`・`anon` から EXECUTE を外す
- 引数が増えると別の関数になるので、`create_session_transaction` は古い形を DROP してから作り直す（同じ名前が2つ残ると PostgREST が選べない）

### Step 1-2. 権限と不変条件の統合テスト

- [x] 完了

- 満たす criteria: `sessions.channel-template.access.manager-only-write`、`sessions.channel-template.access.manager-only-read`、`sessions.channel-template.access.own-template-only`、`sessions.channel-template.rule.template-deleted`、`sessions.channel-template.rule.locked-after-create`
- 対象ファイル: `src/app/(main)/sessions/[id]/__tests__/sessionChannelTemplate.integration.test.ts`、`scripts/e2e/db-test-files.json`、`scripts/e2e/scenarioSearchIntegrationPolicy.ts`、台帳、`requirements-profile-channel-templates.md`
- 変更内容: 本人・ほかの主催者（GM）・参加者・部外者・未ログインで RPC と表の直接の読み書きを確かめる。`own-only-read` を置き換える

### Review Checkpoint: Batch 1

- [x] この Batch の criteria の受け入れテストがすべて通る
- [x] `pnpm check` 通過
- [x] 軽い検査が通過。区切りでまとめる（区切り: Batch 4）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 2: Discord Bot

### Step 2-1. 紐付けた構成で作る

- [x] 完了

- 満たす criteria: `sessions.channel-template.rule.used-by-default`、`sessions.channel-template.rule.explicit-wins`、`sessions.channel-template.rule.any-manager`、`sessions.channel-template.rule.latest-content`、`sessions.channel-template.error.no-fallback`
- 対象ファイル: `src/workers/discord-bot/channels/{schema,repository,service,types}.ts`、`src/workers/discord-bot/commands/channels.ts`、`commands/__tests__/channelsCreate.test.ts`、`channels/__tests__/service.test.ts`
- 変更内容: `templateId` を null 可にし、null なら紐付け、紐付けが無ければ標準を使う。`discord.channels.select.default` を retired にし、そのテストを書き換える

### Step 2-2. 使ったテンプレートの名前を記録し、返信に出す

- [x] 完了

- 満たす criteria: `sessions.channel-template.discord.reply-name`
- 対象ファイル: 上と同じ、`requirements-discord-channels.md`
- 変更内容: `acquireCreationLock` で `template_name` を記録し、返信に「テンプレート: <名前>」の行を足す

### Review Checkpoint: Batch 2

- [x] この Batch の criteria の受け入れテストがすべて通る
- [x] `pnpm check` 通過
- [x] 軽い検査が通過。区切りでまとめる（区切り: Batch 4）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 3: 選ぶ欄の部品

### Step 3-1. 選択肢のグループと説明

- [x] 完了

- 満たす criteria: `sessions.channel-template.select.choices`
- 対象ファイル: `src/components/elements/select/{select.tsx,select.stories.tsx}` とそのレシピ、`src/lib/channelTemplates/templateChoices.ts`（候補と要約の組み立て）とそのテスト

### Review Checkpoint: Batch 3

- [x] この Batch の criteria の受け入れテストがすべて通る
- [x] `pnpm check` 通過
- [x] 軽い検査が通過。区切りでまとめる（区切り: Batch 4）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 4: セッション詳細

### Step 4-1. 「Discordのチャンネル」の節

- [x] 完了

- 満たす criteria: `sessions.channel-template.access.section-hidden`、`sessions.channel-template.access.closed-hidden`、`sessions.channel-template.select.default`、`sessions.channel-template.select.save`、`sessions.channel-template.select.other-owner`、`sessions.channel-template.select.created`、`sessions.channel-template.error.save-failed`、`sessions.channel-template.error.load-failed`、`sessions.channel-template.a11y.select`
- 対象ファイル: `src/app/(main)/sessions/[id]/{actions,adapter,schema,viewModel}.ts`、`__mocks__/actions.ts`、`_components/ChannelTemplateSection/`（部品・スタイル・Story・テスト）、`_components/SessionDetailContent.tsx`、ページの Story、台帳
- 変更内容: 選ぶと `useOptimistic` で表示を変えて保存し、失敗したら戻して、PC番号の保存と同じく画面上部のメッセージで知らせる（作成済みと分かって欄が無くなっても理由を残すため）。終了・中止したセッションでは、作成済みのときだけ節を出す。`shown-at-once` はコンポーネント、`persists` は統合テストで確かめる

### Review Checkpoint: Batch 4

- [x] この Batch の criteria の受け入れテストがすべて通る
- [x] `pnpm check` 通過
- [ ] 軽い検査と、`pnpm quality:changed --base <Batch 1 の開始時の HEAD> --no-shadow` が通過（区切り）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 5: セッション作成

### Step 5-1. 作成画面で選ぶ

- [ ] 完了

- 満たす criteria: `sessions.channel-template.select.create`（あわせて `select.default`・`error.load-failed` の作成画面の分）
- 対象ファイル: `src/app/(main)/sessions/new/{page.tsx,schema.ts,adapter.ts,sessionDraft.ts}`、`_components/{SessionFormContainer,SessionForm,OtherSection}.tsx`、そのテストと Story、`createSessionTransaction.integration.test.ts`
- 変更内容: 自分のテンプレートを読んで欄を出す。書きかけの保存（`sessionDraft.ts`）から戻したテンプレートが消えていれば標準に戻す。送信の直前に消えたときは作成を止め、選び直しを促す。`OtherSection` は契約待ちが1件あり、行を触ると契約とテストが要るので、欄は別の部品 `ChannelTemplateField.tsx` にして触る行を減らし、それでも動く分の契約はこの Step で書く

### Review Checkpoint: Batch 5

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] 軽い検査が通過。区切りでまとめる（区切り: Batch 6）
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 6: 削除の確認と、1本目の PR

### Step 6-1. 削除の確認に件数を出す

- [ ] 完了

- 満たす criteria: `sessions.channel-template.delete.used-count`
- 対象ファイル: `src/app/(main)/settings/channel-templates/{adapter,viewModel,interface}.ts`、`_components/{DeleteTemplateDialog,TemplateEditor}.tsx`、Story、テスト

### Step 6-2. 最終確認

- [ ] 完了

- 満たす criteria: なし
- 変更内容: 1本目で足したファイルどうしの重複を見る。`requirements-sessions-detail`・`-new` から紐付けの文書へリンクを足す。移行の記録を分岐点の1件にまとめ、`pnpm e2e:ledger:check` を流す。PR を作り、データの流れが変わるので `/pr-artifact` で構成図を付ける

### Review Checkpoint: Batch 6

- [ ] 紐付けの active な criteria すべてに受け入れテストがある
- [ ] `pnpm check` 通過
- [ ] 軽い検査と、`pnpm quality:changed --base <Batch 5 の開始時の HEAD> --no-shadow` が通過（区切り）
- [ ] `/review-diff` 実行（必須）
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 7: 共有の DB と ID

### Step 7-1. マイグレーションと型

- [ ] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `supabase/migrations/<番号>_share_channel_templates.sql`、`src/db/types.ts`、`environmentCatalogExpected.ts`、fixture の後始末（参照先が `discord_channel_templates` なので要るかを確かめる）
- 変更内容: `gen_random_bytes` は Supabase では `extensions` スキーマにあり、このリポジトリではまだ使っていないので、最初に専用の DB で呼べることを確かめる。表と、共有を始める RPC・内容を返す RPC。本人は自分の行を読めて消せる（RLS）。行を作れるのは RPC だけ

### Step 7-2. 権限と不変条件

- [ ] 完了

- 満たす criteria: `profile.channel-templates-share.access.owner-only`、`profile.channel-templates-share.access.shared-only`、`profile.channel-templates-share.rule.stop`、`profile.channel-templates-share.rule.latest-content`、`profile.channel-templates-share.limit.unguessable`
- 対象ファイル: `src/app/(main)/settings/channel-templates/__tests__/channelTemplateShare.integration.test.ts` と台帳の登録

### Step 7-3. ID とリンクの読み取り

- [ ] 完了

- 満たす criteria: `profile.channel-templates-share.import.id-format`
- 対象ファイル: `src/lib/channelTemplates/shareId.ts` とテスト

### Review Checkpoint: Batch 7

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] 軽い検査が通過。区切りでまとめる（区切り: Batch 9）
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 8: 共有する画面

### Step 8-1. 共有のモーダルと「共有中」の札

- [ ] 完了

- 満たす criteria: `profile.channel-templates-share.publish.start`、`profile.channel-templates-share.publish.badge`、`profile.channel-templates-share.error.publish-failed`
- 対象ファイル: `src/app/(main)/settings/channel-templates/{actions,adapter,viewModel,interface}.ts`、`__mocks__/actions.ts`、`_components/{ShareTemplateDialog,CopyField}.tsx` と Story、`TemplateEditor.tsx`、`TemplateList.tsx`
- 変更内容: リンクと ID のコピーのボタンは同じ幅にし、成功したらチェックマークと成功の色に変える

### Review Checkpoint: Batch 8

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] 軽い検査が通過。区切りでまとめる（区切り: Batch 9）
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 9: 取り込む画面と、2本目の PR

### Step 9-1. 内容を見て取り込む

- [ ] 完了

- 満たす criteria: `profile.channel-templates-share.access.guest-login-required`、`profile.channel-templates-share.import.preview`、`profile.channel-templates-share.import.add`、`profile.channel-templates-share.rule.copy-independent`、`profile.channel-templates-share.error.not-found`、`profile.channel-templates-share.error.limit-reached`、`profile.channel-templates-share.error.import-failed`
- 対象ファイル: `searchParams.ts`、`actions.ts`、`schema.ts`、`_components/ImportTemplateDialog.tsx`（ID の入力は React Hook Form と Zod）と Story、`TemplateList.tsx`、テスト

### Step 9-2. 最終確認

- [ ] 完了

- 満たす criteria: なし
- 変更内容: Batch 6 と同じ確認をし、この計画書を消して PR を作る

### Review Checkpoint: Batch 9

- [ ] 共有の active な criteria すべてに受け入れテストがある
- [ ] `pnpm check` 通過
- [ ] 軽い検査と、`pnpm quality:changed --base <Batch 7 の開始時の HEAD> --no-shadow` が通過（区切り）
- [ ] `/review-diff` 実行（必須）
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

---

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---------|------|
| `supabase/migrations/<番号>_add_session_channel_templates.sql` | 紐付けの表・列・RPC |
| `supabase/migrations/<番号>_share_channel_templates.sql` | 共有の表・RPC |
| `src/lib/channelTemplates/templateChoices.ts` | 選ぶ欄の候補と要約 |
| `src/lib/channelTemplates/shareId.ts` | ID の表記の統一、リンクからの読み取り |
| `src/app/(main)/sessions/[id]/_components/ChannelTemplateSection/` | 詳細の節 |
| `src/app/(main)/sessions/new/_components/ChannelTemplateField.tsx` | 作成画面の欄 |
| `src/app/(main)/settings/channel-templates/_components/ShareTemplateDialog.tsx`・`CopyField.tsx`・`ImportTemplateDialog.tsx` | 共有と取り込み |
| 上の部品の Story とテスト、統合テスト2本 | 受け入れテスト |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `src/workers/discord-bot/channels/`・`commands/channels.ts` | 紐付けの利用、名前の記録と返信 |
| `src/app/(main)/sessions/[id]/`・`new/` | 読み書きと欄 |
| `src/app/(main)/settings/channel-templates/` | 削除の件数、共有、取り込み |
| `src/components/elements/select/` | グループと説明 |
| `src/db/types.ts`・`scripts/e2e/environmentCatalogExpected.ts`・`e2e/fixtures/`・`e2e/ledger/` | DB と台帳の追随 |
| `.claude/requirements/` | 既存の約束の置き換えとリンク |

## 検証方法

### 自動テスト

```bash
pnpm quality:changed --base $(git merge-base origin/develop HEAD) --no-shadow
```

全件の検査は develop の6時間ごとの全件で確かめる。

### 手動テスト

- [ ] 2つの画面を Storybook の PC とスマホの幅で開き、モックと見比べる
- [ ] リリース後に、実際の Discord で `/channels` をテンプレート省略で実行し、紐付けた構成でできることを確かめる（本番の Bot が要るため、ユーザーに頼む）
