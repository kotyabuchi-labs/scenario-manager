# PandaCSS のトークンと任意値を整理し、再発を止める

## Context

styles.ts の任意値 `'[...]'` が 922 件、semantic トークンが 252 個（解決後の色は 75 種類しかない）まで増えている。2026-02-02 の `0e885aea`（arbitrary 値をトークンへ全面移行）で 717 件まで減らしたが、止める仕組みが無かったので戻った。

`panda.config.ts` はすでに `strictTokens` と `strictPropertyValues` を有効にしているが、`'[...]'` はその逃げ道として型を通る。そのため、型では止められない。Biome 2.3 の GritQL プラグインで、任意値・生の色・`style` 属性を検出できることを確かめた。

調査の数字・スクリプト・プラグインの案は、scratchpad の `token-audit/`（`scan.mjs`・`report-arb.txt`・`tokens-usage.csv`・`*.grit`・`biome.proposal.json`）にある。Batch 1 で、プラグインと再計測の手順をリポジトリに入れる。

## 現状の数字（2026-11-30、HEAD）

| 対象 | 件数 | 内訳 |
|---|---:|---|
| 任意値 `'[...]'` | 922 | 同じ値のトークンがある（EXACT）270 / 近い値しか無い（NEAR）176 / トークンが無いカテゴリ（opacity・zIndex・letterSpacing など）97 / 正当（calc・grid・gradient・CSS 変数など）約 330 / その他 59 |
| 壊れた指定 | 26 | `'[text.default]'` などトークン名を `[]` で包んだもの 25 件、定義の無い `{colors.bg.base}` 1 件 |
| semantic トークン | 252 | 色 218（解決後 75 種類）。直接参照 0 が 65、1 回だけが 57。部品別の名前（button.*・chip.* など）133 |
| base トークン | 264 | 誰からも参照されない色 40、使われない sizes・radii・zIndex・animations など |
| preset-panda の値 | ― | spacing の半端値（0.5〜5.5）が 260 回、Tailwind 系の `amber.*` が 9 か所 |
| 生の色 | 約 30 | system-badge・skeleton・tags-input・tabs・影の rgba など |
| `style` 属性 | 21 | 例外（CSS 変数の注入）に当たらないもの 11 |
| recipes の生の値 | 162 | strictTokens の型検査の外 |

## 決定事項

`★` はユーザーに確認して決めたもの（2026-11-30）。それ以外は推奨の案で決めている。

