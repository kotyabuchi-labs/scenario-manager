# 共通要件の適用先とテストの対応付け

## Context

[共通エラーハンドリング要件](../../.claude/requirements/requirements-common.md) は複数の画面・操作・サーバーの入口に適用される。現在の `scripts/e2e/criteriaCoverage.ts` は、active な criteria ID に条件を満たす結び付きが一つでもあれば、その ID の不足を解消する。このため、通知一覧の再試行を確認するだけで、同じ共通要件についてセッション一覧・ホーム・プロフィールの不足まで消えてしまう。

既存の台帳はすでに `inventory.generated.json` の入口 ID、`contracts/*.json` の入口ごとの観点・実行条件、`scenarios/*.json` の `checks` とテストの登録を持つ。これを利用して、共通要件の適用先ごとに受け入れテストを要求する。エラーハンドリングの実装に先立ってこの仕組みを整え、既存の不足と新しい不足を区別できるようにする。

調査時点の inventory には page 23件、layout 7件、Server Action 41件、HTTP のメソッドごとの入口13件、RPC 7件がある。画面の操作は `surfaceAnalysis.bindings` に抽出されている。`route` のファイル単位のノードは HTTP メソッドの入口と重なるため、HTTP 応答の適用先にはメソッド単位の `api` を使う。

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| 要件の正本 | 共通の文言・規則は `requirements-common.md` の criteria に一度だけ書く | 画面ごとに同じ文をコピーすると、変更時に食い違う |
| 適用の単位 | criteria ID × inventory の target ID | 同じ共通要件でも、画面・操作・HTTP メソッドごとに確認が要る |
| 適用の範囲 | 共通 criteria に入口の種類を持たせ、inventory と既存の契約から適用候補を自動列挙する | 既存画面の手書き一覧だけでは新規の画面や Action が漏れる |
| 具体的な適用先 | 既存の入口の契約に、共通 criteria とその実行条件の対応を追記する | 既存の contracts・case・fixture・runner の仕組みを利用できる |
| 非適用 | 判定した理由と要件・設計判断の参照先を契約に書く | 実装が無いというだけで共通要件を回避できないようにする |
| 画面の個別要件 | 一つの受け入れテストで共通要件と個別要件を両方確かめてよい | 重複テストを増やさず、共通要件の適用先と機能固有の約束を追跡できる |
| 共通処理のテスト | 共通の処理は一度検証し、利用する入口では、その結果を失わず表示・応答・拒否につないでいることを検証する | 共通処理の単体テストだけでは、呼び出し側の握りつぶしを検出できない |
| 不足の扱い | 既存不足は生成される不足基準に登録する。既に満たしていた適用先の回帰や、新規の入口の未分類・新規不足はゲートで止める | 初回移行を可能にしつつ、今後同じ漏れを増やさない |

### 1. 適用対象の列挙

共通 criteria に `scope`（適用対象の種類の配列）を追加する。書き方の正本は要件定義書のテンプレートに置く。scope の値は固定の列挙型にし、任意のパスのパターンや独自式を持たせない。共通エラーハンドリングを最初の適用対象とし、他の機能横断の criteria にも同じ仕組みを使えるようにする。対象の判定は ID の接頭辞に依存しない。実際の対象は次の規則で計算する。

| scope | inventory と契約から展開する対象 |
|-------|----------------------------------|
| `screen` | page、layout。画面の初期読み取り・取得済み表示、認証や権限に応じた表示を対象とする |
| `screen-operation` | product 画面に結び付く surface のうち、サーバー・外部サービスと通信する読み取り・書き込みの操作 |
| `server-read` | 読み取りを扱う Action、API、RPC、および明示したサーバー処理の入口 |
| `server-write` | 書き込みを扱う Action、API、RPC、および明示したサーバー処理の入口 |
| `http-api` | HTTP メソッド単位の API。OAuth のコールバックなど個別の応答規則を持つ入口も候補にし、理由を記録する |
| `background` | Discord bot の通知・チャンネル管理等、契約を設けたバックグラウンド処理の入口 |

