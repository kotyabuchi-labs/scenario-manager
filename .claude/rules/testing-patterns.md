# テスト安定化パターン（プロジェクト固有のノウハウ）

E2E（Playwright）と UT（Vitest）を**グリーンに保つ**ための、このプロジェクトで実証済みの知見。
新規テスト作成・既存テスト修正・UIリデザイン時に必ず参照すること。

---

## 1. 共通品質ゲートと実行範囲

**全体の品質ゲート（`pnpm quality:changed`）は手元で流さず、PR の CI と develop の6時間ごとの全件に任せる。** 手元で流すのは、変えたところのテスト・型・lint と、PR の CI が流さない検査だけ（一覧は `plan-mode.md` の「全体の品質ゲートは CI に任せる」）。下の `pnpm quality:changed` の説明は、CI の失敗を手元で再現するときと、ユーザーに頼まれたときのためのもの。

`pnpm quality:changed --base <比較元ref>` は、readonly lint → 依存の向き・未使用コード → 型 → pure/unit/tools → 全体の静的台帳検査 → 関連runner → 保存receipt再照合の順で実行する。比較元・HEAD・index・working bytesを固定し、途中変更は失敗にする。検査前の整形には `pnpm check`、検査自体には変更しない `check:ci` を使う。

| コマンド | 用途 |
|---------|------|
| `pnpm quality:changed --base HEAD` | 作業中の変更を検査。既定は部分実行と全件shadowの比較も行う |
| `pnpm quality:changed --base <ref> --all` | 共通品質前段と全required・全共有 seed E2E |
| `pnpm quality:changed --base <ref> --no-shadow` | 関連実行のみ。全件比較なしと記録し、全体保証と扱わない |
| `pnpm e2e:ledger:check --base <ref>` | 抽出・台帳・全登録・不足baseline・criteria とテストの結び付きの静的整合 |
| `pnpm e2e:verify:all` | runtime単独の全件検証。lint/型/静的M1の代替ではない |
| `pnpm test:unit` / `pnpm test:e2e-tools` | DB不要のunit（unit と unit-dom は UTC と日本時間の両方で流れるので、日時のテストで `TZ` を差し替えなくてよい。component は UTC だけ） / 抽出・台帳・runner基盤の回帰 |
| `pnpm test:integration:local` | 専用のローカル Supabase を起動し、pgTAP（`supabase/tests`）と統合テストを全件流す（数分）。pgTAP の結果は `[database-tests]` の行に続けて表示する。失敗の原因は `test-results/quality/integration-failure.log`、実行ログと fixture の記録は終了時に表示する場所にある。手元の確認用で、品質ゲートの成功証拠にしない。品質ゲートなど別の実行が動いていれば、順番待ちのキューに並んで終わるのを待つ |
| `pnpm test:e2e:shared-seed:local [--project <名前>] [--spec <e2e/….spec.ts>]` | 専用のローカル Supabase と本番ビルドで共有 seed E2E（`playwright.shared-seed.config.ts`）を流す。`--project` で4構成（`chromium` / `mobile-chrome` / `chromium-auth` / `mobile-chrome-auth`）の1つだけ、`--spec` でその spec ファイルだけを流せる（その spec を持つ構成をすべて流すので、1構成でよければ `--project` も付ける）。spec を直したら、先に `pnpm e2e:ledger:update` を流す（登録と本文が違うと起動前に止まる）。結果と原因のログ（`test-results/environments/run-<ID>/shared-seed-failure.log` など）の場所を終了時に表示する。`e2e/.auth/user.json`（前の実行が残したログイン状態）があると起動前に止まるので、この worktree でほかの E2E が動いていないことを確かめてから消す。手元の確認用で品質ゲートの成功証拠にしない。別の実行が動いていれば、順番待ちのキューに並ぶ |
| `pnpm gate:queue [status\|pause\|resume]` | 固定ポートと Docker を使う実行の順番待ちを表示する（既定）。`pause` で新しい実行を始めないようにし（実行中は最後まで続ける）、`resume` で再開する |
| `pnpm gate:queue --json` | 順番待ちの状態を JSON で表示する。ゲートが長いと感じたら `health` と、実行中の `stage`・`updatedAt` を見る |
| `pnpm e2e:ledger:staged` | index上の台帳schema・ID・参照だけを検査 |

