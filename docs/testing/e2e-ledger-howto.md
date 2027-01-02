# E2E台帳の作業手順

テストを足す・直す・消すときに、台帳（`e2e/ledger/`）をどう書き換えるかの手順書。仕組みと保証の範囲は [台帳のREADME](../../e2e/ledger/README.md)、[UI操作の抽出](e2e-surface.md)、[品質ゲート](e2e-quality.md) を参照する。

## 全体像

| ファイル | 書き方 | 役割 |
| --- | --- | --- |
| `contracts/*.json` | 手書き | 入口ごとに、確かめる観点・期待・実行条件 |
| `scenarios/*.json` | 手書き | caseごとに、どの入口のどの観点を、どの実行条件で確かめるか |
| spec の `tag` | 手書き | `@case:` `@variant:` `@binding:` で test を case に結ぶ |
| `test-registrations.generated.json` | 自動 | tag で case に結んだ test の登録と本文 fingerprint（profile を問わない） |
| `migrations.json` | 手書き | 契約・case・criteria を縮めた理由 |
| `pending-baseline.json` / `surface-pending.json` | 自動 | 既にある不足。増やすとゲートで止まる |
| `criteria-pending/*.json` | 自動（`pnpm e2e:ledger:update`） | 要件定義書ごとに、満たすテストがない active の criteria の ID |
| `common-criteria/*.json` | 手書き | 共通要件（`scope` を持つ criteria）が入口ごとに当てはまるかの判定と、確かめた証拠 |
| `common-criteria-pending.json` | 自動（`pnpm e2e:ledger:update`） | 入口ごとに、確かめていない共通要件と条件 |

コードから抽出した入口（page・route・Action・RPC・画面の操作 `surface`）の目録は、コミットしない。`pnpm e2e:ledger:update` が手元の `test-results/ledger/inventory.json` に書き出し、ID を調べるときと要件のビュワーで使う。検査は毎回ソースから抽出し直し、このファイルを読まない。develop を取り込んだあとやコードを変えたあとは、作り直すまで内容が古い。

目録をコミットしていた頃（2026-12 まで）に目録を変えたブランチは、develop を取り込むと `e2e/ledger/inventory.generated.json` が「削除と変更」の衝突になる。`git rm e2e/ledger/inventory.generated.json` で消し、ほかの衝突も解いてコミットしてから `pnpm e2e:ledger:update` を流す（目録を残すとコミット時の検査が `LEDGER_PATH_UNSUPPORTED` で止める）。

`contracts/` と `scenarios/` は配下の JSON をまとめて読む。ファイルの分け方は自由で、同じ機能の契約とシナリオを同じ名前のファイルに置く慣習になっている。

## 比較元（移行記録の `base`）

移行記録（`migrations.json` の `base`）に書く「比較元」は、**PR の分岐点**（`git merge-base origin/develop HEAD`。main に向ける hotfix は `git merge-base origin/main HEAD`、`vite-hono` に向ける移行の PR は `git merge-base origin/vite-hono HEAD`）。PR の CI も分岐点と比べるので、develop を取り込んでいなくても develop 側の変更が PR の差分に混ざらない。

- develop を取り込むと分岐点が変わる。記録を書いたあとに取り込んだら、`base` を新しい分岐点に書き直す。
- マージキューは、PR を develop の先端（キューの組の親）にマージしたコミットを検査する。そのときも記録は PR の分岐点で引く（`scripts/e2e/migrationBase.ts`）ので、キューに入れる前に書き直す必要は無い。
- 同じ分岐点から出た別の PR が先に develop に入り、その記録が組の親にあっても、検査中の PR の記録としては扱わない（`scripts/e2e/staticGate.ts`）。移行記録が要らない PR は、この理由で develop を取り込む必要は無い。台帳を縮める PR には自分の記録が要り、先に入った PR の記録では代わりにならない（無ければ `MISSING_POLICY_MIGRATION` で止まる）。
- 同じ分岐点から出た2つの PR がどちらも記録を書くと、develop には同じ `base` の記録が2つ並ぶ。比較元にある記録は照合に使わないので、後の PR は自分の記録だけで照合され、書き直さなくてよい。`migrations.json` が衝突したときは両方の記録を残して解く。1つの PR が同じ `base` の記録を2つ書くと `DUPLICATE_MIGRATION_BASE` で止まる。

## 値の一覧

### profile（`profiles.json`）

| profile | 設定 | project | runtime | 使う場面 |
| --- | --- | --- | --- | --- |
| `app` | `playwright.shared-seed.config.ts`（`e2e/`、`isolated` を除く） | `chromium` `mobile-chrome`、ログイン済みは `chromium-auth` `mobile-chrome-auth`（`e2e/auth/`） | `next-production` | 共有の seed で足りる表示・遷移 |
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
| `visitor` | 操作も確認もせず、公開ページを開くだけの利用者（app の profile の表示の確認） |
| `claimed-actor` | RPC の引数で「この利用者として操作する」と名乗られる利用者。operator と違えば拒否されることを確かめる |

