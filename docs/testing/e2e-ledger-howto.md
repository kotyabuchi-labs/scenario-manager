# E2E台帳の作業手順

テストを足す・直す・消すときに、台帳（`e2e/ledger/`）をどう書き換えるかの手順書。仕組みと保証の範囲は [台帳のREADME](../../e2e/ledger/README.md)、[UI操作の抽出](e2e-surface.md)、[品質ゲート](e2e-quality.md) を参照する。

## 全体像

| ファイル | 書き方 | 役割 |
| --- | --- | --- |
| `contracts/*.json` | 手書き | 入口ごとに、確かめる観点・期待・実行条件 |
| `scenarios/*.json` | 手書き | caseごとに、どの入口のどの観点を、どの実行条件で確かめるか |
| spec の `tag` | 手書き | `@case:` `@variant:` `@binding:` で test を case に結ぶ |
| `legacy-execution.json` | 手書き | app の test（`playwright.legacy-local.config.ts` の test）すべての扱い |
| `legacy-tests.generated.json` | 自動 | app の test の本文 fingerprint |
| `migrations.json` | 手書き | 契約・case・criteria を縮めた理由、旧 test を移した理由 |
| `pending-baseline.json` / `surface-pending.json` | 自動 | 既にある不足。増やすとゲートで止まる |
| `criteria-pending/*.json` | 自動（`pnpm e2e:ledger:update`） | 要件定義書ごとに、満たすテストがない active の criteria の ID |
| `common-criteria/*.json` | 手書き | 共通要件（`scope` を持つ criteria）が入口ごとに当てはまるかの判定と、確かめた証拠 |
| `common-criteria-pending.json` | 自動（`pnpm e2e:ledger:update`） | 入口ごとに、確かめていない共通要件と条件 |

コードから抽出した入口（page・route・Action・RPC・画面の操作 `surface`）の目録は、コミットしない。`pnpm e2e:ledger:update` が手元の `test-results/ledger/inventory.json` に書き出し、ID を調べるときと要件のビュワーで使う。検査は毎回ソースから抽出し直し、このファイルを読まない。develop を取り込んだあとやコードを変えたあとは、作り直すまで内容が古い。

目録をコミットしていた頃（2026-12 まで）に目録を変えたブランチは、develop を取り込むと `e2e/ledger/inventory.generated.json` が「削除と変更」の衝突になる。`git rm e2e/ledger/inventory.generated.json` で消し、ほかの衝突も解いてコミットしてから `pnpm e2e:ledger:update` を流す（目録を残すとコミット時の検査が `LEDGER_PATH_UNSUPPORTED` で止める）。

`contracts/` と `scenarios/` は配下の JSON をまとめて読む。ファイルの分け方は自由で、同じ機能の契約とシナリオを同じ名前のファイルに置く慣習になっている。

## 比較元（移行記録の `base`）

移行記録（`migrations.json` の `base`）と `legacy-execution.json` の `origin.revision` に書く「比較元」は、**PR の分岐点**（`git merge-base origin/develop HEAD`。main に向ける hotfix だけは `git merge-base origin/main HEAD`）。PR の CI も分岐点と比べるので、develop を取り込んでいなくても develop 側の変更が PR の差分に混ざらない。

- develop を取り込むと分岐点が変わる。記録を書いたあとに取り込んだら、`base` と `origin.revision` を新しい分岐点に書き直す。
- マージキューは、PR を develop の先端（キューの組の親）にマージしたコミットを検査する。そのときも記録は PR の分岐点で引く（`scripts/e2e/migrationBase.ts`）ので、キューに入れる前に書き直す必要は無い。
- 同じ分岐点から出た別の PR が先に develop に入り、その記録が組の親にあっても、検査中の PR の記録としては扱わない（`scripts/e2e/staticGate.ts`）。移行記録が要らない PR は、この理由で develop を取り込む必要は無い。台帳を縮める PR には自分の記録が要り、先に入った PR の記録では代わりにならない（無ければ `MISSING_POLICY_MIGRATION` で止まる）。
- 同じ分岐点から出た2つの PR がどちらも記録を書くと、develop には同じ `base` の記録が2つ並ぶ。比較元にある記録は照合に使わないので、後の PR は自分の記録だけで照合され、書き直さなくてよい。`migrations.json` が衝突したときは両方の記録を残して解く。1つの PR が同じ `base` の記録を2つ書くと `DUPLICATE_MIGRATION_BASE` で止まる。

## 値の一覧

### profile（`profiles.json`）

| profile | 設定 | project | runtime | 使う場面 |
| --- | --- | --- | --- | --- |
| `app` | `playwright.legacy-local.config.ts`（`e2e/`、`isolated` を除く） | `chromium` `mobile-chrome`、ログイン済みは `chromium-auth` `mobile-chrome-auth`（`e2e/auth/`） | `next-production` | 共有の seed で足りる表示・遷移 |
| `isolated` | `playwright.isolated.config.ts`（`e2e/isolated/`） | `chromium` `mobile-chrome` | `next-production` | 自分専用のデータを作って変更・権限を確かめる |
| `storybook` | `.storybook/playwright.config.ts` | `""`（空文字） | `storybook` | 部品・ページの状態の見た目と操作 |
| `integration` | `vitest.integration.verified.config.ts` | `integration` | `vitest-node` | Action・RPC を DB 付きで直接呼ぶ |

### 観点（`aspect`）

`render`・`response`・`persist`・`authorization`・`validation`・`rls`・`atomicity`・`error-feedback`。

入口の種類ごとに、最低限の観点が決まっている（`scripts/e2e/requirements.ts` の `defaultsFor`）。