台帳の書き換え方、criteria とテストの結び方、エラーコードごとの直し方は [台帳の作業手順](../../docs/testing/e2e-ledger-howto.md) を参照する。
PC だけ・スマホだけの画面の isolated の test は、`e2e/projectTags.ts` の印で片方の構成だけに登録する（同じ手引きの「PC だけ・スマホだけの test」）。

- 同じ PC の worktree 間で、`quality:changed` はコマンドの開始時（比較元の確認後、入力を固定する前）に、それ以外の固定ポートと Docker を使う実行（環境 lock の取得と Storybook の起動）はその直前に、到着順のキューに並ぶ。前段の vitest どうしも CPU を取り合うと時間切れになるため、`quality:changed` は前段から順番に流す。順番は process の終了まで持ち、段の合間に割り込まれない。`test:integration:local` などは並ぶ前にテストを収集するので、待っている間はその worktree を編集しない（INPUT_UNSTABLE になる）。仕組みは `docs/testing/e2e-environment.md` の「順番待ちキュー」。
- `health` は `running`（実行中）、`waiting`（順番待ち）、`blocked`（環境 lock 待ち。`blocked.detail` に持ち主、`blocked.since` に待ち始めた時刻）、`stalled`（心拍の更新が3分を超えて途絶えた）、`owner-dead`（札の持ち主がいない）を返す。古い版が心拍を書かない場合は `stalled` と判定しない。
- `ENVIRONMENT_LOCK_STALLED` で終わったら、表示された worktree・pid・runId を元に、持ち主の run の記録と実資源を照合する。lock を消すのは、`docs/testing/e2e-environment.md` の「ロック・所有権・後始末」に沿って残った資源と lock の所有を確かめてから。
- `GATE_QUEUE_STALLED` で終わったら、表示された worktree・pid・最後の心拍・段を `pnpm gate:queue --json` と持ち主の実行ログで確かめる。ほかのセッションの process は止めず、持ち主に状況を伝える。復旧の手順は `docs/testing/e2e-environment.md` の「順番待ちキュー」。
- ownerが専用local SupabaseとNext productionを起動する。Next 23100、Supabase 27321/27322（shadow 27320）、Storybook 6007（`e2e/isolatedRuntime.ts`で一元管理）を使い、既存プロセスを流用・killしない。終了後は所有runのprocess/container/network/volume/lockと認証情報を回収する。復旧は `docs/testing/e2e-environment.md` を参照。
- isolatedまたは共有 seed E2E を含む検証ではNextの本番ビルドを1回だけ実行し、isolatedと共有 seed の各構成で共有する。ビルドは検証の終わりに削除し、検証をまたいで使い回さない。
- 検証の中では、Docker を使う列（integration → isolated → 共有 seed）と Storybook の列を並行に流す。Storybook は isolated の後に始まる（isolated が無ければ Next のビルドの後、ビルドも無ければ integration の後）。isolated の fixture 作成が Storybook の起動と重なって失敗したため、重ねるのは共有 seed だけにしている。片方が失敗したら、shadow 付きの partial で後始末が済んでいる場合を除き、もう片方も中断する。receipt の checkpoint は列ごとに順序を確かめ、stages・runs は固定順で書き出す。
- E2E・統合テストは、専用の環境を作る上のコマンドからだけ流す。`.env` の接続先（本番の Supabase）でアプリを起動してテストを流す設定やコマンド、`.env` の鍵で DB に接続するテスト用のヘルパーを足さない（以前の `test:e2e` は本番にテスト用のデータを書き込んでいた）。共有 seed E2E の設定（`playwright.shared-seed.config.ts`）を直接指定しても、専用の環境の外では globalSetup（`scripts/e2e/sharedSeedSetup.ts`）が止める。
- `quality:changed` の `test:e2e-tools` は、差分が `src/`・`docs/` だけ（src の削除・リネーム、依存の入力の変更、`styled-system/` 以外の版管理外の入力を除く）なら、`src/` を読むと宣言したテスト（`scripts/e2e/e2eToolsSourceReaders.ts` の `SOURCE_READING_TESTS`）と、変えたファイルを import でたどるテストに絞る（`vitest related`）。ほかの差分・`--all`・空の差分は全件。receipt の `e2eTools.scope` で区別し、絞った成功を全件の成功と扱わない。CI は常に全件。リポジトリのルートを参照する e2e-tools のテストを足したら、同じファイルの2つの一覧のどちらかに理由を添えて載せる（載せないとテストが落ちる）。
- `test-results/quality/changed.json` は最新品質サマリー。照合にはunique ID配下のplan/receipt/inputs-start/inputs-endを使い、latestの成功を流用しない。
- skip/fixme/xfail/retry後成功/中断/登録不足/cleanup不足は必須caseの成功にしない（共有 seed の app suite も同じ）。旧integrationは未実行として残す。
- docs-onlyは独立NoOp証明が成立した場合だけ許す。unknownな変更や未解決の依存は全requiredへ戻し、未検証領域の存在を表示する。
- hookの台帳検査はindexのJSONだけが対象。未stageのtestやTS型検査をcommit内容の証明にしない。通常の `git add` → `git commit` を使う。別indexを使うpath限定commitは明示的に拒否する。CIの全体ゲートは省略しない。