テストの helper（`withNotificationIntegrationFixture` などの bindings）も同じ組を `{ role, actor }` と書く。通知の統合テストで2人以上が操作するときは、`scripts/e2e/notificationIntegrationPolicy.ts` の表にも同じ組を書く。

## 手順1: 新しい入口に契約とテストを足す

### 1. 対象の ID を探す

まず `pnpm e2e:ledger:update` で抽出結果を最新にする。

page・Action・RPC などは `種類:ファイル#名前` の形（例: `action:src/app/(main)/feedback/actions.ts#setVoteAction`、`page:src/app/(main)/feedback/[id]/page.tsx`）。`test-results/ledger/inventory.json` の `nodes[].id` で確かめる。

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

### 5. 確かめる

```bash
pnpm e2e:ledger:update
pnpm e2e:ledger:check --base <比較元のSHA>
```

テスト自体は profile ごとに流す。Storybook は、`test-results/` を消さないよう、出力先を別のフォルダーにする。

| profile | コマンド |
| --- | --- |
| app | `pnpm test:e2e:shared-seed:local --spec <spec>`。1構成だけなら `--project <名前>` を付ける。専用DBが要る（Dockerとローカルの Supabase CLI が必要）。先に `pnpm e2e:ledger:update` を流しておく |
| storybook | `pnpm test:storybook <spec> --output <別フォルダー>` |
| integration | 専用DBが要る。`pnpm test:integration:local` で全件を流す（数分。Dockerとローカルの Supabase CLI が必要） |
| isolated | 手元に1本だけ流すコマンドが無い。`pnpm e2e:verify:changed` は台帳を変えると登録済みの全件に広がるので、PR の CI で確かめる |

## 手順2: 既にある app の test を直す・消す

app の test は、すべて case に tag で結ぶ。runner は登録目録（`test-registrations.generated.json`）の app の登録をそのまま選び、選んだ登録がすべて素の成功（skip・fixme・失敗を期待する印なし）で終わったかを照合する。

| したいこと | 出るコード | やること |
| --- | --- | --- |
| tag の無い test を足す（storybook・isolated も同じ） | `UNTAGGED_TEST` | 足さない。case を作って tag を付ける（手順1） |
| test に skip・fixme・`test.fail` を付ける | `SKIPPED_APP_TEST` | 付けない。直すか、test を消して契約・case の実行条件を外す |
| tag 付きの test の本文を直す | `STALE_ARTIFACT` | `pnpm e2e:ledger:update` で目録を更新する |
| tag 付きの test を消す・別の variant に結び直す | `MISSING_REGISTRATION`、`MISSING_POLICY_MIGRATION` | 契約・case の実行条件を合わせ、外した実行条件の理由を手順3の `policy` に書く |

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
  ]
}
```

- 対応する delta が無い理由は `UNUSED_POLICY_MIGRATION`、同じ delta の重複は `DUPLICATE_POLICY_MIGRATION` で止まる。
- 理由を書いても、新しい不足を足すことは許されない。
- `expectation` の文章から `deltaId` が計算されるので、同じ Batch の中で文章を書き足すたびに ID が変わる。理由の記録は、その Batch で文章を書き終えてから、締めの前に1回だけ書く。
- 比較元は PR の分岐点（`git merge-base origin/develop HEAD`）にする。Batch の開始時の HEAD などを比較元に書いた記録は、PR 全体を develop と比べると `UNRELATED_MIGRATION` になる。PR の前に、Branch で足した記録を外して `pnpm e2e:ledger:check --base $(git merge-base origin/develop HEAD)` を流し、出てきた delta だけを、分岐点を `base` にした1件にまとめ直す（理由は各 Batch の記録から引き継ぐ）。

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

通常の active な criteria には、要件定義書の statement 全体を確かめるテストを結ぶ。条件ごとに確かめる場合は次の手順を使う。

### 一括点検と期待結果の変更レビュー

`pnpm req-viewer` で「一覧」の「一括点検」を更新し、`test-results/req-viewer/audit.json` に同じ一覧を書き出す。出力先を指定するときは `pnpm req-viewer test-results/my-audit` のようにフォルダを渡す。点検のために要件定義書や不足の基準を書き換える必要はない。

- `documents` は全要件定義書。旧形式を「未点検」、新形式で active が0件の文書を「有効な要件なし」として残す。`features` は機能ごとの文書数・要件数・不足数・レビュー数。不足とレビューは点検行ごとに数える。
- `rows` は通常要件を ID または `親ID#条件ID` ごとに、共通要件を入口（`target`）と ID・条件ごとに出す。`registration` は台帳上の対応、`reason` は不足や非適用の理由、`tests` は対応テストのファイル・行または case と実行条件、`result` は実行記録の判定。入口全体の免除は `exemptions` に出す。共通要件の不足は作業ツリーの不足一覧を使うので、一括点検の前に静的台帳検査を通す。
- `--base HEAD` で直前のコミットと作業ツリーを比べる。既定は開発ブランチのリモート追跡先との分岐点、取得できない場合は HEAD。比較元は `revision` に記録する。同じ要件 ID の statement または同じ条件 ID の expectation の変更は、テストが成功していても「要レビュー」に出る。共通要件は入口も照合し、比較元に無かった入口（新しい入口や、ID が変わった画面の操作）は、要件の statement が変わったときだけ出す。前後の文章とテストの場所を開き、前提・操作・期待結果を取り違えてもテストが通らないかを確認する。見直しは人が行い、台帳の不足判定には加算しない。