| 入口 | `classification` | 最低限の観点 |
| --- | --- | --- |
| 画面（page・layout・loading 等）、`surface` | `support` | `render` |
| RPC | `write` | `persist`・`authorization`・`rls`・`atomicity` |
| RPC | `read` | `response`・`authorization` |
| route・Action・API | `write` | `persist`・`authorization`・`validation` |
| route・Action・API | `read` | `response` |

最低限の観点は、`requirements` で確かめるか、`notApplicable` に理由を書くかのどちらか。全部を `notApplicable` にはできない（`ALL_DEFAULT_ASPECTS_EXEMPT`）。`support` は画面・`surface`・route・明示した function にだけ付けられる。

### fixture と actor（`fixtures.json`）

caseの `fixture` は `fixtures.json` の id。そのfixtureが持つ actor だけを `actorBindings` に書ける。主なもの:

- `legacy-seed`（`creator-only`）、`legacy-guest-seed`（`anonymous`）: app の共有 seed
- `schedule`、`session-application` など: isolated の所有データ。actor は `anonymous` `creator-only` `keeper-only` `outsider` `confirmed-player` `applicant` など
- `*-stories`: Storybook。actor なし

### role（`actorBindings` の `role` と case の `roles`）

`actorBindings` は「どの利用者（`actor`）が、このテストで何をするか（`role`）」の組。`actor` は上の fixture の利用者の種類、`role` は次の一覧のどれか（正本は `e2e/ledger/schema.ts` の `ACTOR_ROLES`。一覧に無い role は読み込みで止まる）。

| role | 意味 |
| --- | --- |
| `operator` | 確かめる操作を行う利用者。integration と isolated の case には必ず1人いる |
| `co-operator` | operator のほかに、同じテストの中で操作する利用者（同じ日の2回目、同時の呼び出し、前提を変える操作） |
| `observer` | 操作せず、operator の操作の結果が自分の画面にも出ることを確かめる利用者 |
| `visitor` | 操作も確認もせず、公開ページを開くだけの利用者（旧 app の表示の確認） |
| `claimed-actor` | RPC の引数で「この利用者として操作する」と名乗られる利用者。operator と違えば拒否されることを確かめる |

テストの helper（`withNotificationIntegrationFixture` などの bindings）も同じ組を `{ role, actor }` と書く。通知の統合テストで2人以上が操作するときは、`scripts/e2e/notificationIntegrationPolicy.ts` の表にも同じ組を書く。

## 手順1: 新しい入口に契約とテストを足す

### 1. 対象の ID を探す

まず `pnpm e2e:ledger:update` で抽出結果を最新にする。

page・Action・RPC などは `種類:ファイル#名前` の形（例: `action:src/app/(main)/feedback/actions.ts#toggleVoteAction`、`page:src/app/(main)/feedback/[id]/page.tsx`）。`test-results/ledger/inventory.json` の `nodes[].id` で確かめる。

画面の操作（`surface`）の ID はハッシュなので、操作を書いたファイルから引く。

```bash
node -e '
const { surfaceAnalysis: s } = require("./test-results/ledger/inventory.json");
const sites = new Map(s.sites.map((site) => [site.id, site]));
for (const b of s.bindings) {
  const site = sites.get(b.siteId);
  if (site?.source.file !== process.argv[1]) continue;
  console.log(b.id, `${site.source.line}`, site.tag, site.event ?? "", b.entry.id);
}' 'src/app/(main)/feedback/_components/VoteButton/VoteButton.tsx'
```

同じボタンでも、入口（`entry`、どのページから描かれたか）ごとに別の `surface` になる。product の入口の `surface` にはすべて契約が要る。Storybook の入口の `surface` は、case から参照するときだけ使う。

契約の無い入口は、ゲートの結果（`test-results/quality/static-gate.json`）の不足として出る。

### 2. 契約を書く（`contracts/<機能>.json`）

```json
{
  "target": "surface:081b4957...",
  "classification": "support",
  "requirements": [
    {
      "aspect": "render",
      "layers": ["browser"],
      "expectation": "利用者が観測できる結果を、条件と端末を含めて書く。",
      "basis": ["e2e/isolated/feedback-vote.spec.ts", "src/app/.../FeedbackDetailHeader.tsx"],
      "executions": [
        {
          "profile": "isolated",
          "project": "chromium",
          "runtime": "next-production",
          "variant": "voter",
          "actorBindings": [{ "role": "operator", "actor": "outsider" }]
        }
      ]
    }
  ],
  "notApplicable": []
}
```

- `layers` は `executions` の profile の layer（`browser` / `storybook` / `integration`）を含める（`INVALID_REQUIREMENT_LAYER`）。
- PC とスマホの両方で確かめるなら、project ごとに `executions` を1行ずつ書く。
- `notApplicable` は `{ "aspect", "reason", "reference" }`。`reference` には、その観点を代わりに確かめている契約の target や仕様の場所を書く。
- `basis` には要件定義書・テスト・実装のファイルを書き、計画書（`docs/plans/`）は書かない。計画書は完了すると消すので参照が切れる。`basis` を書き換えると契約の変更として移行の理由（手順3）が要るため、古い契約に残った計画書の参照は書き換えずに置いている。

### 3. シナリオに case を書く（`scenarios/<機能>.json`）

```json
{
  "scenarioId": "feedback-vote",
  "title": "フィードバックの投票",
  "cases": [
    {
      "caseId": "feedback-vote-round-trip",
      "title": "テストの名前と同じ内容",
      "status": "implemented",
      "layer": "browser",
      "fixture": "feedback-vote",
      "roles": ["operator"],
      "checks": [
        { "target": "surface:081b4957...", "aspect": "render", "layer": "browser" }
      ],
      "executions": [ /* 契約と同じ実行条件の行 */ ],
      "testBindings": ["main"]
    }
  ]
}
```