`server-read` と `server-write` は契約の `classification` を用いる。処理の分類を決められないときや、契約が存在しない入口を、適用対象から外したとみなさない。既存の inventory の契約の不足として扱う。surface は既存の binding の branch と resolution から通信先を調べる。`optional-absent`・`external-navigation` だけの操作は候補から除く。`local` にはクライアント側の通信が含まれ得るため、通信を必要としないと確認できるまでは未分類として残す。Story 専用の surface は product の代わりに列挙しない。

画面が複数の独立したデータを読む場合、同じ target でも取得する情報と失敗条件に応じた複数の実行条件を設定する。レイアウトが担当するヘッダー等の状態は layout の target、一覧や詳細が担当する状態は page・surface の target とする。共通ロジックへの依存が inventory に見つかっただけで充足扱いにはしない。

バックグラウンド処理は page や Action と同じ自動列挙が現在無いため、worker の外部から起動される入口を inventory の function ID で契約に登録する。worker の entrypoint・scheduled handler・interaction handler から到達する処理の対応を確認し、入口の追加時に未登録を検出できる範囲を明示する。関数内の全てのローカルな補助関数に契約を要求しない。

### 2. 契約での適用と実行条件

`requirements[].commonCriteria` に、対象とする共通 criteria ID と既存の `executions[].variant` を列挙する。同じ variant に PC・スマホや複数の実行条件がある場合は、その全てが対象になる。適用の正本は `contract.target` とこの結び付きになる。条件によって該当しない共通 criteria は `contract.commonCriteriaNotApplicable` に理由と参照先を記録する。候補に対して適用・非適用のいずれも書かれていない場合は未分類として検出する。

記述例（既存の通知要約 API の契約への追記の構造。失敗条件の variant 自体は既存の実行条件の定義に追加する）。

```json
{
  "target": "api:src/app/api/notifications/summary/route.ts#GET",
  "classification": "read",
  "requirements": [
    {
      "aspect": "response",
      "commonCriteria": [
        { "id": "common.error.api-unavailable", "variants": ["auth-unavailable", "db-unavailable"] },
        { "id": "common.error.safe-response", "variants": ["auth-unavailable", "db-unavailable"] }
      ]
    },
    {
      "aspect": "authorization",
      "commonCriteria": [
        { "id": "common.error.api-unauthenticated", "variants": ["anonymous"] }
      ]
    }
  ],
  "commonCriteriaNotApplicable": [
    {
      "id": "common.error.api-conflict",
      "reason": "通知要約は読み取り専用で変更の競合が発生しない",
      "reference": ".claude/requirements/requirements-notifications.md"
    }
  ]
}
```

上記は追記箇所の抜粋であり、既存の `layers`、`expectation`、`basis`、`executions` 等も引き続き必要。対象の scope と合わない ID、存在しない variant、重複、適用と非適用の同時指定、引退した criteria の参照は静的検査で拒否する。非適用への変更や対象の削除には既存の `migrations.json` の移行手続きを用いる。

### 3. テストの対応付け

`scenarios/*.json` の既存の `checks[]` に `commonCriteria` の ID 配列を追加する。`checks` が持つ `target`・`aspect`・`layer`、case の `executions` の組を使い、対象と観点、実行条件を同時に証明する。case が複数の画面・操作を確かめる場合には、確かめた項目ごとに `checks` に記載する。

```json
{
  "caseId": "notifications-summary-auth-unavailable",
  "status": "implemented",
  "layer": "integration",
  "checks": [
    {
      "target": "api:src/app/api/notifications/summary/route.ts#GET",
      "aspect": "response",
      "layer": "integration",
      "commonCriteria": ["common.error.api-unavailable", "common.error.safe-response"]
    }
  ]
}
```

