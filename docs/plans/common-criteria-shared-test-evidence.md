# 共通要件を、既存のテストで入口ごとに確かめる

## Context

共通エラー要件（`requirements-common.md` の34件）は、多くの画面・操作・API に当てはまる。どの入口で確かめたかを台帳に残し、確かめていない入口を不足として見えるようにする。

初期実装（ブランチ `feat/issue-232-review-common-evidence`。main には入れない）には、次の問題がある。

- UT を証拠にできない。共通ロジックを UT で確かめても、入口ごとに Integration や Storybook が要る。
- case を結ぶと全 variant に効く。`notifications-summary-read-deny` の `anonymous` だけを 401 の証拠にできない。
- 実 HTTP の応答を確かめる Browser の case を、API の証拠にできない。
- 非適用を「要件 × 対象」の組ごとに書く。画面操作612件のうち436件は適用が1件も無いのに、4,796行になる。

この計画は、台帳の形と静的検査だけを直す。runner・CI・品質ゲートの流れは変えない。

### 順番

1. #221 の実装（計画 issue-221-current-user-reasons（ee5653eb））を先に main へ入れる。済み。
2. そのテストを実例にして、この計画（#232 の B）を実装する。
3. 既存テストの候補389組の確認（C）と、機能ごとの残りの実装（D・E）を、機能単位で進める。

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| 正本 | `e2e/ledger/common-criteria/<機能>.json` に、対象ごとの判定と証拠を置く。形は契約と同じ JSON 配列 | 通常の契約が無い対象も書ける。契約に欄を足さずに済む |
| 不足の基準 | `criteria-pending.json` とは別の `common-criteria-pending.json` に置く | `criteria-pending.json` の形を変えずに済み、古い形の読み替えが要らない |
| 不足の単位 | 要件 ID × 対象 ID × 条件 ID | 1つの要件でも、認証の障害と DB の障害のように条件が分かれる |
| 免除 | 画面操作は、対象ごとに1件「共通要件に当たる通信をしない」と理由を書ける | 判断しているのは操作の役割で、要件ごとの判断ではない。4,796行が436件になる |
| UT の証拠 | テストの `meta.commonEvidence` に証拠 ID を書き、台帳から参照する。1つの条件は1つの `it` で確かめる | 行番号やテスト名が変わっても結び付きが切れない |
| 共有する UT | 2つ以上の対象が参照する UT だけでは、条件を満たしたことにしない。その対象だけを指す証拠（配線の UT か case）を必ず1つ求める | 共通ロジックが正しくても、呼び出し側が結果を握りつぶすことがある |
| 認可・不変条件 | Integration の証拠を必ず求める（今と同じ） | モックでは、DB の保存状態や RLS を確かめられない |
| UT が流れたこと | 静的に「必ず流れるテスト」だけを数える。合否は `test:unit` の成功で決まる | `test:unit` は手元のゲートでも CI でも全件流れ、CI の集約はその成功を必須にしている |
| 初期実装 | 取り込まない。main から新しいブランチを切り、要件定義書と計画だけを持ち込む | 初期実装の形は main に一度も入っていない。履歴に残すと、台帳の比較で消した形と比べることになる |

### 採らなかった案

| 案 | 理由 |
|------|------|
| UT の実行 receipt、reporter、CI artifact、run ID の照合 | `test:unit` の合否と同じことを二重に確かめるだけになる |
| assertion の直後に記録する完了 ID | 印の行まで進んだことしか示さない。条件ごとに `it` を分ければ、テストの成否で分かる |
| 証拠の役割・実装 symbol・検証する条件・実測した結果の登録 | 機械で確かめられず、手で保守するだけになる。証拠が条件を満たすかはレビューで見る |
| 通信先の解析結果からの自動の免除 | 適用0件の436操作のうち193件は通信先が未解決で、判断できない |

## 台帳の形

```jsonc
[
  {
    "target": "api:src/app/api/notifications/summary/route.ts#GET",
    "criteria": [
      {
        "id": "common.error.api-unauthenticated",
        "conditions": [
          {
            "id": "anonymous",
            "expectation": "未ログインの呼び出しに401を返す",
            "evidence": [
              { "case": "notifications-summary-read-deny", "variants": ["anonymous"] }
            ]
          }
        ]
      },
      {
        "id": "common.error.api-unavailable",
        "conditions": [
          {
            "id": "auth-unavailable",
            "expectation": "認証サーバーに届かないとき503を返す",
            "evidence": [
              { "unit": "current-user-auth-unavailable" },
              { "unit": "notifications-summary-unavailable" }
            ]
          }
        ]
      },
      {
        "id": "common.error.api-conflict",
        "notApplicable": { "reason": "読み取り専用", "reference": "…" }
      }
    ]
  },
  {
    "target": "surface:…",
    "exempt": { "reason": "ダイアログの開閉だけで通信しない", "reference": "…" }
  }
]
```

