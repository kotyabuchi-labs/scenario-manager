# 認証・初回ログインとDiscord DM通知の受信設定 実装計画

## Context

Discord認証とプロフィール登録は動いているが、登録は2手順で終わり、DM通知への回答と設定のUIが無い。DBには `discord_dm_enabled`（初期値 false）と `discord_dm_answered_at`（初期値 null）がある。取得失敗を未登録と扱うコード、登録完了時に空の userId をセットするコード、Botが候補作成時の古い設定を送信に使うコードもある。これらを確定した要件に合わせて直す。

- 正本: [認証・初回ログイン](../../.claude/requirements/requirements-auth.md)、[プロフィール設定](../../.claude/requirements/requirements-profile.md)、[利用者のページ](../../.claude/requirements/requirements-users.md) の公開範囲。[通知](../../.claude/requirements/requirements-notifications.md) はアプリ内通知の正本。
- 画面: [Claude Artifact](https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92)。リポジトリの `docs/designs/mocks/シナプレ管理くん 画面モック（フロストトーン）-project.zip`（今回の SHA-256 `47EDA6143597B82C977045F3E7D9E7152FB80FA34A05D4168148B36E240BBE9A`）から `DialogsAccount.dc.html`、`DialogsDiscordDM.dc.html`、`Profile.dc.html` を参照する。ZIPは計画作成時点では未追跡ファイル。実装者の作業ツリーになければ同じ版を用意する。
- Issue: [#38](https://github.com/kotyabuchi-labs/scenario-manager/issues/38) のDM確認・設定・送信時同意確認、[#217](https://github.com/kotyabuchi-labs/scenario-manager/issues/217) の認証遷移とエラー、[#218](https://github.com/kotyabuchi-labs/scenario-manager/issues/218) の利用者取得失敗、[#191](https://github.com/kotyabuchi-labs/scenario-manager/issues/191) のユーザーID、[#193](https://github.com/kotyabuchi-labs/scenario-manager/issues/193) の個人情報、[#196](https://github.com/kotyabuchi-labs/scenario-manager/issues/196) の使用可否確認、[#207](https://github.com/kotyabuchi-labs/scenario-manager/issues/207) の初回登録の権限、[#199](https://github.com/kotyabuchi-labs/scenario-manager/issues/199) の関連する受け入れテストを本計画の範囲で扱う。#171 の戻り先との既存契約を維持する。

### 画面の照合箇所

| モック | 実装・比較箇所 |
|---|---|
| DialogsAccount | ログイン案内、基本情報・追加情報の進捗、閉じられない登録モーダル（幅600相当）、完了の表示（モックは幅440相当） |
| DialogsDiscordDM | 3/3 の通知、既存利用者用「Discordの通知」（いずれも幅600相当）。同じ説明3項目、注意書き、受け取らない／受け取る。新規だけ左に戻る。 |
| Profile | プレビューと編集の既存2領域、プロフィールの下・アカウント表示の上に「通知」節、説明とDMスイッチ。 |

モックのユーザーID説明（3〜20文字）、画像選択UI、好きなシステム入力は確定要件との差がある。IDは2〜32文字、半角英数・アンダースコア・ドット。アバターはDiscord由来で編集不可、好きなシステムは planned（#23）。入力項目・遷移・失敗状態は確定要件の記述を優先し、色や影は現行の各テーマのトークンでモックに合わせる。PCとスマホの既存レイアウトは維持する。

## 決定事項

| 項目 | 方針 | 理由 |
|---|---|---|
| 認証後の状態 | 共通の本人取得アダプタを用い、未認証・取得中・未登録・登録済み・取得失敗を区別する。登録済み状態には必要最小限の本人データを載せる | 取得失敗を未登録扱いする現在の3箇所（callback・layout・AuthProvider）を解消する |
| 認証成功の通知 | 現行のPCポップアップ／SP同一タブを維持する。進行中のログインを示すランダムな要求IDをタブ単位で保持し、結果を同じ要求にだけ適用する。開く前のURLを共通の検証で保持し、成功・取消・失敗を明示する | BroadcastChannel は全同一オリジンタブに配送される。無関係なタブの戻り先や認証状況を書き換えないため |
| 既存利用者のDM確認の起点 | DiscordのOAuth code交換が成功した場合にだけ、本人Auth IDと検証済みJWTの session_id に紐づく署名付きの HttpOnly・SameSite=Lax・Secure（HTTPS）Cookieを発行する。共通レイアウトが現在の認証セッションとの一致とDBの未回答を検証して表示する。Cookieの有効期限はセッションの継続を妨げない範囲とし、回答済み・サインアウト・違うセッションでは無効化する | 既ログイン中の未回答者を公開時に中断せず、再読み込みでも確認を消失させず、SIGNED_IN/TOKEN_REFRESHEDや通常のリダイレクトをOAuth成功扱いしないため。署名検証用のサーバー専用鍵を1つ用意し、Web Cryptoを利用する |
| 取得失敗時の確認起点 | code交換後に本人行の取得に失敗しても、検証済みセッションに結び付いたOAuth成功の事実だけを記録する。取得の再試行が登録済み・未回答を確認して初めて既存用ダイアログを出す | #218 の再試行を新規ログインのやり直しにせず、誤表示を避ける |
| 同意の保存 | 新規登録は明示した真偽値と回答日時を含む1行のINSERT。既存用回答は未回答かつ本人を条件に1つのSQL文で更新し、更新なしは取得失敗・未認証・回答済みを分ける。設定画面では回答済みかを問わず本人の設定と回答日時を1文で更新する。すべての保存は表示時の本人Auth ID・セッション識別子をサーバー・RPC双方で現在の検証済みsub/session_idと比較し、不一致では更新せず古い画面を破棄する | 同時回答は先勝ち、設定変更は明示的な別操作。拒否でも回答済みになり、片方の列だけ保存されない |
| DBの公開範囲 | `users` の一般ロールの表単位SELECTを外し、公開列だけの列GRANTにする。本人だけが取得する列は対象利用者IDを引数に取らない本人専用RPC、本人与信の判定は既存 `current_app_user_id()` と必要最小限の本人行RPCへ寄せる。公開画面・埋め込みSELECT・型は公開列の明示指定に移行する | 行RLSだけでは公開プロフィールの行に含まれる秘密列を守れない（#193）。既存の公開プロフィールや参加者表示を壊さず、物理テーブルを増やさずに守る |
| DBの登録・更新権限 | 登録は本人限定の `register_current_user` RPC に一本化し、一般利用者の直接INSERT権限を撤回する。DBの `auth.uid()` に紐づく信頼できる `auth.identities` の Discord identity からDiscord IDを確定し、権限はサーバー既定の MEMBER。クライアントの任意ID/metadataは信用しない。DM更新は初回答専用と設定更新専用のRPCに分け、直接UPDATE列には追加しない | #207 とDMの同時・他人更新への保証。SECURITY DEFINER は schema修飾、固定search_path、必要なEXECUTEだけ公開し、直接JWTで検証する |
| 入力チェック | 初回とプロフィールのユーザーID・名前・長さスキーマを共通化し、DB CHECKと一意制約で同じ境界を保証する。使用可否は合法値のblur時に問い合わせ、結果は現在の値と照合する | 1箇所では保証しないバグ、blur競合、登録時に他人がIDを取得した場合を避ける。既存データに規則違反がないか検査してから制約を検証する |
| 完了と状態更新 | 保存の返却値から実在の利用者ID・表示名・アバターを受け取り、完了画面の「はじめる」で本人状態を更新し、現在のルートをrefreshする | 空IDやDiscord側の初期名でヘッダー・マイページを壊さない。登録完了画面をサーバーの再検証で先に消さない |
| 既存Discord宛先・画像 | 旧登録権限で作られた宛先もauth.identitiesの本人Discord identityと照合してから送信する。公開imageは当人ULIDの内部パスまたはnullに限定し、既存のDiscord IDを含む外部URLを検出して承認された適用時にnull化する。取得失敗では安全な前画像か代替表示にし、次のOAuthログインで再取得する | 秘密列のSELECTを閉じても公開画像URLの識別子が残り得ること、候補と送信先に同じ誤IDが残り得ることを防ぐ。 |
| UI | 現行Modal、Button、FormField、Switch、PandaCSSトークンを再利用。3手順＋完了を区別し、新規と既存の共通説明だけ共有する。本人設定のSwitchは独立の楽観的更新と保存中の二重操作防止 | 同じ説明・エラーで表示差をなくし、プロフィールフォームの未保存値を守る |
| Bot | 候補時とDMチャンネル取得前に加え、チャンネル取得後の本文POST直前にアプリ利用者IDをキーに本人の信頼できるDiscord identityと保存宛先の一致、その時点の設定・回答を確認する。未回答・オフ・取得失敗・不一致・欠落・宛先変化は送信しない。追加DB呼び出しを実際のサブリクエスト予算に入れる | 候補作成後やDMチャンネル取得中にオフへ切り替えた人への誤送信を防ぐ。最後の照会と本文POSTの開始の間の不可避な競合を最小限にし、POSTが開始された後は取り消せないことを運用上共有する |
| 範囲外 | Google認証、好きなシステム、画像アップロード、アプリ内通知の変更、チャンネル管理、Botの他の配送設定やCron本番有効化、プロフィールの独立した未実装要件 | 今回の要件と関係する範囲に限定する |

## 先行して実装した範囲

初回ログインの3手順目（DM通知の同意）と、プロフィール設定の「Discord DM通知」スイッチを、2026-12-23 に下の Batch から切り出して先に実装した。各 Batch では、済んだものを作り直さず、残りだけを行う。

| Batch | 済んだこと | 残り |
|---|---|---|
| 5 | 本人の行を返すRPC `get_current_user` と統合テスト | 取得失敗と未登録を画面で分けること（Batch 11） |
| 6・7 | 本人IDの解決を `get_current_user` へ移行 | なし |
| 8 | 公開する列だけの型 `PublicUserRow` と、利用者ページの列の指定 | 利用者ページの criteria の受け入れテスト |
| 9 | セッション参加者の埋め込みを必要な4列に限定 | なし |
| 10 | プロフィール・共通レイアウト・callback・AuthProvider の本人取得をRPCへ移行 | 更新側の統合テスト |
| 17 | 保存する画像を、アプリに写した本人のアイコンのパスか未設定だけにする（登録・ログイン時の取り直し） | なし |
| 18 | 公開しない4列の SELECT の撤回と、取得・絞り込み・埋め込みの拒否の統合テスト。`users.image` の既存の値の整理と CHECK（#193） | リモートの DB への適用。その前に、未設定になる件数と、`user_id` が ULID でない行が無いことを確かめる |
| 14 | 登録RPC `register_current_user`（Discord ID は `auth.identities` から決める。identity が無い人は従来どおり null で登録する） | 入力CHECK、session_id の照合、統合テスト |
| 15 | 設定更新RPC `set_current_user_discord_dm` と、保存・未ログイン・本人以外・不正な値・原子性の統合テスト（5件） | 初回答のRPC、session_id の照合、未回答ならオフの CHECK、並行した回答のテスト。`auth.dm.save-accept`・`save-decline`・`atomic-answer` は登録側と既存利用者のダイアログの統合テストがそろってから結ぶ |
| 23 | 通知欄の表示と、本人RPCで読んだ設定の受け渡し | 画面の本人・session の受け渡し |
| 24 | 即保存・保存中・失敗・プロフィールの下書きの保持、再表示後も設定が残ることの isolated テスト | 古い設定画面から別のアカウントで送ったときの拒否と、その統合テスト |
| 25 | 3手順の進捗・フッター・Story | なし |
| 26 | 3手順への切替、明示の回答の保存、直接INSERTの権限の撤回、behavior の受け入れテスト | session_id の照合、統合テスト（`auth.signup.atomic-registration`、`profile.access.signup-requires-login`、`profile.access.signup-own-account`、`profile.account.one-per-login`） |
| 28 | 新規登録側の説明と注意書き | 既存利用者のダイアログとの共通化 |

- 統合テストは、未登録の利用者を作れる fixture（Batch 1〜2）ができてから書く。それまでは、専用のローカルDBで登録・拒否・重複・直接INSERTの拒否を手動で確かめた結果だけがある。
- 注意書きの「設定の「通知」で切り替えられます」は、先行して作ったスイッチと一緒に公開すれば事実と合う。
- マイグレーションを適用すると、切替前のアプリは利用者の情報を読めず、ログイン中の画面と新規登録が動かなくなる。適用とアプリのデプロイは続けて行う。

## 前提条件

- 要件定義書のactive IDを下の各Stepに列挙する。旧 `profile.signup.skip` は retired、好きなシステムは planned のまま。作業中の `criteria-pending/`、`migrations.json` は計画開始時点の要件変更分を保持する。
- 台帳・fixtureはBatch 1〜4で準備する。入口の契約・case・bindingは後述の表のStepで作り、現行の関係するcaseを残す。新規UIのStorybook、モック、page objectは対応Stepで作る。
- 環境は専用ローカルSupabaseとStorybook。新規のサーバー専用Cookie署名鍵をローカル／CIの隔離環境でランタイムに供給し、本番への配備時は安全なsecretとして設定する。キーやJWTをリポジトリ・ログ・証跡に書かない。dev/prodとも鍵が欠けた場合は既存利用者に無根拠な確認を出さず、設定エラーと再試行を扱う。
- DB変更はマイグレーションファイル・生成型をローカルで検証する。本番では途中に適用せず、全体完成後に適用対象と型差分をユーザー確認し、1回にまとめて適用する。列のGRANTを撤回すると旧アプリのSELECT、旧登録INSERTが失敗するため、旧ビルドが利用される状態を挟まないリリースの手順を最終Batchで確定する（必要なら短いメンテナンス枠。現行のBotのCronは別Issue）。
- ゲートの準備区切りはBatch 1〜4をBatch 4、Batch 5〜7をBatch 7でまとめる（最大4・3 Batch）。criteria Batchは個別ゲート、単独の準備Batchも個別ゲートを実施する。分割数が多く、品質ゲートの全件実行（台帳・fixture変更時）には相応の時間がかかる。各BatchはTDDで1 criteria ずつ進め、Redの根拠、必要層のテスト、台帳との結び付けを残す。
- 各Batchの見積もりには実装・テスト・モック・カタログ等の明示対象と台帳の変更枠を含む。台帳5枠の通常内訳は contract、scenario、inventory.generated、criteria-pending、surface-pending（該当するものだけ）。pending-baseline/surface-migration/追加テスト等が必要な場合は同枠の未使用分を使い、実装・テスト・意味のある台帳差分を計上し、機械的に生成される全行の大規模な差分は計画の実装行見積もりから区別する。準備と接続を分けた箇所は先行Batchで部品・試験・権限移行の足場を確定し、未接続操作を公開画面へ出さず、criteriaの実ルートでの合格は接続Batchに帰属する。3手順切替は分割しない（台帳7枠を予約）。

### 台帳の入口・fixture対応表

`surface-pending.json` の計画時点の文字列照合では、SignupModal関係0、profile関係28、AuthPrompt関係11、landing関係3、DesktopHeader/GlobalHeader関係0。未抽出の入口があるため、この数は上限ではない。実装前に該当ファイルの owner/route/surface のbindingを列挙し、変更行にかかる既存不足も同時に契約化する。認証共通レイアウトの変更で広く展開される場合、同一動作を実証するfixture・case・bindingを追加し、無関係な画面の既存不足を隠さない。

| 入口（新設・変更） | 契約・caseを書くStepと観点 |
|---|---|
| /auth/callback のGET・OAuth開始・結果・戻り先・ログイン案内 | Batch 19〜20。既存 landing/guest-entry-login-prompts契約、PC/SP成功・取消・失敗、要求ID・戻り先、署名マーカー |
| 本人行RPC・登録RPC・初回答RPC・設定更新RPC・公開権限 | Batch 5、14〜18、26。本人成功、未認証・他人拒否、DB原子性・競合・公開列の独立反例 |
| 本人取得・公開画面のアダプタ | Batch 6〜11、17〜18。各既存contract・caseを保持。公開プロフィール、セッション履歴・集計、参加者、フィードバック、通知、ホーム |
| SignupModalユーザーID使用可否・フォーム・登録Action | Batch 12〜14、25〜28。合法値のblur、通信失敗・応答競合・重複、三手順の選択と完了・フォーカス |
| 共通レイアウトの既存DM確認 | Batch 21〜22、28。公開前の認証、OAuth成功後の状態、回答、同時回答・別人の保存拒否、A11y |
| /profile表示・Switchと設定Action | Batch 11、23〜24。取得失敗/未登録を同じURLで表示、即保存・再表示、失敗と下書き保持 |
| Botの送信入口 | Batch 16、29〜30。実DB integrationで本人identity照合・最新同意・本文POST・リクエスト予算。 |

新規 `auth-onboarding` fixture は anonymous、認証だけの未登録（Auth UUIDにアプリ行なし、Discord identityあり）、既存未回答、回答済み（オン・オフ）、別の登録済み利用者を別UUIDで用意する。既存actorのroleを活用し、必要な差分をfixtureの状態で表現する。実際のDB・Server Action・アクセス権の保証はintegration。ログイン成功のOAuth境界はcallbackのunit/routeテストでコード交換の成否と署名マーカーの発行を確かめ、その後のUIは本物の専用DBユーザー・認証Cookie＋専用fixtureで発行した同形式のマーカーを用いるisolatedで確かめる。実Discordを要求するテストは任意の手動検証のみ。

---

## Batch 1: 認証actorと所有journalの準備

見積もり 6 + 台帳1＝7 ファイル／実装・受け入れテスト等 250 行（台帳生成物の機械差分を除く）。

### Step 1-1. 未登録と回答状態のactor

- [ ] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: e2e/fixtures/actors.ts・fixtureSchema.ts・fixtureCleanup.ts・authState.ts、scripts/e2e/environmentProbe.ts・fixtureManifest.test.ts、e2e/ledger/fixtures.json
- 変更内容: 現行actor factoryを拡張する。未登録actorはアプリ行を作らず current_app_user_id がnullであることを照合する。登録済みactorは未回答・オン・オフを作り分け、異なる本人を所有journalに登録。新規登録が行うINSERTは事前予約した対象（サーバー側採番の場合は本人UUIDにつき唯一の行）を実行後に所有照合して記録し、途中失敗でもアプリ行→Authの順にcleanupする。テスト用Discord identityは専用ローカルDBのAuth schemaにだけ、所有確認したAuth UUIDと衝突しないprovider_idを設定する。専用DBの識別・接続情報確認後に既存のenvironment runnerのPSQL経路を利用し、共有環境・本番やユーザーmetadataを代理にしない。Auth行の削除でidentityが消えたことを確認する。既存actor factoryの挙動を保つ。 認証のみactorをschemaで明示し、appUserIdを捏造しない。未登録のAuth UIDに登録行が生成されたときは所有tag・唯一性を確認してjournalへ採用し、Auth UIDの一致を保ってcleanupする。未登録失敗、登録成功、別runの行が混在する反例を用意する。

### Review Checkpoint: Batch 1

- [ ] 準備の契約・fixture・関係するテストと既存の回帰テストが通る
- [ ] `pnpm check` 通過
- [ ] 区切りでまとめる（区切り: Batch 4）。`pnpm typecheck`・`pnpm test:e2e-tools`・関係する単体テスト・`pnpm e2e:ledger:check --base <Batch 1開始時のHEAD>` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 2: 統合試験のfixtureと実行証跡

見積もり 9 + 台帳1＝10 ファイル／実装・受け入れテスト等 330 行（台帳生成物の機械差分を除く）。

### Step 2-1. integrationのfixture種別と証跡の拡張

- [ ] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: scripts/e2e/integrationSchema.ts・integrationExpectations.ts・integrationExpectations.test.ts・evidence/vitest.ts、src/__tests__/helpers/integrationFixture.ts・integrationEvidence.ts・integrationRequest.ts、scripts/e2e/reporters/integration.test.ts・integrationVerificationReport.test.ts、e2e/ledger/fixtures.json
- 変更内容: 新しいauth-onboarding種別、認証のみのactorと登録済みのactorを分けて期待値・schema・実証レポートで照合する。未登録actorには所有Auth UUIDとアプリ行不存在、登録後には唯一の本人行を必要とする。ユーザーJWTと各actorの対応・bodyのassertion・登録失敗時cleanupを検証し、別actor/別runの証跡のすり替えを拒否。caseとverifiedFilesの追加は該当criteriaのBatchに置く。

### Review Checkpoint: Batch 2

- [ ] 準備の契約・fixture・関係するテストと既存の回帰テストが通る
- [ ] `pnpm check` 通過
- [ ] 区切りでまとめる（区切り: Batch 4）。`pnpm typecheck`・`pnpm test:e2e-tools`・関係する単体テスト・`pnpm e2e:ledger:check --base <Batch 1開始時のHEAD>` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 3: isolated試験のfixtureと実行証跡

見積もり 7 + 台帳1＝8 ファイル／実装・受け入れテスト等 300 行（台帳生成物の機械差分を除く）。

### Step 3-1. 実ブラウザのactor・case・所有資源照合

- [ ] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: e2e/fixtures/test.ts・authState.ts、scripts/e2e/scheduleCheckExpectations.ts・scheduleCheckEvidence.ts・scheduleCheckEvidence.test.ts・scheduleCheckExpectations.test.ts（存在しない場合は新設）、scripts/e2e/fixtureCheckEvidence.test.ts、e2e/ledger/fixtures.json
- 変更内容: 新caseとfixtureの対応、匿名/認証のみ/登録済み状態、共有Cookieの同一Caseタブ、操作actorの証跡を期待値とレポートの双方へ追加。登録前は Auth UUIDだけ、登録後はappUserIdを取得して所有journalへ追加、失敗時の不存在とcleanup、別Caseの資源が混在しても合格しないことを検証する。

### Review Checkpoint: Batch 3

- [ ] 準備の契約・fixture・関係するテストと既存の回帰テストが通る
- [ ] `pnpm check` 通過
- [ ] 区切りでまとめる（区切り: Batch 4）。`pnpm typecheck`・`pnpm test:e2e-tools`・関係する単体テスト・`pnpm e2e:ledger:check --base <Batch 1開始時のHEAD>` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 4: OAuth成功マーカーの環境と署名を準備

見積もり 8 + 台帳0〜2＝10 ファイル／実装・受け入れテスト等 280 行（台帳生成物の機械差分を除く）。

### Step 4-1. 実装とfixtureで同じセッション署名を使用

- [ ] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: src/lib/authOnboardingSession.ts（新規）・__tests__/authOnboardingSession.test.ts（新規）、.env.example、scripts/e2e/isolatedApp.ts・isolatedAppEnvironment.test.ts・environmentCredentials.ts、e2e/fixtures/authState.ts、Cloudflare設定/既存開発者向け環境説明の1ファイル
- 変更内容: サーバー専用環境変数 DISCORD_DM_PROMPT_SIGNING_KEY（256-bit以上のランダム鍵、base64url）を用いWeb Crypto HMACでsubと検証済みsession_idを署名する。ローカルの.env.local、隔離runのserver/fixtureに同じ一時鍵を注入、CloudflareはWorker secretで同名を設定。NEXT_PUBLIC／クライアントコード・ログ・証跡には渡さない。HttpOnly、SameSite=Lax、Secure（ローカルHTTPのみfalse）、Path=/、ブラウザセッションCookieとし、有効期限は認証セッションの継続と同等に扱い、session_idが変われば無効。アクセストークンの更新では同じsession_idを継続する。署名なし・不正署名・別人/別session・期限切れは不適格。Cookieの発行担当は成功callbackのみ、削除担当はログアウトと成功回答時（既回答はDBが権威）。鍵の欠落でCookieが発行できなければ再読込から新規発行せず、ログインを再試行する明示案内を返す。秘密を実際に持つfixtureの署名ヘルパーはテストrunner内だけで使用し、公開テスト用routeは作らない。

### Review Checkpoint: Batch 4

- [ ] 準備の契約・fixture・関係するテストと既存の回帰テストが通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 1開始時のHEAD> --no-shadow` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 5: 本人限定の読取RPCと型の準備

見積もり 5 + 台帳5＝10 ファイル／実装・受け入れテスト等 260 行（台帳生成物の機械差分を除く）。

### Step 5-1. 本人専用RPC

- [ ] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: supabase/migrations/<timestamp>_auth_self_read.sql（新規）、src/db/types.ts、scripts/e2e/environmentCatalogExpected.ts・environmentCatalog.test.ts、src/db/helpers.ts
- 変更内容: 本人取得専用RPCに対象本人を引数で渡さず、auth.uid()から必要な列を取り出す。未認証拒否、未登録null、取得エラーを区別。current_app_user_id()も再利用。固定search_path、schema修飾、PUBLIC/anon EXECUTE撤回、authenticated限定・service roleは必要なものだけ。SDKは生成型を使用。統合のRPC契約をここで置き、公開列の撤回は後の独立Batchにする。

### Review Checkpoint: Batch 5

- [ ] 準備の契約・fixture・関係するテストと既存の回帰テストが通る
- [ ] `pnpm check` 通過
- [ ] 区切りでまとめる（区切り: Batch 7）。`pnpm typecheck`・`pnpm test:e2e-tools`・関係する単体テスト・`pnpm e2e:ledger:check --base <Batch 5開始時のHEAD>` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 6: feedbackの本人ID解決を移行

見積もり 6 + 台帳5＝11 ファイル／実装・受け入れテスト等 280 行（台帳生成物の機械差分を除く）。

### Step 6-1. 本人の内部IDを解決する呼び出しを移行する

- [ ] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: src/db/helpers.ts、src/app/api/feedback/search/route.ts、src/app/(main)/feedback/actions.ts・FeedbackBrowseRoute.tsx・[id]/loadDetailViewModel.ts、src/components/blocks/FeedbackModal/actions.ts
- 変更内容: 本人IDの解決を current_app_user_id()／本人RPCへ置換し、運営権限・未認証・取得失敗を現行契約と照合。e2e/ledger/既存feedback契約の対象ケースを実行し、既存テストのmock変更が必要なら次の回帰用Batchで扱う。既存のdirect filtersが残る間は公開権限を撤回しない。

### Review Checkpoint: Batch 6

- [ ] 準備の契約・fixture・関係するテストと既存の回帰テストが通る
- [ ] `pnpm check` 通過
- [ ] 区切りでまとめる（区切り: Batch 7）。`pnpm typecheck`・`pnpm test:e2e-tools`・関係する単体テスト・`pnpm e2e:ledger:check --base <Batch 5開始時のHEAD>` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 7: home・scenariosの本人ID解決を移行

見積もり 7 + 台帳5＝12 ファイル／実装・受け入れテスト等 300 行（台帳生成物の機械差分を除く）。

### Step 7-1. ホーム及びシナリオの本人解決を移行する

- [ ] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: src/app/(main)/home/adapter.ts、src/app/(main)/scenarios/adapter.ts・[id]/adapter.ts、関係する既存テスト
- 変更内容: 本人取得の変更に合わせて取得する列を公開/本人の必要なものに絞り、client変数をそのままservice roleに置換しない。既存のホーム、シナリオ一覧と詳細のお気に入り・権限の動作を受け入れテストで再確認する。

### Review Checkpoint: Batch 7

- [ ] 準備の契約・fixture・関係するテストと既存の回帰テストが通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 5開始時のHEAD> --no-shadow` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 8: 公開用ユーザー型と利用者ページの修正

見積もり 7 + 台帳5＝12 ファイル／実装・受け入れテスト等 320 行（台帳生成物の機械差分を除く）。

### Step 8-1. 公開ユーザーの投影と型を移行する

- [ ] 完了

- 満たす criteria: `users.access.guest-can-view`、`users.access.edit-link-own-only`、`users.access.edit-link-opens-settings`、`users.access.history-readable-only`、`users.access.stats-readable-only`
- 対象ファイル: src/db/helpers.ts、src/app/(main)/users/[id]/adapter.ts・interface.ts・viewModel.ts、関係する既存テスト
- 変更内容: usersの秘密列4つを除く許可列を固定し、公開の User 型は生成型からPickして導く。公開画面で.select('*')を廃止し、ゲスト/本人/第三者の本文と公開プロフィールリンクを維持する。役割・公開可能な情報の仕様はrequirements-usersに従う。 users/[id]/adapter.ts の getUserPlayRecords と viewModel.ts を調べ、同一対象者の公開/非公開のセッションを混在させ、ゲスト・閲覧可能な本人・第三者ごとの一覧、GM/PL回数、システム集計を利用者ページで確認。

### Review Checkpoint: Batch 8

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 8開始時のHEAD> --no-shadow` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 9: セッション参加者JOINの公開列への置換

見積もり 6 + 台帳5＝11 ファイル／実装・受け入れテスト等 300 行（台帳生成物の機械差分を除く）。

### Step 9-1. セッション参加者など公開JOINを移行する

- [ ] 完了

- 満たす criteria: なし（準備と回帰）
- 対象ファイル: src/app/(main)/sessions/[id]/adapter.ts、src/app/(main)/sessions/interface.ts、関連sessionテスト・mockデータ
- 変更内容: session_participants(*, users(*))のusers側を許可列だけに置換する。型と変換を合わせてプロフィールに必要な列を欠かさない。既存の明示的なuser:users(nickname,image...)等、フィードバック、通知・募集を含む関連埋め込みSELECTを rg で調査し、列権限撤回後も公開取得できることを確認する。 旧 UserRow の全列mock／型を公開型と合わせて変更する。フィードバック、募集、通知の明示列を実JWTで確認。

### Review Checkpoint: Batch 9

- [ ] 準備の契約・fixture・関係するテストと既存の回帰テストが通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 9開始時のHEAD> --no-shadow` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 10: プロフィール・共通レイアウトの本人取得経路を移行

見積もり 10 + 台帳5＝15 ファイル／実装・受け入れテスト等 420 行（台帳生成物の機械差分を除く）。

### Step 10-1. 本人取得と更新をRPC経由に置換

- [ ] 完了

- 満たす criteria: `profile.access.update-requires-login`、`profile.access.update-own-only`、`profile.access.account-fields-locked`
- 対象ファイル: src/app/(main)/profile/adapter.ts・actions.ts、src/context/auth-context.tsx、src/app/(main)/layout.tsx、src/app/(auth)/auth/callback/route.ts、関係する既存mockテスト、src/app/(main)/profile/__tests__/updateProfile.integration.test.ts（新規）、scripts/e2e/db-test-files.json・integrationExpectations.test.ts・testClassification.test.ts
- 変更内容: 秘密列を読む本人取得・filter・更新後.select()を本人専用RPC・公開列指定へ移行。直接更新は本人の公開フォーム列だけに制限済みのgrantとRLSをJWTで確認し、他人・役割等は拒否される。旧登録INSERTは最終切替まで現行の未回答登録に使うので、この段階では撤回しない。ユーザーIDの事前重複確認を通った後にUPDATEが一意制約違反（23505）になった場合、users_user_name_unique の違反だけを「このユーザーIDは既に使用されています」に変換し、他のDBエラーは汎用文言を返す。UI分岐は次Batch、重複表示の受け入れ試験はStep 12-1。本人JWTによる権限試験は新しいintegration caseにsatisfiesとverifiedFilesを登録し、db-test-files.jsonとintegrationExpectations.test.tsの条件数・testClassification.test.tsの実ファイル数を同時に更新する。

### Review Checkpoint: Batch 10

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 10開始時のHEAD> --no-shadow` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 11: 認証後の本人状態・プロフィールURLの表示

見積もり 8 + 台帳5＝13 ファイル／実装・受け入れテスト等 340 行（台帳生成物の機械差分を除く）。

### Step 11-1. 取得結果の状態と再試行を共通化

- [ ] 完了

- 満たす criteria: `auth.access.guest-no-onboarding`、`auth.return.registered`、`auth.signup.open`、`auth.signup.lookup-failure`
- 対象ファイル: src/context/auth-context.tsx、src/app/(main)/layout.tsx、src/app/(main)/profile/viewModel.ts・page.tsx、src/app/(main)/_components/SignupModalWrapper.tsx・MainLayoutContent/MainLayoutContent.tsx、既存/新規の本人状態テストとStorybook（2ファイル）
- 変更内容: 認証のみ・登録済み・取得失敗を区別する。/profile?…#… を含め、未登録と取得エラーをredirect('/')しない。未登録は同じURLで共通登録モーダルを開く、取得失敗は両モーダルを閉じたまま表示して再試行する（登録済み/未登録どちらにも正しく復帰）。登録済みだけ編集画面。非同期取得結果を本人とsession識別子に結び、アカウント変更なら古いデータとフォームを破棄する。PC/SPの別actor、実URL保持、通常の未認証/登録済みをテストする。

### Review Checkpoint: Batch 11

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 11開始時のHEAD> --no-shadow` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 12: 新旧プロフィールの入力規則を統一する

見積もり 10 + 台帳5＝15 ファイル／実装・受け入れテスト等 420 行（台帳生成物の機械差分を除く）。

### Step 12-1. 共有スキーマと既存fixture・E2Eの修正

- [ ] 完了

- 満たす criteria: `profile.input.field-error`、`profile.input.nickname-error-messages`、`profile.input.user-name-error-messages`、`profile.input.bio-error-message`、`profile.input.user-name-taken`
- 対象ファイル: src/lib/profileSchema.ts（新規）、src/components/blocks/SignupModal/schema.ts、src/app/(main)/profile/_components/schema.ts・ProfileBasicSection.tsx、src/__tests__/helpers/fixtures.ts、e2e/auth/profile-edit.spec.ts、双方schema.test.ts（2ファイル）、src/app/(main)/profile/__tests__/updateProfile.integration.test.ts、scripts/e2e/integrationExpectations.test.ts
- 変更内容: 2〜32文字のID、半角英数と_.、大小区別、表示名50字、任意項目500字を共通化。旧fixture（角括弧や32桁超）の生成値は所有prefixと一意性を保つ有効値へ変更。既存E2Eの入力境界と文言を更新、誤入力・使用済み表示を確認。2人のactorが同じIDを取得しようとし、事前の空き確認後に別のactorが先に保存したことを実DBで確かめ、後からの更新はStep 10-1の重複文言に変換されることを検証する。e2e/auth/profile-edit.spec.tsでも重複の文言と入力の保持、修正後に再更新できることを確認し、競合以外の失敗を重複文言に変換しない。追加integration caseのverifiedFilesと条件数は台帳枠内で更新する。DB CHECKは後のBatchで導入し、DBとUIの両方を必要とするcriteriaをここで達成扱いにしない。

### Review Checkpoint: Batch 12

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 12開始時のHEAD> --no-shadow` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 13: 初回登録の入力・Discord名・使用可否

見積もり 8 + 台帳5＝13 ファイル／実装・受け入れテスト等 350 行（台帳生成物の機械差分を除く）。

### Step 13-1. 入力表示と合法IDだけの使用可否照会

- [ ] 完了

- 満たす criteria: `profile.signup.defaults`、`profile.signup.step1-blocked`、`profile.signup.user-name-check-on-blur`、`profile.signup.user-name-check-failed`、`profile.a11y.signup-labels`
- 対象ファイル: src/components/blocks/SignupModal/SignupBasicForm.tsx・adapter.ts・actions.ts（使用可否のみ）・__mocks__/actions.ts・SignupModal.test.tsx・SignupModal.stories.tsx・utils.ts・__tests__/utils.test.ts
- 変更内容: Discord実ハンドル・表示名を分けて取得し、入力欄のモック文言を新規則に合わせる。不要になったgenerateUserNameと専用テストを削除。blur時に合法値だけ照会し、現在値と照合する。確認中、使用可能、使用済み、失敗時にも次へ進める保証。1段目の既存初回フォームにはまだ2段目での旧登録を残し、3ステップの切替は後の同時変更で行う。sb.mockで照会のActionをモックする。

### Review Checkpoint: Batch 13

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 13開始時のHEAD> --no-shadow` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 14: 入力制約と新しい登録RPCの準備

見積もり 8 + 台帳5＝13 ファイル／実装・受け入れテスト等 350 行（台帳生成物の機械差分を除く）。

### Step 14-1. 本人取得と登録・入力制約の正本

- [ ] 完了

- 満たす criteria: `profile.input.nickname-length`、`profile.input.user-name-length`、`profile.input.user-name-chars`、`profile.input.bio-length`、`profile.input.favorite-scenarios-length`、`profile.user-name.unique`、`profile.user-name.case-sensitive`
- 対象ファイル: supabase/migrations/<timestamp>_auth_register.sql（新規）、src/db/types.ts、scripts/e2e/environmentCatalogExpected.ts・environmentCatalog.test.ts、src/components/blocks/SignupModal/__tests__/registration.integration.test.ts（新規）、scripts/e2e/db-test-files.json・integrationExpectations.test.ts・testClassification.test.ts
- 変更内容: 入力CHECKと一意制約を確定値のUIと直接DB書込の反例で確認する。既存行の規則違反を検出した場合は個別の判断材料を提示し、適用前に解決する。register_current_userは明示boolean必須・auth.uidとauth.identitiesからDiscord identityを得てMEMBER固定、プロフィールと回答日時を単一INSERTで設定、一般ロールに必要なEXECUTEのみ付与する。まだ本番経路で呼ばず、実JWTでRPC成功・拒否・競合を内側TDD、契約を作る。新規integrationファイルとcaseのverifiedFiles・必要条件数・integration-verifiedの分類件数を追加時点で台帳および両件数テストに反映する。旧INSERT撤回と新UIへの接続が終わるまで登録の権限・原子性のcriteria達成は保留。 register_current_user RPCには画面取得時のAuth UUID・session_idも受け取り、auth.uid()・auth.jwt()->>'session_id'と一致する場合しかinsertしない。

### Review Checkpoint: Batch 14

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 14開始時のHEAD> --no-shadow` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 15: 同意保存のDB境界

見積もり 8 + 台帳5＝13 ファイル／実装・受け入れテスト等 340 行（台帳生成物の機械差分を除く）。

### Step 15-1. 初回答と設定更新を別操作にする

- [ ] 完了

- 満たす criteria: `auth.dm.save-accept`、`auth.dm.save-decline`、`auth.dm.atomic-answer`、`auth.dm.concurrent-answer`、`auth.access.dm-guest-denied`、`auth.access.dm-own-only`、`auth.dm.default-off`、`auth.dm.no-implicit-consent`
- 対象ファイル: supabase/migrations/<timestamp>_auth_dm_consent.sql（新規）、src/db/types.ts、scripts/e2e/environmentCatalogExpected.ts・environmentCatalog.test.ts、src/app/(main)/profile/__tests__/discordDm.integration.test.ts（新規）、scripts/e2e/db-test-files.json・integrationExpectations.test.ts・testClassification.test.ts
- 変更内容: 本人のauth.uidから行を求め、初回答は UPDATE ... WHERE discord_dm_answered_at IS NULL RETURNING ... とする。真偽値nullを拒否、DB時刻で回答日時を設定。更新なしは本人行不存在か回答済みかを確認して区別。設定の切替は明示操作の別RPCとして更新し、更新の失敗は両列を以前のままにする。未回答ならオフのCHECKを追加、既存列のdefaultは維持。直接更新は既存の列grantで拒否できるかJWT実試験、公開からの読み取りはStep 18-1で厳格化する。新規integrationファイルとcaseのverifiedFiles・必要条件数・integration-verifiedの分類件数を追加時点で台帳および両件数テストに反映する。同じ未回答actorの並行処理で成功1件・回答済みエラー1件とDB保存値を検証。 各RPCは候補の本人Auth ID・検証済みsession_idを引数に受け取り、auth.uid()およびauth.jwt()のsession_idと比較して不一致を拒否する。対象行は常にDBが解決する本人だけ。画面の本人識別子なしでは保存を許可しない。

### Review Checkpoint: Batch 15

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 15開始時のHEAD> --no-shadow` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 16: 既存Discord identityの照合と送信前のDB契約

見積もり 8 + 台帳5＝13 ファイル／実装・受け入れテスト等 320 行（台帳生成物の機械差分を除く）。

### Step 16-1. 既存宛先の信頼性をDBで検証

- [ ] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: supabase/migrations/<timestamp>_discord_identity_check.sql（新規）、src/db/types.ts、scripts/e2e/environmentCatalogExpected.ts・environmentCatalog.test.ts、src/workers/discord-bot/notifications/__tests__/delivery.integration.test.ts（新規・RPC段階）、scripts/e2e/db-test-files.json・integrationExpectations.test.ts・testClassification.test.ts
- 変更内容: 本人の auth_user_id に一致するauth.identitiesのDiscord provider_idとusers.discord_account_idを比較する。サービスロール専用RPC（anon・authenticated・PUBLICはEXECUTE不可）で回答済み/オン且つ一致した宛先を取得し、欠落・不一致・複数の曖昧なidentityなら返さない。古い権限下の不一致や欠落を模したfixtureと一致の反例をJWT/サービスロールで検証。新規integrationファイルとcaseのverifiedFiles・必要条件数・integration-verifiedの分類件数を追加時点で台帳および両件数テストに反映する。既存行の不一致数を適用前に調査し、ユーザーごとに訂正/再確認が必要か判断材料を提示する。自動的に既存の宛先を他人のIDに書き換えない。

### Review Checkpoint: Batch 16

- [ ] 準備の契約・fixture・関係するテストと既存の回帰テストが通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 16開始時のHEAD> --no-shadow` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 17: Discord画像の内部パスへの統一

見積もり 7 + 台帳5＝12 ファイル／実装・受け入れテスト等 320 行（台帳生成物の機械差分を除く）。

### Step 17-1. 安全な画像だけを公開する

- [ ] 完了

- 満たす criteria: `auth.avatar.refresh`、`auth.avatar.refresh-failure`
- 対象ファイル: src/lib/storage/discordAvatar.ts・discordAvatarRules.ts・__tests__/discordAvatar.test.ts、src/components/blocks/SignupModal/actions.ts、src/app/(auth)/auth/callback/route.ts、既存画像/登録Action tests（2ファイル）
- 変更内容: 取得成功時はユーザーIDベースの内部パスを保存する。取得失敗や開発環境でR2利用不可、既定画像はDiscord IDを含まない代替表示（安全な既存内部パスがあれば保持、無ければnull/既存Avatar fallback）。公開経路にDiscord URLを戻すfallbackを消す。初回表示の事前ロードには本人だけのDiscord metadataを使えるが公開画像に保存しない。次のOAuthログインで再同期を試みる。補足として既存画像同期で成功・失敗を独立にテスト。

### Review Checkpoint: Batch 17

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 17開始時のHEAD> --no-shadow` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 18: 画像情報と秘密列をDBで保護する

見積もり 8 + 台帳5＝13 ファイル／実装・受け入れテスト等 350 行（台帳生成物の機械差分を除く）。

### Step 18-1. 一般ロールの公開画像と秘密列権限

- [ ] 完了

- 満たす criteria: `users.access.private-account-fields`
- 対象ファイル: supabase/migrations/<timestamp>_users_public_access.sql（新規）、src/db/types.ts、scripts/e2e/environmentCatalogExpected.ts・environmentCatalog.test.ts、src/app/(main)/profile/__tests__/discordDm.integration.test.ts、src/app/(main)/users/[id]/__tests__/adapter.test.ts、scripts/e2e/integrationExpectations.test.ts・db-test-files.json
- 変更内容: 既存imageに外部URL/Discord IDを含む値を調査し、本人の安全な内部パス以外は移行でnullにする（件数と扱いを適用前確認。値を書き換えるのは承認された移行のみ）。DB CHECKでimageがnull又は当人のULIDに紐づく規定内部パスであることを保証し、登録/同期の直接入力から再流入できないようにする。前Batchまでに秘密列SELECTとfilter、users(*)埋め込みを移行した後、anon/authenticatedのtable SELECT grantを撤回し公開列だけのSELECTをGRANT。本人RPCは自分だけの秘密列、Botサービスロールは必要なアクセスのみ。直接SELECT・JOINで外部画像URLも秘密4列も漏れない、通常の公開プロフィール・参加者・通知・フィードバック・ホーム・シナリオが従来通り取得できることをテストする。

### Review Checkpoint: Batch 18

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 18開始時のHEAD> --no-shadow` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 19: OAuth開始と同一タブ・ポップアップcallback

見積もり 8 + 台帳5＝13 ファイル／実装・受け入れテスト等 360 行（台帳生成物の機械差分を除く）。

### Step 19-1. 認証開始とcallbackの結果を揃える

- [ ] 完了

- 満たす criteria: `auth.login.cancel`、`auth.login.failure`、`auth.return.original-page`、`auth.return.default-home`、`auth.return.reject-external`、`auth.layout.desktop-login`、`auth.layout.mobile-login`
- 対象ファイル: src/hooks/useDiscordAuth.ts、src/lib/authReturnTo.ts、src/app/(auth)/auth/callback/route.ts、src/app/(main)/_components/MainLayoutContent/AuthPopupListener.tsx、src/lib/__tests__/authReturnTo.test.ts、callback/__tests__/route.test.ts、AuthPopupListener.test.tsx、e2e/landing-guest.spec.ts
- 変更内容: ランディングは明示的に/home、その他の認証要求は現在のpathname/search/hashを保存する。共通のURL正規化をcallbackでも利用し、外部・認証ルート・旧廃止ルートへの戻りを許可しない。PCでウィンドウがブロックされた場合も扱い、SPは成功/取消/失敗を戻り先で表示する。認証要求IDを結果に結び、別タブへの誤配信、古い要求の応答、storage消去失敗をテスト。ユーザーが認証を拒否したerrorは取消とし、認証エラー時は確定文言を表示。戻り先URLのスクリプト注入や未検証リダイレクトを避ける。 開始タブに乱数request IDと開始URLをsessionStorageで保持し、同一リクエストのcallbackへ許可リストに合う形で渡す（/auth/callback?request=…、OAuth stateとPKCEの検証はSupabaseに委ね、アプリは開始タブに保持したrequest IDとcallback結果のIDを照合する。アプリからSupabaseの内部stateを取得・比較する前提を置かない。OAuth redirect allowlistとlocal/prod callbackを確認）。BroadcastChannelのresultはIDが一致する開始タブだけが消費、それ以外は画面遷移しない。同一タブではsessionStorageの要求と照合する。成功時の戻り先はランディングだけ/home、取消・失敗は開始URLそのもの（ランディング/）。未認証キャンセル/失敗でDMマーカーを作らない。要求は完了・取消・失敗で消去し、古い応答を無視。e2e/landing-guest.spec.tsのredirect URI固定末尾assertionをcallback path＋許されたrequestパラメータの検証に更新し、失敗メッセージが一度だけ表示されることも確認。 hookの引数未指定時もランディング（/）なら成功時/home、ヘッダーの開始ページならURLを取得するため、後続のヘッダー変更前も認証の戻り先の契約を守れる。

### Review Checkpoint: Batch 19

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 19開始時のHEAD> --no-shadow` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 20: 認証入口と成功マーカーの発行・消去

見積もり 8 + 台帳5＝13 ファイル／実装・受け入れテスト等 340 行（台帳生成物の機械差分を除く）。

### Step 20-1. 認証入口、ログイン案内、廃止URLを確認

- [ ] 完了

- 満たす criteria: `auth.login.landing`、`auth.login.landing-signed-in`、`auth.login.header`、`auth.login.header-signed-in`、`auth.login.required-prompt`、`auth.login.prompt-continue`、`auth.login.prompt-dismiss`、`auth.login.home-guest`、`auth.return.removed-routes`
- 対象ファイル: src/app/_components/landing/LandingPage.tsx（必要な呼び出し元）、src/app/(main)/_components/DesktopHeader/DesktopHeader.tsx、src/components/blocks/GlobalHeader/index.tsx、src/components/blocks/AuthPrompt/AuthPromptProvider.tsx・AuthPromptDialog.tsx、src/app/(auth)/auth/callback/route.ts・logout/actions.ts、既存のauth UI test 1ファイル
- 変更内容: ログイン開始とホームへの遷移を既存のログイン案内のモックに合わせる。ヘッダーの戻り先を現在ページにする。ランディングのCTA、あとで、Discordで続ける、アバター・メニュー表示、ゲスト /home と廃止 /login・/signup の両認証状態をテスト。既存のログインが必要な各画面の契約を維持する。 成功callbackだけが検証済みsub/session_idに紐づく署名Cookieを発行。code交換成功後の本人行照会に失敗しても成功証跡は保持し、UI表示は再試行で未回答を確認してから。Cookieの作成失敗時にはログイン再試行を案内し、通常の再読込やSIGNED_IN/TOKEN_REFRESHEDで発行しない。ログアウトではマーカーを削除する。

### Review Checkpoint: Batch 20

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 20開始時のHEAD> --no-shadow` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 21: 共通のDM説明と既存利用者の表示

見積もり 8 + 台帳5＝13 ファイル／実装・受け入れテスト等 310 行（台帳生成物の機械差分を除く）。

### Step 21-1. 既存利用者用表示と説明の共有部品

- [ ] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: src/components/blocks/DiscordDmConsent/（説明.tsx・styles.ts・stories・index.ts）、src/app/(main)/_components/（既存用確認ダイアログ.tsx・wrapper.tsx）、MainLayoutContent/MainLayoutContent.tsx、既存ダイアログStorybook 1ファイル
- 変更内容: 共通説明は初回から最終配置の blocks/DiscordDmConsent/ に置く。既存利用者の新規OAuth成功マーカーを検証し、DB未回答と両条件を満たす場合だけ表示。公開前から利用中のセッションには出さない。再読込の継続、回答済みや別セッションでは表示しない。width 600相当のModal、戻る無し、閉じられない状態を実装。両ボタンの実保存は次Batchの同じダイアログのフローで接続し、それまで未完成入口を本番レイアウトに露出させずStory/コンポーネント内で検証する。表示criteriaが実際のレイアウト経路を必要とする分は次Batch末尾まで保留する。

### Review Checkpoint: Batch 21

- [ ] 準備の契約・fixture・関係するテストと既存の回帰テストが通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 21開始時のHEAD> --no-shadow` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 22: 既存確認の保存とアカウント切替の防御

見積もり 9 + 台帳5＝14 ファイル／実装・受け入れテスト等 380 行（台帳生成物の機械差分を除く）。

### Step 22-1. 本人・セッション一致の保存共通処理

- [ ] 完了

- 満たす criteria: `auth.dm.existing-prompt`、`auth.dm.wait-for-login`、`auth.dm.answered-no-prompt`、`auth.dm.existing-cannot-dismiss`、`auth.dm.existing-close`、`auth.dm.pending`、`auth.dm.existing-save-failure`、`auth.dm.concurrent-answer-error`、`auth.dm.concurrent-answer-dismiss`、`auth.dm.account-isolation`、`auth.a11y.dm-error`
- 対象ファイル: src/lib/authSessionBinding.ts（新規）、src/app/(main)/_components/（初回答Action・adapter・__mocks__/actions.ts・既存用確認ダイアログ.tsx）、.storybook/preview.ts、src/app/(main)/profile/__tests__/discordDm.integration.test.ts、scripts/e2e/integrationExpectations.test.ts、MainLayoutContent/MainLayoutContent.tsx
- 変更内容: 画面からの保存に画面取得時の本人Auth IDと検証済みsession_idを添え、サーバーで現在の認証済みID/sessionと照合してからRPCを呼ぶ。RPC自身も相互照合し、現在の本人IDだけを更新する。同じアカウントでも別セッションなら古い画面を破棄する。不一致なら書込みなし、古いフォーム/ダイアログの値を消して現在本人を再取得。共有Cookieの2タブA→Bのログインを試し、AとB双方の値が変わらないことを実DBのintegration caseで証明（satisfies、verifiedFiles、件数照合）。同じ本人・同一sessionの競合は先勝ちで保存済みエラー。一般エラーは再試行。成功は閉じる、済みエラーは表示して閉じられる、送信中は再送なしを確認。成功回答のCookieを消す。

### Review Checkpoint: Batch 22

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 22開始時のHEAD> --no-shadow` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 23: プロフィール通知スイッチの表示

見積もり 6 + 台帳5＝11 ファイル／実装・受け入れテスト等 270 行（台帳生成物の機械差分を除く）。

### Step 23-1. 通知欄と本人データを接続

- [ ] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: src/app/(main)/profile/viewModel.ts・page.tsx・_components/ProfileSettings.tsx・ProfileEditForm.tsx・ProfileNotificationSection.tsx（新規）・styles.ts
- 変更内容: 本人RPCから受信設定と画面本人/sessionを読み、ゲストログイン案内を維持。モックの通知節、説明、Switchの名前と状態を作る。保存への接続は次Batchで行い、未完成の操作を本番ルートには出さない（Storybookの部品単体で検証し、表示criteriaの実画面の合格は次で確認）。

### Review Checkpoint: Batch 23

- [ ] 準備の契約・fixture・関係するテストと既存の回帰テストが通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 23開始時のHEAD> --no-shadow` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 24: プロフィール通知スイッチの即保存

見積もり 9 + 台帳5＝14 ファイル／実装・受け入れテスト等 330 行（台帳生成物の機械差分を除く）。

### Step 24-1. 即保存中・失敗・プロフィール未保存の保持

- [ ] 完了

- 満たす criteria: `profile.dm.current-setting`、`profile.access.guest-login-required`、`profile.a11y.dm-switch`、`profile.dm.toggle-save`、`profile.dm.persists`、`profile.dm.pending`、`profile.dm.keeps-form-draft`、`profile.dm.save-failure`
- 対象ファイル: src/app/(main)/profile/actions.ts・__mocks__/actions.ts・_components/ProfileNotificationSection.tsx・ProfileSettings.tsx・ProfileSettings.test.tsx・ProfilePage.stories.tsx、profile isolated spec（新規）、src/app/(main)/profile/__tests__/discordDm.integration.test.ts、_components/ProfileEditForm.tsx
- 変更内容: プロフィールRHFの外でSwitchの楽観的更新を管理する。送信中の再操作を防ぎ、成功時は確定値、失敗時は最後の保存値へ戻す。通知設定の再取得でフォームをremount/resetしない。失敗説明と再試行、プロフィール未保存値と通常の更新ボタンへの影響をテストする。 共通本人/session bindingを設定専用RPCにも適用し、別アカウントのCookieを使った古い設定画面の送信を拒否・再取得する。AとBの両者の値が変化しないintegrationの反例を追加。現在のprofile editフォームをresetしない。

### Review Checkpoint: Batch 24

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 24開始時のHEAD> --no-shadow` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 25: 登録3手順の部品を準備

見積もり 6 + 台帳5＝11 ファイル／実装・受け入れテスト等 260 行（台帳生成物の機械差分を除く）。

### Step 25-1. 3手順の進捗・フッター・Storyの設計

- [ ] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: src/components/blocks/SignupModal/SignupSteps.tsx・SignupDetailsFooter.tsx・styles.ts、SignupModal.stories.tsx、SignupModal.test.tsx、共通DiscordDmConsentのstories
- 変更内容: 既存の2手順の登録動作は維持し、3手順の進捗、通知説明と回答選択・戻るの表示を既存部品を拡張してStorybookで検証する。Storybookだけの未接続ケースは公開される本番導線に追加しない。既存フォーム・登録Actionの契約、2手順の既存E2EをこのBatchでは維持する。実際の「次へ」と3手順状態は接続と旧INSERT撤回を行う次Batchで切り替え、完了を4番目の状態と区別する。 SignupStepsはstepと手順一覧をpropsで受け取る汎用表示に、Footerは親からボタンラベルと操作を受け取る表示部品に整え、次Batchは親から3手順の配列・次へを渡すだけにする。最終コミットに旧2手順モード専用分岐を残さない。

### Review Checkpoint: Batch 25

- [ ] 準備の契約・fixture・関係するテストと既存の回帰テストが通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 25開始時のHEAD> --no-shadow` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 26: 3手順登録の切替と旧INSERT権限の撤回

見積もり 8 + 台帳最大7＝15 ファイル／実装・受け入れテスト等 470 行（台帳生成物の機械差分を除く）。

### Step 26-1. 3手順と明示回答を同時に切り替える

- [ ] 完了

- 満たす criteria: `profile.signup.steps`、`profile.signup.cannot-dismiss`、`profile.signup.back-keeps-input`、`profile.signup.skip-to-notification`、`profile.signup.details-next`、`profile.signup.details-back`、`profile.signup.dm-choice-completes`、`profile.signup.pending`、`profile.signup.failure`、`profile.signup.user-name-taken`、`profile.signup.success`、`auth.signup.atomic-registration`、`profile.access.signup-requires-login`、`profile.access.signup-own-account`、`profile.account.one-per-login`、`auth.dm.new-prompt`
- 対象ファイル: src/components/blocks/SignupModal/SignupModal.tsx・actions.ts・__mocks__/actions.ts・SignupModal.test.tsx・__tests__/registration.integration.test.ts・__tests__/actions.test.ts、supabase/migrations/<timestamp>_withdraw_legacy_user_insert.sql、scripts/e2e/environmentCatalogExpected.ts（grantのみで生成型・件数が変わらないことを確認）
- 変更内容: 登録Actionは画面取得時の本人/sessionと明示booleanを必須にしてregister_current_userへ接続（RPC側でauth.uid/session_id照合）。SignupModalで2手順目の次へ/スキップを通知への遷移に変え、最後の受け取る/受け取らないの選択で同じINSERTを呼ぶ。モックの返却値・旧テストを同じ切替で更新し、一般ロールの旧直接INSERTを撤回。フォーム状態、スキップで任意値を空にする、戻る、重複エラーで基本情報に戻る、失敗で通知に留まり両回答可能、同時押下を防ぐ、完了画面を検証。Action/RPC・UIとDBの入力制約は既に準備済み。DB直呼出しの旧INSERT拒否、認証必須、本人identity、二重登録、本人/session不一致、両回答値、失敗時の原子性を直接DBのintegrationテストで合格させる。残りのUI表示/A11yは次Batchに独立させる。この切替は1コミットで行い、入力未提示の旧クライアントにfalseを補わない。生成型/カタログ期待値・契約/ケース（既存/新設）は切替と同じコミットで更新する。 切替直前の準備Batchでフォームの表示・schema・RPCのsignature・契約の汎用fixtureを確定済みとする。台帳の予備7ファイルはcase/contract・criteria-pending・inventory・pending-baseline・surface-pending・必要なsurface-migrationを想定。grant撤回は型や件数の変わらない変更なので src/db/types.ts/environmentCatalog.test.ts は確認だけ。

### Review Checkpoint: Batch 26

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 26開始時のHEAD> --no-shadow` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 27: 登録完了時の正しい本人と反映

見積もり 7 + 台帳5＝12 ファイル／実装・受け入れテスト等 280 行（台帳生成物の機械差分を除く）。

### Step 27-1. 完了後の実在する本人情報への反映

- [ ] 完了

- 満たす criteria: `profile.signup.persists`、`profile.signup.after-complete`、`profile.signup.after-complete-my-page`、`auth.signup.finish`、`auth.avatar.first-registration`
- 対象ファイル: src/app/(main)/_components/SignupModalWrapper.tsx、src/components/blocks/SignupModal/SignupCompletion.tsx・SignupModal.tsx、src/context/auth-context.tsx、e2e/isolated/auth-onboarding.spec.ts（新規）・e2e/pages/signup.ts（新規）、SignupModal.stories.tsx
- 変更内容: DBに保存された本物の利用者ID・入力された表示名・アバターを返却値から採用。「はじめる」で閉じ、今のルートをrefreshしてログイン後のデータを再取得。refresh前でもヘッダーとマイページが正しい本人に結び付き、登録完了画面が表示される前に消えないことを実際の未登録fixtureで確認。 R2失敗時は安全な代替画像、次回ログインで再取得。保存の結果が不明のときは本人行再取得で登録済みかを確認してから対応し、登録済み画像を誤って消さない。

### Review Checkpoint: Batch 27

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 27開始時のHEAD> --no-shadow` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 28: 共通説明の照合とDMダイアログのアクセシビリティ

見積もり 6 + 台帳5＝11 ファイル／実装・受け入れテスト等 260 行（台帳生成物の機械差分を除く）。

### Step 28-1. 共通説明の安全な操作とフォーカス

- [ ] 完了

- 満たす criteria: `auth.dm.explanation`、`auth.dm.optional-consent`、`auth.dm.change-later`、`auth.dm.delivery-caveat`、`auth.a11y.dm-dialog`、`auth.a11y.dm-focus`、`auth.layout.dm-mobile`、`profile.a11y.signup-announced`、`profile.a11y.signup-focus`
- 対象ファイル: DiscordDmConsentの説明.tsx・styles.ts・stories、SignupModal.stories.tsx・SignupModal.test.tsx・既存DMダイアログstory/test
- 変更内容: モックの幅600相当、モバイルviewportで長文をスクロールできフッターに到達できる。Dialogのfocus trap、aria名、初期フォーカス、キーボードの戻る/拒否/同意、登録完了のはじめる、使用可否やスキップの読み上げを検証。共通Modalを他画面でも回帰確認し、axeをStorybook/実画面で実行する。 ZIPの三つのDM説明、注意文、拒否しても利用可、設定で変更、Discordのプライバシー条件を両モーダルで同じ部品のassertionとスクリーンショットで比較する。

### Review Checkpoint: Batch 28

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 28開始時のHEAD> --no-shadow` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 29: Bot送信境界をDM本文POSTの直前へ分ける

見積もり 7 + 台帳4＝11 ファイル／実装・受け入れテスト等 330 行（台帳生成物の機械差分を除く）。

### Step 29-1. DM宛先とリクエスト予算

- [ ] 完了

- 満たす criteria: なし（準備。integration合格は次Batch）
- 対象ファイル: src/workers/discord-bot/notifications/types.ts・plan.ts・repository.ts・run.ts、src/workers/discord-bot/discordApi.ts、notifications/__tests__/plan.test.ts・run.test.ts
- 変更内容: 候補のDM宛先にapp利用者IDを載せる。サービスロール専用のidentity照合RPCを使い、チャンネル取得の前にも同意が有効か確認し、DMチャンネル取得と本文POSTを別処理に分ける。チャンネル取得後の本文POST直前に、同じ本人に対して最新の同意/回答済み・正しいDiscord identity/宛先を再照会。取得失敗、オフ、未回答、identity欠落/不一致なら本文POSTせず記録も送信済みにしない。予定と実際の宛先が変われば再計画。新たな2回のDB照会、チャンネル取得、本文POSTの各リクエスト、ログ保存の余裕を実測したサブリクエスト予算に含めて最大50以内に制御する。既存unitで待機中にオフ・再取得失敗・チャンネル宛ての回帰を通す。

### Review Checkpoint: Batch 29

- [ ] 準備の契約・fixture・関係するテストと既存の回帰テストが通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 29開始時のHEAD> --no-shadow` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 30: Bot送信境界の実DB integration

見積もり 4 + 台帳6＝10 ファイル／実装・受け入れテスト等 240 行（台帳生成物の機械差分を除く）。

### Step 30-1. 本人の同意とidentityの正当性を実DBで保証

- [ ] 完了

- 満たす criteria: `auth.dm.delivery-opt-in`
- 対象ファイル: src/workers/discord-bot/notifications/__tests__/delivery.integration.test.ts、src/__tests__/helpers/integrationFixture.ts、scripts/e2e/db-test-files.json・integrationExpectations.test.ts
- 変更内容: 本物の専用DBの現在値・identity照合RPCを用い、Discordへの外部通信だけ偽装して本文POSTが発生したかを検証。候補時オン→DMチャンネル取得中に別JWTの設定Actionでオフ→本文が無いこと、同意再取得失敗→本文なし、欠落・不一致identity→本文なし、一致・オン→正しい宛先への成功、予算とログの回帰。実DB状態・操作JWT・送信結果を独立assertion、verifiedFiles/契約・case・satisfies・integration必要件数を同じBatchで更新する。 受け入れ条件の試験はuser-jwtで本人が変更する証跡と、Botのservice-roleによる送信経路の証跡を分離して照合する。

### Review Checkpoint: Batch 30

- [ ] この Batch の criteria の受け入れテストがすべて通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 30開始時のHEAD> --no-shadow` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 31: 横断検証とリリース準備

見積もり 4 + 台帳5＝9 ファイル／実装・受け入れテスト等 200 行（台帳生成物の機械差分を除く）。

### Step 31-1. 受け入れテスト・UIの差分と既存契約

- [ ] 完了

- 満たす criteria: なし（整合確認）
- 対象ファイル: e2e/ledger/criteria-pending/・inventory.generated.json・surface関連生成物、対象contract/scenario、docs/plans/auth-onboarding-discord-dm.md
- 変更内容: auth active53件、今回対象のprofile/signupとDM・公開・権限・入力・関連users criteriaを台帳と照合。過不足を確認して既存のログイン案内、PC/SP、プロフィール公開、モック、Botの配送を通す。各Storyとモックのスクリーンショットを同一サイズで並べ、差異と採用理由を記録し調整。プロフィールの別機能に既存不足が残る場合はIDと理由を#199に残し、退役に下げない。全体差分の重複を見直し、全体ゲートを通した後に計画の完了処理をする。

### Step 31-2. 適用・切替の手順

- [ ] 完了

- 満たす criteria: なし（リリース準備）
- 対象ファイル: マイグレーションファイル一覧、生成型差分、ルールのrelease手順
- 変更内容: 本番に適用するSQLと再生成型の差分を提示して確認を取る。列GRANTの変更と旧アプリが共存する時間を作らないよう、事前に新ビルドとsecretを用意し、旧ビルドのリクエストを止められる運用枠でDB適用→新アプリの切替・smoke→公開再開の順を確定する。現行Botは同意チェック強化済みビルドを適用後のテストで確認する。Cronの本番有効化は#38の残りの作業とユーザーの判断に従う。この計画の実装途中で本番に接続しない。

### Review Checkpoint: Batch 31

- [ ] 準備の契約・fixture・関係するテストと既存の回帰テストが通る
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 31開始時のHEAD> --no-shadow` 通過
- [ ] 入口・契約・criteriaに変更があれば `pnpm e2e:ledger:update` を先に実行し、`pnpm e2e:ledger:check --base <計画の分岐点>` 通過。変更対象外の台帳差分は残さない
- [ ] `/review-diff` 実行（最終Batchの全体レビュー必須）
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

---

## ファイル一覧

以下は計画上の主要な変更先。実際のcase・型・surface IDの特定は該当Stepで行い、テストや台帳の既存ファイルに同じ目的のものがあれば優先して拡張する。

### 新規ファイル

| ファイル | 用途 |
|---|---|
| `supabase/migrations/<timestamp>_auth_onboarding_discord_dm.sql` ほか必要な順序で分割 | 本人取得・登録・同意RPC、入力制約と権限の変更 |
| `src/lib/authOnboardingSession.ts`、`src/lib/authSessionBinding.ts` とテスト | OAuth成功Cookieの生成・検証と保存時の本人/session照合 |
| `src/components/blocks/DiscordDmConsent/` | 共通の説明・操作部品（stylesとStorybookを含む） |
| `src/app/(main)/_components/` の登録済み用ダイアログ・wrapper、Storybook | 既存利用者の確認・エラー・再試行 |
| DM確認用のaction/adapterと隣接 `__mocks__/actions.ts` | 初回答のサーバー境界 |
| `src/app/(main)/profile/_components/ProfileNotificationSection.tsx` と stories | 独立したDM受信設定の表示と保存 |
| `.env.example`・Worker secret・隔離runner環境 | DISCORD_DM_PROMPT_SIGNING_KEYの供給と安全な配布 |
| `src/workers/discord-bot/notifications/__tests__/delivery.integration.test.ts` | 専用DBの同意・identityに基づくDM POSTの検証 |
| `src/lib/` のプロフィール共通スキーマ | 初回と編集の同一入力規則 |
| `src/components/blocks/SignupModal/__tests__/registration.integration.test.ts`・`src/app/(main)/profile/__tests__/discordDm.integration.test.ts`・`src/app/(main)/profile/__tests__/updateProfile.integration.test.ts` | 実DB/JWTの原子性・権限・プロフィール更新時のID競合 |
| `e2e/isolated/` の初回登録／DM確認case、必要な `e2e/pages/` の操作オブジェクト | 正規経路の認証状態・登録・設定の試験 |
| `e2e/ledger/contracts/auth-onboarding*.json`・`e2e/ledger/scenarios/auth-onboarding*.json` | 入口の契約・実行層・fixture/actor・satisfiesの記録 |

### 変更ファイル

| ファイル | 変更内容 |
|---|---|
| `src/db/types.ts`・`src/db/helpers.ts` | 生成型・公開投影・本人解決 |
| `src/app/(auth)/auth/callback/route.ts`、`src/hooks/useDiscordAuth.ts`、`src/lib/authReturnTo.ts` とテスト | 認証成否・取消・戻り先・成功マーカー |
| `src/context/auth-context.tsx`、`src/app/(main)/layout.tsx`、`src/app/(main)/_components/SignupModalWrapper.tsx`、`MainLayoutContent/` | 本人取得・モーダルの起動・登録後の反映 |
| `src/app/_components/landing/`、`src/app/(main)/_components/DesktopHeader/`、`src/components/blocks/GlobalHeader/`、`AuthPrompt/` | 既存のログイン導線・戻り先 |
| `src/components/blocks/SignupModal/` | 3手順、入力・使用可否・最終登録 |
| `src/app/(main)/profile/`（adapter/actions/viewModel/設定部品・stories・mocks・tests） | 受信設定の独立保存、共通入力規則、本人取得 |
| `src/app/(main)/users/[id]/`、`src/app/(main)/sessions/[id]/adapter.ts`、`src/app/(main)/sessions/interface.ts` | 公開列のみの投影・利用者型 |
| `src/app/api/feedback/search/route.ts`・`src/app/(main)/feedback/`、`src/components/blocks/FeedbackModal/actions.ts`、`src/app/(main)/home/adapter.ts`、`src/app/(main)/scenarios/` の本人取得アダプタ | 秘密列の直接filter廃止に対応 |
| `src/workers/discord-bot/notifications/`（types、plan、repository、run、tests）、`src/workers/discord-bot/discordApi.ts` | 最新同意・identity照合、チャンネル取得と本文POSTの分離、予算 |
| `.storybook/preview.ts` | 新規Actionのsb.mock登録 |
| `e2e/fixtures/actors.ts`・`fixtureSchema.ts`・`authState.ts`・`test.ts`・cleanup関連 | 専用fixture・認証状態・所有照合 |
| `src/__tests__/helpers/integrationFixture.ts`・`integrationEvidence.ts`・`integrationRequest.ts` | integrationの専用fixtureと証跡 |
| `scripts/e2e/environmentCatalogExpected.ts`・`environmentCatalog.test.ts`・`environmentProbe.ts`・`isolatedApp.ts`・`environmentCredentials.ts` | DB catalog・専用Auth identity・環境secret |
| `scripts/e2e/integrationSchema.ts`・`integrationExpectations.ts`・`integrationExpectations.test.ts`・`evidence/vitest.ts`・`scheduleCheckExpectations.ts`・`scheduleCheckEvidence.ts` と関係テスト・`testClassification.test.ts`・`db-test-files.json` | verified integrationの追加とcaseの照合 |
| `e2e/ledger/criteria-pending/*.json`・`e2e/ledger/{fixtures,migrations,impact-rules,execution-groups,inventory.generated,surface-pending}.json`、既存auth/profile等のcontract/scenario | actor・契約・不足・移行記録 |

## 検証方法

### 自動テスト

- /gen-test でcriteriaのkindに必要な層を選び、既にassertionがある場合は全文が実証できる場合にだけ結び付ける。特に認可・DBの不変条件は専用DBに対するJWTのintegrationで検証し、UIモックだけで満たした扱いにしない。
- マイグレーションごとに `pnpm e2e:environment:check` のcatalog結果を読み、`environmentCatalogExpected.ts` と件数テストを更新。正しい `src/db/types.ts` の生成物形を維持する。FKやテーブルを変更することになった場合はcleanup relations及び件数テストも追加修正する。
- 検証済みDBテストの登録、integration必要件数、surfaceの既存ID／caseの変更、fixture schemaに依存するテストを実データから更新する。テスト実行中にファイルを変えない。
- 各Batchに `pnpm check`、必要な `pnpm typecheck`・Vitest・Storybook・isolated・integration、台帳更新と比較元に対する検査、`pnpm quality:changed --base <Batch開始HEAD> --no-shadow`。最終的に以下の全体ゲートを通す（PowerShellの場合は先に `$base = git merge-base origin/main HEAD`）。

```bash
pnpm requirements:check
pnpm e2e:ledger:update
pnpm e2e:ledger:check --base $(git merge-base origin/main HEAD)
pnpm quality:changed --base $(git merge-base origin/main HEAD)
```

- 最終Batch前に authのactiveな53件全件、今回のprofile/signup/DM・入力権限・関連usersのactive criteriaを `test-results/quality/static-gate.json` の criteriaCoverage と不足基準で照合。関連外の既存不足は本計画の終了条件に含めない。対象のテスト不足を残す場合はIDと具体的な未検証の句・理由をIssueにしてPR本文に記す。

### 手動テスト

- [ ] ローカルのモックZIPを一時ディレクトリに展開し、READMEに従いHTMLを閲覧する。Storybookの該当状態とデスクトップ同一viewport・スマホ（390px幅を起点）で並べ、ラベル、進捗、説明の順、余白、フッター、テーマ、文字サイズ、フォーカスを確認する。幅600/440は利用可能な画面幅と共通Modalに応じて縮むこと。
- [ ] ランディング・ヘッダー・ログイン案内の入口、OAuthのPCポップアップ・SP同一タブ、キャンセル・失敗・不正URL、検索条件とフラグメント保持を確認する。
- [ ] 新規利用者の全3手順、戻る・スキップ、IDの使用済み・通信障害・登録失敗後の再試行、同意と拒否、完了と正しい本人ヘッダー／マイページを確認する。
- [ ] 公開前からの未回答セッションでは確認が出ず、次のDiscordログインで出る。確認中の再読込、同意・拒否で保存、他タブからの遅い回答でエラー、回答済み再ログイン、Aの画面を開いたまま別タブでBへログインして保存しても両者の設定を変えないこと、設定更新後の再読込を確認する。
- [ ] プロフィールのSwitchの即保存、二重操作、失敗時の値の復元と未保存プロフィール入力の保持を確認する。
- [ ] PCとスマホでTab/Shift+Tab、Escape/背景操作、見出しやボタン名、長文スクロール、アラート、モックとの比較を行う。
- [ ] 専用DBで本人以外の秘密列読取り／更新を拒否すると同時に既存公開プロフィール・参加者の画像と表示名・フィードバック・通知が動くことを確認する。
- [ ] Botの配送検証は専用DBを使用し、Discord APIだけ偽装する。チャンネル作成待機中の撤回時に本文POSTしない、誤った/欠けたidentityに送らないことを確認する。実機での通知到達確認は#38の本番リリース作業でユーザーと実施する。

## 完了判定

全対象criteriaとゲートを確認後、#217・#218、#191・#193・#196・#207・#199・#38の対応した項目へ実装とテストの参照を付ける。#23のplanned項目と#38の今回範囲外のBot運用項目は未完のまま維持する。要件を変更する設計判断は要件定義書へ反映し、計画の完了と削除はプロジェクトの `plan-mode.md` に従う。