例では `auth-unavailable` の実行条件を case の `executions` に付ける。`db-unavailable` も必要な契約であれば、もう一つの実行条件の登録と assertion が必要。`satisfies` は個別要件の ID を今までどおり結ぶために使用する。scope を持つ criteria を case 直下の `satisfies` や `meta.criteria` で指すことは、どの入口の証拠か特定できないため拒否する。共通処理の単体テストは、そのロジックの検証として書けるが、入口の適用先を満たしたテストとは数えない。

画面のエラー境界の Story でエラーの見た目と再試行を確認していても、実際の取得処理が失敗を握りつぶしていないことは別に確かめる。画面の入口で障害を受け取ったときにその表示へ進むことも含めて、対象の criteria 全体を満たすテストを結ぶ。必要な観点が別のテストに分かれている場合は、契約に必要な両方の実行条件を登録する。

適用候補の全体は次の関係になる。

```mermaid
flowchart TD
  R[共通 criteria・scope] --> A[適用候補の展開]
  I[既存 inventory] --> A
  A --> C[入口の契約]
  C -->|適用| E[criteria × target × aspect × execution]
  C -->|非適用・理由| X[明示した例外]
  T[既存 case・checks・実行登録] --> E
  E --> G[静的ゲート・不足基準]
  X --> G
  G --> P[画面・操作別の充足状況]
```

### 4. 充足状況と回帰の判定

既存の一般 criteria の充足条件は維持し、scope を持つ criteria は適用候補の分類が終わり、全ての適用先・観点・必要な実行条件が検証済みの case に結び付いた場合に充足とする。既存の `invariant`・`authorization` の integration 要件、case の `implemented`、実行登録の要件を引き継ぐ。静的ゲートは結び付きの成立を、実行ゲートは実際に登録したテストが通ることを確認する。assertion が要件全体を確かめていることはレビューと障害の注入による確認で担保する。

`criteria-pending.json` の生成形式は v2 とし、すべての不足 criteria の `ids` と、scope を持つ criteria の不足（criteria ID・target ID・aspect・layer・既存の executionKey または未分類）を `scoped` に保存する。非適用と理由は契約に保持する。比較元の v1 は固定コミットの履歴を読むためだけに解釈する。作業ツリーの正本の形式は v2 に切り替え、旧形式の生成を残さない。要件ビューアーは従来の ID 集計に加え、保存した台帳の対象別の不足・契約上の適用を表示する。

初回の移行時は、共通要件の既存適用候補と既存の未確認項目を全て展開して不足基準を生成する。後続の比較で以下を別々に判定する。

- 既に成立していた criteria と対象の結び付きが失われた場合は回帰として失敗する。
- 既存の active な共通要件の対象となる新規画面・操作・API が未分類か未検証の場合は失敗する。既存の不足基準に追加して回避することはできない。
- 新規の共通要件が増えた場合は、既存の通常 criteria と同じく初回の不足を記録できる。対象の分類は省略できない。
- 対象の削除・非適用への変更・必要な実行条件の削減は、既存の移行記録で理由を確認する。単なるテスト削除は許可されない。

`static-gate.json` において、共通 criteria ごとの全体の充足と、各 target の適用・非適用・未分類・未検証を出す。画面ごとの一覧はこの結果から生成できるようにする（画面内に台帳の管理 UI を作る要件は無い）。例えば次のように、通知の確認が終わってもホームの不足が見えることが必要。

| 共通要件 | 対象 | 必要な観測 | 状態の例 |
|----------|------|------------|----------|
| `common.error.read-retry` | 通知画面 | 読み取り失敗・再試行・成功後の表示 | 検証済み |
| `common.error.read-retry` | ホーム画面 | 利用者情報・各独立区画の読み取り失敗時の再試行 | 不足 |
| `common.error.api-unavailable` | 通知要約 GET | 認証・DB の一時障害で503 | 不足 |
| `common.error.api-unavailable` | セッション一覧 GET | 認証・DB の一時障害で503 | 不足 |
| `common.error.api-conflict` | 通知要約 GET | 読み取り専用 | 非適用（理由あり） |