| 項目 | 方針 | 理由 |
|------|------|------|
| 止める仕組み | Biome の GritQL プラグイン3本（任意値・生の色・`style` 属性）。まず warn で入れ、移行が済んだら error にする。lefthook の pre-commit はステージしたファイルだけを見るので、warn の間も「触ったファイルは直す」運用ができる | 型では止められない。ESLint を足さずに済み、エディタにも出る |
| 許す例外 | calc・env・min・max・clamp・minmax・repeat・`var(--…)` はプラグインの正規表現で許す。トークンの無い表現（grid・gradient・mask・transform・transitionProperty・線の太さ）は、プロパティ名で許す規則に分ける。それ以外の例外は `// biome-ignore lint/plugin: 理由` で1件ずつ。`lib/tagColor.ts`・`lib/systemColor.ts`・`src/styles/tokens/`・`semanticTokens.ts`・stories・test・fixtures・mocks は対象外 | styling-rules の動的色の例外と、正当な任意値を区別する |
| 壊れた指定を止める | `'[` の直後がトークン名の形（`[a-z]+\.[a-z]`）なら禁止する規則を足す | 許可の正規表現では区別できない |
| 置き換えの分け方 | 見た目が変わらない置き換え（同じ値のトークン・同じ値の別名の統合）と、見た目が変わる置き換え（近い値への丸め・色の寄せ）を別の Batch にする。見た目が変わる Batch は Storybook で画面ごとに確かめる | 差分を読むだけで安全かどうか分かるようにする |
| 分割の単位 | プロパティ別ではなく領域別（elements・blocks・画面ごと）。1 Batch 5〜15 ファイル | レビューと衝突の範囲を小さくする |
| 使われていないトークン | 削除する（semantic 65・base の色 40・shadows 9・animations 11 ほか） | 原則1 |
| ★ 13px の文字 | 14px（`sm`）に寄せる。11px・10px は `labelSmall`（10px）にまとめる。詰まる箇所は画面ごとに確かめる | ユーザー判断。`sm` のほうが多く使われている |
| ★ spacing の半端値 | 0.5・1.5・2.5・3.5 を `tokens/spacing.ts` に自前で定義し、preset への依存をやめる。4.5・5.5（13 回）は 4・5 に寄せる | ユーザー判断 |
| ★ radii の名前 | 名前（md・lg・xl・full など）に揃え、数値の radii は消す。2.5・3.5 のように名前の無い値は、近い名前に寄せるか名前を付ける（Batch 3 で決める） | ユーザー判断。意味が読め、使われ方も名前が多い |
| ★ 部品別の semantic | recipe が参照する `button.*` だけ残し、ほかの部品別の名前（chip.*・menu.*・input.* など）は汎用の名前に統合する | ユーザー判断。semantic は約 120 個に減る見込み |
| 線の太さ | `borderWidths.hairline`（1px）と `thin`（2px）を足す。focus ring の offset は `spacing.0.5` を使う | `1px`・`2px` が多く、トークンが無い |
| zIndex | 局所の重なり用に `zIndex.raised`（1）などを足す。`1000`・`50` は既存の層に寄せる | 既存は 100 以上の層だけ |
| opacity | `0` と `1` は表示の切り替えなので許す。`0.5` は `disabled` に寄せ、ほかの中間値は1件ずつ判断する | 状態の値にトークンは要らない |
| amber | warning 系（yellow）に寄せる。TRIAGED のバッジとスケジュールの状態色なので、画面で確かめる | OKLCH の同一トーンから外れた preset の色 |
| 一覧の最大幅 | `contentWidth.*` のような semantic を 3〜4 個に絞って足し、ばらばらの px はそれに寄せる | preset の名前付き sizes と食い違っている |
| preset の色を使えなくする | `theme.tokens.colors` を `extend` でなく直接指定する案を、小さく試してから入れる | 他のカテゴリを巻き込むかが未検証 |
| recipes | 生の値（162 件）も対象にし、Batch 5 で置き換える | 見た目の基準（button・menu・select）に直結する |
| `style` 属性 | 実行時の値（割合・幾何）は CSS 変数の注入にする（`--progress-value` など）。静的な寸法表は cva のバリアントにする。DayTimeline の幾何は例外として許す | styling-rules の例外の形に揃える |
| ホーム・フィードバックとの順番 | Batch 0〜2 を先に入れてから、ホーム・フィードバックの実装を始める。Batch 3 以降は、作り直す予定のホーム・フィードバックのファイルを対象外にする | 新しい画面を最初から規約どおりに書く。作り直すファイルを二度触らない |

## 前提条件

- スケジュールの部品の整理（`4299e36`）が入っていること。
- トークンを変えたら `pnpm prepare` を実行する。生成物（styled-system）は手で編集しない。
- Codex への制約は `codex-harness.md` のとおり。vitest は `--maxWorkers=2`。

## Batch 0: 壊れた指定を直す

- `'[text.default]'` などの 25 件（ApplicationModal・ApprovalModal・date-picker）と、`{colors.bg.base}`（app/styles.ts）。
- 今は効いていない指定が効くようになるので、**見た目が変わる**。画面で使われている箇所かを先に確かめる。
- コミット（`fix(styles): トークン名を任意値で包んで効いていなかった指定を直す`）

## Batch 1: 検出の仕組み（warn）