---

## 2. E2E セレクタの鉄則

UIリデザインで**最も壊れるのがセレクタ**。次を守ると stale 化に強い。

- **role + アクセシブル名を第一候補**にする: `getByRole('button'|'link'|'menuitem'|'combobox'|'option', { name })`。CSSクラス依存は避ける。
- **PandaCSS のクラスは使うな**: `className={styles.x}` はアトミックなハッシュ列になり「`styles.x`」という文字列は**含まれない**。`page.locator('[class*="voteSection"]')` のような部分一致は必ず壊れる。→ role / `aria-*` / `data-testid` を使う。
- **レスポンシブ重複は `.filter({ visible: true })`**: 同じテキスト/見出しが PC版・モバイル版で2つDOMに存在し strict-mode 違反になる。可視要素に限定する。
- **ナビは viewport 非依存に**: PC=ヘッダー nav / モバイル=BottomNav。`page.getByRole('navigation').getByRole('link', { name, exact: true }).filter({ visible: true })` で可視な方を選ぶ。
- **同名要素が複数あるなら `.first()`**: 例）詳細ページのアクションリンクが本体＋メニュー内に重複。
- **Ark UI コンポーネントの内部要素**:
  - Select の選択肢: `page.locator('[data-scope="select"][data-part="item"]').filter({ hasText: label })`。トリガーは role=`combobox`（aria-label 付き）。
  - Menu/SpeedDial の項目: `getByRole('menuitem', { name })`。
- **見出し/ラベルは実物を確認してから書く**: リデザインで「参加予定のセッション→予定されているセッション」「新着シナリオ→新着おすすめシナリオ」のように頻繁に変わる。`error-context.md`（test-results 配下の ARIA スナップショット）で実際のアクセシブル名を確認する。

---

## 3. 専用DB・fixtureと検証の責務

品質ゲートはrun専用local Supabaseを空DBからmigration/seedで復元し、ULID・actor・対象行をfixtureのjournalで管理する。共有cloudの既存データを前提にしない。