- `checks` の各行は、契約の要件と target・aspect・実行条件が一致すること（`UNEXPECTED_CHECK`）。
- 契約の各要件の実行条件は、どれかの case の `checks` で確かめること。足りないとその要件が不足になる。
- 長い通しのシナリオには `"selection": "full-only"` を付け、develop 向けの PR では流さず後の全件に回す（[選び方](e2e-selection.md)）。短い case には付けない。
- テストを書く前に台帳だけ足すときは `status: "planned"`。test を結んだら `implemented` に変える（`planned` に test があると `PLANNED_HAS_REGISTRATION`）。

### 4. spec に tag を付ける

```ts
test(
  '同じ投稿を再読み込みして投票と取り消しを確認できる',
  { tag: ['@case:feedback-vote-round-trip', '@variant:voter', '@binding:main'] },
  async ({ page }) => { /* ... */ },
);
```

- `@binding` は case の `testBindings` のどれか（無いと `UNKNOWN_CASE_BINDING`）。
- test を走らせる profile・project と `@variant` の組で、case の `executions` がちょうど1行に決まること（`AMBIGUOUS_EXECUTION`）。
- 宣言した実行条件の test が足りないと `MISSING_REGISTRATION`、宣言の無い test があると `UNEXPECTED_REGISTRATION`。

#### PC だけ・スマホだけの test（isolated）

isolated の test は、既定で PC（`chromium`）とスマホ（`mobile-chrome`）の両方の構成に登録される。PC の幅だけで出る部品（ベルのパネルなど）や、スマホの幅だけで出る部品の test は、片方だけに登録する。

1. spec の tag に `e2e/projectTags.ts` の印を足す。PC だけは `DESKTOP_ONLY_TAG`（`@desktop-only`）、スマホだけは `MOBILE_ONLY_TAG`（`@mobile-only`）。`playwright.isolated.config.ts` が、印の付いていない側の構成に登録しない。
2. 契約と case の `executions` には、流す構成の行だけを書く。印と食い違うと `MISSING_REGISTRATION` か `UNEXPECTED_REGISTRATION` で止まる。
3. 通知の受け手の fixture の case なら、`scripts/e2e/notificationIsolatedPolicy.ts` の表の行に `projects` も書く（省くと両方）。

画面の幅を test の中で切り替えて、もう片方の構成でも同じ確認を流す書き方はしない（同じ確認を2回流すだけになる）。Storybook の test は構成が1つで、spec の中で幅ごとに test を作るので、この印は使わない。

### 5. app の test なら `legacy-execution.json` にも書く

`playwright.legacy-local.config.ts` の test（profile `app`）は、tag の有無にかかわらず、project ごとに `legacy-execution.json` の1行が要る。isolated・Storybook・integration の test は要らない。

1. `pnpm e2e:ledger:update` を実行する。
2. `legacy-tests.generated.json` の `registered` から、新しい test の `key` と `fingerprint` を写す（project ごとに1行ある）。
3. 次の形で足す。

```json
{
  "key": "[\"app\",\"chromium-auth\",\"e2e/auth/feedback-detail-author.spec.ts\",[\"削除確認は…\"],0]",
  "fingerprint": "baa463cc…",
  "disposition": "registered",
  "registration": { "caseId": "feedback-detail-delete-dismissal", "variant": "author", "binding": "main" }
}
```

書き忘れると `REGISTERED_APP_UNMAPPED`、fingerprint が古いと `REGISTERED_APP_MISMATCH`。実例はコミット `2b114b61`。

### 6. 確かめる

```bash
pnpm e2e:ledger:update
pnpm e2e:ledger:check --base <比較元のSHA>
```

テスト自体は profile ごとに流す。Storybook は、`test-results/` を消さないよう、出力先を別のフォルダーにする。

| profile | コマンド |
| --- | --- |
| app | `pnpm test:e2e:legacy:local --spec <spec>`。1構成だけなら `--project <名前>` を付ける。専用DBが要る（Dockerとローカルの Supabase CLI が必要）。先に `pnpm e2e:ledger:update` を流しておく |
| storybook | `pnpm test:storybook <spec> --output <別フォルダー>` |
| isolated・integration | 専用DBが要る。`pnpm e2e:verify:changed --base <比較元> --no-shadow` で変更に関係するcaseだけを流す（Dockerとローカルの Supabase CLI が必要） |

## 手順2: 既にある test を直す・移す・消す

app の test のうち tag の無いもの（旧 test）は、本文の fingerprint を比較元に固定している。黙って書き換えると止まる。

| したいこと | 出るコード | やること |
| --- | --- | --- |
| tag の無い test を新しく足す | `NEW_LEGACY` | 足さない。case を作って tag を付ける（手順1） |
| 旧 test の本文を直す | `CHANGED_LEGACY`、`FINGERPRINT_MISMATCH` | case へ移す。下の「旧 test を case へ移す」 |
| 旧 test を消す | `REMOVED_LEGACY`、`EXECUTION_MISSING` | 黙っては消せない。同じ内容をほかのテストが確かめているなら、退役の記録を書いて消す（下の「app の test を退役させる」）。確かめているテストが無いなら case へ移す（下の「旧 test を case へ移す」） |
| 旧 test の名前・場所だけ変える（本文は同じ） | `REMOVED_LEGACY` と `NEW_LEGACY` | `migrations.json` の `legacy` に `{ "from": 旧key, "to": 新key, "reason" }`。本文も変えると `CHANGED_LEGACY` |
| `legacy-execution.json` に無い app の test がある | `UNKNOWN_ENTRY` | 行を足す（手順1の5） |
| 確かめる機能を削除したので、case に結んだ app の test を消す | `REMOVED_EXECUTION_ENTRY` | 下の「app の test を退役させる」 |

### 旧 test を case へ移す