- `biome.json` に GritQL プラグイン3本（任意値・生の色・`style` 属性）と壊れた指定の規則を warn で入れる。対象外は `overrides` で指定する。正規表現の両端にダミーの選択肢を置く（Biome 2.3.10 では先頭と末尾の選択肢が無視されることがある）。
- `styling-rules.md` に、任意値の決まりと許す例外の書き方を1節足す。
- コミット（`chore(lint): 任意値・生の色・style 属性を Biome で検出する`）

## Batch 2: 使われていないトークンを消す

- semantic の色 65・shadows 9・animations 11・base の色 40・sizes 6・radii 7・zIndex 3・spacing 4 ほか。`Colors.stories.tsx` も合わせる。
- 見た目は変わらない。
- コミット（`refactor(styles): 使われていないトークンを削除する`）

## Batch 3: 同じ値の別名をまとめる（見た目は変わらない）

- 3a: recipes と elements。3b: blocks と app（ホーム・フィードバックは除く）。
- 部品別の semantic を汎用の名前へ（`button.*` は残す）。`spacing.xs〜3xl` を消す。radii を名前に揃える。spacing の 0.5〜3.5 を自前で定義する。
- コミット（`refactor(styles): 同じ値のトークンの別名をまとめる`）

## Batch 4: 同じ値のトークンがある任意値を置き換える（見た目は変わらない）

- 270 件。領域別に 4a: elements、4b: blocks、4c: app/styles.ts、4d: scenarios、4e: sessions、4f: recruitments。ホーム・フィードバックは除く。
- fontSize 85・sizes 101・spacing 31・shadows 12・lineHeight 6・outlineOffset 31 ほか。
- Batch 3 とは触るものが別なので、並行できる。
- コミット（`refactor(styles): 同じ値のトークンがある任意値をトークンにする`）

## Batch 5: トークンを足して残りを置き換える

- 線の太さ・zIndex・letterSpacing・opacity・固定の duration と easing・`contentWidth.*`、recipes の生の値、生の色（system-badge・skeleton・tags-input・tabs・影の rgba）。
- 足したトークンへの置き換えは、見た目が変わらない。
- コミット（`refactor(styles): 足りないトークンを足し、生の値と生の色を置き換える`）

## Batch 5b: Button のレシピを新デザインに合わせる（見た目が変わる）

Batch 3a で、既存の radii の名前の間に入る値（`lg-plus` 10px・`xl-plus` 14px・`2xl-plus` 18px・`3xl-minus` 20px・`3xl-plus` 28px）が 31 か所に残った。分類すると、11 か所は共通部品（Button・Pill・Modal・Card）の手書きの写しで、そのうちボタンのものは「Button のレシピが新デザインのボタンの作りに合っていないので、画面側で手書きした」ことが原因だった（例: `ScenarioCompactPane` の `ghostButton`、`ScenarioDetailPanel` の `actions_button`）。中間の角丸の寄せ方（Batch 6）より先に、レシピを新デザインに合わせ、手書きのボタンをレシピに戻す。

**新デザイン（画面モック全 10 枚で共通）と今のレシピの差**

| 観点 | モック | 今のレシピ（`src/styles/recipes/button.ts`） |
|---|---|---|
| 角丸 | 高さに応じて大きくなる（40px→12px、44〜46px→14px、50px→16px）。アイコンのボタンは 10〜12px | どの大きさでも `lg`（8px） |
| 高さ | 主ボタン 44・46・50px、補助 38〜46px、アイコン 36〜44px | sm 36 / md 44 / lg 48px |
| 主ボタン | アクセント色の塗り・白い文字・太字 | solid primary（同じ） |
| 補助（モックの `.ghost`） | 沈んだ面の色の塗り・線は透明。ホバーで明るい面と線が出る | 相当するものが無い。レシピの `ghost` は塗りなしでホバーは文字の色だけ（名前が同じで見た目が別物） |

**決めること（推奨の案。確認してから着手する）**

