# UI操作の抽出と台帳の保守

## 抽出で分かること

inventory v2は、従来のroute・Action・関数・RPCのgraphを保持し、`surfaceAnalysis` にUI操作を追加する。画面からの描画、親から子へ渡すprops、callbackの呼出先を追い、操作と既存Actionを結びつける。

| 情報 | 意味 |
| --- | --- |
| `site` | JSX上のmountまたは操作の位置。行番号ではなく、所有関数・タグ・構造・静的属性からIDを作る |
| `entry` | 実ページ等のproduct入口、または明示したStorybookのrender入口 |
| `binding` | siteをどの入口・mount経路で使うか。同じ部品でも呼出箇所が違えば区別する |
| `flow` | 描画、props供給、handler・propsの呼出、遷移先への順序付きの経路 |
| `resolution` | 既存targetへ解決、ローカル処理、省略、外部遷移、未解決のいずれか |
| `diagnostic` | 静的に確定できなかった処理。入口・mount経路と構文の証拠を残す |

productとStorybookは別のTypeScript Programで解析する。Storyのmockを製品のActionに置き換えたり、Storybookだけの操作をproductの契約として数えたりしない。行番号は安定 ID から分離する。site の `source.startLine`・`source.endLine` は要素全体の範囲で、契約待ちの変更判定にも使う。空行の追加だけで別の操作にはしない。同じ構造で区別できないsiteは診断に残す。

直接のalias、props、単純wrapper、標準のbind、確認済みのReact/RHF等の書き方を扱う。receiverの書換え、動的callback、未知のcomponentやspreadなど、確定できない経路は未解決として残す。任意のJavaScriptの実行結果を静的解析だけで再現する仕組みではない。

扱う書き方（core と UI で同じ許可リスト `scripts/e2e/extractors/trustedCalls.ts` を使う）:

