# Googleログインとアカウントの連携

## Context

ログイン方法に Google を足し、あとから Discord・Google のもう一方を連携できるようにする。Discord の連携が前提でなくなるので、アプリ設定・Bot・セッションのチャンネル構成の表示も「未連携」を扱えるようにする。

- 画面モック: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 （`LoginGoogle`・`AppSettingsGoogle`・`LoginGoogleMobile`・`DialogsAccount`・`AppSettings`・`SessionDiscordUnlinked`）。2027-01-01 20:46 JST に承認。`SessionDiscordUnlinked` と「前回」の札は 21:27 JST に承認

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| PR の分け方 | 3本に分ける（A: Batch 1〜3、B: Batch 4〜5、C: Batch 6）。本番には3本と Supabase・Google の設定がそろってから出す | 1本では差分が大きく、レビューと CI の原因追いが難しい |
| 認証の入口 | `useDiscordAuth` を `useLogin` に置き換え、`login(provider, returnTo)` にする。ヘッダー・クイック操作・ランディングは認証を直接始めず、ログインの案内を開く | 方法を選ぶ所を1か所にする |
| 別ウィンドウの見分け | `window.name` をやめ、始めるときに書く Cookie `auth-flow`（番号・別ウィンドウか・目的・方法。期限は付けず、ブラウザーを閉じると消える）で決める。コールバックが読んで消す | COOP でつながりが切れても動く。`redirectTo` に印を付けると Supabase の許可の設定に左右される |
| 閉じたことの検知 | `popup.closed` の見張りは残すが、閉じたと見えても戻り先は忘れない。遅れて届いた成功は、番号が自分のものなら受け取る | COOP で `closed` が早く true になっても、ログインの結果を失わない |
| Discord の名前・画像 | `user_metadata` でなく、Discord の identity の `identity_data` から読む | `user_metadata` は最後に使った方法の値で上書きされる |
| Discord の番号の保存 | RPC `sync_current_user_discord_account()` が本人の identity から `users.discord_account_id` を書く。コールバックで、登録済みの人の認証のたびに呼ぶ | 連携でも、同じメールによる自動の連携でもそろう。値を呼び出し側から渡さないので他人の番号を入れられない |
| 未連携の人の登録 | `register_current_user` は、Discord の identity が無ければ受信オフ・未回答で登録する | 連携したときに、今ある DM 通知の確認がそのまま開く |
| 別の方法でログイン | RPC `discard_current_unregistered_account()` が、`public.users` に行の無い本人の `auth.users` を消す。Server Action がサインアウトまで行う | 仮の記録がアカウントを占有し、あとから連携できなくなるのを防ぐ |
| 消すことと登録の競合 | `public.users.auth_user_id` には `auth.users` への外部キーが無い。消す側は本人の `auth.users` の行を `FOR UPDATE`、登録する側は `FOR KEY SHARE` で押さえ、行が無ければ登録を拒否する | 別のタブで消したあと、期限の残る JWT で登録すると、ログインできない利用者の行が残る |
| 前回の方法 | `localStorage` に、コールバックの画面がログイン成功のときに書く | サーバーに持つ理由が無い |
| 参加者の未連携 | RPC `get_unlinked_session_participants(p_session_id)` が、GM・主催者にだけ利用者の ID を返す | `discord_account_id` はほかの人から読めない列のままにする |

## 前提条件

- 要件定義書: `.claude/requirements/requirements-auth-providers.md`。意味の変わる既存の約束（`auth.login.landing`・`auth.login.header`・`auth.login.prompt-dismiss` など）は、変える Step で retired と新しい ID に置き換える
- 台帳と fixture: RPC 3つと Server Action 1つが新しい入口。RPC・Action の契約は Batch 1 と 3 で書く。統合テストの利用者は通知の fixture を使い、通知の fixture の利用者は Discord の identity を持たないので、未連携の側を確かめる。Discord の identity がある側は pgTAP（`supabase/tests/login_providers.test.sql`）で確かめる
- リモートの DB への適用: この計画では適用せず、リリースのときに `/release` で適用する。関数の追加と、同じ引数での置き換えだけなので、今の本番のコードは適用後も動く（今の本番の利用者は全員 Discord の identity を持ち、`register_current_user` の結果は変わらない）
- 本番の設定（ユーザーの作業、リリースの前）: Google Cloud の OAuth クライアント、Supabase の Google の有効化、manual linking の有効化
- CI の区切り: Batch 3（PR A）、Batch 5（PR B）、Batch 6（PR C）