仕様が変わって旧 test を直すときは、tag を付けた case の test にして、`legacy-execution.json` の旧 test の行を `replacement` にする。test の名前（key）を変えるかどうかで、書き方が2通りある。

**A. 同じ名前のまま直す**（spec の test 名・describe・ファイルを変えない）

1. spec: 旧 test の本文を直し、tag を付ける（手順1の4）。
2. `legacy-execution.json` の旧 test の行を、`targetKey` の無い `replacement` にする。
3. `migrations.json` の `legacy` には書かない（旧 key が今も残るので `UNUSED_LEGACY_MIGRATION` になる）。

**B. 名前や場所を変える**

1. spec: 旧 test を、新しい名前の tag 付き test に書き換える。
2. `legacy-execution.json` の旧 test の行を、`targetKey` に新しい key を書いた `replacement` にする。
3. `migrations.json` の `legacy`（比較元の `base` の記録）に、旧 key から新 key への移動を書く。書かないと `REMOVED_LEGACY`、`LEGACY_MOVE_PROOF_MISSING` で止まる。

```json
{ "from": "<旧testのkey>", "to": "<新しいtestのkey>", "reason": "仕様変更のコミットと、新しいtestで何を確かめるか" }
```

`replacement` の行（A では `targetKey` を省く）:

```json
{
  "key": "<旧testのkey>",
  "fingerprint": "<旧testのfingerprint（変えない）>",
  "disposition": "replacement",
  "reason": "なぜ置き換えたか。仕様変更のコミットと、新しいtestで何を確かめるか。",
  "origin": { "revision": "<比較元SHA>", "registration": { /* 比較元の legacy-tests.generated.json の行をそのまま */ } },
  "replacement": { "caseId": "…", "variant": "…", "binding": "main", "targetKey": "<新しいtestのkey>" }
}
```

守ること:

- 同じ名前のまま行を `registered` に変えることはできない（`REGISTERED_BASELINE_CHANGED`）。A の形の `replacement` にする。
- 置き換え先は、旧 test と project・`repeatEachIndex`・`serialGroup` が同じで、skip せずに合格する登録であること（`REPLACEMENT_TARGET_MISMATCH`）。PC だけで skip する test は、スマホの旧 test の置き換え先にできない。
- B では、旧 key の test を残したままにできない（`REPLACEMENT_ORIGIN_STILL_REGISTERED`）。
- `local` と `deferred-live` から `replacement` へは変えられる（CI で流す側へ移るため）。`replacement` の `origin` と `replacement` は、一度書いたら変えられない（`REPLACEMENT_BASELINE_CHANGED`）。
- skip・fixme を足す、`local` を外す、といった「実行しない方向」の変更は認められない（`NEW_EXCLUSION`）。
- `existing-fixme` の行は、`replacement` にも `registered` にもできず、本文を変えると `BASELINE_FINGERPRINT_CHANGED` で止まる。
- `deferred-live` の行は CI で流れないので case にはできない。本文を変えたときと、機能が無くなって消したときは、下の「延期した旧 test を直す・消す」の記録を書く。
- key は project ごとに別なので、PC とスマホの両方で流す test は、project の数だけ書く。
- B の実例は `e2e/redirect.spec.ts` の行（`legacy-execution.json` と `migrations.json` の両方にある）。

### 延期した旧 test を直す・消す

外部サイトに接続する `deferred-live` の旧 test は、`migrations.json` の比較元の行の `deferredLive` に記録を書いたときだけ、本文の変更と削除が通る。

```jsonc
"deferredLive": [
  // 本文を変えた。legacy-execution.json の行の fingerprint も to に揃える
  { "kind": "rebaseline", "key": "<旧testのkey>", "from": "<比較元の指紋>", "to": "<今の指紋>", "reason": "何を変えたか" },
  // 確かめる機能が無くなったので消した。legacy-execution.json の行も消す
  { "kind": "retire", "key": "<旧testのkey>", "fingerprint": "<比較元の指紋>", "reason": "どの機能が無くなったか" }
]
```

- 比較元で `deferred-live` だった行にしか使えない。指紋が合わない、`rebaseline` で skip などの実行状態まで変えた、`retire` した行が実行台帳に残っている、といった記録は `UNUSED_DEFERRED_LIVE_MIGRATION` になる。
- 外部へ出ずに確かめられるなら（リンク先の URL だけを見る、など）、`rebaseline` より case への `replacement` を選ぶ。実例は `e2e/auth/scenario-new-banner.spec.ts` の `import-link`。

### app の test を退役させる

確かめていた機能そのものを削除したとき、または同じことをほかのテスト（isolated・Storybook・unit など）が確かめているときは、app の test を消し、`legacy-execution.json` の行も消して、`migrations.json` の比較元の行の `appRetire` に記録を書く。記録の無い削除は `REMOVED_LEGACY`・`REMOVED_EXECUTION_ENTRY` で止まる。

```jsonc
"appRetire": [
  // key と fingerprint は、比較元の legacy-execution.json の行をそのまま写す
  { "key": "<行のkey>", "fingerprint": "<比較元の行の指紋>", "reason": "どの機能を削除したか、または代わりにどのテストが確かめているか" }
]
```

- 対象は比較元で `registered`・`replacement`・`local`・`existing-skip`・`existing-fixme` だった行。`deferred-live` は「延期した旧 test を直す・消す」の `retire` を使う。
- ほかのテストが確かめていることを理由にするときは、`reason` に代わりのテストのファイルと名前を書く。代わりのテストが無い旧 test は退役させず、case へ移す（上の「旧 test を case へ移す」）。
- `replacement` の行は、置き換え先の test を消すときに、その置き換え先を指す行をすべて記録する（置き換え先が消えると `REPLACEMENT_TARGET_MISMATCH` になる）。
- 比較元に同じ指紋の行が無い、test や行がまだ残っている記録は `UNUSED_APP_RETIRE_MIGRATION`、同じ key の重複は `DUPLICATE_APP_RETIRE_MIGRATION` になる。
- 契約・case から外した分は、手順3の `policy` にも理由を書く。

