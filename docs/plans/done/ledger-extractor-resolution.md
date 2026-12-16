# 台帳の入口抽出器の解決範囲の拡大と、保留の承認値の作り直し

## Context

E2E 台帳の入口抽出器（`scripts/e2e/` と `scripts/e2e/extractors/`）は、確かめる必要の無い呼び出しや、静的にたどれる値を解決しきれていない。そのため、本来は保留に数えなくてよい UI のハンドラや呼び出しが、次の2つの保留として残っている。

- core: `e2e/ledger/pending-baseline.json`（main 673fe8ed で544件。deficiency 49件、source-diagnostic 495件。内訳は UNRESOLVED_CALL 494件と UNRESOLVED_IMPORT 1件）
- UI: `e2e/ledger/surface-pending.json`（344件）
  - render-diagnostic 278件: UNRESOLVED_RENDER_VALUE 114、UNRESOLVED_COMPONENT 88、UNSUPPORTED_EVENT 32、SITE_AMBIGUOUS 30、UNRESOLVED_BUTTON_SLOT 6、RENDER_LIMIT 5、COMPONENT_RECURSION 2、UNRESOLVED_CHILDREN 1
  - unresolved-binding 66件: CALLBACK_UNKNOWN 53、CALLBACK_NAVIGATION_UNKNOWN 13

PR で新しい書き方を足すたびに保留が増え、CI で承認値 `E2E_LEDGER_REBASELINE_APPROVAL`（管理者が設定する repo variable）が必要になる。今の承認値は `{base, head, pendingDigest, baselineDigest}` の完全一致で照合する（`scripts/e2e/ledgerRebaseline.ts`、照合箇所は `staticGate.ts` の `acceptApprovedDiagnostics`（161〜195行）と `surfaceMigration.ts` の `checkSurfacePending`（180〜218行））。head を含むので push のたびに無効になる。変数も1つしか無いので、複数の PR を同時に通せない。

この計画では、承認値を「比較元と比べて増えた保留の集合の digest を並べた配列」に作り直す。そのうえで、抽出器の解決範囲を2段階で広げる。

きっかけは通知機能の PR（feature/notifications、PR #83）で保留が28件（core 13件、UI 15件）増えたこと。調査結果（通知の Branch のセッションで作ったメモ）の行番号は、今の main で次のとおり確かめ直した。