## 前提条件

- 要件定義書: [共通エラーハンドリング](../../.claude/requirements/requirements-common.md) と各機能の要件定義書。
- 台帳と fixture: 現行の inventory、contracts、scenarios、profiles、fixtures、case の実行登録を継続利用する。障害注入用 fixture の準備は実装計画の最初の対象機能で行う。
- この計画では検証基盤を整える。アプリのエラーハンドリング実装は、その結果に出る適用先・criteria ごとに別の実装計画で行う。
- リモート DB への適用: なし。
- ゲートの区切り: Batch ごと。

## Batch 1: 共通 criteria の適用先を決める

### Step 1-1. scope と適用関係の定義

- [x] 完了

要件定義の schema、テンプレート、契約の schema に scope・commonCriteria・非適用を追加する。全 active の共通 criteria に scope を与える。既存 inventory と contracts から候補を展開し、入口の契約で適用・非適用・未分類を出す。worker の入口を含める。

- 満たす criteria: なし（検証基盤の準備）
- 対象ファイル: `scripts/e2e/criteria.ts`、`e2e/ledger/schema.ts`、`.claude/templates/requirements-template.md`、`.claude/requirements/requirements-common.md`、`scripts/e2e/requirements.ts`

### Step 1-2. 適用先の検査

- [x] 完了

実際の対象と scope を照合し、存在しない target・criteria ID・variant、適用漏れ、根拠がない非適用を検出する。既存の stage 済み台帳の schema・参照検査にも新しい参照を含める。

### Review Checkpoint: Batch 1

- [x] 要件・台帳の読み取りと参照検査のテストが通る
- [ ] `pnpm check`、`pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [ ] レビュー・指摘修正・コミット

## Batch 2: 適用先ごとの証拠と不足を判定する

### Step 2-1. scope を持つ criteria の対応付け

- [x] 完了

`checks[].commonCriteria` を収集し、契約の commonCriteria、target、aspect、layer、登録された execution と照合する。対象を持たない共通 criteria の結び付きが成立しないことを確かめる。

- 満たす criteria: なし（検証基盤の準備）
- 対象ファイル: `scripts/e2e/staticGate.ts`、`scripts/e2e/criteriaCoverage.ts`、`scripts/e2e/requirements.ts`、`scripts/e2e/criteriaLinks.ts`

### Step 2-2. 不足基準・移行・回帰防止

- [x] 完了

v2 の不足基準を生成する。固定比較元の履歴との比較、CI・stage・pre-push の経路、適用先・実行条件が削減されたときの policy delta および静的レポートを更新する。普通の criteria の不足と回帰の扱いを維持する。

- 対象ファイル: `scripts/e2e/criteriaCoverage.ts`、`ledgerRefresh.ts`、`staticGate.ts`、`policy.ts`、`stagedLedger.ts`、関連するテスト

### Review Checkpoint: Batch 2

- [x] 同じ共通 ID を持つ2画面のうち1画面だけ検証すると、もう1画面が不足として残るテストが通る
- [x] 新規画面・不足の回帰・不正な非適用に関するテストが通る
- [ ] `pnpm check`、`pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [ ] レビュー・指摘修正・コミット

## Batch 3: 全対象の不足を初期登録する

### Step 3-1. 共通エラー要件を展開する

- [x] 完了

現行の inventory に対して共通34件を展開する。既存の各契約で条件全体を確認できるテストだけを結ぶ。適用関係を決めていない候補は未分類の不足として初期登録する。既存の core 契約に障害用の実行条件を追加するのは実テストを追加するときとし、基盤整備のために実装されていないケースを契約済みと扱わない。対象でまだ確かめられていない条件は不足のまま残し、別途実装で解消する。

