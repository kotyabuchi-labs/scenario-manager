# 台帳の抽出器: 推論で解ける保留を解消する（#95 の続き）

> 2026-12-24 に開発の中心を develop に移した。まだ終わっていない Step の「main」（取り込み・比較元・ブランチの切り元）は develop のこと。develop への PR の CI は直接関係するテストだけを流すので、「PR の CI（全件）」は develop の6時間ごとの全件で確かめる。

## Context

E2E 台帳の抽出器（`scripts/e2e/extractors/`・`scripts/e2e/sourceIndex.ts`）は、静的にたどれない呼び出し・描画を保留として記録する。保留が比較元より増えると CI で管理者の承認が要る。前の PR #97（計画 計画 ledger-extractor-resolution（aa449f19））で 887 → 771 件に減らし、範囲の外にした分を [#95](https://github.com/kotyabuchi-labs/scenario-manager/issues/95) にまとめた。この計画はその続き。

今の main（4cb43992）の保留は 771 件。

- core `e2e/ledger/pending-baseline.json` 440 件: deficiency 49、UNRESOLVED_CALL 390、UNRESOLVED_IMPORT 1
- UI `e2e/ledger/surface-pending.json` 331 件: RENDER_VALUE 98、COMPONENT 88、UNSUPPORTED_EVENT 32、SITE_AMBIGUOUS 28、BUTTON_SLOT 6、RENDER_LIMIT 5、RECURSION 2、CALLBACK_UNKNOWN 59、NAVIGATION_UNKNOWN 13

2026-12-17 に全 771 件を場所（file:line・所有関数・式）に結び付けて分類し直した（`inventory.generated.json` の診断の位置と `syntaxHash` の照合で、不一致 0）。一覧と作り直しのスクリプト（`dump.cjs` → `analyze.cjs` → `classify.cjs` → `report.cjs`）は、共有ノートの `ledger-pending-2026-12-17/` に置いた（リポジトリには入れない。PR の後は使わないため）。UI は entry ごとに数えるので、同じ場所が何件にもなる。

| 分類 | core | UI | 扱う Batch |
|---|---:|---:|---|
| A: RHF（field.onChange・handleSubmit・register・reset） | 32 | 0 | 10 |
| A': setTimeout・clearTimeout・router.refresh | 0 | 8 | 10 |
| B: Context（useContext とそれを返すフック） | 14 | 13 | 11 |
| D: href を作る関数 | 5 | 12 | 12 |
| C-2: フックの引数・通常の関数の引数で受けた関数 | 27 | 2 | 13 |
| C-1: props のコールバック（セッターを渡す形・useReducer の dispatch を含む）と props の object のメンバー | 136 | 0 | 14 |
| C-1（UI、セッターの props 12 を含む）・C-3・カスタムフックが返す関数 | 10 | 23 | 15 |
| E: import した配列・object の `.map`・`Object.values`・spread、関数の中の配列リテラル | 0 | 37 | 16 |
| F-1・条件付き spread・データの object の spread | 0 | 18 | 17 |
| F-2: データの `.map`（mount ごとの代表の1件で描く） | 2 | 39 | 18 |
| zod | 17 | 0 | 19 |
| ts-pattern・TanStack・R2・Web/Next の標準 API | 28 | 0 | 20 |
| 外部の認証の SDK（useDiscordAuth の5つの呼び出し） | 1 | 15 | 21 |
| Supabase のクエリビルダー | 46 | 0 | 22・24 |
| createStyleContext | 35 | 4 | 14（死んだファイル 4）・23・26 |
| 部品の読み取り（自作 forwardRef 51、phosphor 8、next/image・script 6、Provider 4、Heading 4、Ark の部位 7） | 0 | 80 | 25・26 |
| その他の推論で解けるもの（core: const object のメソッド 8、effect の中のローカル関数 6、jotai の get/set 4、Promise 4、`.bind` 3、関数が返した関数 2、動的 import 1、import した object のメソッド 1、cache() 4、globals.css 1。UI: DOM イベント 32、asChild の Link 6、RECURSION の誤判定 2、DayPicker 2、lazy 1、effect の中の描画関数 1） | 34 | 44 | 27（cache() は 24） |
| site の曖昧・探索の上限 | 0 | 33 | 28 |
| 解けない（Issue の表の下2行: 実行時のデータ・URL、書き換えられる値） | 4 | 3 | 扱わない |
| deficiency（契約の不足。抽出器とは関係ない） | 49 | 0 | 扱わない |
| **合計** | **440** | **331** | |

ユーザーの決定（2026-12-17）: Issue の Batch 9〜15 と、Issue の表の上4行（部品のライブラリ、DB のクエリビルダー、検証・ストレージなどのパッケージ、外部の認証の SDK）を扱う。推論で解ける分は対応し、表の下2行（実行時のデータ・URL で決まる遷移先、書き換えられる値）は扱わない。全件のゲートは手元で流さず、PR の CI に任せる。

あわせて、**定数の名前を変えるだけで保留が「1件消えて1件増えた」扱いになる**問題（通知の PR #83 で発生）を最初に直す。

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| 名前の変更と保留のキー | `diagnosticSyntaxHash`（`diagnosticAnchors.ts`）を、**値の識別子のうち、自作の宣言を指すものの文字列を抜いた構造の hash** に変える（下の「名前の変更の比較」の案 B）。`createHashSyntax`（`callbackTruth.ts`、呼び出し元は `callbacks.ts`。`bindingDigest` の入力）も同じ関数を使うので一緒に変わる | 位置だけで識別する案 A は、同じ関数の中の式の差し替えを見逃す。案 B が見逃すのは、同じ形で自作の値の名前だけが違う式への差し替えだけ |
| 抜く識別子の範囲 | **構文上の位置**で決める。抜くのは、式として参照される識別子（変数・関数・引数の参照、呼び出しの callee、JSX のタグ名）と、変数・関数・引数・import の別名の宣言の名前で、かつ symbol（alias はたどる）の宣言がすべて `src/` のファイル（`styled-system/` の生成物を除く）にあるもの。**プロパティ名の位置は残す**: `a.b` の `b`、object literal のキー、省略記法 `{ onSave }`、object の分割代入の省略記法 `({ onSave })`（キーを兼ねるため）、JSX の属性名。標準 lib・node_modules・`styled-system/` に宣言がある識別子、symbol の無い識別子、リテラル・キーワードも残す | プロパティ名まで抜くと、同じ形の診断が同じ hash になって `occurrence` の連番だけで区別され、前の1件を解くたびに残りの連番がずれて新しいキーになる（レビューで、今の保存物に同じ所有関数・同じコードで別の hash が並ぶ組が core 79 組・UI 35 組あると分かった）。値の名前に限れば、定数・部品の名前の変更は吸収でき、連番の衝突は増えにくい |
| 連番の見張り | Batch 9 の証明で、`occurrence` が1以上の項目の数を前後で比べる（今は core 9・UI 0）。大きく増えたら（目安: core 30・UI 10 を超えたら）、作業を止めて抜く範囲をユーザーと決め直す | 連番のずれは、件数が減る Batch でも承認を生む |
| キーの総入れ替え | Batch 9 で全診断（core の source-diagnostic 391、UI の非 deficiency 331）のキーが1回だけ入れ替わる。deficiency のキーは `deficiencyKey` だけで作り、anchor を使わないので変わらない。surface の ID（`callbackResults.ts` の `identity`）は構文の hash を含まないので変わらない。`SURFACE_RULE_DIGEST` は定数で、`extractorVersion` はスキーマで固定なので変わらない。`surface-migration.json` の `retiredKeys` は初期移行の記録にしか使わない（通常の比較では読まない） | レビューで実コードと照合済み |
| 入れ替えの証明 | 任意の比較元について、増えたキーを「名前を抜いたことによる入れ替え」と「本当の追加」に分ける。方法: HEAD と同じ内容の一時の作業ツリー（スクラッチに `git worktree add` し、終わったら消す）で、hash の関数だけを旧方式に戻して抽出を流し、旧方式の台帳（`occurrence`・`bindingDigest` を含む）を作る。旧方式の台帳と比較元の保存済みの台帳の差分が「本当の追加」、旧方式と新方式の台帳を診断の位置（file:line:col・コード・entry・mountSiteIds）で突き合わせた対応が「入れ替え」で、全単射であることを確かめる（スクリプトはスクラッチに置き、リポジトリに入れない）。ユーザーには本当の追加だけを見せ、入れ替えは件数と全単射の結果で示す。main を取り込むたびと、各 PR の承認の依頼のたびに流し直す | main と比べた PR の承認の集合では、入れ替わった数百件と本当の追加が混ざる。Batch 9 の差分の証明だけでは PR 全体を覆わない。リポジトリに移行スクリプトを残さない（`engineering-principles.md` の1） |
| 対象外の名前 | 所有関数の名前（anchor の `ownerId`）と site の locator の名前は変えない。部品・関数の名前を変えると、保留のキーも surface の ID（契約の参照先）も今までどおり変わる。同じファイルの配列（`array:map:${名前}`）と、locator の `value:<変数名>` も、名前を変えると surface の ID が変わる。この例外を `docs/testing/e2e-surface.md` に書く | ownerId を抜くと、別の関数へ移した保留と区別できない。既存の surface の ID を変えると全契約の書き直しになる |
| 新しく作る site の名前 | Batch 16・18 で作る新しい site は、受け手の名前を入れず `array:map:@import`・`array:values:@import`・`array:map:@item[*]` にし、名前を含まない区別を足す。import した配列は `array:map:@import:<import 元の解決先のファイル>`、データの配列は `array:map:@item[*]` に `key` の式のプロパティの道筋（`key={s.id}` なら `.id`。根の変数名は入れない）を locator に足す。`arraySites` の `location` も、受け手の名前の代わりに同じ名前を含まない区別を使う。それでも同じ親の下で衝突する（同じファイルから import した2つの配列を同じ key で並べるなど）ときは SITE_AMBIGUOUS の診断のまま残す | 名前を入れると、定数の名前の変更で surface の ID が変わり、契約の参照が切れる（deficiency は承認でも通らない）。区別を足さないと、同じ親の下に `.map` が2つ並んだだけで SITE_AMBIGUOUS が新しく出る |
| UI は和集合をとらない | UI は、その mount で渡された値（frame）と、その mount の経路の祖先にある Provider だけを使って、呼び出しごと・mount ごとにたどる。全供給元・全 Provider・型の union の和集合で到達先や site を作らない。和集合は core の依存の辺にだけ使う | 和集合は、その mount では届かない到達先や描かれない surface を作り、通らない契約の不足（承認でも通らない deficiency）を生む。前の PR でユーザーが和集合を退け、呼び出し元ごとにたどると決めた |
| 受け入れ基準の書き方 | Codex に渡す受け入れ基準は、Batch ごとに「消える診断」「足す・残す core の辺」「増える UI の targetIds・resolution の種類」を分けて書く。許して辺が消える場合は代わりの辺を足す | 前の PR で、「診断を出さない」修正が辺まで消していた（改善メモ） |
| 共通の原則（前の PR から引き継ぐ） | `sourceIndex.resolveNode` と既存の `hookReturnValue` は変えない。名前で判定しない（import 元・node_modules の実宣言・`getAliasedSymbol`・同じプロジェクトの const）。1つでも条件を外れたら全体を未解決のまま、今の anchor で診断する | 解けた分は消えるだけで、キーを動かさない。既存の補助の範囲を黙って広げない |
| 呼び出し元の補助の共有 | Batch 13 で `localParameterCallers.ts` の (a) 参照の検査に program 全体版を足し、Batch 14（JSX の供給元）・23（recipe の引数）・24（export した関数の client）から使う。Batch 15 で `factoryReturnMember`（同期の呼び出し、または async の関数の `await` の戻り値の、return が1つの object literal のメンバー）を新設し、Batch 23・24 から使う。既存の `hookReturnValue` の呼び出し元は変えない | 同じ判定を2つ作らない。既存の解決範囲を黙って広げない |
| props のコールバック（core） | Batch 14 は、親が props をそのまま子へ渡す中継を、深さ4・候補32・循環で止めてたどり、全供給元の関数への辺を張る（core の和集合）。製品に呼び出し元が無い部品は、供給元が0件なので辺も診断も無しにする。ただし、部品を含む module が `import()`・`next/dynamic`・`React.lazy` で読まれるなら未解決 | 中継が 46 件あり、1段では半分も解けない。動的に読まれる部品の供給元は JSX から数えられない |
| セッターを props で渡す形 | 前の計画案の Step 10-1（供給元を限った版）は作らず、core は Batch 14、UI は Batch 15 の frame で判定する | 供給元の列挙は Batch 14 の参照の検査が前提で、先に限った版を作ると作り直しと2回の承認になる |
| RHF の `handleSubmit` | 前の PR の「`handleSubmit` は今の扱いを変えない」は、`<form onSubmit={handleSubmit(fn)}>` の扱いのこと。Batch 10 は、今は未解決の「戻り値を変数に入れて呼ぶ形」だけを足し、今の扱いは変えない | ユーザーの決定と矛盾しないことを明記する |
| Context の判定 | product の program の Provider だけを使う（Storybook の Provider は Storybook の program で別に判定する）。UI は、mount の経路の祖先に Provider があればその value。祖先に無く、program のどこかに Provider があれば未解決のまま。Provider が program に1つも無いときだけ既定値 | product と Storybook で Provider の集合が違う。page と layout は別の entry として描くので（`surfaceRoots.ts` の `productSurfaceRoots`）、layout にある `AuthPromptProvider`・`AuthProvider` は page から見て祖先に入らない。祖先に無いだけで既定値（`() => {}`）にすると、本当の到達先を黙って落とす |
| Supabase の鎖のメソッド | 根の `.from` が client 不明で診断されていても、鎖のメソッド（宣言が `@supabase/postgrest-js` の Builder クラス）は、受け手の出所が `.from`/`.rpc` か許した鎖である限り許す | 辺を作るのは `.from(literal)`・`.rpc(literal)` だけで、鎖は依存を増やさない。根の未解決は根の診断として残る |
| zod の `safeParse`・`parse` | 受け手の schema が証明済み（const で書き換えが無い）で、構築の中の callback の呼び出しがすべて解決済みのとき許し、`safeParse` の呼び出し元から callback が呼ぶ同じプロジェクトの関数へ calls の辺を足す | 保存した callback を実行するので、辺を落とさない |
| 到達先を持たない外部の入出力 | R2 の `put`・`request.cookies.set`・`Storage.setItem` など副作用のある外部の呼び出しは、`pure` ではなく既存の `local-state` か、足りなければ新しい `callKind` の `external-io`（台帳の到達先を持たない外部の入出力）にする。Batch 20 の最初に、既存の名前で足りるかを確かめる | 副作用のある呼び出しを「純粋」と呼ばない |
| 外部の認証の SDK | `@supabase/auth-js` の `signInWithOAuth`（受け手が supabase-js の factory 由来）を新しい `callKind` の `external-navigation` にし、その戻り値の `data.url` を開く `window.open` を外部遷移、`@supabase/ssr` の `createBrowserClient` を `pure` とする。5件を同じ Batch で解く | アプリの外（Discord）へ出る操作で、既存の `externalHref` と同じ扱い。一部だけ解くと残りの `bindingDigest` が変わって承認が増える |
| 死んだコード | `src/components/utils/create-style-context.tsx`（どこからも import されていない）と、Story も含め未使用の `FilterBottomSheet` を Batch 14 で消す | `engineering-principles.md` の1。PR-B の差分を小さくする |
| 新しい surface と契約 | 解くと操作を持つ子が見えて新しい surface が出る Batch（11・15・16・17・18・25・26・27・28 で出うる）は、Codex の実装の直後に台帳を書き直して `added` の surface を数え、entry ごとに結べる既存の case（その entry・actor・fixture で要素を描くテスト）があるかを表にしてから契約を書く。`render` の観点にも implemented の case が要り、`notApplicable` では外せない（`ALL_DEFAULT_ASPECTS_EXEMPT`）。**結べるテストが無い surface が1件でも出たら、その Batch で止めてユーザーに相談する**（テストを足す・その書き方の解決を外す・Batch を分ける）。契約と case の差分が 500 行を超えるなら Batch を分ける | 今の product の surface は 153 件で、COMPONENT・RENDER_VALUE を解くと大きく増えうる。増えた deficiency は承認でも通らない |
| 増える見込み | forwardRef の本体・`.map` の本体・Provider の value・中継の先・フックの中を読む Batch では、隠れていた呼び出しが新しい診断として見えて、件数が増えうる。各 Batch の見込みに「増えうる」を書き、件数の記録に増えた件数を残す | 前の PR の Batch 7 では、フックの中を読めるようになって UI の診断が 25 件増えた |
| 探索の上限 | 解ける範囲が広がると描画の探索が増え、`MAX_RENDER_VISITS`（8000）に当たる layout が増えうる。各 Batch の書き直しで RENDER_LIMIT の件数を見て、増えたら Batch 28 を前倒しする | 上限の診断は原因と関係ない場所に出るので、件数で見張る |
| 全件のゲート | 手元では `pnpm quality:changed` を流さない（部分実行の `--no-shadow` も）。区切りの Batch をコミットしたら、main を取り込んで PR へ push し、PR の CI に全件を確かめさせる（下の「前提条件」） | 2026-12-17 ユーザーの指示。この計画はどの Batch も `scripts/e2e` を変えるので、部分実行でも全 required（約45分）に戻り、短くならない |
| PR の分け方 | 3つの PR に分ける。PR-A: Batch 9〜18（名前の変更の対策と Issue の 9〜15）。PR-B: Batch 19〜24（パッケージと Supabase・createStyleContext の core）。PR-C: Batch 25〜28（部品の読み取りとその他）。順番は PR-A → PR-B → PR-C。前の PR の CI が通ったら、マージを待たずに次の PR の Batch を、前の PR のブランチから切ったブランチで始めてよい。次の PR を開くのは前の PR のマージ後で、そのとき main を取り込んでから push する（rebase はしない） | 20 Batch を1つの PR にすると、レビューも承認も重い。通知の PR #83 が待っているのは PR-A（名前の変更と import した配列の `.map`）だけ |
| ほかの PR への影響 | PR-A がマージされると全診断のキーが入れ替わるので、開いている PR（#83 など）は develop を取り込んで `pnpm e2e:ledger:rebaseline --base origin/develop` で生成物を作り直し、承認を取り直す。この手順を PR-A の本文に書き、通知のセッションに伝える | 取り込んだ PR の台帳が古いキーのままだと、保存物と観測の食い違いで止まる |
| 変えないもの | `SURFACE_RULE_DIGEST`（`surfaceProjection.ts`）、inventory の `extractorVersion`、`surface-migration.json`、生成物の手での編集 | 規則の digest が変わると `checkSurfaceState` が止まる。移行記録の変更は承認があっても拒否される |
| 実装の担い手 | 各 Batch を Codex ハーネス（`.claude/rules/codex-harness.md`）で実装する。台帳の書き直し（`e2e:ledger:update`・`rebaseline`）・入れ替えの証明・契約・件数の記録・承認の依頼・push と CI の確認はオーケストレータが行う | 要件定義書の無い開発用ツールの変更で、受け入れ基準（テスト）を具体的に書ける |
| DOM の標準 API（Batch 20） | `lib.dom.d.ts` の宣言はメソッドごとの許可リストで扱う。読むだけのもの（`getElementById`・`querySelector(All)`・`getAttribute`・`getBoundingClientRect`・`getComputedStyle`・`closest` など）は `pure`、スクロールとフォーカス（`scrollIntoView`・`scrollTo`・`scrollBy`・`focus`・`blur`）は `focus`。`click`・`submit`・`requestSubmit`・`dispatchEvent`・`add/removeEventListener`・`setAttribute`・`location`/`history` のメソッド・`window.open` は許さない | 読み取りとスクロールは project の関数へ届かない。許さないものは、イベントを起こして project の handler を呼びうるか、遷移する。core では標準 lib だけに宣言がある呼び出しを `dependencyProvenance.ts` が前から外部の実装として扱うので、許さない側は UI だけに効く（Issue の候補） |