| 箇所 | 今の main |
|------|-----------|
| core の未解決 | `extractors/dependencies.ts` の `inspectCall`: Supabase は220行、一般の `UNRESOLVED_CALL` は282行、外部実装の判定は267行 |
| 外部実装の判定 | `extractors/dependencyProvenance.ts` の `externalImplementation`（78〜168行）。関数を渡した外部呼び出しは100〜107行で false、宣言が引数のものは146〜149行で false |
| 呼び先の解決 | `sourceIndex.ts` の `resolveNode`・`resolve`・`resolveExpression`（253〜308行）。const の初期化子・関数宣言・export・class だけをたどる。分割代入（BindingElement）は追わない |
| core の useCallback | `extractors/reactMemoCallbacks.ts` の `createReactMemoCallbacks`。`useCallback` の2引数のときだけ |
| UI の許可リスト | `extractors/callbackAdapters.ts` の `callKind`（528〜575行）と `isPureCall`（512〜527行）。`packages` に nuqs と jotai は無い |
| UI の未解決 | `extractors/callbacks.ts` の `chase` 167行（unknown）、`interpret` 332行（関数実体なし）と336行（再代入）。`walkCall` は460行で local-state と query-cache を打ち切る |
| UI の useCallback | **追っていない**。`chase` は `useCallback(...)` の呼び出しで止まり、`interpret` の332行で `SURFACE_CALLBACK_UNKNOWN` になる |
| 配列の `.map` | `extractors/surfaceArrayMap.ts` の `prove`（166〜285行）。受け手が識別子のときだけ扱い、`receiverLiteral`（89〜164行）が同じファイルの export しない const の配列リテラルを求める。site の名前は `surfaces.ts` 529行の `array:map:${map.receiver}` |
| 描画値の未解決 | `surfaces.ts` 582行の `SURFACE_UNRESOLVED_RENDER_VALUE` |
| Button の子 | `surfaces.ts` 961〜964行の `isLoadingDisabled`。980行が `SURFACE_UNRESOLVED_CHILDREN` |
| site の曖昧 | `surfaceSites.ts` 91〜101行。操作か未解決に届くときだけ報告する |
| error.tsx | ルートの props は `surfaces.ts` 1043〜1049行の `{ attributes: new Map(), children: [], unknownSource: node }` で、すべて unknown になる。`error:src/app/(main)/{recruitments,sessions,users/[id]}/error.tsx` の `reset` が unresolved-binding として残っている |

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| 順番 | 承認値の作り直し（Batch 1〜2）→ 第1段（Batch 3〜5）→ 第2段（Batch 6〜8）。第2段は jotai（Batch 6）→ フックの戻り値（Batch 7）→ 呼び出し元の引数（Batch 8） | 下の「保留が減るだけなら承認は要らないか」の検証のとおり、抽出器の変更は件数が減っても新しいキーを生みうる。この PR 自身も承認が要る見込みが高いので、先に新しい形を入れる。そうすれば、レビュー中の push で承認が無効にならない形で1回承認を取れば済む。jotai を先にするのは、フックの中をたどると UI の診断が増え、jotai で減るため（途中の承認の二度手間を避ける） |
| 承認の変数名 | `E2E_LEDGER_REBASELINE_APPROVAL` のまま。値の形だけ変える | 名前を変えると CI と検証の入口の受け渡しをすべて書き換えることになり、Batch が上限を超える。古い形の値は形式不正として拒否するので、後方互換は残らない |
| 承認の値の形 | `[{ "digest": "<64桁の16進>", "note": "<任意。200文字以内>" }, ...]`。空配列は「承認なし」（reason: missing）、digest の重複は1つにまとめて受け入れる。配列でない値・項目の不正は形式不正 | 1 PR に1要素。複数の PR を同時に承認できる。note は PR 番号などのメモで、照合には使わない。管理者が最後の要素を消して `[]` を残したり、同じ集合の2要素を足したりしても、ほかの PR を止めない |
| digest の中身 | `sha256(JSON.stringify({ schemaVersion: 1, core: <増えた source-diagnostic の pendingKey を昇順>, surface: <増えた非 deficiency の surfacePendingKey を昇順> }) + "\n")`。base と head は含めない | push しても main を取り込んでも、**増えた集合が変わらない限り**同じ値になる。main へ取り込んだあとの push の実行（比較元は before）でも同じ集合になるので、同じ要素で通る。先にマージされた PR が同じキーを足していた場合や、main 側の変更で `bindingDigest` が変わった場合は集合が変わり、新しい `entry` が出るので登録し直す |
| 「増えた」の定義 | core は比較元の保存済み `pending-baseline.json` に無く、現在の観測にある source-diagnostic のキー（今の `NEW_PENDING_ITEM` と同じ）。UI は比較元の `surface-pending.json` に無く、現在の観測にある deficiency 以外のキー（今の `comparePending` の added と同じ） | 今の拒否の基準を変えず、許し方だけを変える |
| 承認が要らないとき | 増えた項目が0件なら変数を読まない（不正な値でも関係ない） | 保留が減るだけの PR に関門を置かない |
| 承認があっても拒否するもの | 増えた deficiency（core の `NEW_PENDING_ITEM` のうち deficiency と、UI の `SurfacePendingSubsetError`）、`surface-migration.json` の変更、保存した一覧と現在の観測の食い違い（`MISSING_BASELINE_ITEM`・`STALE_BASELINE_ITEM`・`assertSavedPending`） | 今と同じ。目的は解析しきれない診断の入れ替えで、テスト不足を認めることではない |
| 失敗の出し方 | 失敗コードは `LEDGER_REBASELINE_APPROVAL_MISMATCH` のまま。`reason`（`missing`・`invalid`・`unmatched`）と `approvalRequest: { entry: { digest, note: "" }, core: [...], surface: [...] }` を `test-results/quality/static-gate.json`、CI の `test-results/ci/plan/failure.json`、標準エラーの1行 JSON に出す。承認の値そのものは出さない | 管理者が `entry` をそのまま配列に足して登録できる。項目は識別子（ownerId・syntaxHash・code・file:line）だけで、ソースの本文や例外文は含めない（`surfacePendingDiagnostic.ts` の `safeIdentifier` と同じ方針） |
| 承認なしで増えたとき | UI の diagnostic の追加も core の source-diagnostic の追加も、`LEDGER_REBASELINE_APPROVAL_MISMATCH`（reason: missing）にまとめる。`UI_SURFACE_PENDING_ADDED` は deficiency の追加と `e2e:ledger:update` の拒否だけに使う | core と UI を1つの digest で承認するため、照合を両方の検査のあとの1か所にまとめる |
| 自分では承認できない性質 | 承認は環境変数からだけ読む。リポジトリのファイル・コミット・PR 本文からは読まない。エージェントは `gh variable set` を実行しない。repo variable は管理者（ユーザー）が設定する。`pull_request` の実行は PR 側の `test.yml` とゲートのコードで動くので、この性質は `.github/workflows/` と `scripts/e2e/` の変更を人がレビューすることが前提（この PR 自身がゲートを変えるので、レビューの重点にする） | 今の性質を保つ |
| checkSurfacePending の既定 | 既定は今までどおり、増えたキーがあれば `SurfacePendingSubsetError` を投げる（fail-closed）。増えた診断を返すのは `allowDiagnostics: true` を明示した経路だけで、`checkSurfaceState` の通常の経路と `assertSurfaceReceipt` の比較の経路に限る。`ledgerRefresh.ts` の update・`checkHistoricalMigration`・push-bootstrap・approved-bootstrap-origin は指定しない | 戻り値で知らせる形にすると、見落とした呼び出し元が黙って通る（fail-open） |
| 増えた診断の受け渡し | `checkSurfaceState` は `{ receipt, addedDiagnostics }` を返し、受領証（`migrationReceipt`）には混ぜない。証跡に載せるのは `approvalRequest` の経路だけ | `staticGate.ts` 549行の `...surface` で静的レポートと CI の `static.json` に一覧が混ざるのを防ぐ |
| repo variable の移行の順番 | (1) この PR を先にマージする。(2) main の push の実行で新しい形の要素を使う。(3) PR #83 などは main を取り込んでから新しい形で承認を取る。この PR のレビュー中は、旧い形が要る PR の承認を出さない | 変数は1つの形しか持てないので、旧いコードの PR と新しいコードの PR を同時に承認できない |
| 共通の許可リスト | `scripts/e2e/extractors/trustedCalls.ts` を新設し、`callbackAdapters.ts` の `packages`・`importOrigin`・`isPackageExport`・`callsPackageExport`・`bindingInfo`・`followAliases`・`hasPropertyWrite`・`isReassigned`・`callKind`・`isPureCall` の判定部分を移す。`callbackAdapters.ts`（UI）と `dependencies.ts`（core）の両方から使う | `callbackAdapters.ts` はすでに `dependencyProvenance.ts` を import している。`dependencyProvenance.ts` から `callbackAdapters.ts` を使うと循環になるので、共通部分を外に出す。判定は import 元と node_modules（標準 lib）の実宣言の一致で行い、名前だけでは判定しない（既存の `isPackageExport` の方式） |
| core で許すときの扱い | `inspectCall` の282行の手前で、共通の許可リストが「確かめなくてよい」と判定した呼び出しは辺も診断も作らずに返す。許す判定は減らす方向にだけ効かせ、外部の実装として解決できていた呼び出し（標準 lib の `focus`、`react` の `useState` とセッターなど）は、許す条件を満たさなくても以前どおり診断しない | core の目的は呼び先の依存。その場の関数の中の呼び出しは、囲む関数の呼び出しとして既に見ている。2026-12-16 の Batch 4 で、許す条件を満たさない呼び出しを core でも未解決に戻すと（`requiresTrust`）、以前は診断していなかった14件が新しく保留になった。`useImperativeHandle` で `focus` を Action に差し替える形でも、core は親→子の imports と子→Action の calls の辺で依存を追えていた（一時的なテストで確認）ので、core を厳しくしても検出力は上がらない。抜け道の検出は UI（`callbacks.ts`）の役目とし、反例のテストも UI 側に置く。計画の当初の否定のテストは「core で以前から未解決」という誤った前提で書いていたので直した |
| 関数を渡す外部呼び出し | `useState(() => …)`・`useOptimistic(s, (s, a) => …)`・`setX(prev => …)` は、関数の引数がすべてその場の関数（arrow か function 式）のときだけ許す。識別子で渡した関数は未解決のまま | `callbackPureCalls.test.ts` の「名前で渡した関数は、呼び先で何が走るか分からないので確定しない」と同じ方針 |
| SyntheticEvent | `preventDefault`・`stopPropagation` のうち、宣言が `@types/react` の `BaseSyntheticEvent`、または標準 lib の `Event` インターフェースにあるものだけ | 同じ名前のメソッドを自作の型に置いても許さない |
| ref の focus・blur | 受け手が `react` の `useRef` の戻り値（const で、再代入も `.current` 以外への書き込みも無い）の `.current`（`?.` を含む）で、`useRef` の型引数が標準 lib の DOM 要素型（`HTMLElement`・`SVGElement` の派生）、ref を JSX の組み込み要素（小文字のタグ）の `ref` 属性以外へ渡していない、メソッドの宣言が標準 lib の `HTMLElement`・`SVGElement`・`HTMLOrSVGElement` にあるもの | `useImperativeHandle` と `Pick<HTMLElement, 'focus'>` で任意の関数を focus に見せる抜け道を塞ぐ。DOM の focus 移動は操作の到達先（Action や遷移）を持たない。`location` のような遷移を起こす型は含めない |
| nuqs | `nuqs` から import した `useQueryState`・`useQueryStates` の配列分割代入の2番目（セッター）を `local-state` とする。`shallow` の値は問わない | URL の検索パラメーターの更新で、pathname は変わらず Action も呼ばない。`shallow: false` は Server Component の再描画（同じページのデータ取得のやり直し）を起こすが、台帳の到達先（Action・遷移）は増えない。今の src の3か所は `shallow: true` を明示している。この扱いは `e2e-surface.md` の「扱う書き方」にも書く |
| RHF | 既存の `RHF_STATE_METHODS`（reset など）は共通化で core にも効く。`handleSubmit` と `router.push` は今の扱い（`rhf`・`navigation`）を変えない | ユーザーの決定 |
| error.tsx の reset | entry が `error:` か `global-error:` のルートで、default export の関数の第1引数の object 分割代入の `reset`（プロパティ名が `reset`）だけを、Next が実行時に渡すローカルの値として扱う。表し方は、ルートの supply に `{ kind: 'runtime-local', name: 'reset' }` の値を足し、`chase` がそれに届いたら `trace.omitted` と同じ扱いで local にする（issue も targetIds も足さない） | Next の規約で決まる値。ほかのコンポーネントの `reset` という名前の props は許さない。targetIds と flow を足さないので、ほかの surface の `bindingDigest` の入力は変わらない |
| その場の配列リテラルの `.map` | `prove` に「受け手が配列リテラルそのもの」の場合を足す（要素の条件・16件以下・key の条件は今と同じ）。site の名前は `array:map:[]`（識別子と衝突しない） | 既存の site ID を変えない。新しい site は今まで描画値が未解決だった位置にしかできない |
| Button の loading | `loading` が動的（リテラルでない）なら子を読む。リテラルの true は今のまま読まない | 動的な loading は、子が描画される状態を含む |
| フックの戻り値 | `const { a, b: c } = useX()` で、`useX` が同じプロジェクトの関数に解決でき、return が1つで object literal、spread も計算キーも無いときだけ、プロパティの値（shorthand、または `key: 識別子`・その場の関数）をたどる。`let` やネストした分割代入、既定値付き、引数（ParameterDeclaration）の分割代入は扱わない。解決は `sourceIndex.resolveNode` 本体には足さず、専用の補助 `hookReturnValue` にとどめ、core の `inspectCall`・`reactMemoCallbacks` と UI の `chase` から明示的に呼ぶ | ユーザーの決定。1つでも条件を外れたら未解決のまま。`resolveNode` は `resolveFunction` を通じて約48か所（actions・routes・database・apis・props の解決）に効くので、本体を変えると影響が読めない |
| UI の useCallback | 第2段で UI にも `react` の `useCallback(その場の関数, deps)` と `useEffectEvent(その場の関数)` を、その関数への別名として扱う処理を足す | 今の UI は useCallback を追わない。フックの戻り値の多く（`useSystemMessageActions` の `addMessage` など）は useCallback で包まれているので、これが無いと第2段の効果が UI に出ない。「useEffectEvent を useCallback と同じに扱う」の前提として必要（2026-12-16 に依頼元のセッションが「足す」と判断。その場で書いた関数を渡したときだけその関数の別名として追い、変数や import した関数を渡したときは保留のまま。判定は core と同じ部品（`trustedCalls.ts`）を使い、UI 用に別の実装を作らない。反例のテスト（別名にならない形、別のパッケージの同じ名前の関数）を付ける） |
| 同じファイルの呼び出し元 | 引数の関数を呼んでいる関数が export されておらず、そのファイルの中で直接の呼び出し（callee の位置）にしか現れず、すべての呼び出し元がその位置にその場の関数を渡し、引数が再代入されないときだけ、引数の呼び出しを解決済みとする。core は辺を足さない（その場の関数の中は呼び出し元の関数として既に見ている）。UI は、補助関数の本文に呼び出しから入るときに、引数をその呼び出しが渡したその場の関数に frame で結び、その関数の本文だけをたどる（呼び出し元ごとに区別する。全呼び出し元の和集合にはしない） | 1つでも不明なら未解決のまま（安全側）。和集合にすると、届かない Action まで解決済みの到達先になり、通らない契約の不足を生む（2026-12-16 のレビューの指摘を受けてユーザーが決定） |
| jotai の書き込み atom | `jotai` の `useSetAtom(A)` の戻り値、または `useAtom(A)` の配列分割代入の2番目を、`A` が同じプロジェクトの const で `jotai` の `atom(null, その場の関数)` のときだけ `local-state` とする。write 関数の本文の呼び出しは、write の引数の `get`・`set` か、共通の許可リストで確かめなくてよいと判定される呼び出しに限る | 名前（addMessage など）では許さない |
| jotai の get・set の相手 | write の本文の `get(X)`・`set(X, v)` は、X が同じプロジェクトの const で、`jotai` の `atom(関数でない初期値)`（primitive atom）として宣言されたものに限る | 派生 atom を `set` するとその write 関数が走り、Action や `fetch` が隠れうる。`systemMessageActionsAtom` は primitive の `systemMessagesAtom` だけを触るので効果は落ちない |
| jotai の write の中の `ulid()` | `systemMessageActionsAtom` の write は `get`・`set` のほかに `ulid()`・`Date.now()`・`Array.prototype.filter` を呼ぶ。`Date` と `Array` は既存の `PURE_LIBRARY_TYPES` で許される。`ulid` パッケージの `ulid` を共通の許可リストに足す（import 元と node_modules の宣言で判定する） | 「write の本文が set だけ」を文字どおりに取ると、主な対象の `useSystemMessageActions` が解決しない（2026-12-16 に依頼元のセッションが「足す」と判断。足すのは `ulid` の書き出し `ulid` だけで、`monotonicFactory` など同じパッケージのほかの書き出しには広げない。`Date.now` の今の扱い（`PURE_LIBRARY_TYPES`）も確かめ、判定がばらつかないようにする。反例のテスト（別のパッケージの同じ名前の `ulid`、`monotonicFactory`）を付ける） |
| 変えないもの | `SURFACE_RULE_DIGEST`（`surfaceProjection.ts`）、inventory の `extractorVersion`、`surface-migration.json`、生成物の手での編集 | 規則の digest が変わると `checkSurfaceState` が「移行時に固定したUI必須化の規則が変わっています」で止まる。移行記録の変更は承認があっても拒否される |
| 実装の担い手 | 各 Batch を Codex ハーネス（`.claude/rules/codex-harness.md`）で実装する。台帳の書き直し（`pnpm e2e:ledger:update`・`rebaseline`）と、件数の記録、ユーザーへの承認の依頼はオーケストレータが行う | 要件定義書の criteria から作る実装ではなく、開発用ツールの変更で、受け入れ基準（テスト）を具体的に書ける |

