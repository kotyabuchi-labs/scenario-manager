# 共通要件に対する既存UT・複合証拠の再利用

## Context

共通エラー要件の適用先調査では、同じ処理に対する既存UTが複数の入口で利用できる一方、現在の基盤ではUTをscope付き要件の証拠にできない。`criteriaLinks.ts` は `unit`、`unit-dom`、`component` の `meta.criteria` を静的に収集するが、`criteriaCoverage.ts` はscope付きIDの直接参照を拒否する。`scopedCriteria.ts` は既存契約の `commonCriteria` とcaseの `checks[].commonCriteria` を照合し、サーバー入口はIntegration、画面はStorybook/Browserの登録を要求する。case側の参照は全executionに適用されるため、特定variantだけのassertionも記録できない。

この制約を解消し、共通ロジックのUTを一度実行し、そのロジックが個別入口の必要な条件で働く証拠と組み合わせる。共通要件自体の定義は `.claude/requirements/requirements-common.md`、適用先の候補は既存inventoryを使用する。調査結果は [適用先分類表](common-error-application-classification.md) を参照する。本計画は検証基盤の設計であり、アプリのエラーハンドリング本体の改修や新規E2Eの一括作成を含まない。

## 決定事項

| 項目 | 方針 | 理由 |
|---|---|---|
| 適用判定の正本 | scope付き要件の判定と検証条件を台帳の `common-criteria/*.json` に集約する | 通常の E2E 契約のない局所操作にも非適用を記録でき、7,826組を1ファイルで編集する競合を避けられる |
| 検証条件 | `criterion ID × target ID × condition ID × aspect` を不足の単位とし、複数の証拠を結べるようにする | 業務上の失敗条件と runner の execution を分離し、UTと複数runnerの結果を合わせられる |
| UTの識別 | テスト関数の `meta.commonEvidence` の一意なIDを、既存のテスト分類とともに静的に収集する | ファイルの行番号やタイトル変更が証拠のidentityに影響しない。同じテストを複数条件に参照できる |
| UTの利用 | 対象全体を確認するUT、共通ロジックUTと入口の配線証拠を合わせる方式の2種 | UTだけで条件が完結する場合と、入口での挙動を確認すべき場合を明示する |
| 実HTTPの証拠 | Browser profileでも実HTTPのレスポンスを確認する既存caseはHTTP応答条件の証拠に採用する | 実ランタイムでのHTTP応答を既に観測している場合、同じテストをIntegrationに複製する必要がない |
| 実行 | 既存 `test:unit`、Integration、Storybook、Browserのジョブを利用する。参照数でテストを増殖させない | UTは現在CIで全件実行され、E2Eは実行identityごとに選択される |
| 実DB・認可・原子性 | 認可、不変条件、DBの保存状態に関わる条件は実DBのIntegration、またはその用途を満たす既存実行証拠を必要とする。単なるHTTPステータス・モック・UI表示から充足を推測しない | 実際の副作用、RLS、永続化の整合性を保証する |
| 証拠の確認 | 静的検査では参照の整合と実行予定を照合し、品質ゲートで当該テストの成功を確認する | `meta` の宣言だけで実行済みとみなすことを防ぐ |

## 証拠の構造

### 1. 適用先と検証条件

`e2e/ledger/common-criteria/*.json` に、scopeを持つ対象ごとに共通要件の適用・非適用と適用時の必要条件を置く。既存の台帳コレクションの読み込み方式を使い、機能単位に分割する。共有証拠はコレクション内の `shared.json` 等に一度だけ置き、参照と重複検査はコレクション全体で行う。通常の契約は引き続き `contracts/*.json` で維持し、共通要件のためだけに通常契約を増やさない。既設 `requirements[].commonCriteria`、`contract.commonCriteriaNotApplicable`、`checks[].commonCriteria` は新形式に一括移行して削除する。