### 名前の変更の比較

通知の PR #83 で、`NOTIFICATION_CATEGORY_FILTERS.map(...)` の定数名を `NOTIFICATION_CATEGORIES` に変えただけで、`SURFACE_UNRESOLVED_RENDER_VALUE` が「1件消えて1件増えた」扱いになり、`e2e:ledger:update` が止まった。原因は、保留のキー `[種類, コード, ownerId, syntaxHash, occurrence]` の `syntaxHash` が、識別子の文字列ごと AST を hash していること（`diagnosticAnchors.ts` の `canonicalSyntax`）。

| 案 | 中身 | 名前の変更 | 見逃す変更 | 費用 |
|---|---|---|---|---|
| 今のまま | 識別子の文字列を含む hash | 承認が要る | 無し | 整理のたびに承認。TDD の「整える」をためらわせる |
| A. 位置で識別 | `[ownerId, code, 所有関数の中の連番]` | 承認なし | 同じ関数の中で、未解決の式を別の未解決の式に差し替える変更（件数が同じなら気づかない）。前に足した保留で連番がずれる | 小 |
| **B. 値の名前を抜いた構造の hash（採用）** | 自作の宣言を指す値の識別子の文字列を空にして hash。プロパティ名は残す | 承認なし（定数・変数・部品・引数の名前） | 同じ形で、自作の値の名前だけが違う式への差し替え（`A.map(…)` → `B.map(…)`） | 中（1回だけ全キーの入れ替えと承認、入れ替えの証明） |
| B'. プロパティ名も抜く | B に加えてプロパティ名も空にする | 承認なし（プロパティ名の変更も） | B より広い | 同じ形の診断が連番だけで区別され、解くたびに連番がずれて承認が増える |
| C. update で引き継ぐ | 同じ owner・code で1件消えて1件増えたら同じ項目とみなす | 承認なし | A と同じ。ゲートと承認の判定が複雑になる | 大 |

B で見逃す差し替えは、「同じ場所に同じ形の未解決が残る」ことと区別できず、承認で確かめる意味が薄い。A・C は式の中身を見なくなるので採らない。B' は連番のずれで承認が増えるので採らない。プロパティ名の変更は今までどおり承認が要る。

## 前提条件

- 要件定義書: なし（開発用ツールの変更。criteria は無い）
- 台帳と fixture: fixture は変えない。生成物（`inventory.generated.json`・`pending-baseline.json`・`surface-pending.json`）は各 Batch の書き直しでコマンドで更新する。新しい surface が出る Batch では、決定事項の「新しい surface と契約」に従う
- リモートの DB への適用: なし
- ゲートの区切り（2026-12-17 ユーザーの指示「全件ゲートはローカルだとクソ時間かかるから、prのciに任せるようにして。結果は1分後のポーリングでチェックして」）:
  - 手元で流すのは、各 Batch の軽い検査（`pnpm check`・`pnpm typecheck`・その Batch の vitest・`pnpm test:e2e-tools`・`pnpm e2e:ledger:update`（増えたら `rebaseline`）・`pnpm e2e:ledger:check --base <Batch 開始時の HEAD>`）と `/review-diff`。全件のゲート（`pnpm quality:changed`）は流さない。
  - 区切り（PR へ push して CI に全件を確かめさせる Batch）: PR-A は Batch 9（単独。キーの総入れ替え）・12・15・17・18、PR-B は Batch 21・24、PR-C は Batch 26・28。
  - PR は最初の区切り（Batch 9）で draft として開き、以後の区切りは同じ PR へ push する。push の前に `git fetch origin` → `git merge-base --is-ancestor origin/develop HEAD`。入っていなければ origin/develop をマージし（rebase・force-push はしない）、軽い検査を流し直す。台帳が変わったら承認の値も作り直す。
  - CI の結果は、push から1分後に `gh pr checks <番号>` で確かめ、終わっていなければ1分ごとに確かめる。E2E が揺れで落ちたら `gh run rerun <run-id>` を `--failed` なしで全ジョブ流し直す。抽出器や台帳の原因で落ちたら、次の区切りの前に直して push し直す。
  - CI の待ち時間の間は、次の Batch の実装を進めてよい。区切りの CI が落ちたら、その原因を先に直す。
- 承認の回数: 手元の `e2e:ledger:check` 用の Batch ごとの承認（増えた Batch だけ、最大20回）と、区切りの push ごとの repo variable の差し替え（PR-A で最大5回）。下の登録の決定により、計画どおりの増加ならユーザーへの確認は最初の1回と、計画に無い増加のときだけになる。
- 承認の扱い:
  - 手元の `pnpm e2e:ledger:check --base <Batch 開始時の HEAD>` には、その Batch で増えた集合の digest が要る。Batch ごとにユーザーに見せて承認を取り、そのシェルでだけ `E2E_LEDGER_REBASELINE_APPROVAL` に渡す。
  - CI は main と比べて増えた集合の digest を求める。区切りの push の前に、main と比べた `approvalRequest.entry` を出し、入れ替えの証明で「本当の追加」が Batch ごとに承認した項目の和に含まれることを確かめる。
  - repo variable への登録（2026-12-17 ユーザーの決定。親のセッション経由で「今回だけは毎回設定する必要があるから、勝手にやっていいよ。ただし、無尽蔵に増やすようなケースではなく、正しいタイミングだけね」）: この計画の PR-A〜C に限り、オーケストレータが `gh variable set E2E_LEDGER_REBASELINE_APPROVAL` で登録してよい。2026-12-17 にこの会話でユーザーに直接確認済み（ゲートの承認を自分で出すことになるため、伝言だけでは進めなかった）。
    - 順番（2026-12-17 ユーザーの指示「承認値はprの前に聞くようにして。じゃないとプルリクを作った時点で CI が動いちゃう。」）: 台帳の `update`/`check` → 増えた分の確かめ（証明のスクリプト）→（最初の登録だけ）この会話でユーザーに digest と証明の結果を見せて OK をもらう → `gh variable set` で登録 → `gh variable get` で読み直す → push・PR の作成。PR を作る・push する時点で CI が動くので、登録は必ずその前に済ませる。区切りの push でも同じ。
    - 登録してよいのは、計画で予定した入れ替え（Batch 9 のキーの入れ替え、区切りの push での集合の変化）のときだけ。増えた分が計画どおり（入れ替えの前後が全単射で対応する、抽出器の変更で見えるようになった分で、Batch ごとに承認した項目に含まれる）であることをスクリプトで確かめてから登録する。
    - 計画に無い増加・原因の分からない増加・承認で黙らせるための登録はしない。そのときは止まって、件数と中身をユーザーに見せる。
    - 書き換えの前に `gh variable get` で今の値を読み、この PR の要素（`note` を `#95 PR-A` などにする）の追加か差し替えだけを行う。ほかの要素（今は `notifications` のもの）は消さない。書いたあとにもう一度読み、配列として読めることを確かめる。
    - 登録したら、何件の増加に対してどの digest を入れたかを報告に書く。PR がマージされて main の CI が通ったら、この PR の要素を消す（最後の要素なら変数を消す）。
  - CI が `LEDGER_REBASELINE_APPROVAL_MISMATCH` で落ちたら、上の条件で登録できるかを確かめ、できなければユーザーに見せて止まる。
- ハーネスのラウンドのゲート: ラウンドでは `pnpm check`・`pnpm typecheck`・その Batch の vitest・`pnpm test:e2e-tools` にする（抽出器を変えると、生成物を書き直すまで静的台帳検査が必ず止まるため）
- 環境: Codex には `.env*` を読ませず、DB・外部サービスに接続させない（プロンプトの「制約」に必ず入れ、`network_access=false`・`approval_policy="never"` で起動）。ハーネス起動のたびに `.claude/harness/models.json` のモデルの世代を確かめる。ドライバーには「Codex の終了を待ってから報告する」「規則を1つ外してテストが落ちるかを確かめる」を手順として渡す
- 手元の検査の前に、`node_modules` と `package.json` の版のずれを確かめる
- ほかの worktree・セッションのプロセス・lock・Docker の資源に触らない。止めるのは自分で起動したプロセスだけ

---

## 台帳の書き直しと記録の手順（各 Batch で使う）

`/exec-plan` では読み飛ばされる補足の節。

1. Codex の実装とその Batch のテストが通ったあとに、オーケストレータが `pnpm e2e:ledger:update` を実行する（Batch 9・13 の前後では実行時間も記録する）。
2. 増えたキーで止まったら、`pnpm e2e:ledger:rebaseline --base <Batch 開始時の HEAD の完全な SHA>` で書き出す。出力の `approvalRequest` に digest と増えた項目が出る。
3. 件数を数えて、下の「保留の件数の記録」に書く（減った件数と増えた件数の両方）。

   ```bash
   node -e "
   const c=require('./e2e/ledger/pending-baseline.json').items,u=require('./e2e/ledger/surface-pending.json').items;
   const t=(a)=>a.reduce((m,i)=>{const k=i.category+':'+(i.code??'');m[k]=(m[k]||0)+1;return m},{});
   console.log(JSON.stringify({core:t(c),ui:t(u)},null,1))"
   ```

4. inventory を Batch の前後で比べ、`SURFACE_RENDER_LIMIT` で打ち切られた entry の一覧と、entry ごとの binding の数を並べる。新しく上限に当たった entry が出たり、entry の binding が減ったりしたら、作業を止める（上限に当たると entry 全体の binding が見えなくなり、契約付きの binding が黙って消える）。
5. surface の ID の変化を確かめる（前の計画の手順4のスクリプト）。`removed` があれば原因を直す。`added` があれば、決定事項の「新しい surface と契約」に従って、結べる case の表を作ってから契約を書く。
6. 増えた項目が1件でもあれば、一覧と digest をユーザーに見せて承認を取る（Batch 9 以降の比較元の HEAD は新しいキーなので、入れ替えは含まれない）。
7. `git diff --stat e2e/ledger` で生成物の差分を確かめる。生成物は手で編集しない。

## PR の締めの手順（各 PR の最後の Batch のコミットの後）

1. `git fetch origin` → develop の取り込み（入っていなければマージ）→ 軽い検査を流し直す。
2. 入れ替えの証明を develop と比べて流し、`pnpm e2e:ledger:check --base origin/develop` の `approvalRequest` を、「入れ替え（件数と全単射）」と「本当の追加（一覧）」に分けて、件数の記録とあわせてユーザーに見せる。
3. `docs/testing/e2e-surface.md` の「扱う書き方」を更新したコミットが入っていることを確かめる。
4. repo variable を差し替えて読み直してから、push して CI を確かめる（前提条件の手順）。draft を外す。PR の本文に、前後の保留の件数（core・UI の種類ごと）、解けずに残した書き方と理由（Issue 候補）、ほかの PR への影響を書く。構成が変わるので `/pr-artifact` で構成図を付ける。Auto-fix をオンにする。自動マージはしない。

---

# PR-A: 名前の変更の対策と Issue の Batch 9〜15

## Batch 9: 保留のキーから自作の値の名前を抜く