### 保留が減るだけなら承認は要らないか（コードでの検証）

- core の `checkBaseline`（`baseline.ts`）が出すのは次の3つ。
  - `NEW_PENDING_ITEM`: 比較元に無い現在のキー
  - `MISSING_BASELINE_ITEM`: 保存した head に無い現在のキー
  - `STALE_BASELINE_ITEM`: 現在に無い保存済みのキー
- 件数が減る変更では、`pnpm e2e:ledger:update` で `pending-baseline.json` を書き直せば後ろの2つは消える。`NEW_PENDING_ITEM` は出ない。
- UI の `checkSurfacePending` が拒否するのは次の3つだけで、消えたキーは何も求めない。
  - `comparePending` の added
  - 移行記録の変更（`assertSurfaceMigrationUnchanged`）
  - 保存と観測の食い違い（`assertSavedPending`）
- `retiredKeys` は初期移行（`buildSurfaceMigrationRecord`）でしか書かない。通常の更新では `surface-migration.json` は変えない（変えると拒否される）。
- 以上から、**キーの集合が部分集合になるかぎり、移行記録も承認も要らない**。
- ただし、件数が減っても新しいキーが生まれる場合が次のとおりある。
  1. UI の unresolved-binding のキーには `bindingDigest` が入る（`surfaceMigration.ts` の `surfacePendingKey` 42行）。`bindingDigest` は、各分岐の flow・resolution の種類・targetIds・構文の hash から作る（`callbackResults.ts` 111〜119行）。1つの surface に未解決が2件以上あって、そのうち1件だけ解決した場合や、解決で flow や targetIds が増えたのに別の未解決が残る場合は、残りのキーが新しくなる。main には未解決が2件以上の surface が5件（11項目）ある。
  2. 第2段でフックの中や引数の関数の本文をたどるようになると、そこにある未知の呼び出しが新しい `SURFACE_CALLBACK_*` の診断になる。
  3. `.map` や Button の子を読むようになると、その下の描画の診断（新しい mountSiteIds を持つキー）が増えうる。さらに、操作を持つ子があれば新しい surface ができる。新しい surface には契約が要り、deficiency は承認があっても拒否される。
  4. core の anchor の `occurrence` は（所有関数・コード・構文 hash）ごとの連番（`diagnosticAnchors.ts`）。同じ構文の呼び出しが同じ関数に2つあって片方だけ解決すると、残りの連番がずれうる（まれ）。
- `pnpm e2e:ledger:update` は HEAD と比べて増えたキーを拒否する（`ledgerRefresh.ts` の `checkBaseline` と `checkSurfacePending`）。そのため、増えた Batch では `pnpm e2e:ledger:rebaseline --base <Batch 開始時の HEAD>` で書き出す。

## 前提条件

- 要件定義書: なし（開発用ツールの変更。criteria は無い）
- 台帳と fixture: 契約・シナリオ・fixture は変えない。生成物（`inventory.generated.json`・`pending-baseline.json`・`surface-pending.json`、変わる場合は `legacy-tests.generated.json`）は各 Batch の「台帳の書き直し」の Step でコマンドで更新する。新しい surface が出て契約が要る場合は、その Batch で止めてユーザーに相談する
- リモートの DB への適用: なし
- ゲートの区切り: Batch ごと（依頼の指示。scripts/e2e を変えるので毎回全件の検査になり、1回45分前後かかる）。Batch 1〜3（生成物が変わらない）は、ハーネスの最後のラウンドで通したゲートと締めのゲートの入力が同じ（その後に変更が無い）ときは、締めでは流し直さず、そのラウンドの receipt を使う。`/review-diff` の指摘で直したら締めで流し直す
- ハーネスのラウンドのゲート（Batch 4〜8）: 抽出器を変える Batch では、ラウンドのゲートを `pnpm check`・`pnpm typecheck`・その Batch の vitest・`pnpm test:e2e-tools` にする。`codex-harness.md` の Step 5（`pnpm quality:changed`）から外れる理由: 抽出器を変えると、生成物を書き直すまで静的台帳検査が `STALE_ARTIFACT`（保存した一覧と観測の食い違い）と承認の無い追加で必ず止まる。生成物の書き直しと承認はオーケストレータの仕事で Codex は直せないため、`quality:changed` をラウンドで回すと毎回3ラウンドを使い切る。`quality:changed` は、台帳を書き直したあとの Batch の締めで、オーケストレータが（増えた項目があればローカルの承認を渡して）1回流す
- 比較元: 作業開始時の main `673fe8ed`。各 Batch の開始時の HEAD を Review Checkpoint の `--base` に使う
- 環境: Codex には `.env*` を読ませない。DB や外部サービスにも接続させない（`codex-harness.md` の「制約」の1行を必ず入れる）
- ハーネス起動前に `.claude/harness/models.json` のモデルの世代を確かめる（`codex-harness.md`。2026-12-16 に確認済み: sol 6.2・terra 6.1・Claude Opus/Sonnet 5.5 が最新）

---

## 台帳の書き直しと記録の手順（各 Batch で使う）

`/exec-plan` では読み飛ばされる補足の節。Batch 4〜8 の「台帳の書き直し」の Step は、この手順で進める。

1. Codex の実装と、その Batch のテストが通ったあとに、オーケストレータが `pnpm e2e:ledger:update` を実行する。
2. update が増えたキーを理由に止まった場合（`不足を増やす更新はできません`、または `SurfacePendingSubsetError`）は、`pnpm e2e:ledger:rebaseline --base <Batch 開始時の HEAD の完全な SHA>` で書き出す。Batch 2 以降は、出力の `approvalRequest` に digest と増えた項目が出る。
3. 件数を数えて、下の「保留の件数の記録」の表に書く。

   ```bash
   node -e "
   const c=require('./e2e/ledger/pending-baseline.json').items,u=require('./e2e/ledger/surface-pending.json').items;
   const t=(a)=>a.reduce((m,i)=>{const k=i.category+':'+(i.code??'');m[k]=(m[k]||0)+1;return m},{});
   console.log(JSON.stringify({core:t(c),ui:t(u)},null,1))"
   ```

4. surface の ID が変わっていないかを確かめる。

   ```bash
   node -e "
   const {execFileSync}=require('child_process');
   const ids=(s)=>new Set(JSON.parse(s).surfaceAnalysis.bindings.map((b)=>b.id));
   const before=ids(execFileSync('git',['show','HEAD:e2e/ledger/inventory.generated.json'],{encoding:'utf8',maxBuffer:1<<28}));
   const after=ids(require('fs').readFileSync('e2e/ledger/inventory.generated.json','utf8'));
   console.log({removed:[...before].filter((i)=>!after.has(i)),added:[...after].filter((i)=>!before.has(i))})"
   ```

   - `removed` があれば、`git grep -n "<古い ID>" -- e2e src scripts` で参照（`e2e/ledger/contracts/`・`scenarios/`・`exceptions.json`・`impact-rules.json`・spec の tag）を探す。抽出器の変更で ID が変わった原因を直す。site の名前や locator を変える変更は、この計画の範囲では起こさない。
   - `added` があれば、新しい surface に契約が要る（deficiency）。承認では通らないので、**作業を止めてユーザーに相談する**（契約とテストを足すか、その変更を外すか）。