### `disposition` の意味

| 値 | 意味 |
| --- | --- |
| `registered` | case に結んだ test |
| `local` | 旧 test。専用DB（legacy-local）でそのまま流す |
| `replacement` | 旧 test を、新しい case の test に置き換えた |
| `existing-skip` / `existing-fixme` | 比較元で既に skip・fixme だった。成功には数えない |
| `deferred-live` | 外部サイトに依存するため、どのコマンドでも流さない |

## 手順3: 契約・case を縮める

契約や case から何かを減らす変更は、ゲートが `policyDeltas` として報告し、理由が無いと止める（`MISSING_POLICY_MIGRATION`）。期待の文章（`expectation`）を書き換えるだけでも対象になる（`REQUIREMENT_TEXT_CHANGED`）。

主な種類: `CONTRACT_REMOVED`、`REQUIREMENT_REMOVED`、`REQUIREMENT_EXECUTIONS_REMOVED`、`REQUIREMENT_TEXT_CHANGED`、`CASE_REMOVED`、`CASE_CHECKS_REMOVED`、`CASE_EXECUTIONS_REMOVED`、`CASE_DOWNGRADED`、`NOT_APPLICABLE_ADDED_OR_CHANGED`、`EXCEPTION_ADDED_OR_CHANGED`、`CLASSIFICATION_CHANGED`。

1. `pnpm e2e:ledger:check --base <比較元>` を実行する。
2. `test-results/quality/static-gate.json` の `policyDeltas[]` から `id` を写す。
3. `migrations.json` の `entries` のうち、`base` が同じ比較元の記録に足す（無ければ新しく作る）。

```json
{
  "base": "<比較元SHA>",
  "policy": [
    { "deltaId": "<policyDeltasのid>", "reason": "変更の理由", "reference": "e2e/ledger/scenarios/schedule.json#schedule-confirm-persist" }
  ],
  "legacy": []
}
```

- 対応する delta が無い理由は `UNUSED_POLICY_MIGRATION`、同じ delta の重複は `DUPLICATE_POLICY_MIGRATION` で止まる。
- 理由を書いても、新しい不足を足すことは許されない。
- `expectation` の文章から `deltaId` が計算されるので、同じ Batch の中で文章を書き足すたびに ID が変わる。理由の記録は、その Batch で文章を書き終えてから、締めの前に1回だけ書く。
- 記録は比較元ごとなので、Batch ごとに書いた記録（比較元は各 Batch の開始時の HEAD）は、PR 全体を develop と比べると `UNRELATED_MIGRATION` になる。PR の前に、Branch で足した記録を外して `pnpm e2e:ledger:check --base $(git merge-base origin/develop HEAD)` を流し、出てきた delta だけを、分岐点を `base` にした1件にまとめ直す（理由は各 Batch の記録から引き継ぐ）。

## 手順4: 画面を作り直したとき

画面の構造や抽出器が変わると `surface` の ID と診断が入れ替わる。UI の契約不足は、その binding の site の要素の行が比較元から変わったかで扱いが決まる。変更された要素は `UI_SURFACE_PENDING_ADDED` で止まり、変更されていない要素の新しい不足は管理者の承認が必要になる。core の新しい契約不足は `NEW_PENDING_ITEM` で止まる。次の順に進める。

1. **変更した要素の契約の不足を解消する。** 新しく書いた・直した UI と移った page・Action に、手順1で契約とテストを足す。比較元に載っている契約待ちでも、site の要素の行を変えたら解消が必要。`surface` の ID が変わったときは、`git grep <古いID>` で台帳の外（`scripts/e2e/scheduleCheckExpectations.ts` など、照合の道具に直書きした ID）も探して付け替える。残ると、ゲートの選択の段が `SELECTION_VERIFICATION_FAILED` で止まり、原因は `failure.log` にだけ出る。
2. **解析で追える書き方に寄せる。** 未解決の診断（`SURFACE_CALLBACK_UNKNOWN` など）は、値の供給元や分岐を静的に確定できる書き方に直すか、抽出器を広げる。
3. **保留一覧を作り直す。** 残った診断の入れ替わりと、行が変わっていない site に新たに見つかった契約不足を、管理者の承認で受け入れる。行差分は固定比較元からの rename を追った `git diff -U0` と、site の要素の開始行〜終了行の重なりで判定する。同じファイルの別の場所の編集は、契約待ちの解消を要求しない。新規ファイルの要素には契約が必要。

```bash
pnpm e2e:ledger:rebaseline --base <比較元の完全なSHA>
```

書き出しの出力や失敗の証跡に出る `approvalRequest.entry` を、管理者に repo variable `E2E_LEDGER_REBASELINE_APPROVAL` の配列へ足してもらう。push や develop の取り込みでは、増えた集合が変わらない限り登録し直さなくてよい。承認の形と手順は [UI操作の抽出](e2e-surface.md) の「台帳の作り直し」。

## criteria とテストを結ぶ

要件定義書の `status: active` の criteria を、`statement` 全体を確かめる受け入れテストから指す。一部だけを確かめるテストには ID を書かない。結ぶ前に、`statement` を句（誰が・どんな状態で・何をすると・何がどうなるか、条件の境目、除外する対象）に分け、句ごとにどのテストのどの assertion が確かめているかを表にする。欠けた句があれば、テストを足すまで結ばない。`contract.requirements` は入口ごとの観点で、ここで指す ID は `.claude/requirements/` の `criteria` ブロックにある。