### Step 9-1. 値の名前を抜いた構造の hash

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/diagnosticAnchors.ts`、`scripts/e2e/diagnosticAnchors.test.ts`（既存）、`scripts/e2e/extractors/callbackTruth.ts`、`scripts/e2e/extractors/callbacks.ts`（`createHashSyntax` の呼び出し元）、`scripts/e2e/extractors/zodConstruction.test.ts`（`diagnosticSyntaxHash` を直接呼ぶ）、anchor の呼び出し元（`callbackResults.ts`・`dependencies.ts`・`surfaceRoots.ts`・`surfaceSites.ts`）
- 変更内容: `canonicalSyntax` に「抜く識別子」の判定（決定事項）を渡し、該当する識別子は `[kind, '']` にする。判定には `SourceIndex` の checker を使い、symbol の判定はノードごとに覚える。
- Codex に渡す受け入れ基準:
  - 消える診断: なし。足す・残す辺: なし（hash だけが変わる）。
  - 同じファイルの const 名・import した自作の const 名・JSX の自作の部品名・引数名・ローカル変数名を変えても hash が変わらない。
  - プロパティ名（`a.foo` の `foo`、object literal のキー、JSX の属性名）を変えると hash が変わる。
  - `useState` → `useReducer`、`.map` → `.filter`、`Link` → `a`、`styled-system/` の `css`・recipe の名前、文字列リテラルの変更では hash が変わる。
  - symbol の無い識別子は文字列を残す。形が違う式（引数の数、呼び出しの入れ子）では hash が変わる。
  - 同じ関数の中で、値の名前だけが違う同じ形の式が2つあると、occurrence 0 と 1 になる。

### Step 9-2. 入れ替えの証明と台帳の書き直し

- [x] 完了

- 対象ファイル: `docs/testing/e2e-surface.md`（一時スクリプトはスクラッチ）
- 変更内容:
  - 入れ替えの証明（決定事項）を Batch 9 開始時の HEAD と比べて流し、(1) 旧キーの集合が保存済みの非 deficiency と一致、(2) 旧 → 新が全単射、(3) コードごとの件数が同じ、(4) `occurrence` が1以上の件数の前後（決定事項の「連番の見張り」）を確かめる。
  - 手順1〜7。増えた集合の digest と証明の結果をユーザーに見せて承認を取る。
  - `docs/testing/e2e-surface.md` に、保留のキーが自作の値の名前を含まないこと、プロパティ名・所有関数・部品の名前と同じファイルの配列の名前を変えるとキーや surface の ID が変わることを書く。

### Review Checkpoint: Batch 9

- [x] 足したテストが通り、`pnpm test:e2e-tools` 通過
- [x] `pnpm check`・`pnpm typecheck`・`pnpm e2e:ledger:check --base <Batch 9 開始時の HEAD>` 通過
- [x] 入れ替えの証明（全単射・件数一致・連番）とユーザーの承認
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成
- [x] 区切り: main を取り込み、証明のスクリプトで増えた分を確かめ、ユーザーの OK をもらって repo variable に登録・読み直してから、draft PR を開いて push し、PR の CI（全件）が通る

見込み: 件数は変わらない。増えた項目は全診断（承認1回）。

## Batch 10: RHF・タイマー・refresh（A・A'）

### Step 10-1. RHF

- [x] 完了

- 対象ファイル: `scripts/e2e/extractors/trustedCalls.ts`、`callbackFormSubmit.ts`、`dependencies.ts`、`surfaceHookFormController.test.ts`、`dependencies.test.ts`
- 変更内容: `react-hook-form` の `Controller` の render 引数・`useController` の戻り値の `field.onChange`・`field.onBlur` を `local-state`。`useForm` の `register`・`reset` を `RHF_STATE_METHODS` の扱いに。`handleSubmit(onValid[, onInvalid])` の戻り値を変数に入れて呼ぶ形（`const save = handleSubmit(fn); save(e)`）を、`<form onSubmit={handleSubmit(fn)}>` と同じ扱いにする（今の扱いは変えない）。判定は `isPackageExport`。
- 受け入れ基準:
  - 消える診断: AdminSection の `field.onChange`・`handleSave(event)` など core 32。
  - 辺: `handleSubmit(namedFn)` の `namedFn` が自作の関数なら、囲む関数からその関数への calls の辺が残る。
  - UI: `onValid` の中の Action が targetIds に入る（resolution は今の `rhf` と同じ）。
  - 反例: 自作の `Controller`・`handleSubmit` は未解決のまま。

### Step 10-2. setTimeout・clearTimeout・router.refresh

- [x] 完了

- 対象ファイル: `trustedCalls.ts`、`callbacks.ts`、`callbackPureCalls.test.ts`
- 変更内容: 宣言が標準 lib の `setTimeout`・`setInterval` の第1引数を枝としてたどる（その場の関数・同じプロジェクトの解決できる関数）。`clearTimeout`・`clearInterval` は `local-state`。`next/navigation` の `useRouter()` の `refresh` は `local-state`。
- 受け入れ基準:
  - 消える診断: UI CALLBACK 8。
  - UI: ScenarioSearchModal の `setTimeout(execute, DEBOUNCE_MS)` で `execute` の到達先が targetIds に入る。
  - 反例: 自作の `setTimeout`、自作の router の `refresh` は未解決のまま。

### Step 10-3. 台帳の書き直し

- [x] 完了

- 手順1〜7。

### Review Checkpoint: Batch 10

- [x] 足したテストが通り、`pnpm test:e2e-tools` 通過
- [x] `pnpm check`・`pnpm typecheck`・`pnpm e2e:ledger:check --base <Batch 10 開始時の HEAD>` 通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

見込み: core −32、UI −8。一部だけ解けた surface の残りの `bindingDigest` が変わる分は承認。

## Batch 11: Context（B）

### Step 11-1. Context の値

- [x] 完了

- 対象ファイル: `scripts/e2e/extractors/reactContextValues.ts`（新設）、`reactContextValues.test.ts`（新設）、`callbacks.ts`、`dependencies.ts`、`surfaces.ts`
- 変更内容: 同じプロジェクトの `createContext` の参照がすべて `useContext(X)`・`<X value>`・`<X.Provider value>`・import/export・型の位置のときだけ扱う。
  - core: 値 = 既定値 ∪ product の program のすべての Provider の value。value の関数への calls の辺を張る（core の和集合）。
  - UI: mount の経路の祖先にある Provider の value を frame に結び、`useContext(X)` はその値を使う。祖先に無く、program に Provider があれば未解決のまま。Provider が1つも無いときだけ既定値。`<X value>` を子を描くだけの Provider として読む。
  - `useContext(X)` を返すだけのカスタムフック（throw で null を弾く形を含む）を素通しする。`createReactContextProviderVerifier` は広げない（surface の ID が変わるため）。
- 受け入れ基準:
  - 消える診断: core 14、UI COMPONENT 1 と、Provider と同じ entry の中で使う CALLBACK（page から layout の Provider を使う `useAuthPrompt` の 12 件の多くは残る）。
  - core の辺: `useAuthPrompt().openAuthPrompt` から、Provider の value の関数への calls の辺。
  - UI: 祖先の Provider の value だけが targetIds に入る。Provider が2つある画面で、別の経路の Provider の value は入らない。
  - 反例: Context を関数の引数に渡すと未解決。祖先の Provider の value が未解決なら未解決。layout にだけ Provider がある Context を page から使うと未解決（既定値にしない）。

### Step 11-2. 台帳の書き直し

- [x] 完了

- 手順1〜7。新しい surface が出たら、結べる case の表を作る。

### Review Checkpoint: Batch 11

- [x] 足したテストが通り、`pnpm test:e2e-tools` 通過
- [x] `pnpm check`・`pnpm typecheck`・`pnpm e2e:ledger:check --base <Batch 11 開始時の HEAD>` 通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

後回しにしたもの（2026-12-17 ユーザーの決定）: React 19 の `<Context value>` を子を描く部品として読むと、`(main)/layout.tsx` の entry の中身が見えて契約の無い surface が 39 件出た。既存の case に結べたのは 4 件だけ（PC とスマホで部品が違うのに case が両方を流している、またはテストが無い）だったので、この読み取りを外し、layout の外枠のテストを Issue にした（#105。2027-01 に、外枠の操作のテストを PC とスマホに分けて足し、`<Context value>` も `X.Provider` と同じ ID で読むようにした）。`X.Provider` の形の祖先の Provider は frame に載せて値をたどる。

見込み: core −14、UI −1〜−5（page と layout をまたぐ分は残る。残りは解けない保留ではなく、entry をまたいで祖先をたどる仕組みが要る。Issue 候補）。Provider の value の関数の中が見えて増えうる。

## Batch 12: href を作る関数（D）

### Step 12-1. href 関数の評価

- [x] 完了

- 対象ファイル: `scripts/e2e/extractors/hrefFunctions.ts`（新設）、`hrefFunctions.test.ts`（新設）、`routes.ts`、`callbacks.ts`
- 変更内容: return が文字列・テンプレート・ほかの href 関数（深さ3）の同じプロジェクトの関数を評価する。`string`・`number` が1区切り全体なら動的セグメント。query は文字部分に `?` があるか、最後の span の型が `'' | \`?${string}\`` のときだけ切る。nuqs の `createSerializer` の戻り値は pathname だけを取る。
  - UI: 引数がその呼び出しで1つのリテラル（frame の値を含む）に決まるときだけ解決する。型の union だけで決まる引数は未解決のまま。
  - core: 文字列リテラルの union は8件までの和集合で route への辺を張ってよい。
  - 製品側は変えない。`buildFeedbackDetailHref` は search が `string` で query を切れないので未解決のまま残す（型を絞ると呼び出し元4部品の `listQuery: string`、`loadDetailViewModel.ts`、nuqs の `createSerializer` の戻り値まで変わるため。Issue 候補）。
- 受け入れ基準:
  - 消える診断: core 5、UI NAVIGATION 約9・CALLBACK 1。
  - core の辺: 評価した route への辺。UI: resolution が既存の route への `navigation`。
  - 反例: 再帰・`let` の値・UI で union の引数は未解決。存在しない route に評価されたら今の診断のまま。

### Step 12-2. 台帳の書き直し

- [x] 完了

- 手順1〜7。

### Review Checkpoint: Batch 12

- [x] 足したテストが通り、`pnpm test:e2e-tools` 通過
- [x] `pnpm check`・`pnpm typecheck`・`pnpm e2e:ledger:check --base <Batch 12 開始時の HEAD>` 通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成
- [ ] 区切り: main を取り込み、増えた分を確かめて repo variable を差し替え・読み直してから push し、PR の CI（全件）が通る

見込み: core −5、UI −8〜−10（`buildFeedbackDetailHref` は残る。props で受けた href・変数の href の 2〜3件は Batch 15）。

## Batch 13: 関数の引数で受けた関数（C-2）と、program 全体の呼び出し元

### Step 13-1. program 全体の参照の検査

- [x] 完了

- 対象ファイル: `scripts/e2e/extractors/localParameterCallers.ts`、`localParameterCallers.test.ts`
- 変更内容: (a) 参照の検査に program 全体版を足す。参照がすべて直接の呼び出しと import/export・型の位置のときだけ、全ファイルの呼び出し一覧を返す。(b) 引数の取り出しは、その場の関数に加えて、同じプロジェクトの解決できる関数の識別子も受ける。
- 受け入れ基準: export したフックを2ファイルから呼ぶ形で全呼び出しが返る。値として渡す（`const f = useX`）・別名で値として使う・動的 import で読まれる module は `undefined`。

### Step 13-2. core と UI から使う

- [x] 完了

- 対象ファイル: `dependencies.ts`、`callbacks.ts`、`surfaceProps.ts`、各テスト
- 変更内容: core は引数の識別子の呼び出しを、全呼び出し元が渡した関数への辺にする。UI はフックや関数の本文に入るときに引数を frame に結ぶ（Batch 8 と同じく呼び出しごと）。
- 受け入れ基準:
  - 消える診断: core 27、UI 2。
  - core の辺: 全呼び出し元が渡した関数への calls の辺（和集合）。
  - UI: `useSearchCompletion` の `onChange(input.value)` が、その mount の呼び出し元が渡した関数の到達先だけになる。
  - 反例: 1か所でも未解決の関数を渡すと core は未解決、UI はその呼び出し元の分だけ未解決。

### Step 13-3. 台帳の書き直し

- [x] 完了

- 手順1〜7。

残した検討（レビュー B、必須なし）: 指定子が解決できない `import(p)` と `require()` は動的な読み込みとして見ないので、全呼び出し元が見えている前提が崩れうる（今の src に無い）。`localParameterCallers.ts` の分割と、program 全体の解析を context で共有する件は Batch 18 の整理で扱う。

### Review Checkpoint: Batch 13

- [x] 足したテストが通り、`pnpm test:e2e-tools` 通過
- [x] `pnpm check`・`pnpm typecheck`・`pnpm e2e:ledger:check --base <Batch 13 開始時の HEAD>` 通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

見込み: core −27、UI −2。

## Batch 14: core の props のコールバック（C-1）と死んだコード

### Step 14-1. JSX の供給元の逆引き

- [x] 完了

- 対象ファイル: `scripts/e2e/extractors/componentPropSuppliers.ts`（新設）、`componentPropSuppliers.test.ts`（新設）、`dependencies.ts`
- 変更内容: 部品の参照がすべて JSX のタグ名・import/export・型の位置のとき、各 JSX の属性の候補を評価する（関数 → 辺、信頼できるセッター・useReducer の dispatch → 解決、その場の関数 → 中の呼び出しは囲む関数で見ている、中継の props → その部品の呼び出し元へ）。深さ4・候補32・循環で止める。props の object のメンバー（`props.actions.onSave`）は、属性の object literal のメンバーをたどる。供給元が0件なら辺も診断も無し。ただし決定事項の動的 import の場合は未解決。
- 受け入れ基準:
  - 消える診断: core 約110〜136。
  - core の辺: `onLogout`・`onOptimisticSave`・`onChange({ mine })` から、全供給元の関数への calls の辺。
  - 反例: 中継が5段なら未解決。部品を値として渡す（`components={{ Foo }}`、`memo` 以外の HOC）・spread の props に候補がある・`next/dynamic` で読まれる部品は未解決。

### Step 14-2. 死んだコードを消す

- [x] 完了

- 対象ファイル: `src/components/utils/create-style-context.tsx`（削除）、`FilterBottomSheet` とその Story・テスト（削除）
- 消える診断: core 4（死んだファイルの `recipe`）と、FilterBottomSheet の分。

### Step 14-3. 台帳の書き直し

- [x] 完了

- 手順1〜7。

レビューの指摘を受けて足したこと: JSX の使用箇所が 0 件でも、module の default export（App Router の page・layout・error や動的な読み込み）はフレームワークが props を渡すので未解決にする。残した検討: Slot（`asChild`）・`cloneElement` で注入される props、`resolve` のキャッシュは Batch 18 の整理で扱う。

### Review Checkpoint: Batch 14

- [x] 足したテストが通り、`pnpm test:e2e-tools` 通過
- [x] `pnpm check`・`pnpm typecheck`・`pnpm e2e:ledger:check --base <Batch 14 開始時の HEAD>` 通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

見込み: core −110〜−140。

## Batch 15: UI の props のコールバック・props の object（C-1 UI・C-3）と、関数が返す object

### Step 15-1. factoryReturnMember

- [x] 完了

- 対象ファイル: `scripts/e2e/extractors/factoryReturnMember.ts`（新設）、`factoryReturnMember.test.ts`（新設）、`dependencies.ts`、`callbacks.ts`
- 変更内容: const の object 分割代入（既定値・rest・ネスト無し）か、戻り値のメンバーの参照で、初期化子が同じプロジェクトの関数の同期の直接呼び出し、または async の関数の `await` で、return が1つの object literal（spread・計算キー無し）のとき、メンバーの値をたどる。既存の `hookReturnValue`（`sourceIndex.ts`）とその呼び出し元は変えない。
- 受け入れ基準:
  - 消える診断: core 10（カスタムフックが返す関数）、UI 1。
  - core の辺: `useFilterDraft().revert` などから、戻り値のメンバーの関数への calls の辺。
  - 反例: return が2つ・spread を含む（`useVoteToggle`）・`let` で受ける・await しない async の戻り値は未解決。`sourceIndex.test.ts` の既存のテストが変わらない。

### Step 15-2. UI の props の供給（frame）

- [x] 完了

- 対象ファイル: `surfaceProps.ts`、`callbacks.ts`、`callbacks.test.ts`
- 変更内容: props のコールバックと props の object のメンバー（`draftState.revert`）、render 関数の props（`renderLayout`）を、その mount の frame で渡された値だけでたどる。信頼できるセッター（Batch 6 の条件）・useReducer の dispatch を渡された mount では `local-state`。中継（FilterSheet）は frame の連鎖でたどる。
- 受け入れ基準:
  - 消える診断: UI 約22（セッターの props 12、中継 9 の多く、C-3 1）。
  - UI: `onOpenChange={setIsOpen}` の mount は `local-state`。同じ部品の別の mount が自作の関数を渡していれば、その mount だけその関数の到達先になる。
  - 反例: 自作の `useState` という名前の関数のセッターは未解決のまま。

### Step 15-3. 台帳の書き直し

- [x] 完了

- 手順1〜7。新しい surface が出たら、結べる case の表を作る。

後回しにしたもの（2026-12-17 ユーザーの決定）: render 関数の props（`RecruitmentApplyCard` の `renderLayout`）を mount の frame でたどると、募集詳細の page の本体が見えて契約の無い binding が 8 件出た（申請のフォーム、確認のダイアログ、戻るリンクなど）。page に結べる case が無いので、この読み取りを外して Issue 候補にした（2027-01-01 に #106 で `renderLayout` を製品コードからなくし、契約とテストを足したので、この読み取りは要らなくなった）。戻すときの形: JSX の供給元から render 関数（同じプロジェクトの同期の関数）を特定し、呼び出しの実引数（optional・spread なし）を仮引数（rest・既定値なし、本文で書き換えない）に結んだ frame で return を描く。

### Review Checkpoint: Batch 15

- [x] 足したテストが通り、`pnpm test:e2e-tools` 通過
- [x] `pnpm check`・`pnpm typecheck`・`pnpm e2e:ledger:check --base <Batch 15 開始時の HEAD>` 通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成
- [ ] 区切り: main を取り込み、増えた分を確かめて repo variable を差し替え・読み直してから push し、PR の CI（全件）が通る

見込み: core −10、UI −20〜−23。フックの中・中継の先が見えて増えうる。

## Batch 16: import した配列・object（E）

### Step 16-1. import した const の配列の `.map`

- [x] 完了

- 対象ファイル: `scripts/e2e/extractors/surfaceArrayMap.ts`、`surfaces.ts`、`surfaceObjectSpread.ts`、`surfaceArrayMap.test.ts`、`surfaceObjectSpread.test.ts`
- 変更内容: 受け手の `getAliasedSymbol` の先が、同じプロジェクトの export const の配列リテラルで、型が readonly（`as const`）か、program 全体の参照がすべて読み取り（`.map`・`.filter` などの非破壊のメソッド、要素の読み取り、引数として readonly の型へ渡す）のとき扱う。行が object なら `key={item.prop}` を許す。`Object.values(importedConst)`、import した const object の spread（`{...RECRUITMENT_PAGE_HEADING}`）、関数の中の配列リテラル（静的な要素だけ）も同じ。site の名前は決定事項のとおり。
- 受け入れ基準:
  - 消える診断: UI RENDER_VALUE 約32。
  - UI: AboutContent の `ABOUT_FEATURES.map`・`Object.values(creationSections).map` が描かれる。定数の名前を変えても surface の ID が変わらない。
  - 反例: 別ファイルで `push`・`sort()`・`reverse()`・`splice` する配列、可変の型の引数へ渡す配列は未解決。既存の同じファイルの配列の site ID が変わらない。

### Step 16-2. 台帳の書き直しと新しい surface の契約

- [x] 完了

- 手順1〜7。`added` の surface ごとに結べる case の表を作り、`render` の観点の契約と case の結び付きを書く。

記録（2026-12-17）: 書き換えの見落としを2回差し戻した（`find`・`filter`・`slice`・`reduce` の戻り値、`Object.values` を保存した値、行のメンバーの書き換え、`as` を通した参照、部品への行の spread、`Object['values']` の代入）。`Object.defineProperty`・`Object.assign` で組み込みを差し替える書き方は対象外にした。設計の推奨（`createStaticConstantReader` の分割、引数の上限・行数の上限の名前、Phosphor の package ID の文字列の二重定義）は Batch 18 の整理で見る。

### Review Checkpoint: Batch 16

- [x] 足したテストが通り、`pnpm test:e2e-tools` 通過
- [x] `pnpm check`・`pnpm typecheck`・`pnpm e2e:ledger:check --base <Batch 16 開始時の HEAD>` 通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

見込み: UI −32（動的な値を含む関数の中の配列 5件は Batch 18）。新しい surface が出る。

## Batch 17: props で渡した配列（F-1）・条件付き spread・データの spread

### Step 17-1. F-1 と spread

- [x] 完了

- 対象ファイル: `surfaceArrayMap.ts`、`surfaceProps.ts`、`surfaceObjectSpread.ts`、各テスト
- 変更内容: props の配列の `.map` は、その mount の frame で渡された配列が Batch 16 の条件を満たすときだけ描く（mount ごと。供給元の和集合で site を作らない）。条件付き spread（`{...(cond ? {a} : {})}`）を optional な bound にする。データの object の spread（`{...viewModel}`）は、型のメンバーを unknown の値として bound にする。
- 受け入れ基準:
  - 消える診断: UI 約15〜18。
  - UI: SectionToc の `sections.map` が、その mount で渡した配列の要素だけで描かれる。
  - 反例: frame の配列が state の配列なら未解決（Batch 18 で代表の1件）。

### Step 17-2. 台帳の書き直しと契約

- [x] 完了

- 手順1〜7。結べる case の表を作ってから契約を書く。