適用の定義は `criterion ID`、`target ID`、`conditions` から成る。各conditionは対象・criterion内で一意のID、aspect、具体的な失敗条件・期待する結果、検証方式、必要な証拠の配列を持つ。適用を決めた段階は条件を `planned` として置ける。必要条件が空の場合や証拠がない場合は未検証となる。非適用には理由と参照先を必須とする。inventoryに無いtargetやscopeに一致しないtarget、退役criterionを拒否する。候補の抽出は現行のinventoryと通常契約の `classification` を使い続け、通常契約がない対象は現行どおりread/writeの両方を候補とする。対象のclassificationを別台帳に重複して持たせない。

既存の全条件を必要とする判定を保つため、caseの参照は `caseId` とvariantだけで解決せず、profile・project・runtime・variant・actorBindingsによって既存の `executionKey` に一致するexecutionの集合を明示する。必要な観点には `check.target` と `check.aspect` を使い、case登録との照合を引き継ぐ。通常のcaseが複数条件に使われるときもcase自体は一つとする。例えば `notifications-summary-read-deny` の `anonymous` のみを401条件へ、`outsider` を閲覧拒否の条件へ結ぶ。

### 2. UT証拠の参照と役割

証拠 ID はテストの `meta.commonEvidence` にインラインの文字列リテラル配列として一度だけ宣言し、適用先の台帳で参照する。既存の `criteriaLinks.ts` のAST解析を再利用する。1 IDを複数のテストに重複して宣言できない。複数assertionを1テストで確かめるときは、それぞれに明確なIDを持たせる。`meta.criteria` は引き続きscope無し要件用とし、共通要件IDをそこに書いて共通処理の全呼出元を充足扱いにはできない。

証拠を同じ台帳内の `evidence` に登録し、ID・役割・検証対象の実装symbol/target・検証する条件と実測する結果を保存する。役割は `direct`（入口自身の全条件）、`logic`（共通ロジックの性質）、`wiring`（入口における条件の伝播）の3つ。UT証拠は既存Vitest projectから、E2E証拠はcaseの実行登録から解決する。存在しないテストID、適用先、helper symbol、証拠役割の不一致、実行profileの不一致を静的エラーにする。未実装の証拠を架空のテストIDとして登録しない。

- **direct** はUTが実際の対象入口を呼び、その要件の前提、失敗の注入、応答・状態を全て確認している場合に使用する。例えば実際のroute handlerを呼び入力不正の400応答と副作用の抑止を確認するUT。実DBの挙動をmockしたUTは、実データ整合性の証拠として扱わない。
- **logic + wiring** は共通ロジックの実装symbolと、対象で使う障害条件が一致する証拠を参照する。入口がそのロジックを正しい条件・引数で呼び、結果を取り違えずに外へ伝えることを配線証拠で確認する。例えば応答503を生成するhelperのUTと、対象APIが障害分岐でhelperの応答を返すUT。helperのimportやinventoryのcallsエッジだけでは配線の成立を証明しない。
- 配線は1つのテストで複数の対象を確認できる。例えばmiddlewareのmatcherに該当するAPIパスの一覧を実際のmatcherで照合する行列テストと、実middlewareの429応答と早期returnを確かめるテスト。対象・実行条件ごとのassertionを特定するための完了IDをassertionの直後に記録し、宣言された集合と実行時の完了集合を照合する。単に同じテストを全対象へ参照することでは配線の必要条件を満たさない。

共有するlogicのIDを別の対象に増やす際も、対象のwiringを必須にする。条件の対応が取れるか（認証障害の種類、権限、対象データ、通信障害の前後、HTTPステータス、表示など）は証拠を登録する際のレビュー事項。静的に証明できない分岐の妥当性をinventoryから推測しない。複合証拠は `allOf` のみを採用し、いずれか欠ければ不足にする。証拠の役割を持たない単なるIDの連鎖・循環・別targetの配線を拒否する。

#### 具体的な台帳の形（設計例）