- `evidence` はすべて必要（どれか1つでよい、という書き方は無い）。空なら不足になる。
- `conditions` が空の適用も書ける。「当てはまるが条件はまだ決めていない」を表し、不足になる。
- 上の例では `current-user-auth-unavailable` を複数の API が共有し、`notifications-summary-unavailable` がこの API の配線を確かめる。
- 1つの `it` に、対象ごとの証拠 ID を複数書いてよい。middleware の対象パスを一度に確かめるテストなどに使う。

### 静的検査が拒否するもの

| 対象 | 拒否する条件 |
|------|------|
| 判定 | inventory に無い対象、scope に合わない組、有効でない要件、同じ組の重複、適用と非適用の両方の指定 |
| 免除 | 画面操作以外の対象、通信先が Action・API・RPC と解決できている操作、免除と個別の判定の両方の指定 |
| case の証拠 | 存在しない case・variant、実行登録が無いもの、その対象を `checks` に持たない case |
| UT の証拠 | 存在しない ID、複数のテストに書かれた ID、台帳から参照されない ID、必ず流れるとは言えないテスト |

共有の UT だけの条件と、認可・不変条件なのに Integration が無い条件は、拒否せず不足に数える（確かめた分を先に登録できるようにするため）。

「必ず流れるとは言えないテスト」には、今の収集が見落とす次の2つも含める（どちらも実際に数えられることを確認した）。

- `const describeIfX = cond ? describe : describe.skip` のような別名の中の `it`
- 本文で `ctx.skip()` を呼ぶ `it`

### 不足と回帰

`common-criteria-pending.json` に、不足を要件・対象・条件の組で持つ。比較元に対する次の変化は、ゲートで止める。

- 満たしていた条件が不足になる、または台帳から消える
- 既にある共通要件に、新しい対象や未判定の対象が増える。名前や置き場所が変わった対象は、消えた対象1つにつき、不足がそれを超えない新しい対象1つを引き継ぎとみなして通す（改名の記録は要らない）
- 共通要件の `scope` を狭める、または統合テストの要らない kind に変える（移行の理由を書けば通る）
- 適用から、非適用または免除に変わる（理由を `migrations.json` に書けば通る。今の移行の手続きを使う）

比較元に `common-criteria-pending.json` が無ければ比べない。最初の PR では、今の不足をすべて記録できる。

## 前提条件

- 要件定義書: `.claude/requirements/requirements-common.md`（criteria は変えない）
- 事前実装: #221 が main に入っていること（済み）
- 台帳と fixture: 新しい入口・fixture は足さない
- リモートの DB への適用: なし
- ゲートの区切り: Batch 1〜3 は Batch 3 でまとめる
- 環境: main（`73d106ab`）から切った `feat/issue-232-common-evidence`

---

## Batch 1: 台帳の形と検査

### Step 1-1. main からブランチを切り、要件定義書と計画を持ち込む

- [x] 完了

`requirements-common.md` に `scope` を持つ34件を置き、ほかの要件定義書は main の版と統合する。

- 満たす criteria: なし（準備）

### Step 1-2. 新しい台帳を読んで判定する

- [x] 完了

schema・読み込み・判定を、契約の検査から独立したモジュールとして足す。内側の TDD で「静的検査が拒否するもの」の表を1行ずつテストにする。

- 満たす criteria: なし（準備）
- 対象ファイル: `e2e/ledger/schema.ts`、`scripts/e2e/{commonCriteria,commonTargets}.ts`（新規）、`scripts/e2e/{criteria,criteriaCoverage,staticGate,ledgerRefresh,stagedLedger,policy}.ts` と各テスト

### Review Checkpoint: Batch 1

- [x] 2つの対象のうち片方だけを確かめたとき、もう片方の不足が残るテストが通る
- [x] `pnpm check`・`pnpm typecheck` 通過、`pnpm test:e2e-tools` はテスト全件が成功（終了コードについては Batch 3 の記録を参照）
- [x] `/review-diff` 実行、指摘修正。分類を移すまで台帳の検査は通らないので、コミットは Batch 2・3 とまとめる

## Batch 2: 分類を移す

### Step 2-1. 分類を新しい台帳に入れる

- [x] 完了

初期実装の分類表（7,826組）から機械的に作った。変換のスクリプトは使い捨てで、コミットしない。今の main の7,722組と突き合わせ、全組に判定があることと、残る組の適用・非適用が変わっていないことを確かめた。

| 判定 | 件数 |
|------|------|
| 適用 | 2,048組（証拠があるのは、変換の時点で9組） |
| 非適用 | 1,021組 |
| 免除 | 画面操作423件（4,653組にあたる） |