- 更新テストは所有fixtureだけを操作し、失敗してもjournalとowner cleanupを実行する。他ユーザーや別runのデータを掃除しない。
- 拒否・権限・原子性はintegration/DB側、画面の操作・エラー表示・再試行はStorybook/browser側で検証する。layerを増やしただけで業務assertionを実証したことにしない。
- 固定 `waitForTimeout` を避け、期待するUI/DB状態を待つ。既存skipを減らす際は失敗原因と解消の根拠を記録し、例外目録を正規のmigrationで更新する。
- 新caseはstable case/variant/binding IDと対象contractに結び、独立した反例で失敗するassertionをレビューする。成功件数、操作数、fingerprintの変化だけでは検証の質を判断しない。

---

## 4. 外部ネットワーク依存テスト

- **Server Action 経由のサーバー側 fetch は `page.route()` で傍受できない**（ブラウザ層ではないため）。
- 外部サイトにアクセスするテストは、既定の実行に入れない。既定の決定論性と外部非依存を保つため。

---

## 5. a11y / コンポーネントの落とし穴（実バグ由来）

テスト整備中に発見した**実アプリのバグ**。同種の実装で再発させないこと。

- **`Button asChild`**: `asChild` 指定時は子要素をそのまま Slot に渡す（prefix/suffix のフラグメントで包むと Ark の Slot が単一子要素要求で壊れ**何も描画されない**）。Linkボタンは `<Button asChild><Link/></Button>`。`button.tsx` で対応済み。
- **`Select`（Ark UI）**: フォーム送信用の**隠し native `<select>`（HiddenSelect）にも `aria-label` を伝播**する。トリガーだけに付けると axe の `select-name` 違反。`select.tsx` で対応済み。
- **`NumberInput`（Ark UI）**: アクセシブル名は **`aria-label` を `<input>` に転送**して付ける。**`id` を外部から上書きしない**（Ark が内部 id を採番し増減ボタンの `aria-controls` が参照しているため、id 上書きで `aria-valid-attr-value` 違反になる）。
- **`FormField` の使い分け**: 単一入力は `id` を渡して `<label htmlFor>` 関連付け、複数入力グループは `id` 無しで `<fieldset><legend>`。ただし**Ark系（NumberInput/Select 等、内部 id を持つ）には FormField の `htmlFor` を当てず、コンポーネント側の `aria-label` で名前を付ける**。
- **フォームのクライアント検証エラー表示**: RHF の `formState.errors` を各セクションコンポーネントに**必ず渡す**（`externalErrors ?? formState.errors`）。渡し忘れると必須未入力でもエラーが画面に出ない（`SessionForm` で実際に発生）。
- **a11y E2E（axe）は実コンポーネントのバグ検出器**として有効。`disableRules(['color-contrast'])` 済みでも `label` / `select-name` / `aria-valid-attr-value` 等は実バグを拾う。

---

## 6. 進め方の原則

- **失敗を分類してから変更する**: 共通receiptのphase・required key・safe reportを確認し、実行不足、fixture不備、selectorのずれ、実装不具合を分ける。旧共有DBの成功で代替しない。
- **失敗は `test-results/<test名>/error-context.md`（ARIAスナップショット）で原因分類**: 「データが無い」のか「セレクタがズレた」のか「実バグ」かを、スナップショット内の実要素で判別する。
- **楽観的更新の失敗は、戻った表示まで待つ**: 失敗を確かめるテストは、エラーの表示を待ったあと、元に戻った表示も `findBy`（Playwright なら `expect(...).toHave…`）で待って確かめる。戻るのは保存の処理が終わったあとなので、すぐに `getBy` で見ると、ゲートの負荷の下でだけ落ちる。
- **キューに並ぶ前に、入力を変える作業を済ませる**: ゲートや統合テストは順番待ちを含めて20分以上かかることがあり、その間は作業ツリーを編集できない。壊して確かめる作業・ドキュメントの更新など、同じ Batch で入力を変える作業を先にまとめてから流す。
- **1本だけ流して調べる**: 共有 seed E2E は `pnpm test:e2e:shared-seed:local --spec <spec> --project <名前>` で流す。失敗時のトレースと画像は `test-results/shared-seed/<ID>/artifacts` に残るので、`pnpm exec playwright show-trace <trace.zip>` で操作を追う。