| 項目 | 推奨 | 理由 |
|---|---|---|
| 大きさと角丸 | 大きさのバリアントごとに角丸を持たせる。sm 40px→12px（`xl`）、md 44px→14px、lg 50px→16px（`2xl`）。14px は `button` の役割の名前で radii に足す（中間の値を名前で残さない） | モックの作り。ベースの `borderRadius: 'lg'` 1つでは表せない |
| 補助ボタンの名前 | モックの `.ghost` を `variant="subtle"`（`status="secondary"`）の見た目にし、ホバーで線が出るようにする。今の `ghost`（塗りなし）は、文字だけのボタンとして残す | 名前の衝突を解く。`subtle` は「薄く塗る」で意味が合う |
| 開いている間の見た目 | `subtle` に `_expanded` で primary の線を足す（絞り込みを開くボタンなど） | モックの縮めた一覧の「絞り込み」。開くボタンはほかの画面にもある |
| アイコンのボタン | `IconButton` の大きさごとの角丸もモックに合わせる（36px→10px は `button` の名前の段に入れるか、`lg` 8px に寄せるかを画面で確かめて決める） | |

**Step**
- 5b-1: レシピ（`button.ts`）と `IconButton` を直し、Storybook の Button・IconButton の Story で全バリアントを確かめる。
- 5b-2: 手書きのボタンをレシピに戻す。対象は少なくとも `ScenarioCompactPane` の `ghostButton`（絞り込み・閉じる・リセット）と `applyButton`、`ScenarioDetailPanel` の `actions_button`（上書きを外して `size="lg"`）、`ScenarioListPanel` の `loadMoreButton`、`sessions/new` の `form_scheduleRemoveButton`。素の `<button>` でボタンの見た目を手書きしている箇所は、着手時に洗い出す（一覧の行・カレンダーのマス・メニューなど、ボタンの見た目でないものは対象外）。
- 5b-3: 角丸が変わる画面（Button を使っている全画面）を Storybook で確かめる。E2E は既定のセレクタ（role と名前）なので影響しない想定だが、全体を1回回す。
- コミット（`style(ui): Button のレシピを新デザインのボタンに合わせ、手書きのボタンを戻す`）

## Batch 5c〜5f: ほかの共通部品を新デザインに合わせる（見た目が変わる）

Button（5b）と同じく、共通部品の作りがモックと合わず、画面側の手書きが増えている部品がある（2026-11-30 の調査。モック12枚と共通部品を比べた）。モックの部品は「高さが大きいほど角丸も大きい」規則でそろっている（36→10px、40→12px、44〜46→14px、48〜50→16px）。

**共通の決定（★ ユーザー判断）**

| 項目 | 方針 |
|---|---|
| ★ 入力要素の高さと角丸 | 統一感のため、Button と入力要素（Input・Textarea・Select・DatePicker・Combobox・NumberInput）・セグメント（ToggleGroup・Tabs）で、同じ高さと角丸の段を使う |
| 段の名前 | Button と入力要素は、部品に依らない `sizes.control.*`・`radii.control.*`（xs 36/10・sm 40/12・md 44/14・lg 50/16）を参照する。モックで高さ 48・56px の検索欄や入力欄は `lg` にそろえる |
| セグメントの外枠 | 外枠の角丸は「中のボタンの角丸＋外枠の余白（4px）」（中 sm 12px なら外枠 16px）。モックの作り |

### Batch 5c: 札（Pill・Badge・Tag）

- モックの札は角丸の四角の3段（状態の札 r10・件数の札 r8・役割の小札 r7）、文字は 600、ドットなし。端が全部丸い札は無い。今の Badge・Tag は端が全部丸く、ドット付きが既定、上下の余白が大きい。手書き 19 件（＋Badge を避けて Pill を直接使う 5 件）。
- Badge・Tag の既定を角丸の四角にし、大きさをモックの3段に合わせる。tone に件数用（`bg.muted`）と淡いニュートラルを足し、ドットの既定をなしにする。端が全部丸いのは Chip に残す。
- 手書きの札（件数・状態・役割）を Badge・Tag に戻す。

### Batch 5d: Card