```jsonc
{
  "applications": [
    {
      "criterionId": "common.error.api-rate-limit",
      "target": "api:src/app/api/notifications/summary/route.ts#GET",
      "status": "applicable",
      "conditions": [
        {
          "id": "ip-limit-exceeded",
          "aspect": "response",
          "expectation": "IP制限の対象パスに対する上限超過で429とRetry-Afterを返し、通常処理は実行されない",
          "verification": {
            "allOf": [
              { "id": "rate-limit-response", "role": "logic" },
              { "id": "rate-limit-middleware-wiring", "role": "wiring", "condition": "notifications-summary" }
            ]
          }
        }
      ]
    }
  ]
}
```

ここでのIDは予定する構造の例であり、この記述だけでテスト証拠を作成しない。同じ `rate-limit-response` は他のAPIでも参照できる。`rate-limit-middleware-wiring` がまとめてmatcherの行列を検証する場合、実行結果に対象パスに対応する完了IDが存在することを確認する。1つのテストが行列全体を確かめる構成では、そのテストは1回実行される。必要な入力条件ごとのテスト結果は個別に識別できるようにする。

### 3. 具体的な再利用

| 要件・既存テスト | 共有証拠 | 対象側の証拠 |
|---|---|---|
| `common.error.api-rate-limit` / `src/lib/__tests__/requestRateLimit.test.ts` | 共通helperが上限超過時に429、Retry-Afterを返す | 実middlewareの対象パス行列（画像拡張子の例外を含む）と、上限超過時に通常の処理へ進まないこと。実Cloudflareの制限サービスを検証する必要がある条件は別にIntegrationを要求 |
| `common.error.partial-read` / ホームの `viewModel.test.ts` | 5区画の個別失敗と他区画の保持 | pageが取得済み区画と失敗状態を適切に表示する既存component UT／Storybook。再試行実行が必要ならその案内・通信を対象に別条件を設定 |
| APIのroute UT | 実handlerの入力不正・401・不在等の全条件をdirectで確認できる場合に採用 | 実際の認証/RLS/DBを検証する必要がある条件はIntegrationを残す。現行500応答しか確認しないUTは503の証拠にしない |
| `notifications-summary-read-deny` | existing integration execution `anonymous` の401 | `outsider` の200と他人の通知の不在は閲覧拒否の別条件。両者を誤って混同しない |
| `guest-feedback-screenshot-login` / `auth-feedback-screenshot-unreferenced` | 既存browser caseの `request.get` と実際の401/404のassertion | direct HTTPのレスポンス観点として登録。セッション失効や実データの秘匿、不存在条件のうち未確認のものは未検証 |

これらは実際に観測済みのassertionに限って採用する。テストの修飾（skip、todo、only、条件付き、失敗期待）・複数登録・テスト分類移動・証拠登録と実行結果のずれを検出する。初回対応では静的に解決できる `it`/`test` を使う。ホームの既存UTのように `it.each` が文字列リテラルの有限集合を列挙している場合、そのリテラルを実行上の識別子に利用する。共通証拠用metadataを1宣言と数え、各行の実行結果と完了IDをパラメータの識別子に対応させ、全行が実行されたことを照合する。動的な行・実行対象を静的に確定できない記述は初回対応に含めない。既存テストの件数・条件を保てる方法を優先し、それ以外は対象条件を明記した通常テストとして証拠を登録する。

### 4. 静的な不足と実行の成功

要件の行を `unclassified`、`not-applicable`、`unverified`、`registered` に分ける。`registered` は必要な証拠が存在し現在の品質ゲートで実行されることを静的に証明できた状態。現行の `verified` と同じ静的観測を明示した名称とし、実行しない静的コマンドの成果物では通過済みと表示しない。実際の成功は同一固定入力についての品質receiptで確認する。レポートには条件・構成証拠・層・実行予定・実行結果を表示する。

`test:unit` は既にローカル品質ゲートでもCIのquality matrixでも全unit系projectを1回ずつ流している。そこに証拠登録と完了の確認を組み込む。Vitest実行で登録IDと実行結果を読み取れる共通のreporter/fixtureを用い、成功したcaseのID・project・完了IDの集合を機械可読な安全なreceiptに出力する。既存reporterの利用可能な公開APIと実行結果の表現は実装開始時に確認する。テスト本体のログやAssertionError本文・認証情報をreceiptに記録しない。必要な証拠がskipされた、登録だけで実行されなかった、完了IDが欠けた、重複した場合は `test:unit` の失敗とする。既存の `meta.criteria` の挙動は維持する。