記録（2026-12-17）: 条件付きの spread・データの spread・Ark Switch の spread の扱いをまとめ、数値・文字列などの props は供給元を辿らないようにした（描画 site を持たないため。深さの上限は変えていない）。F-1（props で渡した配列の `.map`）は、ユーザーの判断で後回しにした。試したところ、(1) シナリオの layout が深さの上限 40 に早く届き、契約とテストが付いた binding 6 件が見えなくなった、(2) about と users/[id] の `SectionToc` の 18 件に契約が要った、(3) `handleClick` の DOM API（`scrollIntoView` など）が解けず保留が約 100 件増えた、ため。Codex が頼んでいない上限の扱い（上限で枝だけ止めて探索を続ける）を変え、打ち切られていた 5 つの layout の binding 78 件が表に出たので、その変更は戻した。上限に届くと entry 全体を打ち切る仕組みは、読める範囲を広げると別の場所が見えなくなりうるので、見直しを Issue 候補にした。

### Review Checkpoint: Batch 17

- [x] 足したテストが通り、`pnpm test:e2e-tools` 通過
- [x] `pnpm check`・`pnpm typecheck`・`pnpm e2e:ledger:check --base <Batch 17 開始時の HEAD>` 通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成
- [ ] 区切り: main を取り込み、増えた分を確かめて repo variable を差し替え・読み直してから push し、PR の CI（全件）が通る

見込み: UI −15〜−18。新しい surface が出うる。

## Batch 18: データの `.map` を代表の1件で描く（F-2）

### Step 18-1. 代表の1件

- [ ] 完了

- 対象ファイル: `surfaceArrayMap.ts`、`surfaces.ts`、`dependencies.ts`、`surfaceArrayMap.test.ts`
- 変更内容: 受け手が配列型（`readonly` を含む）で、`.map` の callback がその場の関数のとき、mount ごとに本文を1回だけ描く。要素の値は unknown、site の名前は `array:map:@item[*]`。core の `.map` の要素の関数の呼び出し（2件）は、要素の型が同じプロジェクトの関数型でない限り未解決のまま。
- 受け入れ基準:
  - 消える診断: UI RENDER_VALUE 約35〜39。
  - UI: `scenarios.map(s => <Link href={...}>)` で Link の surface が1つできる。
  - 反例: callback が識別子、配列でない（`Map`・独自の `map` メソッド）は未解決。

### Step 18-2. 台帳の書き直しと契約

- [ ] 完了

- 手順1〜7。結べる case の表を作ってから契約を書く。`docs/testing/e2e-surface.md` の「扱う書き方」を更新する。

記録（2026-12-17）: Step 18-1 を Codex で実装して測ったところ、新しい binding が 65 件（page・layout 約 50 件、storybook 約 15 件）出た。消えた binding は 0 件。診断は 92 件消え 166 件増え、保留は差し引き 74 件増える。行の中まで解析が入り、解けない callback（+95）・部品（+30）などが表に出るため。65 件の契約とテストは、Batch 28 で上限を見直して layout から出る binding と同じ作業なので、F-2 は Batch 28 の Step 28-4 に移した（ユーザーの判断）。コードは入れていない。差分は共有メモのフォルダー（`side-session-notes/local_6ec1e44d-…/batch18-f2.patch`）に残した。Step 18-1・18-2 は未完了のまま Batch 28 で扱う。

### Review Checkpoint: Batch 18

- [ ] 足したテストが通り、`pnpm test:e2e-tools` 通過
- [ ] `pnpm check`・`pnpm typecheck`・`pnpm e2e:ledger:check --base <Batch 18 開始時の HEAD>` 通過
- [ ] `/review-diff` 実行（PR-A の最終）
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成
- [ ] PR の締めの手順（PR-A）

見込み: UI −40〜−44（Batch 16 から送った5件を含む）、core 0〜−2。新しい surface が出る。PR-A の合計見込み（減る側）: core −200〜−235、UI −125〜−150。

---

# PR-B: パッケージと、Supabase・createStyleContext の core

## Batch 19: zod

### Step 19-1. zod の構築と検証

- [x] 完了

- 対象ファイル: `scripts/e2e/extractors/zodConstruction.ts`、`dependencies.ts`、`zodConstruction.test.ts`、`dependencies.test.ts`
- 変更内容: interface 名の判定を `/^_?Zod/` に（実宣言が zod の classic のファイルにあることは保つ）。`.or`・`.extend` を modifiers に。証明済みの const の schema の識別子を受け手として許す（`dateSchema.optional()`）。`.shape.Y.unwrap()`。`superRefine`・`refine` にその場で渡した関数の引数の `addIssue`（宣言が zod の RefinementCtx）。`safeParse`・`parse` は決定事項の条件で許す。
- 受け入れ基準:
  - 消える診断: core 15〜17。
  - core の辺: `safeParse` の呼び出し元から、schema の callback が呼ぶ自作の関数への calls の辺。
  - 反例: 自作の `safeParse` メソッド・`let` の schema・未解決の callback を含む schema は未解決。

- 記録（2026-12-18）: `safeParse`・`parse` を zod の外部実装として黙って許すのをやめ、schema の中の検証時の callback をすべてたどれるときだけ許して calls の辺を足す形にした。最初の実装では、黙って許していた 9 件が診断として新しく出た。ユーザーの判断（B）で、この Batch の中で読み方を足して減らした（`uuid`・`length`・`positive`・`datetime`、`.check(z.refine(cb, params))`、`z.object` の中の const の object の展開と展開に続くキー、`.extend(X.shape)`）。新しく出た診断は 0 件になった。実際に辺が落ちていた `availability`・`confirm` の `isThirtyMinuteBoundary`、`api/sessions` の `list` は、診断ではなく calls の辺として見えるようになった。params の中の関数（`.min(1, { error: () => f() })`、`refine` の第2引数、三項）、構築の式に直接つないだ `safeParse`、callback の中で値として渡した自作の関数も、たどるか診断に残すようにした（レビューの必須 2 件と推奨 1 件）。Codex は初回と差し戻し 1 回のあと利用上限で止まり、続きは Claude が直接 TDD で実装した。
- 残した課題（Issue の候補）: `parseAsync`・`safeParseAsync`・`decode` は今も外部実装として黙って許している。`createZodConstructionReader` が約 600 行の 1 つの閉包になっている。書き込みの索引を program 全体で 2 回作っている。

### Step 19-2. 台帳の書き直し

- [x] 完了

- 手順1〜7。

### Review Checkpoint: Batch 19

- [x] 足したテストが通り、`pnpm test:e2e-tools` 通過
- [x] `pnpm check`・`pnpm typecheck`・`pnpm e2e:ledger:check --base <Batch 19 開始時の HEAD>` 通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

見込み: core −15〜−17。

## Batch 20: ts-pattern・TanStack・R2・Web/Next の標準 API

### Step 20-1. 許可リストを広げる

- [x] 完了

- 対象ファイル: `trustedCalls.ts`、`scripts/e2e/extractors/cloudflareBindings.ts`（新設）、`dependencies.test.ts`、`callbackPureCalls.test.ts`
- 変更内容: 最初に、副作用のある外部の呼び出しを既存の `callKind` で表せるかを確かめる（決定事項の「到達先を持たない外部の入出力」）。ts-pattern は根が `match` の鎖で、関数の引数はその場の関数だけ。TanStack の `cancelQueries` を `QUERY_CACHE_METHODS` に、`setQueriesData` はその場の updater のとき。R2 は宣言が `@cloudflare/workers-types` の `R2Bucket` で、受け手が `getCloudflareContext()` の `env` のプロパティ（`as` を外す、ローカル関数の return と const をたどる）。Next の `request.cookies`・`response.json`・`e.touches` などで、宣言が `next`・標準 lib の型にあるもの。
- 受け入れ基準:
  - 消える診断: core 約25〜28。足す辺: なし（どれも project の関数を呼び返すのはその場の関数だけで、中は囲む関数で見ている）。
  - 反例: 各パッケージの自作の同名、名前で渡した handler、引数で受けた R2Bucket、`fetchQuery` は未解決。
- 決めたこと（DOM の標準 API）: `lib.dom.d.ts` の宣言は、メソッドごとの許可リストで扱う。読むだけのもの（`getElementById`・`querySelector(All)`・`getAttribute`・`hasAttribute`・`getBoundingClientRect`・`getComputedStyle`・`closest`・`matches`・`contains`）は `pure`、スクロールとフォーカス（`scrollIntoView`・`scrollTo`・`scrollBy`・`focus`・`blur`）は `focus`、next/link の `onNavigate` の `preventDefault` は `event`。`click`・`submit`・`requestSubmit`・`dispatchEvent`・`add/removeEventListener`・`setAttribute`・`location`/`history` のメソッド・`window.open` は許さない（UI の側で未解決に残す）。PR-C の Step 28-3（SectionToc の `handleClick`）はこの決定を前提にする。
- 分かったこと: core では、宣言が標準 lib だけにある呼び出し（`click` など）を `dependencyProvenance.ts` が前から外部の実装として扱っており、許可リストより先に通る。そのため上の「許さない」は UI の側だけに効く。`dependencyProvenance.ts` を絞ると Array・Date などの保留が増えるので、この PR では変えず、Issue の候補として残す。

### Step 20-2. 台帳の書き直し

- [x] 完了

- 手順1〜7。

### Review Checkpoint: Batch 20

- [x] 足したテストが通り、`pnpm test:e2e-tools` 通過
- [x] `pnpm check`・`pnpm typecheck`・`pnpm e2e:ledger:check --base <Batch 20 開始時の HEAD>` 通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

見込み: core −25〜−28。

## Batch 21: 外部の認証の SDK

### Step 21-1. Discord の OAuth を外部への遷移として扱う

- [x] 完了

- 対象ファイル: `trustedCalls.ts`、`callbacks.ts`、`scripts/e2e/extractors/callbackExternalAuth.test.ts`（新設）、`dependencies.ts`
- 変更内容: 決定事項の「外部の認証の SDK」。`Storage` の `setItem`・`getItem`・`removeItem`（宣言が標準 lib の `Storage`）は `local-state`。core の `subscription.unsubscribe()`（宣言が auth-js）も許す。
- 受け入れ基準:
  - 消える診断: UI CALLBACK 15、core 1。
  - UI: AuthAction の3つの surface の resolution が `external-navigation`。3つの surface の deficiency が変わらない（`surfaceProjection`・`surfacePending` の規則で確かめる）。
  - 反例: 自作 client の同名の `signInWithOAuth`、`window.open(任意の文字列)`、`location.assign`、別パッケージの `createBrowserClient` は今のまま。

### Step 21-2. 台帳の書き直し

- [x] 完了

- 手順1〜7。

### Review Checkpoint: Batch 21

- [x] 足したテストが通り、`pnpm test:e2e-tools` 通過
- [x] `pnpm check`・`pnpm typecheck`・`pnpm e2e:ledger:check --base <Batch 21 開始時の HEAD>` 通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成
- [ ] 区切り: PR-A のマージ後に main を取り込み、PR-B を draft で開いて push し、PR の CI（全件）が通る

見込み: UI −15、core −1。

記録（2026-12-18）: Codex の利用上限（12/19 13:56 まで）のため、Claude が直接 TDD で実装した。見込みどおり UI −15・core −1 で、binding の消失・新しい surface・増えた保留は無い。
- 実装は `trustedCalls.ts` の分類に新しい種類 `external-navigation` を足し、`callbacks.ts` がその種類で外部への遷移の印を付ける形にした。core の `unsubscribe` も同じ分類で許すので、`dependencies.ts` は変えていない。
- `window.open` は、引数が「const の分割代入で受けた `await signInWithOAuth(…)` の結果の `data.url`」のときだけ許す（決定事項の「DOM の標準 API」の `window.open` を許さない方針の例外）。実物の `window` は `Window & typeof globalThis` で、標準 lib のグローバル関数 `open` にも解決されるので、同じ名前のものだけ許した。
- Storage は、受け手が標準 lib の宣言した `sessionStorage`・`localStorage` のときだけ許す（`Storage` 型の自作のオブジェクトは許さない。レビューの指摘を Red から直した）。
- 残した課題（Issue の候補）: 標準 lib の照合（`isLibraryInterfaceCall` と `domKind`）と、直接の `X.name(…)` の前置き条件が判定ごとに重複している。`unsubscribe` の反例が1件だけ。

## Batch 22: Supabase の鎖のメソッド

### Step 22-1. 受け手の出所の証明

- [x] 完了

- 対象ファイル: `scripts/e2e/extractors/databaseBuilderOrigin.ts`（新設）、`databaseBuilderOrigin.test.ts`（新設）、`database.ts`、`databaseMutableBuilder.ts`
- 変更内容: 決定事項の「Supabase の鎖のメソッド」。受け手の出所は、`.from`/`.rpc` の呼び出し、許した鎖、const・`let` の識別子（代入はすべて出所が証明できる式）、同じプロジェクトの関数のすべての return（深さ4、循環で止める）。`update`・`insert`・`upsert`・`delete` も鎖に含める。`Promise.all([q])` の要素・return・await を安全な使い方に含める。
- 受け入れ基準:
  - 消える診断: core 38。根の `.from` の診断のキーは変わらない。
  - core の辺: `.from('x')` の owner → `table:x` の辺が残り、鎖からは辺が増えない。
  - 反例: 自作クラスの同名の `.eq`、builder 以外を代入した `let`、`any` のキャストは未解決。

### Step 22-2. 台帳の書き直し

- [x] 完了

- 手順1〜7。

### Review Checkpoint: Batch 22

- [x] 足したテストが通り、`pnpm test:e2e-tools` 通過
- [x] `pnpm check`・`pnpm typecheck`・`pnpm e2e:ledger:check --base <Batch 22 開始時の HEAD>` 通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

見込み: core −38。

## Batch 23: createStyleContext の core

### Step 23-1. 戻り値のメンバーと recipe の引数

- [x] 完了

- 対象ファイル: `dependencies.ts`、`factoryReturnMember.ts`、`dependencies.test.ts`
- 変更内容: `const { withProvider, withContext } = createStyleContext(recipe)` の部品の呼び出しを、`factoryReturnMember` で `createStyleContext/withProvider` などの関数への辺にする。`recipe(variantProps)` は、全呼び出し元（Batch 13）が `@/styled-system/recipes` の生成物の export を渡すとき、生成 module への uses の辺にして許す。
- 受け入れ基準:
  - 消える診断: core 31。
  - core の辺: module → `function:src/lib/create-style-context.tsx#createStyleContext/withProvider` の calls の辺。recipe の生成 module への uses の辺。
  - 反例: await しない async の戻り値・return が2つ・`let`・パッケージから import した同名の `createStyleContext` は未解決。

- 記録（2026-12-18）: 部品の呼び出しの 30 件は PR-A（Batch 15 の `factoryReturnMember`）で解けていて、この Batch の対象は `recipe(variantProps)` の 1 件だけだった。Codex の利用上限のため、Claude が直接 TDD で実装した。呼び出し元が渡す値がすべて `styled-system/recipes/` の生成物の export のとき、生成 module への uses の辺にする（`recordGeneratedRecipeCalls`）。forwardRef のその場の callback の中の呼び出しなので、辺の出どころは既存の辺と同じく module になる。

### Step 23-2. 台帳の書き直し

- [x] 完了

- 手順1〜7。

### Review Checkpoint: Batch 23

- [x] 足したテストが通り、`pnpm test:e2e-tools` 通過
- [x] `pnpm check`・`pnpm typecheck`・`pnpm e2e:ledger:check --base <Batch 23 開始時の HEAD>` 通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

見込み: core −31。

## Batch 24: Supabase の client の出所と cache()

### Step 24-1. client の出所を広げる

- [x] 完了

- 対象ファイル: `databaseParameters.ts`、`database.ts`、`databaseParameters.test.ts`、`dependencies.ts`
- 変更内容: `client.auth.<m>()`（宣言が auth-js）を client の読み取りとして許す。export した関数の引数を Batch 13 の program 全体の呼び出し元でたどる。`const { supabase } = await getFeedbackAuth()` を、react の `cache(fn)`（`isPackageExport('react','cache')`）を素通しして、`factoryReturnMember` の await の形でたどる。`cache()` で包んだ関数の呼び出し（core 4）は、包んだ関数への calls の辺にする。
- 受け入れ基準:
  - 消える診断: core 8（client 不明の `.from`）＋ 4（cache()）。
  - core の辺: 解決した `.from` から `table:x` の辺。`cache()` の呼び出しから包んだ関数への辺。
  - 反例: `log(supabase)` のように未知の関数へ渡すと未解決。別の schema の client を渡す呼び出し元があると未解決（または `UNRESOLVED_DB_SCHEMA`）。自作の `cache` は素通ししない。return が2つの関数は未解決。

### Step 24-2. 台帳の書き直し

- [x] 完了

- 手順1〜7。`docs/testing/e2e-surface.md` の「扱う書き方」を更新する。

### Review Checkpoint: Batch 24

- [x] 足したテストが通り、`pnpm test:e2e-tools` 通過
- [x] `pnpm check`・`pnpm typecheck`・`pnpm e2e:ledger:check --base <Batch 24 開始時の HEAD>` 通過
- [x] `/review-diff` 実行（PR-B の最終）
- [x] 指摘修正
- [x] レビュー通過後にコミット作成
- [ ] PR の締めの手順（PR-B）

見込み: core −10〜−12。PR-B の合計見込み（減る側）: core −120〜−130、UI −15。