- モックのカードは面の色に 1px の線・影なし、角丸 20〜24px、ホバーで色と線だけ変わる（動かない）。今の Card は角丸 16px・影あり・線なし・ホバーで持ち上がる。手書き 約16件（Card を使うのは5ファイルだけ）。
- Card のレシピに線ありで影なしの見た目（既定）、動かないホバー、角丸の段（一覧のカード 24・中の小さい面 20 など）、`overflow` を外す選択（カード全体を押せる覆いのフォーカスの輪が切れるため）を足す。`sectionSurface` も Card に寄せる。
- 手書きのカード（FeedbackCard・RecruitmentCard・SessionCard・ScenarioCard・ホームのカードなど）を Card に戻す。

### Batch 5e: 入力要素とセグメント

- Input・Textarea・Select・DatePicker・Combobox・NumberInput を `control` の段にする（今は角丸 6〜8px 固定）。フォーカスはモックの見せ方（線の色と地の色を変える）を選べるようにする。
- Select の補助の見た目を Button の `subtle` と同じにする（モックの並び替えのボタン）。
- NumberInput に、左右に ± を置く形を足す（モックのスケジュールの時間）。
- ToggleGroup・Tabs（セグメント）の角丸を、外枠と中のボタンの規則に合わせる。文字は 13px・600、選択中の影を外せるようにする。
- 手書きの入力欄（少数）を戻す。

### Batch 5f: Avatar・Modal・Chip

- Avatar に角丸の四角（36→r12・44→r14）と、36・44 の大きさを足す。手書き 約7件を戻す。
- Modal に、モックの作り（角丸 28・余白 28・線なし・強い影）の大きさを足す。
- Chip に、モックの `.chip`（高さ 36・角丸 12・選択中は濃い塗り）に当たる形を足す。

**各 Batch で**: レシピを直す → Storybook の部品の Story で全バリアントを確かめる → 手書きを戻す → 使われなくなったスタイルを消す → E2E 全体を1回。コミットは Batch ごと。

## Batch 6: 近い値しか無い任意値を寄せる（見た目が変わる）

- 176 件。13px の文字（→14px）、11px・10px の文字（→`labelSmall`）、spacing の 4.5・5.5（→4・5）、w・h の `280px`・`800px` など、lineHeight。領域別に3つに分ける。
- Storybook で画面ごとに確かめる。
- コミット（`style: 近い値しか無い任意値をトークンに寄せる`）

## Batch 7: preset の色と style 属性

- preset の色を使えなくし、`amber.*` を yellow に寄せる（見た目が変わる）。
- `style` 属性を CSS 変数かバリアントにする（Divider・progress・rating・skeleton・toggle-group・tabs）。
- コミット（`refactor(styles): preset の色を使えなくし、style 属性を CSS 変数にする`）

## Batch 8: 検出を error にする

- プラグインを error にし、残った正当な例外に `biome-ignore` と理由を付ける。`pnpm check` と lefthook で止まることを確かめる。
- コミット（`chore(lint): 任意値・生の色・style 属性の検出をエラーにする`）

## ファイル一覧

| 種類 | ファイル |
|---|---|
| 新規 | `biome-plugins/*.grit`（置き場所は Batch 1 で決める） |
| 変更 | `biome.json`、`panda.config.ts`、`src/styles/tokens/*.ts`、`src/styles/semanticTokens.ts`、`src/styles/recipes/*.ts`、`src/components/**/styles.ts`、`src/app/**/styles.ts`、`.claude/rules/styling-rules.md` |

## 検証方法

- 各 Batch: `pnpm prepare`・`pnpm check`・tsc・vitest（`--maxWorkers=2`）・`/review-diff`。
- 見た目が変わらない Batch（2〜5）: `panda cssgen` の出力を Batch の前後で比べ、宣言の値が変わっていないことを確かめる（クラス名の変化は可）。
- 見た目が変わる Batch（0・6・7）: Storybook とブラウザで、PC（1600px）とスマホ（390px）を確かめる。
- 最後に、`pnpm check` の警告が0件（Batch 8 では error が0件）、E2E 全体が通ること。