### 台帳の case に書く（`satisfies`）

`browser`・`storybook`・`integration` では、`e2e/ledger/scenarios/<機能>.json` の case に `satisfies` を足す。投票の case の抜粋は次のとおり。

```json
{
  "caseId": "feedback-vote-round-trip",
  "status": "implemented",
  "satisfies": ["feedback.vote.toggle.add", "feedback.vote.toggle.add-persists"]
}
```

満たした数に入るのは `implemented` の case。`invariant`・`authorization` を満たせるのは `integration` の case だけで、他の層の結び付きは報告に出るが満たした数には入らない。旧い実 DB の統合テスト（`scripts/e2e/db-test-files.json` の `files`）と旧 E2E（profile `app` のうち case に未登録の test）を結ぶには、case に移す。

### unit・unit-dom・component の受け入れテストに書く（`meta.criteria`）

`it` または `test` の options に `meta: { criteria: ['…'] }` を直接書く。内側の TDD で書く単体テストには付けない。

```ts
it(
  '追加した項目が一覧に表示される',
  { meta: { criteria: ['sample.feature.add'] } },
  () => { /* 操作して一覧の表示を確かめる */ },
);
```

- `meta` を足したら、その場で `pnpm typecheck` を流す（`meta` の型は `scripts/e2e/integrationSchema.ts` の宣言にある）。
- options と `meta` はオブジェクトリテラルで、`criteria` は重複のない文字列リテラルの配列で書く。`criteria` に変数、スプレッド、テンプレートリテラルを使うとエラーになる。options や `meta` から結び付きを静的に読めない書き方もエラーになる。
- テスト名は文字列リテラルにし、実行関数を渡す。`skip`・`only`・`todo`・`fails`・`each` などで修飾した `it` / `test` や、`describe` / `suite` 自体には付けない。
- 必ず流れるテストだけを数える。置けるのは、ファイルの直下か、`describe('名前', () => { … })` の直下だけ。修飾した suite（`describe.each`・`describe.skip` など）や別名の suite（`const describeIfKey = … ? describe : describe.skip`）の中、条件・繰り返し・ほかの関数の中、suite の途中で `return` したあと、options の `skip`・`only`・`todo`・`fails` は使えない。実行関数はその場に書き、中で `ctx.skip()` を呼ばない（`ctx` をほかの関数へ渡す・分解するのも、skip しないと読み取れないので使えない）。

### 不足の基準を更新する（`criteria-pending/`）

`pnpm e2e:ledger:update` は、作業ツリーで満たす結び付きがない active の ID を出し直し、解消した ID を `e2e/ledger/criteria-pending/` から取り除く。要件定義書 `requirements-<名前>.md` の不足は `criteria-pending/<名前>.json` に入る。並行の PR が別の要件定義書を変えても衝突しないように分けている。active の criteria（共通要件を除く）がある文書は、不足が0件でも空の配列のファイルを残す。文書を消した・名前を変えたときや、対象の criteria が無くなったときは、更新がファイルを消す。更新は実行開始時の固定 HEAD と比較し、`pnpm e2e:ledger:check --base <比較元>` は指定した比較元と比較する。

比較元で既に active で、比較元の基準に不足として載っていなかった ID が不足になると `NEW_CRITERIA_PENDING` で止まる。新規の ID や `planned` から `active` にした ID の不足は、同じ変更で基準に記録できる。比較元に基準のファイルが1つもないときは、不足の増加を判定せず、現在の不足をまとめて記録できる。

更新後に静的検査を実行する。`test-results/quality/static-gate.json` の `criteriaCoverage.criteria[]` に active の criteria と結び付きが出る。満たした結び付きは `links[].counts` が `true` になり、不足の ID は `criteriaCoverage.pending` に要件定義書の名前ごとに出る。

### 共通要件を入口ごとに確かめる（`common-criteria/`）

`scope` を持つ criteria（`requirements-common.md` など）は、多くの入口に当てはまる約束なので、`satisfies` や `meta.criteria` では結ばない（`INVALID_CRITERIA_REFERENCE` になる）。`e2e/ledger/common-criteria/<機能>.json` に、入口ごとの判定と証拠を書く。当てはまる入口は、`scope` と抽出した入口の種類から決まる。

```json
[
  {
    "target": "api:src/app/api/notifications/summary/route.ts#GET",
    "criteria": [
      {
        "id": "common.error.api-unauthenticated",
        "conditions": [
          {
            "id": "no-session",
            "expectation": "セッションの無い呼び出しに401を返す",
            "evidence": [
              { "case": "notifications-summary-read-deny", "variants": ["anonymous"] }
            ]
          },
          {
            "id": "expired-session",
            "expectation": "セッションが失効している呼び出しに401を返す",
            "evidence": [
              { "unit": "current-user-signed-out" },
              { "unit": "notifications-summary-signed-out" }
            ]
          }
        ]
      },
      {
        "id": "common.error.api-conflict",
        "notApplicable": { "reason": "読み取りだけで、重複や競合が起きない", "reference": "src/app/api/notifications/summary/route.ts" }
      }
    ]
  },
  {
    "target": "surface:…",
    "exempt": { "reason": "ダイアログを開くだけで通信しない", "reference": "src/…" }
  }
]
```