5. 増えた項目（`approvalRequest.core`・`surface`）が1件でもあれば、**その Batch で増えた項目の一覧と digest をユーザーに見せて承認を取る**。承認が出たら、ローカルのゲートを回すときだけ、そのシェルで `E2E_LEDGER_REBASELINE_APPROVAL='[{"digest":"<digest>","note":"Batch N"}]'` を渡す（Batch 1〜2 の前は今の形）。承認が出なければ、増えた原因（上の検証の1〜4）を直す。
6. 生成物の差分を `git diff --stat e2e/ledger` で確かめる。生成物は手で編集しない。

---

## Batch 1: 承認を「増えた集合の digest の配列」にする（ゲートの判定）

ゲートの判定を新しい形に作り直す。抽出器は変えないので、保留の件数は変わらない。

### Step 1-1. 承認の形と digest

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/ledgerRebaseline.ts`、`scripts/e2e/ledgerRebaseline.test.ts`
- 変更内容:
  - `approvalSchema` を `z.array(z.strictObject({ digest: /^[a-f0-9]{64}$/, note: z.string().max(200).optional() }))` にする。空配列は承認なし（missing）、digest の重複はまとめて受け入れる。
  - `pendingAdditionsDigest({ core: string[], surface: string[] })` を足す（決定事項の式。キーは昇順にそろえる）。
  - `verifyLedgerRebaselineApproval(additions, raw)` を足す。増えた項目が0件なら何もしない。`raw` が空なら `missing`、JSON かスキーマが不正なら `invalid`、配列に digest が無ければ `unmatched` として、`LedgerRebaselineApprovalError` を投げる。
  - `LedgerRebaselineApprovalError` に `reason` と `request`（`entry: { digest, note: '' }`・`core`・`surface`）を持たせる。メッセージに承認の値を入れない。

### Step 1-2. UI の比較から照合を外し、明示した経路だけ増えた項目を返す

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/surfaceMigration.ts`、`scripts/e2e/surfaceGate.ts`、`scripts/e2e/surfaceReceipt.ts`、`scripts/e2e/ledgerRefresh.ts`
- 変更内容:
  - `checkSurfacePending({ base, head, current, allowDiagnostics? })` から `rebaseline` の引数を外す。
    - 移行記録の不変を確かめる。
    - 増えた deficiency があれば `SurfacePendingSubsetError` を投げる。
    - `allowDiagnostics` が true でないときは、増えたキーがあれば今までどおり `SurfacePendingSubsetError` を投げる（既定は fail-closed）。
    - 保存と観測の一致（`assertSavedPending`）を確かめる。
    - `allowDiagnostics: true` のときだけ、増えた非 deficiency の項目（`addedDiagnostics`）を返す。
  - `allowDiagnostics: true` を渡すのは、`checkSurfaceState` の通常の経路（末尾の `checkSurfacePending`）と、`surfaceReceipt.ts` の `assertSurfaceReceipt` の比較の経路の2か所だけ。`checkSurfaceState` は `{ receipt, addedDiagnostics }` を返し、受領証には混ぜない。
  - 次の経路は指定しない（増えたら投げる）: `ledgerRefresh.ts` 173行の update、`surfaceGate.ts` 250行の `checkHistoricalMigration`、`surfaceReceipt.ts` 109行の push-bootstrap、180行の approved-bootstrap-origin。
  - `assertSurfaceReceipt` は、比較元と head に保存した `surface-pending.json` と `pending-baseline.json` から増えた集合を求め、Step 1-1 の照合を呼ぶ。

### Step 1-3. 静的ゲートで core と UI をまとめて照合する

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/staticGate.ts`
- 変更内容:
  - `acceptApprovedDiagnostics`（161〜195行）を、増えた source-diagnostic のキーを集める処理に置き換える。
  - UI の検査（`checkSurfaceState`）が終わったあとに、core の追加と UI の `addedDiagnostics` をまとめて `verifyLedgerRebaselineApproval` に渡す。一致すれば core の該当する `NEW_PENDING_ITEM` を issues から外す。
  - 一致しないときは承認のエラーを投げる。core にほかの issues があれば、`StaticCoreIssuesError(issues, 承認のエラー)` で包み、core の結果を証跡から落とさない。
  - deficiency の `NEW_PENDING_ITEM` は承認に関係なく issues に残す。bootstrap の経路は今までどおり承認を渡さない。

### Step 1-4. テスト

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/ledgerRebaseline.test.ts`（書き直し）、`scripts/e2e/githubEventStatic.test.ts`（540〜565行の承認のテスト）、`scripts/e2e/surfaceReceipt.test.ts`（必要なら）、`scripts/e2e/staticGate.test.ts`（必要なら）
- Codex に渡す受け入れ基準:
  - 足すテスト
    - 承認なしで UI の診断が増えたら、reason が missing の `LedgerRebaselineApprovalError` になり、`request.entry.digest` と増えた項目が入っている。
    - 配列に一致する digest があれば受け入れる。ほかの PR の要素が前後に並んでいても受け入れる。
    - base と head の SHA だけが違う2つの入力で、digest が同じになる（push で無効にならない）。
    - 増えた集合が1件違うと digest が変わり、reason が unmatched で拒否する。
    - 古い形の `{base, head, pendingDigest, baselineDigest}` は reason が invalid で拒否する。空配列は reason が missing になる。digest の重複は1つにまとめて受け入れる。
    - `checkSurfaceState` の受領証（`migrationReceipt`）と静的レポートに、増えた項目の一覧が混ざらない。
    - note は照合に影響しない。
    - 保留が減るだけ（増えた項目が0件）なら、変数が未設定でも不正な値でも通る。
    - core の source-diagnostic の追加と UI の診断の追加を1つの digest で承認できる（`githubEventStatic.test.ts` の push の場合）。
  - 守る否定のテスト（既存のものを新しい形で残す）
    - 指定しない4経路（update・`checkHistoricalMigration`・push-bootstrap・approved-bootstrap-origin）では、承認が一致していても増えた診断を拒否する（経路ごとに1本）。
    - 承認が一致しても、比較元に無い deficiency（UI・core とも）は拒否する。
    - 承認が一致しても、移行記録の変更は拒否する。
    - 承認と保存が一致しても、現在の観測と違えば拒否する。
    - push-bootstrap と初期移行の経路では、承認で追加を許さない。

### Review Checkpoint: Batch 1

- [ ] この Batch のテストがすべて通る（`pnpm exec vitest run --config scripts/e2e/vitest.config.ts --maxWorkers=2 scripts/e2e/ledgerRebaseline.test.ts scripts/e2e/githubEventStatic.test.ts scripts/e2e/surfaceReceipt.test.ts scripts/e2e/staticGate.test.ts`）
- [ ] 保留の件数が変わっていない（`pnpm e2e:ledger:check --base <Batch 開始時の HEAD>` が通る）
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [ ] `/review-diff` 実行（ファイル数 > 5 or 変更行数 > 100 の場合）
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 2: 承認を頼むための出力・CI・文書

### Step 2-1. 失敗の証跡に承認の依頼を出す

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/staticLedgerFailure.ts`、`scripts/e2e/ledgerCheck.test.ts`、`scripts/e2e/ci.ts`、`scripts/e2e/ciDiagnostics.ts`、`scripts/e2e/ciDiagnostics.test.ts`、`scripts/e2e/ciCli.test.ts`
- 変更内容:
  - `recordStaticLedgerFailure` で、`LedgerRebaselineApprovalError` の `reason` と `approvalRequest` を `static-gate.json` に書く。`StaticCoreIssuesError` に包まれていても書く。
  - 標準エラーの1行 JSON には `failure`・`reason`・`digest`・増えた件数を出す。
  - `ci.ts` の catch で、`createCiFailure` に `ledgerApproval`（スキーマで検証した `approvalRequest`）を渡し、`failure.json` に載せる。あわせて、ジョブのログにも `entry` の JSON を1行出す。
- Codex に渡す受け入れ基準:
  - `ledgerCheck.test.ts` の「承認の不一致を専用コードで報告し、承認値は表示しない」（170行）を新しい形に直す。報告に `approvalRequest.entry.digest` があり、承認の値は報告にも標準エラーにも出ない。
  - 198行の「UI側の失敗でも、先に見つけたcore側の不一致を証跡に残す」が通る。
  - `ciDiagnostics.test.ts` に、承認の依頼が `failure.json` に載ることと、スキーマに合わない値は載らないことを足す。

### Step 2-2. 書き出しコマンドと pre-push

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/ledgerRefresh.ts`、`scripts/e2e/ledgerSurfaceRefresh.test.ts`、`scripts/pre-push-check.mjs`
- 変更内容:
  - `rebaseline` の戻り値から `base`・`pendingDigest`・`baselineDigest`・`reviewRequired` を外す（206〜218行）。代わりに `approvalRequest`（比較元と書き出した一覧から求めた `entry`・`core`・`surface`）を返す。コメント「承認は、コミット後の head で組み立てる」を消す。
  - `pre-push-check.mjs` の承認の警告（111〜117行）に、`report.approvalRequest.entry` の JSON と増えた件数を表示し、「管理者が repo variable の配列に足す」と案内する。`HINTS.NEW_PENDING_ITEM` は deficiency 向けの文言のままにする。