`qualityChanged` は固定したbase・HEAD・index・worktreeと品質run IDにunit証拠receiptを照合し、E2Eの既存子receiptとともに全必要条件の証拠を確認する。CIは現在のmatrix構成を維持し、`test:unit` のjobで安全なreceiptをartifactとして渡し、aggregateがplannerの期待集合、SHA、run ID/attemptと照合する。CIのqueue reuseでも共通証拠のdigestと固定入力が一致する成功receiptを要求する。unitの結果のためにE2E plannerを待たせない。unitの証拠ごとの追加ランナー起動も行わない。

E2E差分選択は既存execution identityで合集合を作る。共通条件が同じcaseの同じexecutionを参照しても重複実行しない。配線や共通処理の変更時に依存する実行が取り漏れないよう、証拠から対象への参照関係を既存選択の入力へ加える。解決不能な変更は既存のfull-requiredへフォールバックする。変更対象がUTだけで全UTを流す場合でも、新しいE2E実行を条件数だけ追加することはない。

差分選択では共通証拠の宣言・参照を変更するだけの変更と、実装コードや契約の挙動変更を区別する。unit系projectに属して証拠が解決できるテストファイルの変更だけであれば、既存の `test:unit` の実行結果を使い、参照先の件数を理由としたfull-requiredへの切替は行わない。実装コードの依存範囲、未登録runner、基盤自体の変更など、従来のfull-requiredを必要とする他の理由は維持する。

### 5. 不足の回帰防止と移行

生成する不足基準のidentityは `(criterion ID, target ID, condition ID, aspect)` とする。同じ条件に必要な証拠の種類・実行が増えた場合は不足の明細に保持する。比較元のv2の `aspect/layer/execution` を移行時に対応表で新条件IDへ一対一で結び、既存の不足・成立状況が変化していないことを検証する。現行ファイルは新schemaのみ使用し、履歴の比較に限り旧形式を読む。conditionの削除、条件の弱化、証拠役割や必要な実行の削減、既存適用の非適用化、scope削減をpolicy deltaに含める。未検証を登録数の変化やUTへの移動で見えなくすることを拒否する。初回の新規共通要件に含まれる分類は理由と参照先で確認し、既存の適用から非適用への変更は移行記録を必要とする。

## 前提条件

- 要件定義書: `.claude/requirements/requirements-common.md`（対象のcriteriaを変更しない）
- 台帳とfixture: 既存の共通要件の適用判定・case・profile・fixtureを引き継ぐ。新規fixtureは計画しない。
- リモートDBへの適用: なし。
- ゲートの区切り: Batch 1〜3の静的検査を各Batchで実行し、Batch 4で全体品質ゲートをまとめて実行する。
- 環境: 既存のVitest project分類、E2Eの専用環境・実行登録、ローカルとCIのquality matrix/aggregateを使用する。

## Batch 1: 適用先と証拠の静的な正本を整える

### Step 1-1. 共通要件専用の台帳と参照schema

- [ ] 完了

`common-criteria/*.json` の適用・非適用・検証条件・証拠の型と読み込みを追加。候補inventoryと既存契約の参照照合、case execution集合、ファイルをまたいだ重複証拠、role不整合、無効な参照を検査する。`planned` の条件を登録できるようにする。通常契約が存在しない対象の分類も正式に保存できるようにする。

- 満たす criteria: なし（検証基盤の準備）
- 対象ファイル: `e2e/ledger/schema.ts`、`e2e/ledger/common-criteria/*.json`、`scripts/e2e/ledger.ts`、`scripts/e2e/scopedCriteria.ts`、関連テスト

### Step 1-2. 現在の記録の移行と不足の同一性

- [ ] 完了