1. 新しい入口は `pnpm e2e:ledger:check --base <比較元>` が `NEW_COMMON_CRITERIA_PENDING` で知らせる。要件ごとに、当てはまるなら `conditions`、当てはまらないなら `notApplicable` に理由と参照先を書く。
2. 通信しない画面の操作は、要件ごとに書かず `exempt` に1件だけ書く。Action・API・RPC を呼ぶと抽出できている操作には使えない。
3. `conditions` には、`statement` を確かめる条件を分けて書く。認証の障害と DB の障害のように、片方だけ壊れうるものは別の条件にする。空の `conditions` は「当てはまるが、条件を決めていない」を表し、不足に数える。
4. `evidence` に書いたものは、すべてそろって初めて確認済みになる。
   - `case`: その入口を `checks` に持つ case と、条件を確かめている `variants` だけを書く。
   - `unit`: unit・unit-dom・component のテストの `meta: { commonEvidence: ['…'] }` に書いた ID。書ける場所と形は `meta.criteria` と同じ。1つの条件は1つの `it` で確かめ、複数の入口をまとめて確かめる `it` には、入口ごとの ID を並べる。
5. 同じ `unit` を2つ以上の入口から指すと、共通の処理だけを確かめた証拠として扱う。それだけでは確認済みにならないので、その入口だけを確かめる証拠（呼び出し側の UT か case）を必ず1つ足す。
6. kind が `authorization`・`invariant` の要件には、`integration` の case が要る。
7. `pnpm e2e:ledger:update` で `common-criteria-pending.json` を作り直し、判定・テストと同じコミットに入れる。

証拠の assertion が条件をそのまま確かめているかは、機械では確かめられない。レビューで `expectation` と assertion を見比べる。

次の変更には移行記録が要る（`COMMON_CRITERION_NARROWED`。書き方は次の節と同じ）。

- 条件を消す、`conditions` を `notApplicable` や `exempt` に変える
- 要件の `scope` を外す・狭める、kind を `authorization`・`invariant` から統合テストの要らないものに変える

既にある入口に、あとから気づいた条件を足すのは自由。証拠がそろうまで不足に記録される。

ファイルの移動や改名で入口の ID が変わったときは、同じコミットで判定を新しい ID に付け替える。消えた入口1つにつき、同じ種類で不足がそれを超えない新しい入口1つは、引き継ぎとみなして通る。判定を付け替えずに `notApplicable` などへ書き換えても検査では分からないので、レビューで消えた入口と新しい入口の判定を見比べる。

結果は `test-results/quality/static-gate.json` の `commonCoverage.rows[]`（入口・要件・条件ごとの判定と `isVerified`）で確かめる。

### active の criteria を下げる・消す（`migrations.json`）

比較元で active だった criteria を `planned`・`retired` に変える、または削除する場合は移行記録が要る。`criteria` ブロックごと削除して旧形式に戻す場合も、外れる ID ごとに記録する。約束をやめる理由は要件定義書の `decisions` に書き、`migrations.json` にはテストの対象から外す理由と参照先を残す。

1. `pnpm e2e:ledger:check --base <比較元>` を実行する。`MISSING_POLICY_MIGRATION` のメッセージにある `deltaId` を控える。結果の `policyDeltas[]` では `kind: "CRITERION_DOWNGRADED"` の `id` が同じ値になる。
2. 手順3と同じ形で、`e2e/ledger/migrations.json` の `entries` から同じ `base`（比較元の完全な SHA）の記録を選び、`policy` に `{ "deltaId": "<報告されたID>", "reason": "<テストの対象から外す理由>", "reference": "<要件定義書の decisions などの参照先>" }` を足す。記録が無ければ `base`・`policy`・`legacy: []` を持つ行を作る。
3. 下げた・消した ID を指す `satisfies` や `meta.criteria` を外し、`pnpm e2e:ledger:update` と `pnpm e2e:ledger:check --base <比較元>` を実行する。

## エラーコード早見表

ゲートの結果は `test-results/quality/static-gate.json` の `issues[]` に出る。