- Codex に渡す受け入れ基準:
  - `ledgerSurfaceRefresh.test.ts` の rebaseline のテスト（555・627行付近）が新しい戻り値を確かめる。
  - deficiency が増えると書き出さずに止まる（601・665・678・711行付近の否定のテスト）。

### Step 2-3. CI の定義と文書

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `.github/workflows/test.yml`、`docs/testing/e2e-surface.md`、`docs/testing/e2e-ledger-howto.md`
- 変更内容:
  - `test.yml` の4か所の `E2E_LEDGER_REBASELINE_APPROVAL` の受け渡しは変えない。最初の箇所（38行）に、値は承認の配列で、増えた集合の digest と照合することをコメントで書く。
  - `e2e-surface.md` の「台帳の作り直し」（55〜96行）を書き直す。
    - 承認の形と digest の意味
    - 比較元と増えた集合
    - push や main の取り込みでは、増えた集合が変わらない限り無効にならないこと（先にマージされた PR と同じキーを足していた場合や、main 側の変更で `bindingDigest` が変わった場合は、新しい `entry` が出るので登録し直す）
    - 空にするときは変数を削除すること。note に PR 番号を書くこと
    - repo variable の移行の順番（決定事項）
    - nuqs の `shallow: false` を許す理由
    - 複数の PR を同時に登録できること
    - 失敗の証跡（`static-gate.json`・CI の `failure.json`・ログ）から `entry` を写して repo variable の配列に足す手順
    - 取り込み後の push の実行が通ったら、その要素を消すこと
    - 承認があっても拒否するもの
    - 減るだけなら承認も移行記録も要らないこと
    - `bindingDigest` などで件数が減っても増えた項目が出うること
    - inline の tsx で承認を組み立てる手順は消す
  - `e2e-ledger-howto.md` の手順4（294〜306行）とエラーコード早見表（`UI_SURFACE_PENDING_ADDED`・`LEDGER_REBASELINE_APPROVAL_MISMATCH`・`NEW_PENDING_ITEM`）を新しい扱いに直す。

### Review Checkpoint: Batch 2

- [ ] この Batch のテストがすべて通る（`ledgerCheck.test.ts`・`ciDiagnostics.test.ts`・`ciCli.test.ts`・`ledgerSurfaceRefresh.test.ts` を上と同じ vitest のコマンドで実行する）
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [ ] `/review-diff` 実行（必須。ファイル数 > 5）
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 3: 第1段 — 許可リストを共通の場所へ移す（振る舞いは変えない）

### Step 3-1. 共通の許可リストを切り出す

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/extractors/trustedCalls.ts`（新設）、`scripts/e2e/extractors/callbackAdapters.ts`
- 変更内容:
  - 決定事項の「共通の許可リスト」の関数を `createTrustedCalls(context, index)` に移す。`callbackAdapters.ts` はそれを使うだけにする。
  - 振る舞いは変えない。判定の追加・`packages` の追加はしない。
- Codex に渡す受け入れ基準:
  - 既存の extractors のテストがそのまま通る（テストの変更なし）。
  - `pnpm e2e:ledger:update` で生成物が変わらない（`git diff --exit-code e2e/ledger`）。
- レビューでは `git diff --color-moved` で移動と変更を分けて読む。

### Review Checkpoint: Batch 3

- [ ] 既存のテストが通る（`pnpm test:e2e-tools`）
- [ ] 生成物が変わらない
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [ ] `/review-diff` 実行（`git diff --color-moved` を添える）
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 4: 第1段 — 確かめなくてよい呼び出しを core と UI で許す

### Step 4-1. 新しい判定

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/extractors/trustedCalls.ts`
- 変更内容:
  - `packages` に `nuqs`（`/node_modules/nuqs/`）を足す。
  - 新しい判定 `trustedKind(call)` を足す。返す値は `local-state`・`query-cache`・`pure`・`event`・`focus`・`undefined`。
    - local-state: `useState`・`useOptimistic`・nuqs のセッター。関数の引数はその場の関数に限る。
    - local-state の作成: `useState`・`useOptimistic` の呼び出しそのもの。関数の引数がすべてその場の関数のとき。
    - event: SyntheticEvent の `preventDefault`・`stopPropagation`（決定事項の条件）。
    - focus: ref の `focus`・`blur`（決定事項の条件。型引数・ref の渡し先・メソッドの宣言）。

### Step 4-2. core と UI から使う

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/extractors/dependencies.ts`、`scripts/e2e/extractors/callbacks.ts`、`scripts/e2e/extractors/dependencies.test.ts`、`scripts/e2e/extractors/callbackPureCalls.test.ts`
- 変更内容:
  - `dependencies.ts` の `inspectCall` の `externalImplementation` の判定（267行）のあと、`UNRESOLVED_CALL`（280〜284行）の手前で、`trustedKind(call)` が値を返したら診断を出さずに返す。
  - `callbacks.ts` の `walkCall` で、`event`・`focus` を `local-state` と同じく打ち切る（460行）。`ref.current?.focus()` の `?.` の受け手の chase（400〜422行）より前に判定し、`SURFACE_CALLBACK_CALL_UNKNOWN` を出さないようにする。
- Codex に渡す受け入れ基準:
  - 足すテスト（`dependencies.test.ts`）
    - `useState(() => init)` と `setX((prev) => prev + 1)` に UNRESOLVED_CALL を出さない。
    - `useOptimistic(state, (s, a) => …)` と `addOptimistic(x)` に UNRESOLVED_CALL を出さない。
    - `useState(makeInit)`（識別子で渡した関数）は、UI 側で unresolved のまま（core は以前どおり診断しない）。
    - `(event: React.FormEvent) => { event.preventDefault(); event.stopPropagation(); }` に UNRESOLVED_CALL を出さない。
    - fixture の `node_modules` に置いた自作の型 `{ preventDefault(): void }` を引数に取る関数の `x.preventDefault()` は、UI 側で unresolved のまま（core は以前どおり診断しない）。
    - `const ref = useRef<HTMLInputElement>(null); ref.current?.focus(); ref.current?.blur();`（ref は `<input ref={ref} />` にだけ渡す）に UNRESOLVED_CALL を出さない。
    - 次の場合も core は以前どおり診断しない（依存は辺で追う）。UI 側（`callbackPureCalls.test.ts`）では unresolved になることを確かめる。
      - `useRef` ではない const の object の `.current.focus()`
      - `ref.current` に書き込みのある場合
      - `useRef<Pick<HTMLElement, 'focus'>>` で、ref を子のコンポーネントに渡し、子が `useImperativeHandle(ref, () => ({ focus: () => action() }))` とする場合
      - ref を小文字のタグ以外（コンポーネント）の `ref` 属性に渡す場合
  - 足すテスト（`callbackPureCalls.test.ts`）
    - onClick の中の `event.preventDefault()`・`ref.current?.focus()`・nuqs の `setParams({ q })`（fixture の `node_modules/nuqs/index.d.ts`）・`useOptimistic` のセッターが `local` になる。
    - 同じ名前の `useQueryStates` を `other-package` から import した場合は `unresolved` になる。
  - 守る否定のテスト
    - `callbackPureCalls.test.ts` の「遷移を起こしうる標準の型のメソッドは確定しない」（`location.assign`、86行付近）。
    - 「ramda以外のisNilやフォームの外のresetは…扱わない」（93行付近）。
    - 「名前で渡した関数は…確定しない」（77行付近）。
    - `dependencies.test.ts` の「動的local call・外部型のcallback・未解決importを確定扱いしない」（210行。`src/callbacks.ts` の5件と `src/dynamic.ts` の3件、計8件）が変わらない。
    - `callbackFormSubmit.test.ts`・`callbacks.test.ts` の `handleSubmit`・`router.push` の既存のテストが変わらない。

### Step 4-3. 台帳の書き直し

- [x] 完了

- 「台帳の書き直しと記録の手順」の1〜6を実行する。
- 見込み: core の UNRESOLVED_CALL のうち、useState・useOptimistic・useReducer 以外の配列分割代入（約16件）、`preventDefault`（34件）、`stopPropagation`（4件）、`ref.current`（1件）が減る。UI は nuqs と focus の分が減る。
- 増えた項目があれば、ユーザーの承認を取る。

### Review Checkpoint: Batch 4

- [ ] 足したテストと守る否定のテストが通る（`dependencies.test.ts`・`callbackPureCalls.test.ts`・`callbacks.test.ts`・`callbackFormSubmit.test.ts`・`callbackQueryCache.test.ts`）
- [ ] `pnpm test:e2e-tools` 通過（`trustedCalls.ts` は extractors 全体から使われる）
- [ ] 保留の件数を記録し、surface の ID の変化が無いことを確かめた
- [ ] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過（増えた項目があれば、承認を渡す）
- [ ] `/review-diff` 実行
- [ ] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 5: 第1段 — 描画の読み取り（その場の配列・Button の子・error.tsx の reset）

### Step 5-1. その場の配列リテラルの `.map`

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/extractors/surfaceArrayMap.ts`、`scripts/e2e/extractors/surfaces.ts`、`scripts/e2e/extractors/surfaceArrayMap.test.ts`
- 変更内容:
  - `prove` で、受け手が `ArrayLiteralExpression`（括弧・型アサーションを外したもの）のときは、`receiverLiteral` を通さずにそのリテラルを使う。要素の条件・16件以下・callback と key の条件は今と同じにする（緩めない）。
  - 戻り値の `receiver` は `[]` にする（surfaces.ts 529・539行の site の名前は `array:map:[]` になる）。