---

## Batch 1: DB

### Step 1-1. マイグレーション

- [x] 完了

- 満たす criteria: なし（準備。Step 1-2 で確かめる）
- 対象ファイル: `supabase/migrations/<日時>_link_login_providers.sql`（上の RPC 2つと `register_current_user` の置き換え）、`supabase/config.toml`（`enable_manual_linking = true`）、`src/db/types.ts`、`scripts/e2e/environmentCatalogExpected.ts`
- 確かめ方: `pnpm e2e:environment:check`

### Step 1-2. DB の守り

- [x] 完了

- 満たす criteria: `auth.providers.discord-id-source`, `auth.providers.discord-id-sync`, `auth.providers.one-user-per-account`, `auth.providers.access-own-only`, `auth.providers.access-restart-own-unregistered`, `auth.providers.restart-frees-account`, `auth.providers.dm-off-unlinked`
- 対象ファイル: `supabase/tests/login_providers.test.sql`、`src/app/(main)/profile/__tests__/`（統合テスト）、`e2e/ledger/contracts/`・`scenarios/`

### Review Checkpoint: Batch 1

- [x] 手元の検査（区切りでまとめる。区切り: Batch 3）
- [x] `/review-diff` → 指摘修正 → コミット

## Batch 2: ログイン方法を選ぶ

### Step 2-1. 認証の開始とコールバック

- [x] 完了

- 満たす criteria: `auth.providers.login-google`, `auth.providers.login-progress-name`, `auth.providers.login-same-user`, `auth.providers.avatar-google-login`, `auth.providers.verified-email-same-user`
- 対象ファイル: `src/lib/authFlow.ts`（新規）、`src/lib/loginProvider.ts`（新規）、`src/lib/authResult.ts`、`src/hooks/useLogin.ts`（`useDiscordAuth.ts` を置き換え）、`src/store/loginPopup.ts`、`src/app/(auth)/auth/callback/route.ts`、`src/lib/supabase/discordAuth.ts`、`MainLayoutContent/`（`AuthPopupListener`・`useLoginPopup`・`LoginProgressDialog`）、`e2e/ledger/impact-rules.json`（フックのパス）、`src/lib/supabase/__mocks__/client.ts`

### Step 2-2. ログインの案内と入口

- [x] 完了

- 満たす criteria: `auth.providers.login-choices`, `auth.providers.login-header-opens-choices`, `auth.providers.login-landing-opens-choices`, `auth.providers.login-close`, `auth.providers.login-button-names`
- 対象ファイル: `src/components/blocks/AuthPrompt/`（`LoginChoices` を足す）、`src/components/elements/GoogleIcon/`、`DesktopHeader.tsx`、`GlobalHeader/index.tsx`、`SpeedDialPanel.tsx`、`src/app/_components/landing/`、`requirements-auth.md`
- 合わせて直すもの: ログインの案内を「あとで」で閉じているテスト（`src/`・`.storybook/tests/`・`e2e/`）、ランディングの「Discordでログイン」を見ているテストと契約（`e2e/ledger/contracts/landing.json`・`e2e/auth/landing.spec.ts`・`e2e/landing-guest.spec.ts`・`login-progress.spec.ts`）

### Step 2-3. 前回の札

- [ ] 完了

- 満たす criteria: `auth.providers.login-last-used`, `auth.providers.login-last-used-none`

### Review Checkpoint: Batch 2

- [x] 手元の検査（区切りでまとめる。区切り: Batch 3）
- [x] `/review-diff` → 指摘修正 → コミット

## Batch 3: 登録

### Step 3-1. Google での登録

- [x] 完了

- 満たす criteria: `auth.providers.signup-two-steps`, `auth.providers.signup-google-blank`, `auth.providers.signup-current-account`, `auth.providers.avatar-initial`, `auth.providers.dm-no-prompt-unlinked`
- 対象ファイル: `src/context/auth-context.tsx`、`src/app/(main)/layout.tsx`、`SignupModalWrapper.tsx`、`src/components/blocks/SignupModal/`

### Step 3-2. 別の方法でログイン

- [x] 完了

- 満たす criteria: `auth.providers.signup-restart`, `auth.providers.restart-failed`
- 対象ファイル: `SignupModal/actions.ts` と `__mocks__/actions.ts`、`SignupAccountRow.tsx`

### Review Checkpoint: Batch 3