現行契約・ケースの共通欄を新形式に移す。同じ対象・conditionと実行の不足や充足の状態を保存し、既存のscope付きrecordを消したり根拠なく充足を増やしたりできないことを確認する。旧形式は履歴比較だけ使用し、現在のファイルの二重管理を解消する。分類表の7,826組をすべて台帳に反映し、対象に通常契約がない非適用や適用予定も根拠・参照先を照合して保存する。具体的な条件・必要な証拠が未決済の適用は未検証を維持する。既存分類を変更する際は履歴規則を適用する。

- 対象ファイル: `scripts/e2e/criteriaCoverage.ts`、`scripts/e2e/policy.ts`、`scripts/e2e/staticGate.ts`、`scripts/e2e/ledgerRefresh.ts`、台帳・不足基準と関連テスト

### Review Checkpoint: Batch 1

- [ ] 関連するschema・回帰テストと静的台帳検査が成功
- [ ] `pnpm check`、`pnpm typecheck`、関連する `test:e2e-tools` が成功
- [ ] `/review-diff`、指摘修正、ゲート区切りに従ったコミット

## Batch 2: UT登録と配線証拠の検証

### Step 2-1. 既存UTの証拠収集

- [ ] 完了

`criteriaLinks` の既存AST解析・test project分類を共有し、`meta.commonEvidence` のID、テストファイル、project、位置、登録重複を収集する。直接の証拠と共有ロジック・配線証拠の対象及び条件を契約と照合し、複合証拠の各要素が全て必要であることをテストする。

- 満たす criteria: なし（検証基盤の準備）
- 対象ファイル: `scripts/e2e/criteriaLinks.ts`、`scripts/e2e/scopedCriteria.ts`、`scripts/e2e/staticGate.ts`、関連テスト

### Step 2-2. 既存runner内の成功証拠の記録

- [ ] 完了

実行前の期待ID集合と実行後の成功・完了ID集合を既存 `test:unit` の中で照合する。同じテストが多くの対象を確かめる場合も実行は1回とする。テストが未実行、skip、fail、証拠完了の漏れである場合に失敗する。Vitestの公開reporter APIを確認し、現在のintegrationの検証結果の記録を参考に最小限のreporterとテスト補助を導入する。

- 対象ファイル: `vitest.config.ts`、テスト補助・reporter、`scripts/e2e/qualityChecks.ts`、関連テスト

### Review Checkpoint: Batch 2

- [ ] UT証拠の正常・欠落・失敗・複数対象のテストが成功
- [ ] `pnpm check`、`pnpm typecheck`、関連する `test:e2e-tools`、静的台帳検査が成功
- [ ] `/review-diff`、指摘修正、ゲート区切りに従ったコミット

## Batch 3: 品質ゲート・実行選択・ビューアーの接続

### Step 3-1. 品質receiptと既存E2E実行選択の照合

- [ ] 完了

固定入力とunitの安全なreceiptをローカル品質ゲートとCI aggregateで照合。期待ID集合、run identityの不同、結果欠落を拒否する。caseの対象・variantごとの証拠を選択に含め、既存execution identityで重複を除去する。実HTTPのBrowser caseは応答を確かめる直接の証拠として扱い、権限やDB整合性の実証を要求する条件に流用しない。

- 満たす criteria: なし（検証基盤の準備）
- 対象ファイル: `scripts/e2e/qualityChanged.ts`、`scripts/e2e/qualityCheckCli.ts`、CIのplanner/aggregate・差分選択/receipt照合、`.github/workflows/test.yml` と関連テスト

### Step 3-2. レポート・開発手順の更新

- [ ] 完了

静的な登録済みの状態、未検証の必要証拠、実際の成功結果、共有証拠への参照先をビューアーと手順書で表示。充足・不足基準を新しい正本と同じ判定で生成し、スキルの旧方式を削除する。`requirements`・`gen-test` の正本から生成スキルを同期する。

- 対象ファイル: `scripts/req-viewer/*`、`docs/testing/e2e-ledger-howto.md`、`.skillshare/skills/requirements/SKILL.md`、`.skillshare/skills/gen-test/SKILL.md`、関連テスト

### Review Checkpoint: Batch 3