記録（2026-12-18）: Codex の利用上限のため、Claude が直接 TDD で実装した。core −12（client 不明の `.from` 8・`cache()` の呼び出し 4）で、新しい診断・消えた辺（`unresolved` を除く）・binding の変化は無い。
- `cache(fn)` の読み取りは `reactCache.ts` に置き、`dependencies.ts`（calls の辺）と `factoryReturnMember`（返したメンバーの読み取り）で同じ読み取り器を共有する。その場の関数は索引に無いので、`inlineCallback`（新しい種類 `cache`）で ID を付けた。getFeedbackAuth・getDashboardUser の中の関数の node が2つ増え、中の呼び出しの辺も足された。
- `cache` の関数の return で client を持ち出すことは、全呼び出し元が const の分割代入で受け、受けた client を読むだけのときに限って許す（`databaseParameters.ts` の `isCachedReturn`）。`canOnlyUseClient` の持ち主は、索引に無いその場の関数も含めた「いちばん近い関数」にした（そのため `sourceIndex.ts` の `isFunction` を export した。`resolveNode` は変えていない）。
- export した関数の引数は、同じファイルで閉じていなければ `boundArgumentsForParameter` の program 全体の呼び出し元で確かめる。
- 残した課題（Issue の候補）: `isCachedReturn` が長い。受け手の default・入れ子・別名の反例が無い。`canOnlyUseClient` の `readOnly` が循環の途中の `false` も保存する（既存の振る舞い）。


---

# PR-C: 部品の読み取りとその他

進める順番（2026-12-18 ユーザーの決定）: 読める範囲を広げる Batch は、どれも深さの上限で別の場所の binding が消える（Batch 17・18・25 で確かめた）。そのため、Batch 28-1 のうち上限の見直しを最初に行う。そのあと、Batch 25 を全部入れる。Batch 25 の試行の差分は、共有メモのフォルダーの `batch25-forwardref.patch` に残してある。試行では、新しい binding が 201 件出た。内訳は、シナリオ作成 +47、セッション作成 +53、取り込み +21、セッション詳細 +33 など。見えるようになった binding は、Batch 29 で足す「契約待ち」の保留として入れる（2026-12-18 ユーザーの決定。抽出器の精度を上げて洗い出すことを先にし、契約とテストを書く作業はそのあとにする）。契約とテストは、別の Issue にせず、#95 の続きとして、件数の多い画面から書く。契約待ちが 0 件になったら #95 を閉じる。新しい fixture が要るもの（#105・#106 を含む）も、その中で fixture から作る。Batch 26 と、28 の残り（28-4 の F-2、28-1 の SITE_AMBIGUOUS）は、その後に進める。Batch 27 と 28-3 は、PR-B のマージ後に進める。

順番: 29（契約待ちのルール）→ 30（Program を1つにする）→ 28-1（上限）→ 25 → 画面ごとの契約とテスト → 26 → 28-4 → 28-1（SITE_AMBIGUOUS）→（PR-B のマージ後）27・28-3

実際の順番（2026-12-18 の記録）: 25 のあと、画面ごとの契約とテストより先に 26・28-4 を進めた（抽出器の精度を先に上げる方針に合わせた）。28-1（SITE_AMBIGUOUS）のあと、Batch 31（生成物を小さくする。2026-12-18 ユーザーの判断）を入れてから、画面ごとの契約とテストに移る。

## Batch 25: 自作の forwardRef 部品・phosphor・next/image・Provider・Heading

### Step 25-1. 部品の本体を読む

- [x] 完了

- 対象ファイル: `surfaceAdapters.ts`、`surfaces.ts`、`surfaceDecorativeIcons.ts`、`scripts/e2e/extractors/surfaceForwardRef.test.ts`（新設）
- 変更内容: `react` の `forwardRef` の render を部品の本体として読む（Button の特別扱いを一般化）。phosphor の `isDecorativeProp` に条件式・リテラルの union・数値の式を足す。`next/image`・`next/script` は描画だけの部品（`on*` があれば診断）。RHF の `FormProvider`・jotai の `Provider` は子を描くだけ。`Heading` の既定値と、その mount で渡されたリテラルを読む（UI は union の和集合をとらない）。
- 受け入れ基準:
  - 消える診断: UI COMPONENT 約70〜73。
  - UI: Input・Textarea・ModalCloseButton・IconButton の操作が、その mount の親の handler の到達先につながる。
  - 反例: `forwardRef` の render が props を書き換える（`onChange={wrap(props.onChange)}`）ときは今の扱いでたどる。

### Step 25-2. 台帳の書き直しと契約

- [ ] 完了

- 手順1〜7。結べる case の表を作ってから契約を書く。契約と case の差分が 500 行を超えるなら、部品ごとに Batch を分ける。

### Batch 25 の記録（2026-12-18、PR-C）

- 試しの差分（共有メモの `batch25-forwardref.patch`）を、上限の見直しのあとに当てた。binding は 316 → 554（+238、消えたものは 0）。試しのとき（+201、−17）との差は、上限の見直しで中身が見えるようになった 5 つの layout にも forwardRef の部品が入っていたことと、上限で消えていた 17 件が消えなくなったこと。
- UI の保留は 680 → 1228。契約待ち +235、callback が解決できない binding +215、描画の診断は差し引き +98（forwardRef の部品が解決でき、`SURFACE_UNRESOLVED_COMPONENT` が 94 件消えた）。`SURFACE_RENDER_LIMIT` と `SURFACE_COMPONENT_RECURSION` は増えていない。承認値の `#95 PR-C` を digest `4d425490…` に差し替えた。
- レビューの指摘で直したもの: forwardRef の frame で「供給されていない prop は偽」とみなす規則が、文字だけの children（`<IconButton>保存</IconButton>`）にも当たり、children がある側の枝を黙って落としていた。文字だけの子は値が未確定として扱う。テンプレートのキャッシュを、通常の経路と forwardRef の経路で分けた。next/image・FormProvider・動的な見出しのテストを、それぞれの関心のファイルへ移した。直した後も binding と保留は変わらなかった（今のリポジトリには当たる使い方が無い）。
- 見送ったもの: `surfaceProps.ts`（約 900 行）の分割。Batch 26 で同じファイルを触るので、そこでまとめて判断する。

### Review Checkpoint: Batch 25

- [x] 足したテストが通り、`pnpm test:e2e-tools` 通過
- [x] `pnpm check`・`pnpm typecheck`・`pnpm e2e:ledger:check --base <Batch 25 開始時の HEAD>` 通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

見込み: UI −70〜−73。新しい surface が多く出る。部品の中が見えて増えうる。

## Batch 26: Ark の部位と createStyleContext の UI

### Step 26-1. Ark の部位とスタイル付きの部位

- [x] 完了

- 対象ファイル: `surfaceAdapters.ts`、`scripts/e2e/extractors/surfaceStyleContext.test.ts`（新設）
- 変更内容: ToggleGroup・RadioGroup・NumberInput・Select の部位と `ark.div` を `arkSlots`・events に足す。createStyleContext の `withProvider`/`withContext` で包んだ部品を、`src/lib/create-style-context.tsx` の実際の形（`Object.fromEntries(entries.filter(...))` で作った props の spread を含む）を確かめたうえで、第1引数の Ark の部品として扱う。テストの fixture は実際のファイルの形を写す。
- 受け入れ基準:
  - 消える診断: UI COMPONENT 11。
  - UI: Select の Root が `package:@ark-ui/react/select#Select.Root` の site になる。
  - 反例: `on*` を書き換える包み方は未解決。

### Step 26-2. 台帳の書き直しと契約

- [ ] 完了

- 手順1〜7。結べる case の表を作ってから契約を書く。

### Batch 26 の記録（2026-12-18、PR-C）

- Ark の部位（ToggleGroup・RadioGroup・NumberInput・Select、`ark.div`）と、`createStyleContext` の `withProvider`・`withContext` で包んだ部品を、Ark の site として扱うようにした。包みは、`src/lib/create-style-context.tsx` の写し（`styleContextSource`）と実行時の構文で照合して認める。写しと実ファイルの一致はテストで確かめる（`SOURCE_READING_TESTS` に登録）。
- binding は 554 → 624（+70、消えたものは 0）。`SURFACE_UNRESOLVED_COMPONENT` は 34 件消えた（見込みの 11 件より多いのは、Select などを多くの画面で使っているため）。契約待ちが +34、callback の未解決が +38、`SURFACE_UNRESOLVED_RENDER_VALUE` が +32。承認値の `#95 PR-C` を digest `2e2afd11…` に差し替えた。
- レビューの指摘で直したもの: 照合が単項演算子の種類を比べず、`!context` を `~context` に書き換えた実装も認めていた。variantKeys の許可リストに名前と理由を付けた。`styleContextTag` の結果を宣言ごとにキャッシュした。
- 生成物 `inventory.generated.json` が 17.2MB になり、git から読む上限（16MiB）を超えた。上限は目録が収まる大きさとして決めた目安なので、64MiB に上げた。目録は PR-C の中で 10MB → 17MB に増えた。
- 見送ったもの: `surfaceAdapters.ts`（約 1350 行）の分割。反例の追加（withContext 側の書き換え、許可外の variantKeys など）。
- Codex は 2 回目の依頼の途中で利用上限に達した（再開は 2026-12-19 13:56）。依頼の中身は終わっていたので、レビューの指摘は直接直した。

### Review Checkpoint: Batch 26

- [x] 足したテストが通り、`pnpm test:e2e-tools` 通過
- [x] `pnpm check`・`pnpm typecheck`・`pnpm e2e:ledger:check --base <Batch 26 開始時の HEAD>` 通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成
- [x] 区切り: PR-B のマージ後に main を取り込み、PR-C を draft で開いて push し、PR の CI（全件）が通る

見込み: UI −11。新しい surface が出る。

## Batch 27: その他の推論で解けるもの

### Step 27-1. core

- [x] 完了

- 対象ファイル: `dependencies.ts`、`trustedCalls.ts`、`dependencies.test.ts`
- 変更内容: 同じファイルの const object のメソッド（object がプロパティへの書き込みの無い const の object literal）、Server Action の `.bind`、`new Promise((resolve, reject) => …)` の引数、jotai の write の `get`・`set`（Batch 6 の条件の atom）、effect・useCallback の中のローカル関数、関数が返した関数（return が1つの関数式）、動的 import、import した object のメソッド、`globals.css` の副作用 import。
  - PR-A から移したもの: 動的 import・`require` の扱いを確かめる。`import()` の指定子が固定の文字列なら、その module への辺を張る。`require()` も、指定子が固定の文字列で、同じプロジェクトの module を指すときだけ扱う。それ以外の形は、「解けない保留」の表に理由を書き足す。
- 受け入れ基準:
  - 消える診断: core 約30。
  - core の辺: const object のメソッド・`.bind` の元の Action・返した関数・動的 import の module への辺。
  - 反例: 書き込みのある object、`let` の関数、return が2つは未解決。

#### Step 27-1 の記録（2026-12-18、PR-D）

- 呼び出し先の推論を `valueCallTargets.ts` に分けた（const object literal のメソッド、標準 lib の `Function.prototype.bind`、`const { f } = await import('固定の指定子')`、同期の関数が1つだけ返す関数式）。`bind` は元の関数への uses の辺と参照にし、呼び出しの辺にはしない。
- `trustedCalls.ts`: 標準 lib の `new Promise` の executor の `resolve`・`reject`、jotai の `atom(read, write)` の write の `get`・`set`（Batch 6 の条件の atom）を local-state にした。
- `reactEffectLocals.ts`: 本文に useEffect が複数あるときは `callback:useEffect:<順番>` の ID で分け、useCallback の本文も根にした。根の中の無名の関数（`register(() => …)` など）から呼んだ局所関数も、同じ根のときだけ結ぶ。この辺は「その根の中のどこかから（遅れて呼ぶ形も含めて）呼ぶ」の意味になる。
- const object のメソッドは、object の参照がすべて `X.name` の読み取りのときだけ解く（関数に渡す・添字で書く形は未解決）。そのため参照の索引（`referencesForProgram`）に object literal の const を足した。`this` 引数のある executor・write は、引数の位置で役割を決められないので未解決に残す。
- 名前を受けない `import './x.css'` は、ルートの中の版管理されたファイルなら assets として扱い、診断しない。
- `require()` は製品のコード（`src/`）に無いので、扱いを足していない。
- 結果: core の UNRESOLVED_CALL 128 → 99、UNRESOLVED_IMPORT 1 → 0。増加は 0 なので承認値は不要。UI は変化なし。
- 残したもの: フックの引数の object から props へ2段で中継する関数（`useScenarioFavorite`）、Story だけの部品（`ScenarioDetailPanelPreview`）、条件付きで作る関数（`stopOverlay?.()`）、引数で受けた関数（`useMonthGesture` の `shift`）。

### Step 27-2. UI

- [x] 完了

- 対象ファイル: `callbacks.ts`、`surfaces.ts`、`surfaceLinkButton.ts`、各テスト
- 変更内容: `onClickCapture`・`onScroll`・`onBlur`・`onKeyDown`・`onKeyUp`・`onComposition*`・`onMouseDown`・`onError` を対応するイベントに足す。Modal の rootProps の object の `onExitComplete` を Ark Dialog のイベントとして読む。`<Button asChild><Link href>` を Link の遷移として読む。RECURSION は、祖先に同じ部品がいても props が違えば再帰と見なさない（深さで止める）。DayPicker・`React.lazy` の部品、effect の中のローカルの描画関数。
  - PR-A から移したもの:
    - 条件式の return で作る遷移先: `buildFeedbackIndexHref` は、条件の両側が固定の href なら、遷移先の候補を2つにする。
    - union の引数で作る遷移先: `SessionDetailBackLink` の引数が union のときも、各候補が固定なら、同じように候補を並べる。
    - 一般の `cloneElement` と Slot（`asChild` で `<Link>` 以外を渡す形）: 描画先を静的に決められるかを確かめる。決められなければ、「解けない保留」の表に理由を書き足す。
  - 関連: Issue #105（layout の外枠と `<Context value>`）と #106（募集詳細と `renderLayout`）は、テストの側の作業として起票した。この2件は Batch 27 では扱わない。
- 受け入れ基準:
  - 消える診断: UI 約40〜44。
  - 既存の surface の ID が変わらない。本物の再帰は今のまま診断する。

#### Step 27-2 の記録 その1: イベント（2026-12-18、PR-D）

- HTML 要素の `onClickCapture`・`onDoubleClick`・`onMouseDown`・`onMouseLeave`・`onKeyDown`・`onKeyUp`・`onBlur`・`onScroll`・`onCompositionStart`・`onCompositionEnd`・`onError`、Ark の `RadioGroup.Item` の `onClickCapture`、`Dialog.Root`・`Drawer.Root` の `onExitComplete`、next/link の `onClick`・`onNavigate` を操作の site にした。イベントの名前は既存の `open-change` に合わせてハイフンで区切る（`double-click`・`mouse-down`・`key-down` など）。
- 足したイベントは「補助」の印を持つ。書かれておらず、中身の分からない spread からしか来えないときは site を作らない（未対応だったころも診断も site も作っていない。書いてあれば、後ろに spread があっても site にする）。
- forwardRef の部品の中の補助の handler（Input の外枠の `onMouseDown` など）は、同じ要素へ props を spread せず、handler が props を読まないときだけ、外から渡す値の転送を妨げないとみなす。主のイベント（`onClick` など）の包みは今までどおり転送とみなさない。
- 供給されない `onExitComplete` を site にしない扱いは、名前ではなくイベントの表の定義（Dialog・Drawer の Root だけが持つ）で判定する。
- 結果: UNSUPPORTED_EVENT 117 → 2、render-diagnostic 403 → 288。契約待ち 584 → 700（+116）、CALLBACK_UNKNOWN 544 → 645（+101）。増えたのはすべて足したイベントの site で、既存の契約待ちは1件も消えていない（binding の ID は変わらない）。計画の「新しい surface が出うる」に当たり、PR-D の承認値に入れる。
- 残る UNSUPPORTED_EVENT 2 件は、Ark の Select へ渡す `onBlur={field.onBlur}`（`ImportRequiredSection`・`BasicSection`）。Select の Root の onBlur は表に無い。
- 増えた CALLBACK_UNKNOWN の主なもの: Input の外枠の `innerRef.current?.focus()`（37。`setRefs` の中で `current` に書き込むので、DOM の focus とはみなさない既存の判定）、Input の `onKeyDown` を渡す呼び出し元の解けない処理（ScenarioSearchModal の `querySelectorAll`・`scrollIntoView`、ParticipantsSection の `append`）、RadioGroup の `item.onClickCapture`（14）、TwoPaneShell の `useListReturnPosition` の戻り値（5）。

#### Step 27-2 の記録 その2: Button の asChild と描画の循環（2026-12-18、PR-D）

- `<Button asChild>` は、`loading` を渡さず、子が next/link の1要素だけのとき、その Link をそのまま描画するとみなす（Button の実装は `loading` のときだけ子のクリックを止める）。中身の分からない spread は、後ろの `as` の検査で止まる。BUTTON_SLOT 14 → 1。残る1件は `<a target="_blank">` を子にする `ImportSourceAside` で、Link 以外の Slot は既存のテストの決めどおり確定しない。
- 描画の循環の判定を「祖先に同じ部品がいるか」から「同じ JSX の場所を、同じ直近の mount から描画し直すか」に変えた。外から渡した slot の中に同じ部品を入れ子にする形（BrowsePanel の中の BrowsePanel、その中の ScrollArea）は循環にしない。式の循環（`active`）は部品の中へ入るときに空から始め、部品をまたぐ循環は上の組と深さの上限で止める。RECURSION 5 → 0。
- 結果: 見えるようになった Link の site（契約待ち +15。遷移先が変数や式の 6 件は NAVIGATION_UNKNOWN、onClick の 2 件は CALLBACK_UNKNOWN）と、再帰の誤判定で止まっていた ActivityTimeline の Tabs（契約待ち +1、Ark の Tabs.List・Tabs.Content の UNRESOLVED_COMPONENT +2）。

#### Step 27-2 の記録 その3: 遷移先の条件式と union（2026-12-18、PR-D）