- 対象ファイル: `e2e/ledger/contracts/*.json`、`e2e/ledger/scenarios/*.json`、`e2e/ledger/criteria-pending.json`

### Step 3-2. 実装・レビューの入口に組み込む

- [x] 完了

既存の要件定義・テスト作成の手順書に scope 付き criteria と target の結び方、非適用の扱い、対象別の不足を確認する手順を追加する。旧形式の書き方や別の画面一覧の運用を併存させない。

### Review Checkpoint: Batch 3

- [x] 全候補を列挙し、未分類・未検証の不足を対象別に把握できる
- [x] `pnpm requirements:check`、`pnpm e2e:ledger:check --base <比較元>` 通過
- [ ] `pnpm check`、`pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [ ] 最終レビュー・指摘修正・コミット

## ファイル一覧

| ファイル | 変更内容 |
|----------|----------|
| `.claude/requirements/requirements-common.md` | 共通 criteria に scope を追加 |
| `.claude/templates/requirements-template.md` | scope と個別の対応付けの規則 |
| `scripts/e2e/criteria.ts`、`criteria.test.ts` | scope の読み取り・検証 |
| `e2e/ledger/schema.ts`、`scripts/e2e/ledger.ts`、`stagedLedger.ts` | 適用関係と対象別の証拠の schema・参照検査 |
| `scripts/e2e/requirements.ts`、`criteriaCoverage.ts`、`criteriaLinks.ts`、`staticGate.ts` と関連テスト | 適用先の列挙と充足の検査 |
| `scripts/e2e/ledgerRefresh.ts`、`policy.ts`、関連する履歴照合・移行のテスト | 不足基準・回帰・移行の検査 |
| `e2e/ledger/contracts/*.json`、`scenarios/*.json`、`criteria-pending.json` | 対象の初期登録と生成結果 |
| `docs/testing/e2e-ledger-howto.md`、要件・テスト作成の手順 | 要件から適用先へ結ぶ方法を記載 |

## 検証方法

基盤実装とレビュー修正後は、34件の scope 付き criteria から708の入口・操作、7,826組の候補を生成した。通常の criteria の集計も維持している。後続の適用先調査・既存テストへの紐付け・レイヤー選定の結果は [共通エラーハンドリングの適用先と検証レイヤー](common-error-application-classification.md) を参照する。

### 自動テスト

- 同じ共通 criteria に対する2つの画面のうち、1つの画面の case だけを登録したときに、もう1つの画面の不足が残る。
- 同じ target の認証障害・DB障害のうち、片方の variant しか無い場合に不足が残る。
- Storybook で実際のエラー表示を確認した case は画面表示の共通要件を満たせる。取得処理の失敗からその表示に至る経路も必要な要件の場合は、それを確かめる case が無ければ不足が残る。DB の不変条件や API のステータスの検証はそれぞれの入口で必要とする。
- 未分類の新規ページ・Action、scope と合わない適用、存在しない target・variant、適用と非適用の両方の指定が拒否される。
- 共通 criteria を対象の指定なしで `satisfies`・`meta.criteria` に書いても充足にならない。
- 既に検証できていた対象のテスト削除、適用範囲・実行条件の削減、非適用への変更を検出する。
- 改修前からの不足、固定コミットにある v1 の不足基準、通常の個別 criteria の判定が維持される。

```powershell
pnpm requirements:check
pnpm test:e2e-tools
pnpm e2e:ledger:update
pnpm e2e:ledger:check --base $(git merge-base origin/main HEAD)
pnpm quality:changed --base $(git merge-base origin/main HEAD) --no-shadow
```

### 手動確認

- [ ] 共通要件から画面・操作の適用先、不足の理由、結び付くテストを追える。
- [ ] 画面を起点に適用される共通要件と機能固有の要件を追える。
- [ ] 通知画面の対応が終わっても、ホーム・セッション一覧に残る同じ共通要件の不足が表示される。