- [ ] 固定入力・CI aggregate・差分選択・レポートの関連テストおよび静的台帳検査が成功
- [ ] `pnpm check`、`pnpm typecheck`、関連する `test:e2e-tools` が成功
- [ ] `/review-diff`、指摘修正、ゲート区切りに従ったコミット

## Batch 4: 既存テストを使用した受け入れ検証

### Step 4-1. 少数の既存ケースで移行効果を確認

- [ ] 完了

IP制限の既存UTを共有logicとして登録し、実middlewareと対象APIへの配線の必要証拠を明示する。ホームの既存UT・component test、既存route UT、通知APIの401 variant、実HTTPのスクリーンショットのcaseをそれぞれの条件に照合して登録できる範囲で登録する。条件全体を証明できない既存テストは追加すべき証拠を不足に残す。アプリのエラー処理自体の修正は後続に置く。

- 満たす criteria: なし（検証基盤の受け入れ。現行のassertionで保証できる共通criteriaのconditionだけを結ぶ）
- 対象ファイル: 共通要件台帳、既存テストmetadata、既存品質ゲートのケース登録

### Step 4-2. 検証数・実行時間の照合

- [ ] 完了

同じUTを複数入口の証拠とした場合のunit実行件数が増えないこと、同じcase/executionを二つのconditionから参照してもE2Eの実行計画が増えないことを確認する。同じ固定入力・環境・比較元で追加前後のrunner件数と品質ゲート時間を比較する。基盤の変更自体によるfull-required選択と、実際のアプリテスト追加を別々に計測する。

### Review Checkpoint: Batch 4

- [ ] 既存UTの共有登録・入口への紐付け・variant別HTTP証拠の検証が成功
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 1開始時のHEAD> --no-shadow` 通過
- [ ] `/review-diff` 実行・指摘修正
- [ ] レビュー通過後にコミット作成

## ファイル一覧

| ファイル | 用途 |
|---|---|
| `e2e/ledger/common-criteria/*.json`（新規） | 共通要件の対象別分類と検証条件・共有証拠の正本 |
| `e2e/ledger/schema.ts`、既存契約・scenario | scope用schemaと参照、既存形式の移行 |
| `scripts/e2e/criteriaLinks.ts`、`scopedCriteria.ts`、`criteriaCoverage.ts` | UT収集、条件・複合証拠の照合、不足比較 |
| `scripts/e2e/ledger.ts`、`ledgerRefresh.ts`、`staticGate.ts`、`policy.ts` | 読込、生成、回帰防止 |
| `vitest.config.ts`、unitのreporter/fixture（新規） | 既存runner内の成功証拠 |
| `scripts/e2e/qualityChecks.ts`、`qualityChanged.ts`、`qualityCheckCli.ts`、CI/選択/receipt関連ファイル | ローカルとCIで成功証拠に基づく判定 |
| `.github/workflows/test.yml` | unit receipt受け渡し |
| `scripts/req-viewer/*`、`docs/testing/e2e-ledger-howto.md`、スキル正本 | 共通要件の登録・結果の表示と運用 |

## 検証方法

- shared logicの成功・配線未登録・配線の誤target/誤condition、入口direct UT、複数対象を確認した単一テスト、同一caseの特定variantをそれぞれfixtureで検証する。
- 片方の対象だけ配線が失われた場合はその対象の不足だけが増え、共通logicのテストが欠けた場合は所有する全対象に不足または実行失敗が伝播することを確認する。
- `skip`、`todo`、`only`、同名テスト、metaの動的な展開、分類project違い、宣言と完了IDの不一致、古いreceipt、CIの別run/attempt、条件削除の検証を行う。
- `pnpm requirements:check`、`pnpm e2e:ledger:update`、`pnpm e2e:ledger:check --base <固定比較元>`、`pnpm test:unit`、`pnpm test:e2e-tools` を用いて全登録と不足の整合を確認する。
- 最終的に `pnpm quality:changed --base <固定比較元> --no-shadow` のreceiptとCIのaggregate検査を通し、静的レポートと実行結果が同じ条件・実行identityを確認したことを照合する。