- 遷移先を返す関数の条件式の return は、両側を別々の return と同じに読む（`buildFeedbackIndexHref` は両側とも `/feedback`）。片側が不明なら今までどおり保留する。
- UI でも、遷移先の候補がそれぞれちょうど1つのページに当たるときは、すべてを遷移先にする（上限は core と同じ 8）。照合（`matchHrefRoutes`）は、1つでも当たらない候補があれば何も返さない。
- 引数を別名（const の初期化子）までたどると、使う場所での型の絞り込み（`if (isNil(listPath)) return null` など）が消える。たどった先の型で決まらないときは、使う場所の型で評価する（`SessionDetailBackLink` の `buildSessionListHref(listPath, search)` は3つの一覧へ）。`as` は外して読むので、絞り込まれていない値は解かない。
- 結果: NAVIGATION_UNKNOWN 60 → 56。増加は 0。
- DayPicker（`ScheduleCalendar` の 2 件）は解かない。`components` に渡した自作の部品を、ライブラリが自分の props で描画するため、`onSelect` を足すだけでは中の操作を見落としたまま解けたことになる。「解けない保留」の表に書いた。

#### Step 27-2 の締め（2026-12-18、PR-D）

- `React.lazy` は `DevTools` の Agentation の1か所だけで、行き先は中を読めない外部パッケージの開発用の部品なので解かない（解いても保留は減らない）。
- 一般の `cloneElement` は製品のコード（`src/` のテストと Story を除く）に無い。asChild で `<Link>` 以外を子にする形は `ImportSourceAside` の `<a target="_blank">` の1件で、既存のテストが `<span>` を子にする形を確定しないと決めているので、そのまま残す。
- 棚卸しのときの「effect の中の描画関数 1件」は、今の保留に当たるものが無かった。effect のすぐ後ろにある描画の診断は `AuthPromptProvider` の `<AuthPromptContext value>` の1件だけで、これは #105（`<Context value>`）で解消した。
- 受け入れ基準の「消える診断: UI 約40〜44」に対し、診断は UNSUPPORTED_EVENT −115・BUTTON_SLOT −13・RECURSION −5・NAVIGATION_UNKNOWN −4 が消えた。既存の surface の ID は変わっていない（既存の契約待ちは1件も消えていない）。本物の再帰（自分を描画する部品、互いに描画し合う部品）は今のまま診断する。

### Step 27-3. 台帳の書き直しと契約

- [x] 完了

- 手順1〜7。結べる case の表を作ってから契約を書く。

### Batch 27 の記録（2026-12-18、PR-D）

- Batch 27 の開始時（c46ea84e）と比べ、binding は 899 → 1056（+157、消えたものは 0）。binding が減った entry は無く、`SURFACE_RENDER_LIMIT` は 0 のまま。
- core の保留は UNRESOLVED_CALL 128 → 99。UI は、診断が UNSUPPORTED_EVENT −115・BUTTON_SLOT −13・RECURSION −5・NAVIGATION_UNKNOWN −4 消え、足したイベントと新しく見えた site で契約待ち 584 → 716（+132）、CALLBACK_UNKNOWN +101。
- 新しい surface の契約とテストは、PR-C と同じく、このあとの画面ごとの PR で書く（2026-12-18 ユーザーの決定: 抽出器の精度を先に上げ、契約待ちが 0 件になったら #95 を閉じる）。増えた契約待ちは承認値の `#95 PR-D` で通す。
- 0c392f00 はコミットの前に `/review-diff` を通していなかったので、あとからレビューした（評価 A、推奨 2 件を直した）。

### Review Checkpoint: Batch 27

- [x] 足したテストが通り、`pnpm test:e2e-tools` 通過
- [x] `pnpm check`・`pnpm typecheck`・`pnpm e2e:ledger:check --base <Batch 27 開始時の HEAD>` 通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

見込み: core −30、UI −40〜−44。新しい surface が出うる。

## Batch 28: site の曖昧と探索の上限

### Step 28-1. 調べてから決める

- [x] 完了

- 対象ファイル: `surfaceSites.ts`、`surfaces.ts`、各テスト
- 変更内容: SITE_AMBIGUOUS（兄弟の同じ部品・別の分岐の同じ部品）の site が、今 surface の ID を持っているか（契約から参照されているか）を最初に確かめる。持っていなければ、衝突した site にだけ兄弟の順番か分岐の位置を locator に足す（衝突しない site の ID は変えない）。持っていれば、止めてユーザーに相談する。RENDER_LIMIT は、同じ描画の結果を覚えて訪問を減らす。覚えるキーには site の ID を決める入力（entry・`mountSiteIds`・frame の値）を含める。上限の値は上げない。
- 上限の見直しの前後で、どの product の entry からも描かれない部品と、たどられない Action の一覧をスクラッチのスクリプトで作って比べる（上限で見えなくなっていたものが、見直しで現れたかを確かめる）。台帳の診断として出す形は #103 で扱う。層をまたぐ依存の検査は #104 で扱い、この計画の外とする。
- Batch 17 で分かったこと（2026-12-17）:
  - 5 つの layout（`feedback`・`recruitments`・`scenarios/(browse)`・`sessions/(browse)`・`sessions/history`）は、訪問数（8,000）ではなく深さ（`MAX_RENDER_DEPTH` = 40）で打ち切られている。訪問数は 52〜154 件。
  - 深さは、部品の入れ子と、値の出どころをさかのぼる経路を、同じ `active` の数で数えている。そのため、ループしていない正当な深い経路（layout → `TwoPaneShell` → … → `Badge` → `Pill` → `children` → props の供給元）でも上限に届く。
  - 上限に届くと entry 全体を打ち切る。そのため、読める範囲を広げると、深さ優先の途中で早く止まり、その後ろにある契約付きの binding が見えなくなることがある（Batch 17 の F-1 では、シナリオの layout の 6 件が消えた）。
  - Batch 17 の試行で上限の扱いを緩めたら、5 つの layout から binding 78 件と診断 約 260 件が表に出た。上限に当たる layout を 0 件にすると、これらには契約とテストが要る。
- 変更内容の追加: 深さは、部品の入れ子（mount）の段数だけで数え、値の出どころをさかのぼる経路は数えないかを、まず検討する。経路の循環は `active` の集合で止まっているので、深さの上限は描画の入れ子の暴走だけを止めればよい。上限に届いたときは、entry 全体ではなく、その枝だけを止める。どちらも、上限を外した実行と同じ結果になることを確かめてから入れる。
- 受け入れ基準:
  - 消える診断: UI 28〜33。
  - 5 つの layout から出る新しい binding の件数を先に数え、契約とテストを書く Batch をこの前に足すか、ユーザーに相談する。

  - 衝突しない site の ID が変わらない。上限を外した実行と同じ結果（sites・bindings・diagnostics）になる。上限に当たる layout が0件。

### Step 28-1（SITE_AMBIGUOUS）の記録（2026-12-18、PR-C）

- 衝突した site は今まで出力から外していた（surface の ID を持たず、契約から参照されていない）ので、計画の条件に当たり、区別を足す方へ進めた。
- やり方: 1回目の探索で、同じ ID になったノードの組を集める。product と story の組を合わせて、組ごとに区別を1回だけ決め、両方の2回目の探索に同じ表を渡す。区別は、どのノードにもあって、すべて違う、意味を表す属性（`aria-label`・`href`・`label`・`placeholder`・`title`）の固定値。無ければソースの順番（`nth:<i>`）。表の鍵は「ファイル・位置・tag・site の種類」の組で、衝突した site にだけ付く。site の ID は子の mount・値の frame・binding の digest まで伝わるので、あとから付け替えず、区別した ID で探索し直す。2回目でも残る衝突は、従来どおり曖昧として診断に出る。
- 以前は「同形の兄弟を位置で識別しない」と決めてテストしていた。順番は兄弟の挿入や並べ替えでずれるため、意味のある属性を先に使い、順番は最後の手段にした。ずれた場合は binding の digest が変わるので、台帳の検査で気づける。
- 結果: `SURFACE_SITE_AMBIGUOUS` 74 → 0。binding 760 → 899（+139、消えたものは 0）。契約待ち +106、callback の未解決 +96、描画の診断は差し引き +12。区別は `nth` 443、属性 73（`label` 31・`aria-label` 12・`href` 11・`placeholder` 11・`title` 8）。site は 6 件の ID が変わった。どれも以前衝突していた `.map` の内側の装飾の部品で、親に区別が付いて locator が変わった（通る binding は以前から落ちていた）。承認値の `#95 PR-C` を digest `a2a64a7c…` に差し替えた。
- レビューの指摘で直したもの: 区別を探索ごとに決めると、product と story でたどるノードが違うときに番号がずれ、同じ ID が別のノードを指して例外になりうる（テストで、直す前の形で落ちることを確かめた）。区別の鍵がノードだけで、同じノードの衝突していない site にも付いていた。`width`・`height` など見た目の属性で区別していた。
- 見送ったもの: 2回目の探索を衝突に関わった entry だけに絞る（台帳の作り直しは約 80 秒 → 108 秒）。site の ID に関係しないキャッシュを2回の探索で共有する。`nth` で確定した site を台帳で目立たせる。
- RENDER_LIMIT（同じ描画の結果を覚えて訪問を減らす）は、上限の見直しのあと `SURFACE_RENDER_LIMIT` が出ていないので行わない。

### Step 28-2. 台帳の書き直しと契約

- [ ] 完了

- 手順1〜7。`docs/testing/e2e-surface.md` の「扱う書き方」を更新する。

### Step 28-3. 後回しにした F-1 を戻す

- [x] 完了

- Batch 17 で後回しにした F-1（props で渡した配列の `.map` を、mount ごとの供給元で描く）を戻す。
- 前提は2つ。1つは、上の上限の見直しが済み、F-1 でシナリオの layout の契約付き binding が消えないこと。もう1つは、`SectionToc` の `handleClick` の DOM API（`getElementById`・`preventDefault`・`scrollIntoView`・`getComputedStyle`・`scrollTo` など）の扱いが、PR-B の Batch 20（Web/Next の標準 API）で決まっていること。
- about と users/[id] の `SectionToc` の 18 件に、契約と Storybook のテストを書く。

- 記録（2026-12-18、PR-D）: F-1 は見送った（ユーザーの決定）。Step 28-4 の F-2（データの `.map` を代表の1件で描く）で、about と users/[id] の `SectionToc` はすでに台帳に出ていて（目次の binding 22 件、うち契約待ち 18 件）、この Step の目的は F-2 で満たした。F-1 を入れると、`SectionToc.stories` の Vertical・Horizontal の click と navigate（契約付きの 4 件）の ID が項目ごとの ID に変わり、契約待ちも項目の数だけ増える。目次の 18 件の契約とテストは、画面ごとの PR で書く。

### Step 28-4. データの `.map` を代表の1件で描く（F-2。Batch 18 から移した）

- [x] 完了

- 内容は Step 18-1・18-2 のとおり。Batch 18 の試行の差分（`batch18-f2.patch`、共有メモのフォルダー）を出発点にする。
- 試行で出た binding 65 件の主な場所: `SectionToc.tsx`、`CharacterSheetEdit.tsx`、`VideoSection.tsx`、`ReviewCard.tsx`、`ParticipationRequestDialog.tsx`、`SessionRow.tsx`、`NotificationRow.tsx`、`PlayHistoryRow.tsx`、`ApplicationCard.tsx`、`ScenarioCard.tsx`、`tags-input.tsx`、`pagination.tsx`、`dropdown.tsx`、`modal.tsx` ほか。
- 試行で増えた診断 166 件（`SURFACE_CALLBACK_UNKNOWN` +95、`SURFACE_UNRESOLVED_COMPONENT` +30、`SURFACE_CALLBACK_NAVIGATION_UNKNOWN` +21 など）は、Step 28-1 の上限の見直しのあとで測り直す。
- Step 28-1 で layout から出る binding と合わせて結べる case の表を作り、契約とテストを書く。件数が多ければ、契約を書く Batch を分ける。

### Step 28-4 の記録（2026-12-18、PR-C）

- Batch 18 の試しの差分（`batch18-f2.patch`）がそのまま当たった。実装を外すと、足したテスト 12 件がすべて落ちることを確かめた。
- binding は 624 → 760（+136、消えたものは 0）。`SURFACE_UNRESOLVED_RENDER_VALUE` が 151 件消えた。契約待ち +104、callback の未解決 +196、描画の診断 +109（`SURFACE_SITE_AMBIGUOUS` +10 を含む）。core の保留は 260 のまま。試しのとき（+65）より増えたのは、上限の見直しと Batch 25・26 で `.map` の中の部品まで追えるようになったため。承認値の `#95 PR-C` を digest `02056bfd…` に差し替えた。
- レビューの指摘で直したもの: `standardMethod` と配列の判定を、層に依存しない `standardLibrary.ts` に移し、core と UI の抽出器で同じ判定を使う（core から surface 層への import をなくした）。core の `mapElementOwner` が、括弧で包んだ callback と `items?.map` を見逃していたのを直した（テストで落ちることを確かめた。今のリポジトリには当たる書き方が無く、台帳は変わらない）。
- 見送ったもの: `keyPath` が key の根を確かめない点（ID の揺れの方向）、JSX を返さない map の site の登録、固定配列とデータ配列の分岐の共通化、`collectKeys` と `functionReturns` の分解の重複、tag の文字列の直書き。28-1（SITE_AMBIGUOUS）で同じ箇所を触るので、そこでまとめて判断する。
- 生成物の目録は 19.6MB になった。

### 計測の記録（2026-12-18）

上限を見直す前後で、抽出の時間の内訳を測った。あわせて、product と story の `ts.Program` を1つにまとめられるかも調べた。計測は使い捨ての worktree で、一時的な計測のコードを入れて行った。計測のコードはコミットしていない。同じ PC でほかのセッションの Codex とテストが同時に動いていたので、時間の絶対値には ±30% ほどのぶれがある。比べるときは、段ごとの比と、2回の値の幅で見る。

**時間の内訳**（`pnpm e2e:inventory` 1回の値。2回測った範囲を書く。単位は秒）

| 段 | 見直す前 | 見直した後 |
|---|---:|---:|
| `ts.Program` の作成（product） | 24〜34 | 24〜25 |
| `ts.Program` の作成（story） | 30 | 25 |
| 型チェッカーの準備（`getTypeChecker`、product・story それぞれ） | 約 1 | 約 1 |
| core の action の抽出 | 0.1〜0.2 | 0.1 |
| core の依存の抽出 | 31〜33 | 29〜30 |
| surface の描画の探索（product） | 2.1〜2.2 | 2.6〜2.8 |
| surface の callback の解決（product） | 0.6〜0.7 | 0.8〜0.9 |
| surface の描画の探索（story） | 20〜22 | 21 |
| story の依存の抽出 | 8〜10 | 8〜10 |
| 全体（`e2e:inventory`） | 137〜153 | 128〜132 |
| `pnpm e2e:ledger:update` 全体 | 177 | （測っていない。差は抽出の分だけ） |

- surface の描画の探索で entry ごとにかかる時間は、174 件の合計で 4〜5 秒だった。story の描画の段（約 20 秒）の大半は、entry の探索の外にある。最初に型を引くときの型チェッカーの計算が、ここに入る（後述の Program を1つにする案で 1.5〜3 秒に縮んだことから分かる）。
- entry ごとの時間で上位に来るのは、最初のほうの entry（about の page など）だった。`visits` が 78 回でも 400 ms かかる。これも型チェッカーの初回の計算による。

**entry ごとの探索の量**

| | 見直す前 | 見直した後 |
|---|---:|---:|
| 打ち切られた entry | 5（feedback・recruitments・scenarios/(browse)・sessions/(browse)・sessions/history の layout） | 0 |
| `visits` の最大／95 パーセンタイル／中央値 | 1,606 / 387 / 13 | 1,752 / 567 / 13 |
| 経路の式の数（`active.size`）の最大 | 41（上限で停止） | 66 |
| 部品の入れ子（`components.size`）の最大 | 14 | 19 |

打ち切られていた 5 つの layout は、どれも `visits` が 110〜166 回、部品の入れ子が 11〜14 段で止まっていた。経路の式の数（41）だけで止まっていたことになる。見直したあと、この 5 つは `visits` が 730〜1,752 回、経路の式の数が 52〜66、部品の入れ子が 13〜19 段で、0.1〜0.6 秒で終わる。

**上限の値と理由**

- 経路の式の数の上限（`active.size > 40`）は外した。止める理由が別の仕組みで足りているため。
  - 循環は、`active.has(node)` が止める。
  - 部品の入れ子の暴走は、`components.size >= MAX_RENDER_DEPTH` が止める。
  - 探索の量の爆発は、`visits > MAX_RENDER_VISITS` が止める。
  - 経路の式の数は、`children` や props を数段受け渡すだけで 40 に届く。そのため、ループしていない正当な経路で、entry 全体を打ち切っていた。
- 深さを、部品の入れ子と値をさかのぼる段数で分けて数えるべきかについて: 分けるべきだと判断した。部品の入れ子だけを `MAX_RENDER_DEPTH` で数える形にした。値をさかのぼる段数は、循環の検出だけで止める。
- `MAX_RENDER_DEPTH = 40` は、部品の入れ子にだけ使い、値は変えない。観測した最大は 19 段なので、約 2 倍の余裕がある。
- `MAX_RENDER_VISITS = 8_000` も変えない。観測した最大は 1,752 回なので、約 4.5 倍の余裕がある。上限で entry 全体を打ち切る挙動も残す。8,000 回に届く entry は、探索が爆発している疑いが強く、部分的な結果を残すより、全体を保留にして気づけるほうがよいため。
- この 2 つの値は、入れたとき（2026-11-06 の `2292605c`）に根拠が書かれていなかった。今回の観測値と余裕の倍率を、ここに根拠として残す。