- Codex に渡す受け入れ基準:
  - その場の `[{ id: 'a' }, { id: 'b' }].map(({ id }) => <Item key={id} />)` と `['a', 'b'].map((id) => <Item key={id} />)` で、key ごとの site ができ、`SURFACE_UNRESOLVED_RENDER_VALUE` が出ない。
  - 次の場合は今までどおり未解決（key の条件を緩めない）。
    - `[{ id: 'a' }].map((item) => <Item key={item.id} />)`（識別子の引数で要素が object）
    - 要素に spread がある、key が重複する、17件以上、block 本文の callback
  - import した配列の `.map`、引数や取得したデータの `.map` は未解決のまま（範囲外）。
  - 既存の識別子の受け手のテストで、site ID が変わらない。

### Step 5-2. loading が動的な Button の子を読む

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/extractors/surfaces.ts`、`scripts/e2e/extractors/surfaces.test.ts`
- 変更内容: `isLoadingDisabled`（961行）を、loading が無い・リテラルの false・リテラルでない（動的）のときに子を読む条件に変える。リテラルの true（と値の無い `loading` 属性）は今のまま読まない。
- Codex に渡す受け入れ基準:
  - `loading={isPending}` の Button の子を読み、`SURFACE_UNRESOLVED_CHILDREN` が出ない。
  - `loading` と `loading={true}` では今のまま子を読まない。
  - onClick を loading 中に止める扱い（`suppressesClickWhileLoading`、921〜929行）は変えない。

### Step 5-3. error.tsx の reset を local と扱う

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/extractors/surfaces.ts`（1040〜1050行のルートの supply）、`scripts/e2e/extractors/surfaceProps.ts`、`scripts/e2e/extractors/callbacks.ts`、`scripts/e2e/extractors/callbacks.test.ts`
- 変更内容:
  - entry が `error:` か `global-error:` のルートで、default export の関数の第1引数が object の分割代入のとき、プロパティ名が `reset` の値だけを、`{ kind: 'runtime-local', name: 'reset' }` として supply に載せる。
  - `chase` がその値に届いたら、`trace.omitted` と同じ扱いで local にする（issue・targetIds・flow を足さない）。
- Codex に渡す受け入れ基準:
  - error ルートの `({ reset }) => <RouteError onRetry={reset} />`（props 経由で子の onClick に届く場合も）が `local` になる。global-error も同じ。
  - page ルートや、error ルートの子のコンポーネントが受け取る `reset` という名前の props の値（ルートの第1引数から来ていないもの）は `unresolved` のまま。
  - error ルートの `({ error })` の値を呼ぶ形は `unresolved` のまま。
  - error ルート以外の既存の surface の `bindingDigest` が変わらない（既存の fixture の値を比べる）。

### Step 5-4. 台帳の書き直し

- [x] 完了

- 「台帳の書き直しと記録の手順」の1〜6を実行する。
- 特に、手順4の `added`（新しい surface）を必ず確かめる。その場の配列と Button の子の下に操作があると、新しい surface と契約不足ができる。その場合は止めてユーザーに相談する。
- 見込み: error.tsx の CALLBACK_UNKNOWN 3件、UNRESOLVED_CHILDREN 1件、その場の配列の分の RENDER_VALUE が減る。loading.tsx の map が解決すれば SITE_AMBIGUOUS も一緒に減る。

### Review Checkpoint: Batch 5

- [x] 足したテストと既存のテストが通る（`surfaceArrayMap.test.ts`・`surfaces.test.ts`・`callbacks.test.ts`・`surfaceLocalProps.test.ts`）
- [x] `pnpm test:e2e-tools` 通過
- [x] 保留の件数を記録し、surface の ID の変化を確かめた（追加があれば相談済み）
- [x] `pnpm check` 通過
- [x] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 6: 第2段 — jotai の書き込み atom

### Step 6-1. jotai の書き込み atom

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/extractors/trustedCalls.ts`、`scripts/e2e/extractors/callbackJotai.test.ts`（新設）
- 変更内容:
  - `packages` に `jotai`（`/node_modules/jotai/`）と、確認の結果しだいで `ulid`（`/node_modules/ulid/`）を足す。
  - 決定事項の「jotai の書き込み atom」と「jotai の get・set の相手」の条件で、`local-state` を返す。
  - core は `useSetAtom(...)` の戻り値をすでに外部の実装として扱っているので、振る舞いは変えない。
- Codex に渡す受け入れ基準:
  - `const a = atom<string[]>([]); const w = atom(null, (get, set, v: string) => { set(a, [...get(a), v]); });` を `useSetAtom(w)` で取り、onClick から呼ぶと `local` になる。`useAtom(w)` の2番目でも同じ。
  - 次の場合は `unresolved` のまま。
    - write の中でプロジェクトの関数・Action・`fetch` を呼ぶ
    - write の中で派生 atom（`atom(null, …)` や `atom((get) => …)`）を `set`・`get` する
    - write が識別子（その場の関数でない）
    - `atom(read, write)`（第1引数が null でない）
    - `atom` を `other-package` から import している
    - atom が `let`
    - atom を別ファイルで再代入している
  - `ulid` を許す場合: `ulid()` と `Date.now()` を含む write が `local` になる。同じ名前の `ulid` を自作した場合は `unresolved` のまま。

### Step 6-2. 台帳の書き直し

- [x] 完了

- 「台帳の書き直しと記録の手順」の1〜6を実行する。

### Review Checkpoint: Batch 6

- [x] 足したテストと守る否定のテストが通る
- [x] `pnpm test:e2e-tools` 通過
- [x] 保留の件数を記録し、surface の ID の変化を確かめた
- [x] `pnpm check` 通過
- [x] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過（Batch 7 の締めで、比較元 94d2eadb でまとめて流した。8069132f7fb9）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [x] レビュー通過後にコミット作成

## Batch 7: 第2段 — フックの戻り値と、useCallback・useEffectEvent

### Step 7-1. フックの戻り値をたどる補助

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/sourceIndex.ts`（または新設の `scripts/e2e/hookReturnValue.ts`）、そのテスト
- 変更内容:
  - `resolveNode` 本体は変えない。BindingElement を受け取り、決定事項の「フックの戻り値」の条件をすべて満たすときだけ、return の object literal の該当プロパティの値の式を返す補助 `hookReturnValue(binding)` を足す。
- Codex に渡す受け入れ基準:
  - `const { save } = useThing()` で、`useThing` が `return { save }`（shorthand）または `return { save: doSave }` を返すとき、`save` の値の式が返る。
  - 次の場合は `undefined` を返す。
    - return が2つ以上ある
    - spread を含む
    - 計算キーがある
    - `let` の分割代入
    - ネストした分割代入
    - 既定値付き
    - return が object literal でない
    - フックが node_modules にある
    - 引数（ParameterDeclaration）の分割代入（`function C({ onSave })`）
  - `actions.test.ts`・`database` 系・`routes.test.ts`・`apis` 系の既存のテストが変わらない。