- 確かめなくてよい呼び出し: 標準 lib の計算だけの型（`Math`・`URL`・`Date`・`Array` など。宣言が標準 lib にあるものだけ）、`useState`・`useOptimistic`・`setX` にその場の関数を渡す呼び出し、`preventDefault`・`stopPropagation`、`next/navigation` の `unstable_rethrow`（redirect の合図を投げ直すだけ）、`useRef` の DOM 要素の `focus`・`blur`、react-hook-form の `register('名前')` が渡す `onChange`（`register` に第2引数を渡したときは、独自の処理を足せるので未解決のまま）、react-hook-form の `useFieldArray` が返す並びの操作（`append`・`remove`・`move` など）、`@dnd-kit/react/sortable` の `isSortable`、jotai の書き込み atom のセッター（`atom(null, その場の関数)` で、相手が primitive atom のとき）。同じ名前を自作の型に置いても許さない。`next/image` の `onError` は、`useState` のセッターに決まった値を渡すだけのその場の関数なら、代わりの表示に切り替わるだけなので操作にも診断にもしない。
- nuqs の `useQueryState`・`useQueryStates` のセッターはローカルの状態として扱う。`shallow: false` でも同じで、URL の検索パラメーターを変えて同じページの Server Component を描き直すだけで、pathname も Action も変わらない。
- TanStack Query の `useQuery`・`useInfiniteQuery` の戻り値から分割代入した `refetch`・`fetchNextPage` は、画面に出している取得をやり直す・続けるだけなので、`invalidateQueries` と同じく到達先を持たないものとして扱う。戻り値を変数に置いて `query.refetch()` と呼ぶ形は未解決のまま。
- `error.tsx`・`global-error.tsx` の `retry`（`reset` はサーバーから取り直さないので扱わない）、その場の配列リテラルの `.map`、`loading` が動的な Button の子。
- 同じプロジェクトのフックの戻り値（return が1つの object literal で、spread・計算キーが無いもの）、`useCallback`・`useEffectEvent` に渡したその場の関数。
- 同じファイルの export しない補助関数の引数の呼び出し。参照がすべてそのファイルの直接の呼び出しで、引数が書き換えられないときだけ。UI は呼び出しごとに、その呼び出しが渡したその場の関数だけをたどる（全呼び出し元の和集合にはしない）。core は全呼び出し元がその場の関数を渡すときだけ診断を出さず、引数に渡した関数参照への辺は残す。
- zod の検証（`safeParse`・`parse` など）は、schema の組み立てをたどれて、`refine`・`superRefine`・`transform` などに渡した callback をたどれるときだけ許し、callback への辺を張る（`zodConstruction.ts`）。`parseAsync`・`safeParseAsync`・`decode` はまだ確かめずに許している。画面の操作では、検証の中で自作の関数や、遷移などの外部の関数を呼ぶものは未解決に残す。
- Supabase のクエリビルダーの鎖（`select`・`eq`・`update` など）は、受け手が `.from`・`.rpc` から始まると証明できるときだけ許す（`databaseBuilderOrigin.ts`）。`.from` の client は、引数で受けた client でも、全呼び出し元が実クライアントを渡すなら解決する。呼び出し元は、export した関数なら program 全体から集める。client の使い方は、メソッドの呼び出し、同じプロジェクトの関数へそのまま渡すこと、auth-js の `client.auth.<メソッド>()` の呼び出しに限る（`databaseParameters.ts`）。
- react の `cache(fn)` で包んだ const の呼び出しは、包んだ関数への辺にする（`reactCache.ts`）。包んだ関数が単一の return の object literal で client を返し、全呼び出し元が const の分割代入で受けて読むだけなら、受けた client の `.from` も解決する。
- 文字列の `href` は、`/settings#discord` のようにページの中の位置（#）が付いていても、そのページへの遷移として扱う。
- 外のサイトへのリンク: 文字列の URL と、`https://ホスト/…` のようにホストまで決まった URL だけを返す関数の呼出は、外部への遷移として扱う。ホストや区切りの前が動的な URL、アプリ内の path と混ざる関数、取得したデータの URL をそのまま渡す href は未解決のまま残す
- 外部の認証: auth-js の `signInWithOAuth`（受け手が `@supabase/ssr` の `createBrowserClient` だけを返す関数から作った client のとき）と、その結果の `data.url` を開く `window.open` は外部への遷移として扱う。標準 lib の `sessionStorage`・`localStorage` の読み書きと、`onAuthStateChange` の購読の `unsubscribe` も許す。プッシュ通知の登録は、標準 lib の `navigator.serviceWorker` からたどった `getRegistration`・`register`・`getSubscription`・`subscribe`・`unsubscribe`・`toJSON` と、関数を渡さない `Notification.requestPermission()` を許す。Service Worker からの知らせに返事をする、標準 lib の `MessageEvent` の `event.ports[0]?.postMessage(…)`（関数を渡さないもの）も許す。
- Next.js から移した画面: `page.spa.tsx`・`layout.spa.tsx`・`loading.spa.tsx`・`error.spa.tsx` は、移す前の `page.tsx` などと同じ ID の入口にする。両方があれば失敗にする。`layout`・`loading`・`error` は、下に残っている画面に合わせて置く。`page.tsx` が下にあれば Next.js の側が、`page.spa.tsx` が下にあれば移した側が要り、足りなくても余っても失敗にする。両方ある間の操作は Next.js の側で数えるので、移した側にだけ操作を足さない。画面の移動をする土台（`src/spa/`）は、外部パッケージと同じく操作を探す対象にしない（操作のある部品やクリックの処理を置くと Biome が止める）。
- Hono の API（`scripts/e2e/extractors/honoRoutes.ts`）: `.get('/…', 処理)` のような登録を、`.route()`・`.basePath()` で載せた場所まで含めた URL で読む。処理が `actions.ts` の関数を直接呼ぶなら、その関数を `action:` の入口にする（`'use server'` は要らない）。呼ばなければ `api:GET /api/scenarios/:id` の形の入口にする。`hono/client` の呼び出しは、URL とメソッドで登録に結ぶ。`fetch('/api/upload', { method: 'POST' })` のように URL と方法を文字で書いた呼び出しも、同じ入口に結ぶ。登録の無い URL は未解決、URL か処理を読み取れない登録は失敗にする。
  - 登録の処理が `getCurrentViewer` を通らず、`allowGuest` も付いていなければ、`HONO_UNCHECKED_VIEWER` で失敗にする。Next.js の側の受け口（`src/app/api/[...path]/route.ts`）は入口に数えない。
  - `save()`・`confirmSave()`・書きかけの入力の保存など、どの保存も通る共通の処理（`callbacks.ts` の `SHARED_SAVE_FILES`）は、操作をたどる上限（1024）に数えず、別の上限（4096）で数える。画面の処理の長さだけで、追えるかどうかが決まるようにするため。
  - 引数で受け取ったルーターの `refresh()`・`JSON.parse`/`JSON.stringify`・`Object.keys`・その場に書いた関数を渡す `.catch()`・選んだ画像の見本の URL を作る/捨てる処理・2つの値を比べる `equals()`・ログの準備は、行き先の無い処理として通す（`trustedCalls.ts`）。自作の関数を渡した形は未解決に残す。