- [x] 手元の検査
- [x] `/review-diff`（PR A の全体）→ 指摘修正 → コミット → push して PR の CI が通過（区切り）

## Batch 4: 連携

### Step 4-1. 連携を始めて戻る

- [x] 完了

- 満たす criteria: `auth.providers.link-start`, `auth.providers.link-progress`, `auth.providers.link-done`, `auth.providers.link-cancel`, `auth.providers.link-conflict`, `auth.providers.link-failed`, `auth.providers.link-error-announced`, `auth.providers.avatar-after-link`, `auth.providers.dm-after-link`
- 対象ファイル: `src/app/(main)/settings/_components/useLinkAccount.ts`、コールバック、`AuthPopupListener`、`scripts/e2e/extractors/trustedCalls.ts` と `callbackExternalAuth.test.ts`（`linkIdentity` を `signInWithOAuth` と同じ外部の認証として扱う。足さないと、追えない操作が増える）

### Step 4-2. アプリ設定

- [x] 完了

- 満たす criteria: `auth.providers.link-list`, `auth.providers.group-contents`, `auth.providers.group-account`, `auth.providers.group-channels-unlinked`, `auth.providers.group-link-start`, `auth.providers.dm-unlinked`, `auth.providers.dm-unlinked-reason`, `auth.providers.link-focus`
- 対象ファイル: `src/app/(main)/settings/`、`requirements-settings.md`、`requirements-auth.md`

### Review Checkpoint: Batch 4

- [ ] 手元の検査（区切りでまとめる。区切り: Batch 5）
- [ ] `/review-diff` → 指摘修正 → コミット

## Batch 5: Bot と規約

### Step 5-1. Bot の返事と規約・ポリシー

- [ ] 完了

- 満たす criteria: `auth.providers.bot-unlinked`
- 参加者の「権限を付けられなかった参加者」の行は触らない（`/channels` で作る前の確認の機能が名前の表示に置き換える）。直すのは、実行した本人が未連携のときの文だけ
- 対象ファイル: `src/workers/discord-bot/commands/`、`src/workers/discord-bot/channels/service.ts`、`src/app/**/privacy/`・`terms/`（改定日はリリースの日に直す）、`requirements-privacy.md`・`requirements-terms.md`・`requirements-discord*.md`

### Review Checkpoint: Batch 5

- [ ] 手元の検査
- [ ] `/review-diff`（PR B の全体）→ 指摘修正 → コミット → push して PR の CI が通過（区切り）

## Batch 6: チャンネル構成を選ぶところの注意

### Step 6-1. 未連携の表示

- [ ] 完了

- 満たす criteria: `auth.providers.access-unlinked-participants`, `auth.providers.session-unlinked-notice`, `auth.providers.session-unlinked-none`
- 対象ファイル: マイグレーション（`get_unlinked_session_participants`）、`src/app/(main)/sessions/[id]/`（adapter・viewModel・`_components/ChannelTemplateSection/`）

### Review Checkpoint: Batch 6

- [ ] 手元の検査
- [ ] `/review-diff`（最終）→ 指摘修正 → コミット → push して PR の CI が通過（区切り）

---

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---------|------|
| `supabase/migrations/<日時>_link_login_providers.sql` | RPC |
| `src/lib/authFlow.ts` | 認証を始めたときの Cookie の読み書き |
| `src/lib/loginProvider.ts` | ログイン方法の一覧と名前 |
| `src/hooks/useLogin.ts` | ログインを始める |
| `src/app/(main)/settings/_components/useLinkAccount.ts` | 連携を始める |
| `src/components/elements/GoogleIcon/` | Google のマーク |

### 変更ファイル

各 Step の対象ファイルを参照。

## 検証方法

### 自動テスト

- 手元: `pnpm check`・`pnpm typecheck`・`pnpm check:deps`・`pnpm check:unused`・`pnpm check:unused-prod`・変えたところのテスト
- 手元に残す検査: `pnpm test:e2e:shared-seed:local --spec e2e/guest-prompt.spec.ts`・`e2e/landing-guest.spec.ts`（ログインの案内の文言と操作を確かめているため）
- 全体: PR の CI と、develop の6時間ごとの全件（手元では流さない）

### 手動テスト（本番の設定のあと、ユーザーかリリースの担当）

- [ ] PC・スマホで Google の認証が終わり、元の画面に戻る（別ウィンドウの実物の動きは鍵が無いと確かめられない）
- [ ] 連携と、別の登録で使われているときのエラー