### Step 7-2. useCallback と useEffectEvent

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/extractors/reactMemoCallbacks.ts`、`scripts/e2e/extractors/reactMemoCallbacks.test.ts`、`scripts/e2e/extractors/dependencies.ts`、`scripts/e2e/extractors/trustedCalls.ts`（または `callbackAdapters.ts`）、`scripts/e2e/extractors/callbacks.ts`、`scripts/e2e/extractors/callbacks.test.ts`
- 変更内容:
  - core: `isDirectReactHook` の名前に `useEffectEvent` を足し、`fromDeclaration` で `useEffectEvent(その場の関数)`（1引数）を `useCallback` と同じに扱う。ID は `callback:useEffectEvent:<名前>` にする。既存の useCallback の ID は変えない。
  - core: `target` は、分割代入の識別子を `hookReturnValue` でフックの中の const までたどる。その const が useCallback・useEffectEvent なら、その callback を返す（`addMessage(...)` → `useSystemMessageActions/callback:useCallback:addMessage` の calls の辺）。
  - UI: `react` の `useCallback(その場の関数, deps)` と `useEffectEvent(その場の関数)` を、`chase` でその関数への別名として扱う（決定事項「UI の useCallback」。確認の結果しだい）。フックの戻り値も `hookReturnValue` で同じようにたどる。
- Codex に渡す受け入れ基準:
  - `reactMemoCallbacks.test.ts`
    - `useEffectEvent` が useCallback と同じく calls の辺になる。
    - `other-package` の `useEffectEvent`、2引数の `useEffectEvent`、識別子を渡した `useEffectEvent(fn)` は扱わない。
  - `dependencies.test.ts`
    - フックの中の useCallback を分割代入して呼ぶと、その callback への辺ができて UNRESOLVED_CALL が出ない。
    - 210行の8件は変わらない。
  - `callbacks.test.ts`
    - useCallback・useEffectEvent で包んだ onClick のハンドラが Action に解決する。
    - フックが返したハンドラが Action に解決する。
    - `useCallback(handler, [])`（識別子を渡す）は今の解決の仕方（handler の解決）に従い、包みを外した結果と同じになる。外せない場合は未解決のまま。

### Step 7-3. 台帳の書き直し

- [x] 完了

- 「台帳の書き直しと記録の手順」の1〜6を実行する。
- フックの中を新しくたどるので、UI の `SURFACE_CALLBACK_*` が増える見込みがある（決定事項の検証の2）。増えた項目の一覧と digest をユーザーに見せて承認を取る。
- 結果: フックの中の計算だけの呼び出し（`Math.round`・`new URL`）が新しく表に出たので、標準の `Math`・`URL` を許可リストに足した（ユーザー承認）。
- 見込み: core の `object-binding-of use*`（useSystemMessageActions 22件ほか）と、その場の関数を渡した `useEffectEvent`（2件。`useMonthGesture.ts`・`useListReturnPosition.ts` は識別子を渡すので対象外）が減る。

### Review Checkpoint: Batch 7

- [x] 足したテストと守る否定のテストが通る（`reactMemoCallbacks.test.ts`・`dependencies.test.ts`・`callbacks.test.ts`・`actions.test.ts` ほか）
- [x] `pnpm test:e2e-tools` 通過
- [x] 保留の件数を記録し、surface の ID の変化を確かめた
- [x] `pnpm check` 通過
- [x] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過（比較元 94d2eadb で Batch 6 とまとめて。8069132f7fb9）
- [x] `/review-diff` 実行
- [x] 指摘修正
- [ ] レビュー通過後にコミット作成

## Batch 8: 第2段 — 同じファイルの呼び出し元が渡すその場の関数、文書、PR の承認の依頼

### Step 8-1. 呼び出し元の引数を集める

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/extractors/localParameterCallers.ts`（新設）、`scripts/e2e/extractors/localParameterCallers.test.ts`（新設）
- 変更内容: 引数の宣言（ParameterDeclaration）を受け取り、決定事項の「同じファイルの呼び出し元」の条件をすべて満たすときだけ、各呼び出し元がその位置に渡したその場の関数の一覧を返す。1つでも外れたら `undefined` を返す。
- Codex に渡す受け入れ基準:
  - export しない関数を2か所からその場の関数で呼ぶと、2つの関数が返る。
  - 次の場合は `undefined` を返す。
    - 1か所でも識別子や引数を渡している
    - 引数が足りない
    - spread で渡している
    - 関数が export されている
    - 値として渡されている（`items.forEach(run)` など）
    - 別ファイルから import されている
    - 引数が再代入される
  - 補助は次の2つに分けて export する（続きの #95 で、program 全体の参照や JSX の属性の供給へ広げるときに、(a) を差し替えるだけで済むようにするため。2026-12-16 ユーザー決定）。
    - (a) 参照の検査: 関数の参照がすべて同じファイルの直接の呼び出しで、export も値としての受け渡しも無いとき、呼び出しの一覧を返す。外れたら `undefined`。
    - (b) 引数の取り出し: 呼び出しの一覧と引数の位置を受け取り、各呼び出しがその位置に渡した式がすべてその場の関数のとき、その一覧を返す。外れたら `undefined`。
    - それぞれに、上の反例のうち該当するものを1件ずつテストする。

### Step 8-2. core と UI から使う

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `scripts/e2e/extractors/dependencies.ts`、`scripts/e2e/extractors/callbacks.ts`、`scripts/e2e/extractors/dependencies.test.ts`、`scripts/e2e/extractors/callbacks.test.ts`
- 変更内容:
  - core: `inspectCall` で、callee が引数の識別子で、Step 8-1 が一覧を返すときは、辺も診断も作らずに返す。
  - UI: 補助関数の呼び出し（`run(() => save())`）から本文に入るとき、frame に「引数の symbol → その呼び出しが渡したその場の関数」を結ぶ（`arrayItem` と同じ形）。本文の中の引数の呼び出しは、frame に結んだ関数の本文だけを今の frame で `walk` する。frame に無いときは未解決のまま。
- Codex に渡す受け入れ基準:
  - その場の関数から Action を呼ぶ2つの呼び出し元を持つローカルの補助関数で、UI の resolution が両方の Action の targetIds を持つ `resolved` になる。
  - core に UNRESOLVED_CALL が出ない。
  - 同じファイルの別のコンポーネントの中の呼び出し元が渡した関数が、そのコンポーネントの props を呼ぶ場合は `unresolved` のまま。
  - `callbackPureCalls.test.ts` の「名前で渡した関数は…確定しない」（77行付近）が通る。
  - `dependencies.test.ts` の210行の8件（`callbacks(callback, …)` は呼び出し元が無い）が変わらない。

### Step 8-3. 台帳の書き直し

- [x] 完了

- 「台帳の書き直しと記録の手順」の1〜6を実行する。増えた項目があればユーザーの承認を取る。

### Step 8-4. 文書の更新と PR の承認の依頼

- [x] 完了

- 満たす criteria: なし（準備）
- 対象ファイル: `docs/testing/e2e-surface.md`（「抽出で分かること」の、扱う書き方の段落）
- 変更内容: 第1段・第2段で扱うようになった書き方と、扱わない書き方（下の Issue 候補）を書く。nuqs の `shallow` の扱いも書く。
- そのあと、`git fetch origin` と main の取り込み（入っていなければマージ）のあとに、`pnpm e2e:ledger:check --base origin/main` を流す。`test-results/quality/static-gate.json` の `approvalRequest` を見て、main と比べて増えた項目が0件か、あるならその一覧と `entry` を、保留の件数の記録とあわせてユーザーに見せる。
- repo variable への登録はユーザー（管理者）が行う。エージェントは `gh variable set` を実行しない。

### Review Checkpoint: Batch 8

- [x] 足したテストと守る否定のテストが通る
- [x] `pnpm test:e2e-tools` 通過
- [x] 保留の件数を記録し、surface の ID の変化を確かめた
- [x] `pnpm check` 通過
- [ ] `pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow` 通過（ba6c374801f5 は旧 E2E の a11y の揺れ1件で落ちた。main を取り込んだあとの全件のゲートは、8ce89907b5d8 が旧 E2E chromium のシナリオ一覧の検索の揺れ2件、c606ad81c4c4 が前回の Storybook のサーバーの残り（ポート 6007）で落ちた。ユーザーの判断でローカルのゲートを止め、PR の CI で確かめる）
- [x] `/review-diff` 実行（最終 Batch は必須。diff-review-2026-12-16-8・9）
- [x] 指摘修正（和集合を呼び出し元ごとに直した。引数に渡した関数参照への辺を残した）
- [x] レビュー通過後にコミット作成

---

## 保留の件数の記録

各 Batch の「台帳の書き直し」で埋める（`/exec-plan` では読み飛ばされる補足の節）。

| 時点 | core deficiency | core UNRESOLVED_CALL | core UNRESOLVED_IMPORT | UI render-diagnostic | UI CALLBACK_UNKNOWN | UI NAVIGATION_UNKNOWN | 増えた項目（core / UI） | 承認 |
|------|----:|----:|----:|----:|----:|----:|----|----|
| main 673fe8ed | 49 | 494 | 1 | 278 | 53 | 13 | — | — |
| Batch 1 | 49 | 494 | 1 | 278 | 53 | 13 | 0 / 0（抽出器は変えていない） | 不要 |
| Batch 2 | 49 | 494 | 1 | 278 | 53 | 13 | 0 / 0 | 不要 |
| Batch 3 | 49 | 494 | 1 | 278 | 53 | 13 | 0 / 0（生成物の差分なし） | 不要 |
| Batch 4 | 49 | 439 | 1 | 278 | 51 | 13 | 0 / 3（2つの surface で一部が解決し、残りの `bindingDigest` が変わった） | 2026-12-16 ユーザー承認（Batch 4 開始時と比べた digest `9c86457c…`） |
| Batch 5 | 49 | 439 | 1 | 259 | 48 | 13 | 0 / 0 | 不要 |
| Batch 6 | 49 | 439 | 1 | 259 | 48 | 13 | 0 / 0（useSystemMessage がセッターをフックの戻り値で返すので、効くのは Batch 7 から） | 不要 |
| Batch 7 | 49 | 394 | 1 | 259 | 59 | 13 | 0 / 25（フックの中が読めるようになり、useDiscordAuth の Discord の OAuth・window.open・sessionStorage と createClient が見えた。ほかは同じ呼び出しが場所を変えたもの。計算だけの Math・URL は許可リストに足した） | 承認済み（digest 46a02ee6…、HEAD との比較） |
| Batch 8 | 49 | 391 | 1 | 259 | 59 | 13 | 0 / 0（UI は同じファイルの補助関数に当たる保留が無く、件数は変わらなかった。surface の ID も変わらない） | 不要 |
| main 184deeae（取り込んだ main） | 49 | 493 | 1 | 278 | 53 | 13 | — | — |
| main と比べた最終 | 49 | 390 | 1 | 259 | 59 | 13 | 0 / 28（Batch 4 の 3 件と Batch 7 の 25 件。どちらも承認済み） | digest: `6a0232f92d42945f7e53a6444735dc9ddfb1cd52f5b842f2157a3f7e7877d0ec`（管理者が repo variable に登録する） |