| コード | 原因 | 直し方 |
| --- | --- | --- |
| `STALE_ARTIFACT` | `legacy-tests.generated.json` が旧 test と合わない | `pnpm e2e:ledger:update` |
| `IMPACT_RULE_UNKNOWN_REFERENCE` | `impact-rules.json` の規則が、台帳に無い契約の対象・case を指している（部品の移動・改名の後に起きやすい） | 規則の `targets`・`caseIds` を今の台帳の ID に直す |
| `NEW_PENDING_ITEM` | core の契約不足が比較元より増えた（source-diagnostic の追加は承認で通る） | 増えた入口に契約とテストを足す |
| `INVALID_REQUIREMENTS` | 作業ツリーの要件定義書を読めないか、書式・ID・参照などに問題がある | 報告の場所とメッセージを確かめ、テンプレートに沿って直す。`pnpm requirements:check` で確かめる |
| `INVALID_BASE_REQUIREMENTS` | 比較元の要件定義書を読めないか、書式・ID・参照などに問題がある | 比較元が意図したコミットか確かめる。そのコミットに問題があれば、要件定義書の検査が通るよう比較元側で直す |
| `INVALID_CRITERIA_META` | テストの分類・読み込みに失敗したか、`meta.criteria`・`meta.commonEvidence` の書き方に問題がある | 報告の場所とメッセージを確かめ、分類・ファイル、または `meta` の書き方を直す |
| `INVALID_CRITERIA_REFERENCE` | 結び付きが存在しない ID や `planned`・`retired` の ID、または共通要件の ID を指している | テストが確かめる active の ID に直す。対象外になった ID は外す。共通要件は `common-criteria/` に書く |
| `NEW_CRITERIA_PENDING` | 比較元で active かつ不足に載っていなかった criteria が不足になった | `statement` 全体を確かめるテストを、層の下限を満たす形で結び直す |
| `INVALID_CRITERIA_PENDING` | 作業ツリーの不足基準を JSON またはスキーマとして読めない | `pnpm e2e:ledger:update` で生成し直す |
| `CRITERIA_PENDING_MISMATCH` | 不足基準がないか、ID が現在の不足と一致しない、または重複している | 結び付きと不足の増加を確認してから `pnpm e2e:ledger:update` で更新する |
| `INVALID_COMMON_CRITERIA` | 共通要件の判定が、今の入口・`scope`・case・テストと合わない、または免除できない操作を免除している | メッセージに沿って、`common-criteria/` の対象・要件・証拠か、テストの `meta.commonEvidence` を直す |
| `NEW_COMMON_CRITERIA_PENDING` | 比較元で active だった共通要件に、確かめていない入口が増えた、または確認済みの条件が不足に戻った | 「共通要件を入口ごとに確かめる」に沿って、証拠を結ぶか、当てはまらない理由を書く |
| `INVALID_COMMON_CRITERIA_PENDING` | `common-criteria-pending.json` を読めない | `pnpm e2e:ledger:update` で生成し直す |
| `COMMON_CRITERIA_PENDING_MISMATCH` | `common-criteria-pending.json` が、今の判定と証拠に合わない | 不足の増減を確認してから `pnpm e2e:ledger:update` で更新する |
| `UI_SURFACE_PENDING_ADDED` / `UI_SURFACE_NEW_DEFICIENCY_CHANGED` | 行が変わった新しい契約不足 | 管理者の承認があっても通らない。手順1でその操作に契約・テストを足す |
| `UI_SURFACE_PENDING_ADDED` / `UI_SURFACE_EXISTING_DEFICIENCY_CHANGED` | 行が変わった既存の契約待ち | 手順1でその操作の契約待ちを解消する |
| `UI_SURFACE_DEFICIENCY_UNAPPROVED` | 行が変わっていない新しい契約待ちに承認が無い、または一致しない | 契約・テストを足すか、手順4で rebaseline し、その承認依頼を管理者に渡す |
| `UI_SURFACE_DEFICIENCY_UPDATE_REQUIRES_REBASELINE` | update で行が変わっていない契約不足を追加しようとした | 契約・テストを足すか、手順4で rebaseline し、その承認依頼を管理者に渡す |
| `LEDGER_REBASELINE_APPROVAL_MISMATCH` | 比較元より増えた保留があり、承認が無い・形が不正・一致しない（`reason`） | 証跡の `approvalRequest.entry` を管理者に変数の配列へ足してもらう（手順4） |
| `MISSING_TARGET` | 契約の対象がコードから消えた | 新しい ID に付け替える（縮める場合は手順3） |
| `INVALID_CLASSIFICATION` | `support` を付けられない入口 | `read` / `write` にする |
| `ALL_DEFAULT_ASPECTS_EXEMPT` | 最低限の観点を全部対象外にした | 1つ以上を実際に確かめる |
| `INVALID_REQUIREMENT_LAYER` | profile と `layers` が合わない | `layers` に profile の layer を入れる |
| `MISSING_REGISTRATION` | 宣言した実行条件の test が無い | test を足す、または tag を直す |
| `UNEXPECTED_REGISTRATION` | 宣言の無い test がある | case の `executions` を足す |
| `PLANNED_HAS_REGISTRATION` | `planned` の case に test がある | `implemented` にする |
| `UNEXPECTED_CHECK` | case の check に一致する契約の要件が無い | 契約に要件か実行条件を足す |
| `UNKNOWN_CASE_BINDING` | tag の case・binding が台帳に無い | `caseId`・`testBindings` を合わせる |
| `AMBIGUOUS_EXECUTION` | profile・project・variant で実行条件が1つに決まらない | variant を分けるか、実行条件を足す |
| `DUPLICATE_REGISTRATION` | 同じ test・binding が重複 | tag を直す |
| `NEW_LEGACY`・`CHANGED_LEGACY`・`REMOVED_LEGACY` | 旧 test を足した・直した・消した | 手順2 |
| `UNKNOWN_ENTRY`・`EXECUTION_MISSING`・`FINGERPRINT_MISMATCH` | `legacy-execution.json` と app の test が合わない | 手順2 |
| `REPLACEMENT_TARGET_MISMATCH`・`LEGACY_MOVE_PROOF_MISSING`・`REGISTERED_BASELINE_CHANGED` | 置き換え先が旧 test と合わない、移動の記録が無い、同じ名前のまま `registered` にした | 手順2の「旧 test を case へ移す」 |
| `REGISTERED_APP_UNMAPPED`・`REGISTERED_APP_MISMATCH` | case に結んだ app の test の行が無い・古い | 手順1の5 |
| `UNUSED_DEFERRED_LIVE_MIGRATION`・`DUPLICATE_DEFERRED_LIVE_MIGRATION` | 延期した旧 test の記録が合わない・重複 | 手順2の「延期した旧 test を直す・消す」 |
| `REMOVED_EXECUTION_ENTRY` | 比較元にあった実行先の行が消えた | test を退役させたなら手順2の「app の test を退役させる」。それ以外は行を戻す |
| `UNUSED_APP_RETIRE_MIGRATION`・`DUPLICATE_APP_RETIRE_MIGRATION` | 退役させた app の test の記録が合わない・重複 | 手順2の「app の test を退役させる」 |
| `MISSING_POLICY_MIGRATION`・`UNUSED_POLICY_MIGRATION`・`DUPLICATE_POLICY_MIGRATION` | 縮めた理由が無い・余っている・重複している | 手順3、または「active の criteria を下げる・消す」。対応する delta ごとに記録を1件にする |
| `UNUSED_EXCEPTION` | 使われていない例外 | `exceptions.json` から消す |

## コミット前の検査

lefthook の `pnpm e2e:ledger:staged` は、ステージした台帳 JSON の形・ID・参照だけを見る。test との対応や不足の増減は見ないので、コミットの前に `pnpm e2e:ledger:check --base <比較元>` を通す。PR の前は `pnpm quality:changed --base <比較元>` で全体を確かめる。