- main で消えた22対象（244組）は捨てた。main で増えた13対象（140組。Discord DM の設定、利用者の登録と取得の RPC、プロフィール画面の操作）は、実装を読んで判定した。
- 満たす criteria: なし（準備）
- 対象ファイル: `e2e/ledger/common-criteria/*.json`（新規）、`e2e/ledger/{criteria-pending,common-criteria-pending}.json`（生成）
- 画像を配る2つの API（アバター、スクリーンショット）の `common.error.api-rate-limit` は、`src/middleware.ts` の matcher が `.png`・`.webp` などのパスを除外するため、今は満たせない。不足のまま残し、実装を直すか要件の例外にするかを E で決める。

### Step 2-2. 既存テストの候補を Issue の案にする

- [ ] 完了

分類表にある既存テストの候補389組を、機能別の Issue の案にする（起票はユーザーの承認のあと。C で使う）。

### Review Checkpoint: Batch 2

- [x] 変換前後の件数が一致する
- [x] `pnpm requirements:check`・`pnpm e2e:ledger:check --base 73d106ab` 通過
- [x] `/review-diff` 実行、指摘修正、コミット（Batch 3 とまとめる）

JSON の行数は plan-mode の上限を超えるが、機械的な変換なので、レビューは件数の一致と各ファイルの抜き取りで行う。

## Batch 3: UT の証拠と最初の登録

### Step 3-1. `meta.commonEvidence` を集める

- [x] 完了

`criteriaLinks.ts` の収集を広げ、祖先が素の `describe` だけで、本文に実行時の skip が無いテストだけを数える。この条件は既存の `meta.criteria` にも効かせる。数えられなくなる既存のテストは無かった。

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/{criteriaLinks,staticGate}.ts` と各テスト、`meta` の型の宣言（`integrationSchema.ts`）

### Step 3-2. 実例を登録する

- [x] 完了

assertion が条件をそのまま確かめているものだけを結ぶ。足りない証拠は不足に残す。

| 実例 | 確かめること |
|------|------|
| #221 の `currentUser` の UT と、通知要約・セッションの API の UT | 共有の UT と配線の組み合わせ |
| `notifications-summary-read-deny` の `anonymous` | variant を絞った結び付き |
| `guest-feedback-screenshot-login`（401） | 実 HTTP の Browser case |

- 対象ファイル: `e2e/ledger/common-criteria/*.json`、対象のテストの `meta`

### Step 3-3. 表示と手順書

- [x] 完了

- 対象ファイル: `scripts/req-viewer/{build.ts,index.html}`、`docs/testing/e2e-ledger-howto.md`、`.claude/rules/tdd-workflow.md`、`.skillshare/skills/{requirements,gen-test}/SKILL.md`（`pnpm skills:sync` で配る）
- 変更内容: 書き方の手順とエラーコードを足し、ビューアーで要件と入口の両方から判定と証拠をたどれるようにする。

### Review Checkpoint: Batch 3

- [x] 同じ UT を複数の対象から参照しても、unit と E2E の実行件数が増えない（証拠は ID の参照だけで、テストを起動しない）
- [x] 配線の証拠を1つ外すと、その対象だけが不足になる
- [x] `pnpm check` 通過
- [ ] `pnpm quality:changed --base 73d106ab --no-shadow` は通過していない。手元で2回流し、1回目は無関係な単体テスト1件の時間切れ、2回目はテスト全件の成功後に vitest の通信の時間切れ（`Timeout calling "onTaskUpdate"`。#235 に記録のある揺れ）で終わった。ユーザーの判断で先へ進め、まだ流していない統合・ブラウザのテストは PR の CI で確かめる
- [x] `/review-diff` 実行（必須）、指摘修正、コミット

---

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---------|------|
| `e2e/ledger/common-criteria/*.json` | 共通要件の対象ごとの判定と証拠 |
| `e2e/ledger/common-criteria-pending.json` | 不足の基準（生成） |
| `scripts/e2e/commonCriteria.ts`、`scripts/e2e/commonTargets.ts` | 判定と証拠の検査、対象の列挙 |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `e2e/ledger/schema.ts`、`scripts/e2e/{criteria,criteriaCoverage,policy,staticGate,ledgerRefresh,stagedLedger}.ts` | `scope` の読み取りと、静的検査・台帳の更新・コミット前の検査への接続 |
| `scripts/e2e/criteriaLinks.ts` | UT の証拠の収集と、流れないテストの除外 |
| `src/lib/__tests__/currentUser.test.ts`、通知の要約とセッションの API のテスト | 1つの条件を1つの `it` に直し、証拠の ID を付ける |
| `scripts/req-viewer/*`、手順書、ルール、テンプレート、スキル | 表示と書き方 |

## 検証方法

### 自動テスト

```powershell
pnpm requirements:check
pnpm e2e:ledger:check --base 73d106ab
pnpm quality:changed --base 73d106ab --no-shadow
```

### 手動テスト

- [x] 要件ビューアーで、1つの共通要件から、確かめた対象と不足の対象を追える