**product と story の Program を1つにまとめる調査**

2つの Program の違いは、入口のファイル（rootNames）だけだった。tsconfig と compilerOptions は同じ。product は `isSourceEntry`、story は `isStorySourceEntry` に当たる `src/` のファイルを入口にしている。story の Program は、story からたどれる product のファイルを含む。

| 案 | inventory | 全体 | story の Program の作成 | story の描画の探索 | story の依存の抽出 |
|---|---|---:|---:|---:|---:|
| 今（2つ作る） | 基準 | 128〜132 | 25 | 21 | 8〜10 |
| 案2: 2つ目に `oldProgram` を渡す | 一致 | 163〜190 | 27〜35 | 27〜40 | 12〜18 |
| 案3: 同じ CompilerHost で構文木を共有する | 一致 | 118〜193 | 21〜43 | 19〜31 | 8〜11 |
| 案1: 入口を合わせた Program を1つ作り、context ごとに範囲を絞る | **一致** | **80〜85** | 0（作らない） | **3.1〜3.3** | **4.8** |

- 案2・3 は縮まなかった。
  - 案2: TypeScript は、rootNames が違うと、前の Program の構造を使い回さない。
  - 案3: 構文木を使い回しても、Program の作成は縮まなかった。作成の 25 秒の大半は構文解析ではなく、ファイルの読み込みの検査（`createFileAccess`）とモジュールの解決だと考えられる。ここは、別に調べる余地がある。
- 案1 は、全体が約 4 割縮む。縮む先は、Program の作成（約 25 秒）だけではない。型チェッカーを共有するので、story の描画の段（21 → 3 秒）と、story の依存の抽出（9 → 5 秒）も縮む。product の段で計算した型を、story の段がそのまま使えるため。core の依存の抽出（約 29 秒）は先に走るので縮まない。ここは、型を引く量そのものの費用である。
- 案1 を最初にそのまま試すと、inventory が変わった。`UNRESOLVED_CALL` が 86 件増え、callback のノードが 51 件消えた。原因は、抽出器のうち3か所が `program.getSourceFiles()` で Program の全ファイルを見ていることだった（`localParameterCallers.ts`・`reactContextValues.ts`・`surfaceObjectSpread.ts`）。story のファイルが混ざり、たとえば「全ファイルの呼び出し元」に story の中のモックの呼び出しが入って、呼び出し先が1つに決まらなくなった。型の併合・グローバルの宣言・モジュールの解決の混ざりは見つからなかった（manifest の `source.files` は、入口からたどったファイルに絞ると1件も変わらなかった）。
- context ごとに「`getSourceFiles()` が自分の入口からたどれるファイルだけを返す」ようにすると、inventory は2回とも1バイトも変わらなかった。たどる範囲は、各ファイルの import・`/// <reference path>`・型参照の指示を、Program の解決結果で順にたどって作った。試しでは、内部の API（`getResolvedModuleFromModuleSpecifier`・`getResolvedTypeReferenceDirectiveFromTypeReferenceDirective`。TypeScript 5.9.3 で実行時にはあるが、型定義には公開されていない）を使った。実装するときは、公開 API で同じことができるかを先に確かめる。
- 置き場所: #95 の計画に、Batch 29 のあとの Batch 30 として入れる（2026-12-18 ユーザーの決定）。理由は3つ。
  - 変更は `source.ts` と、全ファイルを見る3か所に閉じている。inventory が1バイトも変わらないことで、正しさを確かめられる。
  - 「context が見てよいファイルの範囲」をはっきりさせること自体が、抽出器の正しさの改善になる。今は、Program の範囲に暗黙に頼っている。
  - 台帳の更新と品質ゲートは何度も流すので、1回で約 50 秒縮む効果は、#95 の残りの Batch の作業にもすぐ効く。
- 別途対応にしなかった理由: 抽出の精度という #95 の目的とは別の関心事なので、PR を分けるとレビューはしやすい。ただし、残りの Batch で台帳の更新を何度も流すので、先に縮めるほうを選んだ。

### 上限の見直しの結果（2026-12-18、PR-C）

- 経路の式の数の条件（`active.size > MAX_RENDER_DEPTH`）を外し、entry の打ち切りは `visits` だけで決める。`MAX_RENDER_DEPTH` は部品の入れ子だけに使う。テストは、15 段の部品で `children` を受け渡しても、葉のボタンの操作を見つけること。
- UI の保留は 298 → 680（+387、−5）。減ったのは `SURFACE_RENDER_LIMIT` の 5 件。増えたのは、契約待ち 105、描画の診断 177、callback が解決できない binding 105。打ち切られていた 5 つの layout（feedback・recruitments・scenarios/(browse)・sessions/(browse)・sessions/history）の中身が見えるようになり、中の未解決の箇所が entry ごとの保留として出た。消えた binding は 0 件。
- 承認値に `#95 PR-C` の要素（digest `6d37be4b…`）を登録した。

### Review Checkpoint: Batch 28

- [x] 足したテストが通り、`pnpm test:e2e-tools` 通過
- [x] `pnpm check`・`pnpm typecheck`・`pnpm e2e:ledger:check --base <Batch 28 開始時の HEAD>` 通過
- [x] `/review-diff` 実行（PR-C の最終）
- [x] 指摘修正
- [x] レビュー通過後にコミット作成
- [x] PR の締めの手順（PR-C）

見込み: UI −28〜−33。

---

## Batch 29: 契約待ちの保留（PR-C の先頭で行う）

### Step 29-1. 見え方が変わっただけの surface を契約待ちにする

- [x] 完了

- 対象ファイル: `scripts/e2e/ledgerRefresh.ts`、`scripts/e2e/surfaceMigration.ts`、`scripts/e2e/staticGate.ts`、`scripts/e2e/surfacePendingDiagnostic.ts`、各テスト、`docs/testing/e2e-ledger-howto.md`・`docs/testing/e2e-surface.md`
- 背景: 今は、比較元に無い契約不足（deficiency）を、承認があっても足せない。そのため、抽出器が読めるようになって前からある操作が見えると、契約とテストを書くまで抽出器の変更を入れられない（PR-C で約 370 件）。
- 変更内容: 契約不足の要否を、その binding の site の要素の行が比較元から変わったかで分ける。
  - 変わっていない: コードは同じで見え方だけが変わったので、「契約待ち」の保留として足せる。足すときは今の承認値の digest に入れる（承認が無ければ止める）。
  - 変わった: 新しく書いた・直した UI なので、契約が要る。比較元にすでにある契約待ちでも、その行を変えた PR では止める（触った場所から片付けさせる）。
  - 行が変わったかは、`git diff -U0 <比較元>` の hunk と、site の要素の範囲が重なるかで決める。ファイル単位にはしない（共有の部品を少し直すだけで、全画面の契約を求めないため）。
  - `SURFACE_RULE_DIGEST` が変わるなら、正規の移行の記録で変える。
- 受け入れ基準:
  - site の行が変わっていない新しい契約不足は、承認つきで rebaseline でき、ゲートも通る。承認が無ければ止まる。
  - site の行を変えた新しい契約不足は、承認があっても止まる。
  - 比較元にある契約待ちの site の行を変えると、承認があっても止まる。行が変わらなければ通る。
  - 反例は1つの条件だけに当たる形で書く。

### Review Checkpoint: Batch 29

- [x] 足したテストが通り、`pnpm test:e2e-tools` 通過
- [x] `pnpm check`・`pnpm typecheck`・`pnpm e2e:ledger:check --base <Batch 29 開始時の HEAD>` 通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 30: product と story の Program を1つにする（PR-C）

Batch 28 の「計測の記録」の案1 を実装する。入口を合わせた `ts.Program` と型チェッカーを1つだけ作り、product と story の context は、それぞれ自分の入口からたどれるファイルだけを見る。inventory は1バイトも変えない。

### Step 30-1. 1つの Program から2つの context を作る
- [x] `scripts/e2e/source.ts`: product と story の入口を合わせた rootNames で Program を1回だけ作り、型チェッカーも共有する。
- [x] context ごとに、入口から import・`/// <reference path>`・型参照の指示をたどったファイルの集合を作る。`indexedFiles`・manifest（contents）・診断・`getSourceFiles()` を、この集合で絞る。たどるときは、公開 API（`ts.resolveModuleName` と同じ CompilerHost・モジュール解決のキャッシュ）で解決する。試しで使った内部 API は使わない。
- [x] 全ファイルを見ていた3か所（`localParameterCallers.ts`・`reactContextValues.ts`・`surfaceObjectSpread.ts`）は、context の絞った一覧を使う。Program から直接 `getSourceFiles()` を呼ばない。
- [x] テスト: story からしか import されないファイルの呼び出しが、product の context の「全ファイルの呼び出し元」に入らないこと（反例は1つの条件だけに当てる）。
- [x] 確かめ: 変更の前後で `pnpm e2e:inventory` の出力が1バイトも変わらないこと。時間を2回測って、この Batch の記録に書く。

### Batch 30 の記録（2026-12-18）

- `loadContexts` が、入口の種類を合わせた Program と型チェッカーを1つだけ作る。context ごとに、入口から `ts.preProcessFile` と `ts.resolveModuleName`（共有の解決キャッシュ）・`ts.resolveTypeReferenceDirective` でたどったファイルを、`projectFiles`・`indexedFiles`・manifest・構文の診断に使う。入口が1種類のとき（`loadSource`）は、到達の計算を飛ばす。
- 全ファイルを見ていた3か所は `context.projectFiles` を使う。キャッシュの `WeakMap` の鍵は、Program から `projectFiles` の配列に変えた（同じ Program を2つの context が共有するため）。
- 安全網: product と story の `projectFiles` を合わせて、Program のプロジェクトのファイルと一致しなければ止める。到達の計算は、JSDoc の `import()` 型のように `preProcessFile` が拾わない参照を見落とし、そのファイルを黙って解析から落とすため（テストで確かめた）。今のリポジトリでは当たらない。当たったら、到達の計算に参照の種類を足す。
- 設定とファイルの読み込みの診断（`SOURCE_OUTSIDE_ROOT` など）は、どちらの入口が読んだかを区別できないので、両方の context に出す。リポジトリの外を読もうとしたエラーなので、どちらでも止まるほうが安全と判断した。
- 型チェッカーを共有するので、story 側の global の宣言や module augmentation が、product の型の解決にも効きうる。今のリポジトリでは inventory が1バイトも変わらないことで確かめた。
- 確かめ: `pnpm e2e:ledger:update` で生成物の差分は 0 件。時間は 177 秒から 78〜88 秒（3回）。

### Review Checkpoint: Batch 30
- [x] `pnpm check`・`pnpm typecheck`・`pnpm test:e2e-tools`
- [x] inventory の一致（生成物に差分が出ないこと）
- [x] `/review-diff`
- [x] コミット

## 保留の件数の記録

各 Batch の「台帳の書き直し」で埋める（`/exec-plan` では読み飛ばされる補足の節）。

| 時点 | core deficiency | core UNRESOLVED_CALL | core UNRESOLVED_IMPORT | UI render-diagnostic | UI CALLBACK_UNKNOWN | UI NAVIGATION_UNKNOWN | 減った / 増えた（core・UI） | 承認 |
|------|----:|----:|----:|----:|----:|----:|----|----|
| main 4cb43992 | 49 | 390 | 1 | 259 | 59 | 13 | — | — |
| Batch 9 | 49 | 390 | 1 | 259 | 59 | 13 | 0 / 0（キーの入れ替え core 390・UI 315。証明: 722 件が位置で1対1、本当の追加 0、occurrence≥1 は core 9→20・UI 0→1） | `73b450ee…`（705 件の入れ替え） |
| Batch 10 | 49 | 371 | 1 | 259 | 49 | 13 | −19・−10 / 0・0（props で受けた RHF の13件は Batch 14、ConfirmDialog の `onConfirm` は Batch 15。タイマーの宣言に `@cloudflare/workers-types` も許した） | 不要 |
| Batch 11 | 49 | 357 | 1 | 259 | 49 | 13 | −14・0 / 0・+12（page から layout の Provider を使う `useAuthPrompt` の 12 件は、同じ surface のまま診断の場所が変わってキーが入れ替わった） | `07a87272…`（12 件の入れ替え） |
| Batch 12 | 49 | 357 | 1 | 259 | 49 | 9 | 0・−4 / 0・0（core の D の 5 件は props で受けた関数で Batch 14。`buildFeedbackIndexHref` は条件式の return、`SessionDetailBackLink` は union の引数で残る） | 不要 |
| Batch 13 | 49 | 350 | 1 | 259 | 49 | 9 | −7・0 / 0・+17（`useSearchCompletion` と `useDiscordAuth` の 17 件は同じ surface・所有関数のまま bindingDigest だけが変わった。UI の 2 件はフックの戻り値のメンバーで Batch 15） | `c423207d…`（17 件の入れ替え） |
| Batch 14 | 49 | 251 | 1 | 259 | 49 | 9 | −99・0 / 0・0（死んだファイルの 11 件を含む） | 不要 |
| Batch 15 | 49 | 216 | 1 | 259 | 39 | 9 | −35・−10 / 0・+2（`availability`・`confirm` の page の 2 件は同じ surface のまま、診断の場所が `WorkspaceLayoutFrame` から `backHref` を作る page へ移った） | `d486ba28…`（2 件の入れ替え） |
| Batch 16 | 42 | 217 | 1 | 247 | 40 | 9 | main（#83・#101）を取り込んだあとの UI 311 から −15 / 0（import した固定の配列・object の 17 件が解け、`Object.values(定数)` の 3 件は書き換えが無いと示せず未解決に戻った。解けて現れた 9 件の surface（通知の種類と表示の切り替え、about の機能カードのリンク）には契約と既存テストの確認を足した） | 不要 |
| Batch 17 | 42 | 217 | 1 | 249 | 40 | 9 | UI 296 から −16 / +17（増えた 16 件は `scenarios/searchQuery.ts` の解けない呼び出しで、深さの上限で打ち切られて見えていなかったもの。1 件はセッションの layout の打ち切りの場所が移ったもの。ユーザーが受け入れた） | `0a61fc8e…` |
| Batch 20 | 42 | 196 | 1 | 249 | 40 | 9 | −21・0 / 0・0（PR-B。Batch 18 を含まない d721619a からの数。R2 7・cookies 3・`nextUrl.clone` 1・`formData`/`json` 3・TanStack 2・ts-pattern 4・`preventDefault` 1。props で渡した `refetch`/`fetchNextPage` は残る） | 不要 |
| Batch 22 | 42 | 158 | 1 | 249 | 40 | 9 | −38・0 / 0・0（`let` の鎖と自己代入・ローカル関数の return・`Promise.all`・`.update().eq()`。根の `.from` の client 不明の 8 件は Batch 24 で扱う） | 不要 |
| Batch 23 | 42 | 157 | 1 | 249 | 40 | 9 | −1・0 / 0・0（`recipe(variantProps)`。生成した recipe の module への uses の辺を3本足した） | 不要 |
| Batch 19 | 42 | 141 | 1 | 249 | 40 | 9 | −16・0 / 0・0（Batch 23 のあとに実施。`safeParse`・`parse` を黙って許すのをやめ、callback をたどれるものだけ許す。新しく出た診断は読み方を足して 0 件にした。足した calls の辺は 7 本で、そのうち `isThirtyMinuteBoundary`・`hasNoOverlap`・`list` などは今まで黙って落ちていたもの） | 不要 |
| Batch 21 | 42 | 140 | 1 | 249 | 25 | 9 | −1・−15 / 0・0（OAuth の開始と、その URL の `window.open` を外部への遷移とした。3つの surface の resolution が `external-navigation` になり、binding は消えていない。core は auth-js の購読の `unsubscribe`） | 不要 |
| Batch 24 | 42 | 128 | 1 | 249 | 25 | 9 | −12・0 / 0・0（client 不明の `.from` 8：auth-js の `.auth` の読み取り 3・export した関数の呼び出し元 3・`cache()` が返す client 2。`cache()` の呼び出し 4） | 不要 |
| Step 27-1 | 42 | 99 | 0 | 403 | 544 | 54 | −30・0 / 0・0（PR-D。UI の列は PR-C を経た値で、Step 27-1 では変わらない。const object のメソッド・`bind`・`Promise` の executor・jotai の write・動的 import・CSS の副作用 import・返した関数・複数の Effect と useCallback の局所関数） | 不要 |
| Step 27-2（イベント） | 42 | 99 | 0 | 288 | 645 | 54 | 0・−115 / 0・+217（UNSUPPORTED_EVENT が消え、足したイベントの site が契約待ち +116・CALLBACK_UNKNOWN +101 として増えた。既存の契約待ちは消えていない） | PR-D の承認値（push の前に足す） |
| Step 27-2（asChild・循環） | 42 | 99 | 0 | 272 | 647 | 60 | 0・−18 / 0・+26（BUTTON_SLOT −13・RECURSION −5。見えるようになった Link と Tabs の site が契約待ち +16、NAVIGATION_UNKNOWN +6・CALLBACK_UNKNOWN +2・UNRESOLVED_COMPONENT +2） | PR-D の承認値（push の前に足す） |
| Step 27-2（遷移先） | 42 | 99 | 0 | 272 | 647 | 56 | 0・−4 / 0・0（条件式の return の 2 件、union の引数の 2 件） | 不要 |

render-diagnostic のコード別の内訳（main 4cb43992）: RENDER_VALUE 98、COMPONENT 88、UNSUPPORTED_EVENT 32、SITE_AMBIGUOUS 28、BUTTON_SLOT 6、RENDER_LIMIT 5、COMPONENT_RECURSION 2。