実行記録は明示した回だけを読む。手元の記録を付ける例（該当するオプションだけを指定できる）。

```bash
pnpm test:unit --project unit --project unit-dom --project component --reporter=json --outputFile=test-results/req-unit.json
pnpm req-viewer --base HEAD --unit-report test-results/req-unit.json --verification <検証ID>
```

- `--unit-report` は Vitest の JSON。ファイルとテスト名、記録されていれば行番号を照合する。unit と unit-dom は UTC と日本時間の2回流れるので、上の例のように `--project` で1回分に絞る。重複して絞り込めない結果は「判定不能」。
- `--verification` はテスト台帳の検証実行 ID。指定した実行の計画・記録を読み、成功時は保存済み成果物を再照合する。共通要件は指定された実行条件に絞る。一部の実行条件しか結果がない場合、全体を成功としない。
- 失敗があれば「失敗」、全件が成功なら「成功」、全件スキップなら「未実行」。記録を指定していない・一致するものがない場合は「記録なし」。一部だけの実行などは「判定不能」。指定した記録が対象にしたコードの版を確認してから読む。新しいデータを記録の指定なしで作ると、前回の実行結果は引き継がない。

### 通常要件の一部だけを確かめている場合

1. 同じ約束で、片方だけ壊れうる操作や役割があるなら、要件定義書の statement の下に `conditions` を2件以上書く。各条件の `id` と `expectation` は必須。不足の理由は任意の `reason` に書ける。観測する層・時点や状態が違えば criteria 自体を分ける。共通要件は入口別の手順を使う。
2. 前提をテストの準備、操作を実行箇所、期待結果を assertion と照合する。条件全体を確認した case の `satisfies` またはテストの `meta.criteria` に `親ID#条件ID` を書く。定義のない条件や分割後の親だけの参照はエラーになる。

   要件定義書の例（`sample.notice.sent` は架空の ID）:

   ```yaml
   - id: sample.notice.sent
     kind: behavior
     status: active
     statement: 作成時も更新時も利用者に通知する
     conditions:
       - id: create
         expectation: 作成時に利用者に通知が1件届く
       - id: update
         expectation: 更新時に利用者に通知が1件届く
   ```

   作成だけを確かめるテストは `meta: { criteria: ['sample.notice.sent#create'] }`、case なら `"satisfies": ["sample.notice.sent#create"]` と書く。`sample.notice.sent#update` は不足に残る。
3. 親の kind が求める層を満たす結び付きが各条件に1つ以上そろえば、全体を満たす。同じ条件の複数のテストはほかの条件を埋めない。実行結果は別途確認する。ビュワーで「テストあり 2/3」と表示する要件は不足に含む。
4. `pnpm e2e:ledger:update` で不足を条件別に更新し、比較元を指定して静的検査を流す。比較元で不足だった親を初めて分けるときは、残る不足を条件別に引き継げる。満たしていた親を分けるときと、分けたあとで条件を足すときは、1条件でも確かめていれば、確かめていない新しい条件を不足として記録できる。どの条件も確かめていないときと、既に満たした条件が不足に戻るときは止まる。active の条件を外す場合は手順3の移行記録が要る。条件 ID は使い回さない。

### 台帳の case に書く（`satisfies`）

`browser`・`storybook`・`integration` では、`e2e/ledger/scenarios/<機能>.json` の case に `satisfies` を足す。投票の case の抜粋は次のとおり。

```json
{
  "caseId": "feedback-vote-round-trip",
  "status": "implemented",
  "satisfies": ["feedback.vote.toggle.add", "feedback.vote.toggle.add-persists"]
}
```

満たした数に入るのは `implemented` の case。`invariant`・`authorization` を満たせるのは `integration` の case だけで、他の層の結び付きは報告に出るが満たした数には入らない。旧い実 DB の統合テスト（`scripts/e2e/db-test-files.json` の `files`）を結ぶには、case に移す。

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