render-diagnostic はコード別（RENDER_VALUE・COMPONENT・UNSUPPORTED_EVENT・SITE_AMBIGUOUS・BUTTON_SLOT・RENDER_LIMIT・COMPONENT_RECURSION・CHILDREN）の内訳も、表の下に書く。

最終の内訳（main 184deeae → 最終）: RENDER_VALUE 114 → 98、COMPONENT 88 → 88、UNSUPPORTED_EVENT 32 → 32、SITE_AMBIGUOUS 30 → 28、BUTTON_SLOT 6 → 6、RENDER_LIMIT 5 → 5、COMPONENT_RECURSION 2 → 2、CHILDREN 1 → 0。全体は 887 → 771（−116）。core の UNRESOLVED_CALL は −103、UI は −13（描画 −19、操作 +6）。UI の操作が増えたのは、フックの中に隠れていた外部への呼び出し（Discord の OAuth など）が見えるようになったため。

## Issue 候補（範囲の外）

このほか、この PR の作業中に見つけた範囲の外の項目（PR の本文の Issue 候補に書く）: シナリオ一覧の検索を待つ旧 E2E の揺れ（`detail.spec.ts:204`・`filter.spec.ts:345`）、打ち切られたゲートが Storybook のサーバー（ポート 6007）を残す不具合、ゲートの記録に段ごとの時間が無いこと、`criteriaCoverage.test.ts` の5秒の時間切れ、定数の名前を変えるだけで UI の保留が入れ替わる（#95 で検討）。

範囲の外とした項目。2026-12-16 にユーザーが続きの PR で解消すると決め、[#95](https://github.com/kotyabuchi-labs/scenario-manager/issues/95) にまとめた（追加の塊と、推論で解けない保留の増え方の判断を含む）。

1. props の `onSelect`・`onChange`・`onOpen` を core で追う（core の `prop` 118件、`member .onChange on [param]` 18件。RHF の `field.onChange` を含む）
2. import した配列（`as const` など）の `.map`（解決すると新しい surface が出て契約不足になる）
3. 引数や取得したデータの `.map`（同上）
4. Context の値（`useAuthPrompt` 13件、`useContext` など）
5. href を作る関数の評価（UI の `SURFACE_CALLBACK_NAVIGATION_UNKNOWN` 13件）
6. const の object のメソッド（調査結果の第2段の候補。今回は範囲に入れなかった）
7. `createStyleContext` の分割代入（core 30件）と、引数で受けた Supabase のクエリビルダー（`.eq`・`.from` など）

## ファイル一覧

### 新規ファイル

| ファイル | 用途 |
|---------|------|
| `scripts/e2e/extractors/trustedCalls.ts` | core と UI で共通の、確かめなくてよい呼び出しの許可リスト |
| `scripts/e2e/extractors/localParameterCallers.ts` | 同じファイルの呼び出し元が渡すその場の関数を集める |
| `scripts/e2e/extractors/localParameterCallers.test.ts` | 上のテスト |
| `scripts/e2e/extractors/callbackJotai.test.ts` | jotai の書き込み atom のテスト |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `scripts/e2e/ledgerRebaseline.ts`・`.test.ts` | 承認の配列・増えた集合の digest・照合・依頼の出力 |
| `scripts/e2e/staticGate.ts` | core と UI の追加をまとめて照合する |
| `scripts/e2e/surfaceMigration.ts`・`surfaceGate.ts`・`surfaceReceipt.ts` | 比較から照合を外し、増えた項目を返す。受領証も同じ照合を使う |
| `scripts/e2e/staticLedgerFailure.ts`・`ci.ts`・`ciDiagnostics.ts` | 承認の依頼を証跡・CI の failure.json・ログに出す |
| `scripts/e2e/ledgerRefresh.ts` | rebaseline の出力を承認の依頼にする |
| `scripts/pre-push-check.mjs` | 承認の依頼を表示する |
| `.github/workflows/test.yml` | 承認の形のコメント |
| `docs/testing/e2e-surface.md`・`docs/testing/e2e-ledger-howto.md` | 承認の手順、エラーコード、扱う書き方 |
| `scripts/e2e/extractors/callbackAdapters.ts` | 共通の許可リストを使う。useCallback・useEffectEvent の別名 |
| `scripts/e2e/extractors/dependencies.ts` | 許可リスト・フックの戻り値・呼び出し元の引数を使う |
| `scripts/e2e/extractors/callbacks.ts` | event・focus の打ち切り、error の reset、呼び出し元の引数 |
| `scripts/e2e/extractors/surfaceArrayMap.ts`・`surfaces.ts`・`surfaceProps.ts` | その場の配列の `.map`、Button の子、error ルートの supply |
| `scripts/e2e/sourceIndex.ts` | フックの戻り値 |
| `scripts/e2e/extractors/reactMemoCallbacks.ts` | useEffectEvent |
| テスト | `ledgerCheck.test.ts`・`githubEventStatic.test.ts`・`surfaceReceipt.test.ts`・`staticGate.test.ts`・`ciDiagnostics.test.ts`・`ledgerSurfaceRefresh.test.ts`・`dependencies.test.ts`・`callbackPureCalls.test.ts`・`callbacks.test.ts`・`surfaceArrayMap.test.ts`・`surfaces.test.ts`・`sourceIndex.test.ts`・`reactMemoCallbacks.test.ts` |
| 生成物 | `e2e/ledger/inventory.generated.json`・`pending-baseline.json`・`surface-pending.json`（コマンドで更新） |

## 検証方法

### 自動テスト

```bash
pnpm exec vitest run --config scripts/e2e/vitest.config.ts --maxWorkers=2 <Batch のテストファイル>
pnpm test:e2e-tools
pnpm e2e:ledger:check --base <Batch 開始時の HEAD>
pnpm quality:changed --base <Batch 開始時の HEAD> --no-shadow
# PR の前に1回（全件 shadow を含む）
pnpm quality:changed --base $(git merge-base origin/main HEAD)
```

- 守る否定のテストがすべて通る。
  - `callbackPureCalls.test.ts` の `location.assign`
  - 名前だけ同じ reset・isNil
  - 名前で渡した関数
  - `dependencies.test.ts` の未解決8件
  - deficiency は承認があっても拒否
- 保留の件数の記録で、core と UI のどの種類も、増えた項目はユーザーが承認したものだけである。

### 手動テスト

- [ ] main と比べた最終の `approvalRequest.entry` を、ユーザー（管理者）が repo variable `E2E_LEDGER_REBASELINE_APPROVAL` の配列に登録したあと、PR の CI が通る
- [ ] 承認を登録したあとに PR へ push しても（増えた集合が同じなら）CI が通り、承認が無効にならない
- [ ] 承認を登録しない状態で CI を流すと、planner の `failure.json` とログに `entry` が出て、そのまま登録できる形になっている
- [ ] main へ取り込んだあとの push の実行が同じ要素で通る。通ったら、ユーザーがその要素を変数から消す
- [ ] pre-push で承認だけが足りないときは警告になり、`entry` が表示される

## フローの改善点メモ

実装中に気づいた、TDD フローとハーネスの運用の改善点を書く（完了時に埋める）。

- **計画で「和集合」と決めた近似が、レビューで初めて誤りと分かった**: 計画の段階で、近似が実際より広い到達先を作るとき（過大近似）に、それが台帳で何を生むか（通らない契約の不足）を確かめる観点を、`/review-plan` に足すとよい。安全側は「分からないものを未解決に残す」ことで、広く解決することではない。
- **飛ばす処理が、記録まで一緒に消していた**: 「診断を出さない」修正が、引数に渡した関数参照への辺まで消していた。抽出器の修正では、診断・辺・targets のどれを変えるかを、計画の受け入れ基準に分けて書くとよい。
- **規則を1つ外してテストが落ちるかの確認が効いた**: Math・URL の反例が、別の規則で弾かれていて、規則そのものを確かめていなかった。`tdd-workflow.md` の6番の確認を、Codex のハーネスでもドライバーの手順に入れるとよい。
- **ドライバーが Codex の終了を待たずに報告を返した**: 「終了を待ってから報告する」と明示すると防げた。ハーネスのドライバーの依頼文の定型に入れるとよい。
- **全件のゲートが、ブランチの差分と関係ない揺れで繰り返し落ちた**: 旧 E2E の揺れ（セッション詳細の a11y、シナリオ一覧の検索）と、打ち切られたゲートが残した Storybook のサーバーで、3回とも最後まで流れなかった。1回の全件ゲートが約45分かかるので、揺れを1つ減らす価値が大きい。
- **段ごとの時間が記録に残らない**: ゲートが長いときに、どの段を削るかをログの更新時刻から組み立て直す必要があった。receipt の `checks` と各段に、開始と終了の時刻を残すとよい。
- **Batch ごとの承認の digest は比較元で変わる**: 登録するのは main と比べた最後の1つだけ。途中の digest は、ゲートを手元で通すために環境変数で渡すだけでよいと、計画の手順に書いておくと迷わない。