見込み（減る側だけ。増える件数は Batch ごとに記録する）: 診断 722 件のうち、解けないもの 7 件と、多段の中継・条件の外れで残る数十件を除いて解く。PR-A 後に core UNRESOLVED_CALL 約155〜190・UI 約170〜195、PR-C 後に core 約10〜40・UI 約10〜40。

## 解けない保留（扱わない）

| ケース | 例 | 理由 |
|---|---|---|
| 実行時のデータ・URL で決まる遷移先 | `feedback.screenshotUrl`・`distribution.url`、`resolveSessionDetailReturnTo`・`heading.backHref` | 値が DB や URL から来る |
| 書き換えられる値 | `let removeScrollListener`、`applyPatchRef.current` | 静的には値が決まらない。製品のコードを直せば消える |
| 外部パッケージの部品を返す `React.lazy` | `DevTools` の Agentation | 行き先が中を読めない外部パッケージの部品で、開発のときだけ描画する |
| asChild で `<Link>` 以外を子にする Slot | `ImportSourceAside` の `<a target="_blank">` | Slot が属性を合成した子の振る舞いを、要素の種類ごとに決める読み取りが要る。今は Link だけを読む |
| ライブラリが中で描画する自作の部品 | react-day-picker の `DayPicker` の `components`（`ScheduleCalendar`） | ライブラリが自分の props で部品を描画する。中の操作を読むには、ライブラリごとの描画の約束を書いた読み取りが要る |

## Batch 31: 生成物の目録を小さくする（PR-C）

2026-12-18 ユーザーの判断。目録（`inventory.generated.json`）は PR-C の中で 10MB → 19.6MB に増え、git から読む上限（16MiB）を超えたため上限を 64MiB に上げた（Batch 26）。書き出しの形を直して、大きさと PR の差分の行数を減らす。28-1（SITE_AMBIGUOUS）のあと、画面ごとの契約とテストに移る前に行う。道筋の繰り返しをまとめて大きく縮める作業は #108 で扱い、#95 では行わない。

### Step 31-1. 書き出しの整形を変える

- [x] 完了

- 変更内容: いまは `JSON.stringify(v, null, 2)` 相当で、`source`・`from`・`to` のような短いオブジェクトも複数行に展開している。字下げを含めて1行が 160 文字以内に収まるオブジェクト・配列は1行に書き、それより長いものだけ展開する。中身は変えない。試算（6ec25e2a の目録）: 17.2MB・447,043 行 → 約 14.1MB・240,040 行。
- 受け入れ基準:
  - 書き出した目録を読み直した値が、今の形で書き出したものと1バイトも変わらない（`JSON.parse` の結果を比べる）。
  - 同じ入力から2回書き出すと、出力が同じ（決定的）。
  - Biome の整形の対象から外れている（`pnpm check` が目録を書き換えない）。
  - 台帳の検査（`pnpm e2e:ledger:check`）と道具のテストが通る。

### Step 31-2. PR の差分を畳む

- [x] 完了

- 変更内容: `.gitattributes` で `e2e/ledger/inventory.generated.json` に `linguist-generated=true` を付け、GitHub の PR で差分を畳む。ほかの生成物の台帳ファイルも、生成物かどうかを確かめて同じに扱う。

### Batch 31 の記録（2026-12-18、PR-C）

- 整形は自分で書かず、`json-stringify-pretty-compact`（MIT、依存なし）を devDependency に足して使った（1行の上限 160 文字。収まるオブジェクト・配列は1行、収まらないものだけ展開する）。
- 結果（28-1 のあとの目録）: 21.5MB・55.0万行 → 18.2MB・31.1万行。160 文字を超える行は約 1000 行で、どれも長い ID の文字列そのもの（分けられない）。書き出しは2回で 1.4 秒。
- 読み直した値は今の形と同じ（`JSON.parse` で比べた）。同じ入力から2回書き出すと同じ。Biome は以前から整形の対象外。承認値の digest は目録のバイト列に依らず、変わらなかった。
- `.gitattributes` で `e2e/ledger/*.generated.json` と `e2e/legacy/*.generated.json` に `linguist-generated=true` を付けた。`surface-pending.json` は人がレビューする不足の基準なので畳まない。

### Review Checkpoint: Batch 31

- [x] `pnpm check`・`pnpm typecheck`・`pnpm test:e2e-tools`・`pnpm e2e:ledger:check --base <Batch 31 開始時の HEAD>` 通過
- [x] `/review-diff` 実行（差分が小さいので自分で見た）
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 32: site の見分け方を直す（PR-C）

2026-12-18 ユーザーの判断（親セッション経由、原文:「うん、4つとも伝えて」）。どれも site の ID の形を変えるので、画面ごとの契約とテストが増える前に入れる。28-1 の区別の付け方を、探索の結果ではなく構文から決める形に変える。

### Step 32-1. 順番の比べ方を直す

- [x] 完了
- 変更内容: 区別の順番を、位置の文字列（`ファイル:開始位置`）ではなく、ファイル名と数値の位置で比べる。いまは `…:10234` が `…:9876` より前に来て、上にコードを足して桁が変わるだけで番号が入れ替わりうる（実例: `ScenarioSearchModal.tsx` の 337 行目が `nth:0`、303 行目が `nth:1`）。
- 受け入れ基準: 桁の変わり目をまたぐ2つの兄弟で、ソースの順に番号が付く（直す前の形で落ちる）。

### Step 32-2. slot を受け取る部品を道筋に入れる

- [x] 完了
- 変更内容: 属性（slot）に渡した要素の locator に、その属性を持つ要素のタグと識別の属性（`id` など）を入れる。いまは `<Input id="…" suffix={<button …/>} />` の2つのボタンが `slot:suffix` までしか違わず、`nth` に落ちている。
- 受け入れ基準: `id` の違う2つの部品の slot に渡した同形の要素が、`nth` を使わずに見分けられる。

### Step 32-3. 子の固定の文字を見分けに使う

- [x] 完了
- 変更内容: 意味を表す属性の次の候補として、子の JSX テキストの固定値（`aria-hidden` の子を除く）を使う（`text:<値>`）。`<Button><span>お気に入り</span></Button>` のように、子の文字がアクセシブル名になっている操作が多く、E2E も役割と名前で探すため。見た目の値は使わない方針はそのまま。
- 受け入れ基準: 子の文字だけが違う同形の兄弟が、その文字で見分けられる。`aria-hidden` の子の文字は使わない。

### Step 32-4. 区別を構文から決め、2回目の探索をなくす

- [x] 完了
- 変更内容: 探索の前に、構文だけで「同じ ID になりうるノードの組」を決める。組の鍵は、最も外側の関数（owner に近いもの）・構文上のタグ・locator・識別の属性。組のノードには、探索がそこへ届くかに関係なく区別を付ける。product と story で表を合わせる仕組みと2回目の探索はなくす。site の ID の材料には探索中の frame から決まるもの（`.map` の要素の key、forwardRef、`slot:${propName}`）もあるので、構文の組に入らない衝突は、これまでどおり曖昧として診断に残す。
- 受け入れ基準: 探索で一部にしか届かない兄弟も、届くかに関係なく同じ番号になる。product と story で同じノードに同じ区別が付く。
- 測るもの: 前後で `ledger:update` の時間と、探索の段ごとの内訳。

### Batch 32 の記録（2026-12-18、PR-C）

- 区別の決め方を `surfaceSiteDiscriminators.ts` に分け、探索の前に構文から決める。product と story を合わせる仕組みと2回目の探索はなくした。探索の段は約 10.0 秒 → 6.7 秒。台帳の作り直しの大半は、ソースの読み込み（約 22 秒）と依存の抽出（約 21 秒）が占める。
- 計画から変えた点:
  - 32-2: slot を持つ部品を locator に入れると、slot の中のすべての site（ダイアログの `trigger` など）の ID が変わり、契約のある binding 76 件の ID が変わった。locator は変えず、同形の組の中で見分ける候補（`owner:<タグと識別の属性>`）にした。
  - 32-4: 構文だけでは探索の衝突を再現しきれないので、次のようにした。組の単位は「owner と囲む .map の callback」（render prop などほかの関数の違いは ID に入らないため。最も近い関数で組にすると `Controller` の `render` の双子が曖昧になった）。.map の組は、探索と同じ配列の読み取り（`arrayMap.read`/`readData`）の tag と key の作り方で作る（frame によらずノードだけで決まる。key の書き方で組にすると `CalendarDayEntries` の2つの data 配列が曖昧になった）。操作の site は、そのイベントの属性か spread を持つ双子だけで組にする（双子全体で組にすると、`onClick` を持つのが1つだけの `<Button>` の組で、契約のある binding 3 件の ID が変わった）。
- 28-1 の不具合を直した: 固定配列の .map の囲む位置（`location`）を `site.locator.slice(0, -1)` で作っていたため、末尾に区別を足すと key ではなく区別が落ち、要素ごとに別の site になっていた（`ScheduleWorkspaceSkeleton` などで 13 件）。最後の要素の key だけを除く形にし、28-1 より前の1件に戻した。
- 結果（d870cb75 の台帳と比べて）: `nth` 443 → 400（mount 423 → 396、操作 20 → 4）。子の文字（`text:`）40、slot の持ち主（`owner:`）2、意味を表す属性 73。曖昧の診断 0。site 2,169 → 2,156（ID が変わったもの 73）。binding は 899 のまま、ID が変わったのは 18 件で、どれも同じ場所で `nth` から文字などへ移ったもの。契約のある binding 169 件の ID は変わらない。承認値の `#95 PR-C` を digest `bd1f99e5…` に差し替えた。
- 見送ったもの: `slot:`・`value:` の site（式のノード）は構文の組に入れていない（いまは衝突が無く、出ても曖昧として診断に残る）。区別の種類の定義を1か所にまとめること。

### Review Checkpoint: Batch 32

- [x] `nth` の件数と、属性・文字で見分けた件数を数える
- [x] ID が変わった site と binding の件数を数え、契約のある binding（169 件）の ID が変わらないことを確かめる（変わるなら、一覧をユーザーに見せてから進める）
- [x] `pnpm check`・`pnpm typecheck`・`pnpm test:e2e-tools`・`pnpm e2e:ledger:check --base <分岐点>` 通過
- [x] `/review-diff` 実行（3観点を並列）
- [x] 指摘修正
- [x] レビュー通過後にコミット作成


## PR-C の区切り（2026-12-18）

ユーザーの判断で、PR-C（#107）はここで区切って main に入れる。

PR-C で終えたもの:

- Batch 25（25-1）: forwardRef などで包んだ部品の中をたどる
- Batch 26（26-1）: Ark の部位と `createStyleContext` で包んだ部品をたどる
- Batch 28（28-1・28-4・上限の見直し）: 同じ ID になった描画の site の区別、データ配列の `.map` を代表の1件で描く、経路の式の数で探索を打ち切らない
- Batch 29（29-1）: 変えていない行の UI 不足を、承認つきで契約待ちにする
- Batch 30（30-1）: product と story の Program を1つにする
- Batch 31: 生成物の目録を小さくする
- Batch 32: site の区別を探索の前に構文から決める
- 結果: 曖昧の診断 0 件、契約のある binding 169 件の ID は変わらない。契約待ちは PR-B を取り込んで 1,608 件。

次の PR（PR-D 以降、main から新しいブランチで）に回すもの:

- Batch 27（その他の推論で解けるもの）
- Step 28-3（後回しにした F-1 を戻す。前提の上限の見直しと PR-B の Batch 20 は済んでいる）
- 各 Batch の「台帳の書き直しと契約」（25-2・26-2・27-3・28-2）の契約の部分。台帳の書き直しは PR-C の各 Batch で済み、見えるようになった binding は契約待ちに入っている。契約とテストは画面ごとに PR を分け、件数の多い画面から書く。契約待ちが 0 件になったら #95 を閉じる。
- Batch 26 の区切りと Batch 28 の「PR の締めの手順（PR-C）」は、PR-C のマージで終わる。PR-D の最初にチェックする。
## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---------|------|
| `scripts/e2e/extractors/reactContextValues.ts`・`.test.ts` | Context の値 |
| `scripts/e2e/extractors/hrefFunctions.ts`・`.test.ts` | href を作る関数の評価 |
| `scripts/e2e/extractors/componentPropSuppliers.ts`・`.test.ts` | JSX の供給元の逆引き |
| `scripts/e2e/extractors/factoryReturnMember.ts`・`.test.ts` | 関数の戻り値の object のメンバー |
| `scripts/e2e/extractors/cloudflareBindings.ts` | R2 の受け手の判定 |
| `scripts/e2e/extractors/databaseBuilderOrigin.ts`・`.test.ts` | Supabase の鎖の受け手の出所 |
| `scripts/e2e/extractors/callbackExternalAuth.test.ts`・`surfaceForwardRef.test.ts`・`surfaceStyleContext.test.ts` | テスト |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `scripts/e2e/diagnosticAnchors.ts`・`diagnosticAnchors.test.ts`、`extractors/callbackTruth.ts`・`callbacks.ts`・`zodConstruction.test.ts` | 値の名前を抜いた hash |
| `scripts/e2e/extractors/trustedCalls.ts` | RHF・タイマー・パッケージ・認証 SDK |
| `scripts/e2e/extractors/dependencies.ts`・`callbacks.ts`・`callbackAdapters.ts`・`callbackFormSubmit.ts` | 各 Batch の解決 |
| `scripts/e2e/extractors/localParameterCallers.ts` | program 全体の参照の検査 |
| `scripts/e2e/extractors/surfaceArrayMap.ts`・`surfaces.ts`・`surfaceProps.ts`・`surfaceObjectSpread.ts`・`surfaceAdapters.ts`・`surfaceDecorativeIcons.ts`・`surfaceSites.ts`・`surfaceLinkButton.ts` | 描画の読み取り |
| `scripts/e2e/extractors/routes.ts` | href 関数 |
| `scripts/e2e/extractors/zodConstruction.ts`・`database.ts`・`databaseMutableBuilder.ts`・`databaseParameters.ts` | zod・Supabase |
| `src/components/utils/create-style-context.tsx`、`FilterBottomSheet`（Story・テストを含む） | 削除（死んだコード） |
| `docs/testing/e2e-surface.md` | 扱う書き方・キーの名前の扱い |
| `e2e/ledger/contracts/`・`scenarios/` | 新しい surface の契約 |
| 生成物 | `inventory.generated.json`・`pending-baseline.json`・`surface-pending.json`（コマンドで更新） |

## 検証方法

### 自動テスト

```bash
pnpm exec vitest run --config scripts/e2e/vitest.config.ts --maxWorkers=2 <Batch のテストファイル>
pnpm test:e2e-tools
pnpm typecheck
pnpm e2e:ledger:check --base <Batch 開始時の HEAD>
# 全件は区切りの push で PR の CI に任せる（手元では流さない）
gh pr checks <PR 番号>   # push の1分後から1分ごと
```

- 前の PR の守る否定のテスト（`location.assign`、名前だけ同じ reset・isNil、名前で渡した関数、`dependencies.test.ts` の未解決8件、deficiency は承認があっても拒否）がすべて通る。
- 規則を1つ外してテストが落ちるかを確かめる（`tdd-workflow.md` の6）。ドライバーの手順に入れる。
- 保留の件数の記録で、増えた項目はユーザーが承認したものだけである。PR ごとの承認では、入れ替えの証明で「本当の追加」だけを見せている。

### 手動テスト

- [ ] Batch 9 のあとで、保留に結び付いた式の中の自作の定数（例: `FeedbackDetailSkeleton.tsx` の `PROGRESS_STATUSES`）を一時的に別名に変えて、`pnpm e2e:ledger:update` が止まらないことを確かめる（確かめたら戻す）
- [ ] 各 PR の main と比べた `approvalRequest.entry` を、ユーザー（管理者）が repo variable の配列に登録したあと、PR の CI が通る
- [ ] main へ取り込んだあとの push の実行が同じ要素で通る。通ったら、ユーザーがその要素を変数から消す

## フローの改善点メモ

実装中に気づいた、TDD フローとハーネスの運用の改善点を書く（完了時に埋める）。

- **規則を1つずつ外す確認は重すぎた**: Batch 13〜15 で、Codex の判定を1つずつ外して vitest を流す確認に1 Batch あたり数時間かかった（Batch 15 は約40件）。落ちない条件の多くは書いた時点で通る反例だった。ユーザーの指摘で `tdd-workflow.md` を直し（Red はアサーションの失敗で見る、反例は肯定のテストの後に書いて今の実装で落ちるのを見る）、Codex には反例を1つの条件だけに当たる形で書かせ、外す確認はやめた。
- **読める範囲を広げるとテストの穴がまとめて出る**: Batch 11 で `<Context value>` を読むと、layout の外枠の surface が 39 件現れ、結べるテストは 4 件だった。PC とスマホで別の部品が出る画面は、1つの case で両方の project を流すと結べない。計画の時点で「読み取りを広げたときに現れる surface」を試し実装で数えておくとよい。
- **Codex のテストの fixture は実際の宣言と違うことがある**: Batch 10 のタイマーは、fixture が lib と `@types/node` だけで通ったが、実コードには `@cloudflare/workers-types` の宣言も重なっていて解けなかった。台帳を書き直して見込みと実際の件数を比べると気づける。外部の宣言を判定する規則では、Codex への指示に「実際の program で宣言の場所を確かめる」を入れるとよい。
- **page と layout は別の entry**: Context の「祖先に Provider が無ければ既定値」は、entry をまたぐ Provider を見落として到達先を黙って落とす。既定値・空集合に倒す規則は、「本当に無い」と「見えていない」を区別できるかをレビューの観点にするとよい。
- **計画を自分でレビューすると見落とす**: 和集合の過大近似（前の PR でユーザーが退けたもの）を、計画を書いた本人は UI に持ち込んでいた。別のエージェントにコードと計画だけを渡したレビューで見つかった。