比較元で既に active で、比較元の基準に不足として載っていなかった ID が不足になると `NEW_CRITERIA_PENDING` で止まる。新規の ID や `planned` から `active` にした ID の不足は、同じ変更で基準に記録できる。`conditions` に足した新しい条件の不足も、同じ要件のほかの条件を1つでも確かめていれば記録できる。比較元に基準のファイルが1つもないときは、不足の増加を判定せず、現在の不足をまとめて記録できる。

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
2. 手順3と同じ形で、`e2e/ledger/migrations.json` の `entries` から同じ `base`（比較元の完全な SHA）の記録を選び、`policy` に `{ "deltaId": "<報告されたID>", "reason": "<テストの対象から外す理由>", "reference": "<要件定義書の decisions などの参照先>" }` を足す。記録が無ければ `base`・`policy` を持つ行を作る。
3. 下げた・消した ID を指す `satisfies` や `meta.criteria` を外し、`pnpm e2e:ledger:update` と `pnpm e2e:ledger:check --base <比較元>` を実行する。

## エラーコード早見表

ゲートの結果は `test-results/quality/static-gate.json` の `issues[]` に出る。

| コード | 原因 | 直し方 |
| --- | --- | --- |
| `STALE_ARTIFACT` | `test-registrations.generated.json` が今の test と合わない | `pnpm e2e:ledger:update` |
| `IMPACT_RULE_UNKNOWN_REFERENCE` | `impact-rules.json` の規則が、台帳に無い契約の対象・case を指している（部品の移動・改名の後に起きやすい） | 規則の `targets`・`caseIds` を今の台帳の ID に直す |
| `NEW_PENDING_ITEM` | core の契約不足が比較元より増えた（source-diagnostic の追加は承認で通る） | 増えた入口に契約とテストを足す |
| `INVALID_REQUIREMENTS` | 作業ツリーの要件定義書を読めないか、書式・ID・参照などに問題がある | 報告の場所とメッセージを確かめ、テンプレートに沿って直す。`pnpm requirements:check` で確かめる |
| `INVALID_BASE_REQUIREMENTS` | 比較元の要件定義書を読めないか、書式・ID・参照などに問題がある | 比較元が意図したコミットか確かめる。そのコミットに問題があれば、要件定義書の検査が通るよう比較元側で直す |
| `INVALID_CRITERIA_META` | テストの分類・読み込みに失敗したか、`meta.criteria`・`meta.commonEvidence` の書き方に問題がある | 報告の場所とメッセージを確かめ、分類・ファイル、または `meta` の書き方を直す |
| `INVALID_CRITERIA_REFERENCE` | 結び付きが存在しない ID や `planned`・`retired` の ID、共通要件の ID、`conditions` に無い条件、または分割した要件の親の ID だけを指している | テストが確かめる active の ID（分割した要件は `親ID#条件ID`）に直す。対象外になった ID は外す。共通要件は `common-criteria/` に書く |
| `NEW_CRITERIA_PENDING` | 比較元で active かつ不足に載っていなかった criteria や条件が不足になった | `statement` 全体（分けているなら条件ごと）を確かめるテストを、層の下限を満たす形で結び直す |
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
| `MOVED_SCREEN_LOST_TARGET` | 画面を Next.js から移す変更（`*.spa.tsx` を足した変更）で、契約待ちだった操作か保存の処理が台帳から消えた | 画面の JSX の入れ子を移す前と同じにし、保存は Hono の登録から `actions.ts` の関数を直接呼ぶ。操作を減らす変更は別の PR にする |
| `HONO_UNCHECKED_VIEWER` | API の登録が、登録済みの利用者かを確かめていない | 処理の中で `getCurrentUserId` か `getCurrentViewer` を呼び、確かめられなければ失敗を返す。誰が呼んでもよい API なら、登録に `allowGuest` を付ける |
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
| `UNTAGGED_TEST` | case の tag が無い test がある（app・storybook・isolated のどれでも） | 手順1。case を作って tag を付ける |
| `SKIPPED_APP_TEST` | app の test に skip・fixme・失敗を期待する印がある | 手順2 |
| `MISSING_POLICY_MIGRATION`・`UNUSED_POLICY_MIGRATION`・`DUPLICATE_POLICY_MIGRATION` | 縮めた理由が無い・余っている・重複している | 手順3、または「active の criteria を下げる・消す」。対応する delta ごとに記録を1件にする |
| `UNUSED_EXCEPTION` | 使われていない例外 | `exceptions.json` から消す |

## コミット前の検査

lefthook の `pnpm e2e:ledger:staged` は、ステージした台帳 JSON の形・ID・参照だけを見る。test との対応や不足の増減は見ないので、コミットの前に `pnpm e2e:ledger:check --base <比較元>` を通す。全体の検査は PR の CI に任せる。