まだ扱わない書き方（[#95](https://github.com/kotyabuchi-labs/scenario-manager/issues/95)）: props で受けた `onChange` などの core での追跡、import した配列やデータの `.map`、Context の値（使う部品が Provider の中に描かれるか、アプリに Provider が1つだけで既定の値が何もしないときを除く）、href を作る関数、const の object のメソッド、`createStyleContext` の部品。実行時のデータで決まる遷移先や、書き換えられる値（`let` の関数、`ref.current`）は静的には解けないので、未解決のまま残す。

## 抽出とテストの証拠は別

Actionへつながった事実は、保存・認可・エラー表示が正しいことの証拠ではない。台帳の契約に期待する結果と実行条件を書き、登録されたcaseのassertionで確かめる。操作件数やfingerprintだけを見て検証済みにはしない。

基準の実装は日程確定。通常位置とモバイル固定バーは別surfaceで、どちらも `ConfirmAvailabilityWorkspace.handleConfirm` → inline Action → export Action → adapter → RPCを使う。`schedule-confirm-persist` は各権限・各ブラウザ登録の中でdesktop viewportから初回保存し、mobile viewportから全置換する。対象ボタンが1つで表示・有効、もう一方が非表示であることを確認して操作し、再読込と別参加者の再取得で結果を比較する。

UIの既定観点は `render`。保存や認可の既存Action/RPC契約は引き続き独立して扱う。新しいsurfaceの契約は `e2e/ledger/contracts/`、検証caseとの対応は `e2e/ledger/scenarios/` に記録する。

## v1からの初期移行

UI 台帳は v1 から一度だけ移行し、その記録を `surface-migration.json` に保存している。移行を作り直す仕組みも、移行したときの履歴を再生する仕組みも無い。比較元に UI 不足と移行記録が無ければ、どのイベントでも検査は止まる。以下は移行したときの条件の記録。

移行の比較元は M3 受入後の v1 祖先 `8bbfed403163222a566589e56f4c83854219e56f`。移行では同じextractorで旧版と現在を再観測し、旧版のcore投影が保存済みv1と完全一致することを確認した。package・lock・Pandaの由来とGit/input snapshotも固定し、途中変更や再現できない入力を許さなかった。旧テストを現在の登録で代用しない。

- 旧版に存在したUI不足を `O`、移行時の契約と実登録から得た不足を `H` とした。
- `H ⊆ O` を要求し、初回移行に新たな未解決や契約不足が紛れ込まないようにした。
- 保存するUI不足は `H` と完全一致させ、解消済みキーは `O − H` として記録した。
- coreの `pending-baseline.json` とUI不足は分ける。UI不足を既存exceptionへ移しても、UI側の増加検査からは除外しない。

保存先は `surface-pending.json` / `surface-migration.json`（抽出した目録はコミットしない）。あわせて登録済みtestの本文fingerprintを当時の目録（`legacy-tests.generated.json`。今は消して `test-registrations.generated.json` に移した）へ同期した。HEAD・作業ツリー・再列挙の未登録test、setup、groupは完全一致し、登録済みtestもfingerprint以外のidentityを保持する必要がある。後者の移行史は導入後に再生成しない。無条件のv2初期化経路はない。

## 導入後の変更

1. ソースと必要な契約・caseを変更する。解決不能な新しい依存は、対応する書き方への限定や抽出対応で解消する。契約を追加するだけでは未解決診断は免除されない。
2. 通常の `pnpm e2e:ledger:update` で生成物を更新する。実際のスクリプト引数は `package.json` を参照する。
3. `pnpm e2e:ledger:check --base <比較元>` で静的台帳を確かめる。関係するテストの実行と証跡の照合は PR の CI に任せる。

通常更新ではtrusted HEADのUI不足より増えたキー、契約待ちの site の行変更、移行史の変更を拒否する。静的検査では比較元の履歴・現行の再観測・保存内容を独立に照合する。全requiredへ実行範囲を広げても、この静的エラーを免除しない。

### 名前を変えたときに保留のキーが変わるか

保留のキーに入る構文の hash（`diagnosticSyntaxHash`。UI の `bindingDigest` の入力も同じ）は、自作の値の名前を抜いて作る。抜くのは、式として参照される識別子と、変数・関数・引数・import の別名の宣言の名前のうち、宣言がすべて抽出対象のソース（`styled-system/` を除く）にあるもの。

| 変える名前 | 保留のキー | surface・site の ID |
|---|---|---|
| 定数・変数・引数・ローカル関数の名前、import の別名 | 変わらない | 変わらない（下の例外を除く） |
| プロパティ名（`a.b` の `b`、object のキー、省略記法 `{ onSave }`・`({ onSave })`、JSX の属性名） | 変わる | 属性名は変わる |
| 診断を含む関数・部品の名前（anchor の `ownerId`） | 変わる | 変わる |
| 同じファイルの配列（site の `array:map:<名前>`）、locator の `value:<変数名>` | 変わらない | 変わる |
| パッケージ・`styled-system/` から import した名前（`useState`・`css` など） | 変わる | 変わりうる |

同じ形で、自作の値の名前だけが違う式（`A.map(…)` と `B.map(…)`）は同じ hash になり、同じ関数の中では `occurrence` の連番で区別する。片方を解くと、残りの連番がずれてキーが変わることがある。

## 台帳の作り直し

画面刷新や抽出器の変更で、解析器が確定できない診断や、既存の UI に新たに見つかった契約不足が増える場合は、比較元と比べて**増えた**保留の集合を管理者が承認する。

UI の契約不足（`deficiency`）には、binding の site の要素の行によって次の規則を適用する。

| 比較元の契約不足 | site の要素の行 | 扱い |
| --- | --- | --- |
| 無い | 変更されていない | 契約待ちとして rebaseline し、追加キーの digest が承認されれば通る |
| 無い | 変更された | 契約・テストが必要 |
| ある | 変更されていない | 保存一覧が観測と一致すれば通る |
| ある | 変更された | 契約待ちを解消する |

固定比較元からの `git diff -U0 --find-renames` の現行側 hunk と、site の要素の開始行〜終了行が重なるかを確認する。削除だけの hunk は要素の内側に境界がある場合に変更とする。新規ファイルは変更扱いにする。site の行範囲を証明できない場合も契約・テストが必要。抽出の前後と検査の最後に HEAD・index・作業ファイルの内容の一致を確認する。行差分は契約不足の判定で必要になった時に一度だけ取得する。CI の証跡の再照合は固定 base と head のコミットを読む。変更された要素の不足は承認が一致しても通らない。

### 増えた集合と承認の形

- 増えた集合: core は、比較元の `pending-baseline.json` に無く、現在の観測にある source-diagnostic のキー。UI は、比較元の `surface-pending.json` に無く、現在の観測にある診断と、行が変わっていない site の契約待ちのキー。
- 承認は Actions のリポジトリ変数 `E2E_LEDGER_REBASELINE_APPROVAL` に、次の配列で設定する。1 PR に1要素で、複数の PR を同時に並べられる。`note` は PR 番号などのメモで、照合には使わない。

```json
[{ "digest": "<64桁の16進>", "note": "#83" }]
```

- `digest` は増えた集合だけから作る: `sha256(JSON.stringify({ schemaVersion: 1, core: <増えた core のキーを昇順>, surface: <増えた UI のキーを昇順> }) + "\n")`。比較元と head を含まないので、push や develop の取り込みでは、増えた集合が変わらない限り無効にならない。マージキューの検査（比較元は組の親の develop）でも同じ集合になり、同じ要素で通る。ただし、別の PR のブランチを base にして積んだ PR は、下の PR が develop に入って分岐点が変わると、増えた集合から下の PR の分が抜けて digest が変わる。そのときは develop を取り込んで、新しい `entry` を登録し直す。
- 増えた集合が変わると digest も変わり、新しい `entry` が出る。先にマージされた PR が同じキーを足していた場合や、develop 側の変更で `bindingDigest` が変わった場合がこれにあたるので、登録し直す。
- 増えた項目が0件なら変数を読まない。保留が減るだけの PR には、承認も移行記録も要らない。ただし件数が減っても、`bindingDigest` の入れ替わりなどで増えた項目が出ることはある。

### 承認の頼み方と設定の手順

1. 承認が要ると、検査は `LEDGER_REBASELINE_APPROVAL_MISMATCH` で失敗する。`reason` は `missing`（変数が無い・空配列）、`invalid`（JSON や形の不正。古い `{base, head, ...}` の形も含む）、`unmatched`（一致する digest が無い）のどれか。
2. 失敗の証跡に、足すべき `entry` が出る。手元では `test-results/quality/static-gate.json` の `approvalRequest` と標準エラーの1行 JSON、push の前は pre-push の警告、CI では `test-results/ci/plan/failure.json` の `ledgerApproval` とジョブのログの `[ci-ledger-approval]` の行。`approvalRequest` には増えた `core`・`surface` のキーも並ぶので、中身を確かめる。承認の値そのものは、どこにも出さない。
3. 管理者が、その `entry`（`note` に PR 番号を書く）を変数の配列に足し、対象の実行を再実行する。CI は planner・各 shard・aggregate で同じ変数を使う。エージェントは `gh variable set` を実行しない。
4. PR がマージキューの検査を通って develop に入ったら、その要素を配列から消す（develop にはキューが検査したコミットがそのまま入り、develop への push では検査を流さない）。ただし、その PR のブランチから切ったブランチが、まだ develop を取り込まずに古い分岐点で比べているあいだは、その要素も要るので残し、それらが develop を取り込んでから消す。最後の要素を消すときは、空配列を残さず変数を削除する。

ローカルでは、比較元の完全な SHA を指定して候補を書き出し、差分を確かめてコミットする。書き出しは、行が変わった site の契約不足があれば保存せずに止まり、増えた項目があれば出力に `approvalRequest` を返す。

```bash
pnpm e2e:ledger:rebaseline --base <比較元コミットの完全なSHA>
E2E_LEDGER_REBASELINE_APPROVAL='[{"digest":"<出力の entry.digest>"}]' pnpm e2e:ledger:check --base <比較元コミットの完全なSHA>
```

### 承認があっても拒否するもの

行が変わった site の契約不足、`surface-migration.json` の変更、保存した一覧と現在の観測の食い違い（`MISSING_BASELINE_ITEM`・`STALE_BASELINE_ITEM`・保存 UI 不足の不一致）。`pnpm e2e:ledger:update` は、増えたキーを書き出さずに止まる（書き出しは上の `rebaseline` を使う）。初期移行と bootstrap には承認を使わず、それぞれ既存の検査を適用する。

| 公開診断 | 直し方 |
| --- | --- |
| `UI_SURFACE_NEW_DEFICIENCY_CHANGED` | 新しく書いた・直した要素の契約とテストを足す |
| `UI_SURFACE_EXISTING_DEFICIENCY_CHANGED` | 変更した要素に残っている契約待ちを解消する |
| `UI_SURFACE_DEFICIENCY_UNAPPROVED` | 契約とテストを足すか、rebaseline の承認依頼に含まれるキーを管理者に確認してもらう |
| `UI_SURFACE_DEFICIENCY_UPDATE_REQUIRES_REBASELINE` | update で行が変わっていない契約不足を追加しようとした。契約とテストを足すか、rebaseline と承認を使う |

判定を変えるのは移行後の不足一覧の保守規則である。必須化する entry・観点・診断・選択の規則を示す `SURFACE_RULE_DIGEST` は従来の値を使う。

### 変数の形を切り替えたときの順番

変数は1つの形しか持てないので、旧い形を読むコードの PR と新しい形を読むコードの PR を同時に承認できない。(1) 新しい形を入れた PR を先にマージし、(2) マージキューの検査で新しい形の要素を使い、(3) ほかの PR は develop を取り込んでから新しい形で承認を取る。

## 変更影響の選択

UI graphは既存graphへ投影して利用する。Actionや共有部品の変更を操作入口へ逆伝播させ、既存の機能ディレクトリ規則で選ぶcaseとの和集合を取る。UI graphだけに選択を置き換えない。

UI不足も選択時にはcore不足と合わせて評価する。未解決の呼出元が変更先を隠す可能性があるため、未解決依存があるソース変更は全requiredへ戻す。部分実行は既定のfull shadowと比較し、欠落・別snapshot・既存例外を成功に混ぜない。

staged hookはindex上のschema・ID・参照だけを検査する。全体の再抽出と実行証拠は品質ゲート・CIで確認する。CIのreceiptにはUI不足・移行史・観測元・snapshotのdigestを含め、別HEADや古いreceiptの流用を拒否する。

