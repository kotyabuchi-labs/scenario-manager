# semantic トークンの整理

## Context

`src/styles/semanticTokens.ts` の色トークンには、同じ群の中で同じ base 色を指すものが複数ある（例: `bg.sunken`・`bg.readOnly`・`bg.highlighted` はどれも `mist.50`）。場所ごとに、どれを使うかがばらついている。ほかにも次の問題がある。

1. 文字の色（`color`）に `icon.*` を使っている所がある。
2. 読み取り専用と無効の地（`bg.readOnly`・`bg.disabled`）の使い方が部品ごとにそろっていない。Textarea・Combobox には状態の地がない。
3. ドロップダウンの項目で、ホバーと選択中の色が同じか、見分けにくい。
   - Dropdown: 選択中もホバーも `green.50`
   - Select: ホバー `green.50` と選択中 `green.100` が同じ緑系
   - Combobox: 選択中 `green.50` が Select のホバーと同じ色
   - 選択中の項目にホバーしても変化がない（Panda の条件の順が `_hover` → `_highlighted` → `_selected` で、`_selected` が勝つため）

目的: 同じ値・同じ群のトークンを1つにまとめ、使われていないものを消す。文字は `text.*` の役割で塗る。`bg.sunken`・`bg.disabled` の役割を決める。ドロップダウンの「強調（ホバー・キーボード）」と「選択中」を別の色に分ける。

参照の件数は 2026-12-05 時点の作業ツリーを grep で数えたもの（`'x.y'`、`token(colors.x.y)`、`--colors-x-y` の3つの書き方）。

## 決定事項

| 項目 | 方針 | 理由 |
|------|------|------|
| まとめる基準 | 同じ群（`bg.*`・`text.*`・`border.*`・`primary.*`・`error.*`）の中で同じ base を指し、残す名前で全部の使い方を言い表せるもの | 群をまたいでまとめると、面・文字・線のどれに使うかが名前から読めなくなる（styling-rules「役割を混ぜない」） |
| 旧名の扱い | エイリアスは作らない。同じ Batch の中で参照をすべて付け替えてから定義を消す | engineering-principles §1 |
| `bg.sunken` / `bg.highlighted` / `bg.readOnly` | **`bg.sunken` を残す** | 参照が最多（33件）。「白より一段沈んだ面」で、項目の強調にも読み取り専用の欄にも使える |
| `bg.muted` / `bg.input` / `bg.neutral` | **`bg.muted` を残す** | 参照30件で最多。入力欄の地には今 `bg.subtle` が使われており、`bg.input` の名前が実態と合わない |
| `bg.raised` / `bg.control` | **`bg.raised` を残す** | チェックやつまみの白い地は「手前に浮く白い面」で言える |
| `text.body` / `text.onRaised` | **`text.body` を残す** | 同値。浮いた面の上だけ別の色にする予定がない |
| `text.secondary` / `text.neutral` | **`text.secondary` を残す** | 同値。参照214件と4件 |
| `error.text` / `error.textDark` | **`error.text` を残す** | すでに同値 |
| `primary.50` / `primary.100` | **`primary.subtleHover` / `primary.subtle` を残す** | 数値の別名と役割名が重複。コンポーネントは役割名を参照する |
| `primary.200` | **`primary.subtleStrong` に改名**（値は `green.200` のまま） | 選択中の項目の強調に使う。`warning.subtleStrong`・`info.subtleStrong` と名前をそろえる |
| `primary.600` / `700` / `800` | 削除 | 参照0件 |
| `bg.warning` / `warning.subtle` | **`warning.subtle` を残す** | 同値・同じ役割。`bg.warning` は `alert.ts` の2件だけ |
| `border.subtle` / `border.paper`、`border.default` / `border.paperStrong` | **`border.subtle` / `border.default` を残す** | styling-rules に `border.{default,subtle,focus,error}` とある。subtle→default→strong の濃さの順 |
| 残す同値の組 | `bg.panel`=`bg.hover`、`bg.track`=`bg.disabled`、`bg.cardHover`=`bg.raised`、状態色の `default`=`text`、`border.primary`=`border.focus`、`button.*` 内の同値 | 「面・部品」と「状態」の組など、どちらの名前でも片方を言い表せない。focus は a11y 専用。`button.*` は variant の表 |
| 群をまたぐ同値 | 対象外（`bg.success`=`primary.subtleHover`、`text.title`=`border.strong` など） | 層が違う |
| 文字に使っている `icon.*` | 無効の文字 → **`text.placeholder`**。Avatar のフォールバック（primary）→ **`primary.text`** | Menu の無効項目がすでに `text.placeholder`。`primary.subtle` の地の上の文字は Alert・Select でも `primary.text` |
| 文字以外の `icon.*` | そのまま | SVG アイコン・アイコンボタンは `icon.*` が正しい |
| `bg.sunken` の役割 | 白より一段沈んだ面。補助ボタン・情報タイル・field 型入力欄の地・**読み取り専用の欄**・**一覧項目の強調（ホバー・キーボード）** | readOnly と highlighted をまとめたため |
| 読み取り専用の見た目 | `bg.sunken`、ホバーで変えない。field 型では通常の地と同じになるが許容 | 使っているのは Profile の送信中（`readOnly={isPending}`）だけ |
| `bg.disabled` の役割 | 操作できない入力欄・操作部の地。`opacity: 'disabled'` と組み合わせ、ホバーで変えない | Input・Textarea・Select・Checkbox・TagsInput はすでにそう。Combobox だけ足す |
| ドロップダウン項目の配色 | 強調（`_hover`・`_highlighted`・キーボードの現在位置）＝ **`bg.sunken`**。選択中＝ **`primary.subtle` + `primary.text` + `fontWeight: medium`**。選択中かつ強調＝ **`primary.subtleStrong`** | 強調は中立の灰、選択は緑で分ける。選択中にホバー・キーボードで来ても変化が出る（a11y）。Select・Combobox・Dropdown・Menu、独自の listbox（MemberSearchInput・SearchQueryInput）でそろえる |
| 範囲外 | `bg.cardHover` の整理、`button.*` 群の見直し、`error.default` を文字に使っている所、NumberInput の無効の地、`Dropdown` 部品の要否 | 今回の4項目に含まれない |

### 統合・削除するトークン

| 残す名前 | 消す名前 | 値 | 付け替える参照（件数 / ファイル） | Batch |
|---|---|---|---|---|
| `bg.sunken` | `bg.highlighted` | mist.50 | 13件 / 8: `recipes/combobox.ts`(3)・`recipes/menu.ts`(2)・`recipes/select.ts`(1)・`recipes/toggle-group.ts`(1)・`elements/dropdown/styles.ts`(2)・`elements/date-picker/styles.ts`(2)・`sessions/new/_components/ParticipantsSection/styles.ts`(1)・`sessions/[id]/styles.ts`(1) | 1 |
| `primary.subtleStrong`（改名） | `primary.200` | green.200 | 1件: `blocks/ScheduleCalendar/styles.ts` | 1 |
| `bg.sunken` | `bg.readOnly` | mist.50 | 2件: `recipes/input.ts` | 2 |
| `bg.muted` | `bg.input` | mist.100 | 3件: `blocks/ReviewCard/styles.ts`・`elements/tags-input/styles.ts`・`recipes/toggle-group.ts`（toggle-group は Batch 1 で `bg.sunken`） | 1・2 |
| `bg.muted` | `bg.neutral` | mist.100 | 1件: `elements/Pill/styles.ts` | 2 |
| `bg.raised` | `bg.control` | white | 4件: `elements/checkbox`(1)・`elements/radio-group`(2)・`elements/slider`(1) | 2 |
| `text.body` | `text.onRaised` | mist.800 | 13件 / 11（Batch 3 の一覧） | 3 |
| `text.secondary` | `text.neutral` | mist.600 | 5件 / 4: `elements/Pill`(2。うち1件は `token(colors.text.neutral)`)・`AvailabilityTimeBlockEditor`・`elements/file-upload`・`elements/switch` | 2（Pill）・4 |
| `error.text` | `error.textDark` | danger.500 | 9件 / 6（Batch 5 の一覧） | 5 |
| `primary.subtleHover` | `primary.50` | green.50 | 3件: `recipes/button.ts`(2)・`recipes/combobox.ts`(1。Batch 1 で消える) | 1・5 |
| `primary.subtle` | `primary.100` | green.100 | 3件: `recipes/button.ts`・`sessions/_components/CalendarView/styles.ts`・`elements/toast/styles.ts` | 5 |
| （削除のみ） | `primary.600`・`700`・`800` | — | 0件 | 5 |
| `warning.subtle` | `bg.warning` | status.pending.bg | 2件: `recipes/alert.ts` | 5 |
| `border.subtle` | `border.paper` | mist.200 | 35件 / 23（app 配下は Batch 6、残りは Batch 7） | 6・7 |
| `border.default` | `border.paperStrong` | mist.300 | 3件: `about/_components/styles.ts`・`feedback/_components/VoteButton/styles.ts`・`blocks/ParticipantCard/styles.ts` | 6・7 |
| （削除のみ） | `shadows.xl`・`shadows.selectedHalo`・`shadows.subHeader`・`sizes.contentWidth.compact`・`sizes.contentWidth.wide` | — | 0件 | 7 |

### 見た目が変わる所

| 場所 | 変更前 | 変更後 | Batch |
|---|---|---|---|
| Select 項目のホバー・強調 | green.50 | `bg.sunken`（mist.50） | 1 |
| Select 選択中の項目のホバー・強調 | 選択中と同じ green.100 | `primary.subtleStrong`（green.200） | 1 |
| Combobox 選択中の項目 | `primary.50` + `primary.500` | `primary.subtle` + `primary.text`、強調時 `primary.subtleStrong` | 1 |
| Dropdown 選択中の項目 | `bg.success` + `primary.500`、ホバーも green.50 | `primary.subtle` + `primary.text`、ホバー `primary.subtleStrong` | 1 |
| MemberSearchInput のキーボードの現在位置 | `primary.subtle`（緑） | `bg.sunken` | 1 |
| SearchQueryInput のキーボードの現在位置 | `bg.subtle` | `bg.sunken`（ホバーと同じ） | 1 |
| ToggleGroup `wrapped` の項目ホバー | `bg.input`（地と同じで見えない） | `bg.sunken` | 1 |
| Textarea 読み取り専用 | 指定なし | `bg.sunken`、ホバーで変えない | 2 |
| Combobox `form`・`minimal` の無効 | 地の指定なし | `bg.disabled` | 2 |
| Checkbox・Switch の無効のラベル、Dropdown の無効項目 | `icon.muted`（mist.450） | `text.placeholder`（mist.500） | 4 |
| Avatar フォールバック（primary）の文字 | `icon.primary`（配色で変わる） | `primary.text` | 4 |

上の表に無い付け替えは、すべて値が同じ（名前だけの変更）。

## 前提条件

- 環境: トークンを消したあとは `pnpm exec panda codegen` で `styled-system/` を作り直す（git 管理外。作り直さないと型に反映されない）
- データ: なし
- 事前実装: なし。各 Batch の最初に `git grep` で参照を数え直し、この計画の件数と違えば表を直してから進める
- 共通ルール: 生の色・任意値 `'[...]'` を新しく書かない。別ファイルの値を `css()`/`cva()` に渡さない。`semanticTokens.ts` のコメントは残した名前の役割に合わせて書き直す
- 実装は Codex ハーネスで行う。E2E・Storybook のビルドは実行しない（見た目の確認はユーザーが Storybook で行う）

---

## Batch 1: ドロップダウンの強調と選択の色を分ける（`bg.highlighted` を統合）

11ファイル・約60行。

### Step 1-1. semanticTokens の更新

- 対象: `src/styles/semanticTokens.ts`
- `bg.highlighted` を削除する。`bg.sunken` のコメントを「白より一段沈んだ面（補助ボタン・情報タイル・field 型入力欄の地・読み取り専用の欄・一覧項目のホバー/キーボード強調）」にする。
- `primary.200` を `primary.subtleStrong: { value: '{colors.green.200}' }` に改名し、「subtle より一段濃い地（選択中の項目の強調など）」とコメントを付ける。`subtle` の後に置く。

### Step 1-2. Select・Combobox・Menu のレシピ

- 対象: `src/styles/recipes/select.ts`・`combobox.ts`・`menu.ts`
- `item` の `_hover`・`_highlighted` を `bg: 'bg.sunken'` にする。
- `_selected` を `{ bg: 'primary.subtle', color: 'primary.text', fontWeight: 'medium', _hover: { bg: 'primary.subtleStrong' }, _highlighted: { bg: 'primary.subtleStrong' } }` にする（Select・Combobox）。Combobox の `primary.50`・`primary.500` はここで無くなる。
- Menu は `bg.highlighted` を `bg.sunken` に替えるだけ。
- `minimal` variant のトリガーのホバー `bg.highlighted` を `bg.sunken` にする（Select・Combobox）。
- `_disabled` の `_hover: transparent` と、Select の複数選択の角丸（`data-state=checked`）は変えない。

### Step 1-3. Dropdown・DatePicker・ToggleGroup

- 対象: `src/components/elements/dropdown/styles.ts`・`src/components/elements/date-picker/styles.ts`・`src/styles/recipes/toggle-group.ts`
- Dropdown: `dropdownTrigger`・`dropdownItem` のホバーを `bg.sunken` に。`selected.true` を `{ bg: 'primary.subtle', color: 'primary.text', _hover: { bg: 'primary.subtleStrong' } }` に。
- DatePicker: `datePicker_navButton`・`datePicker_viewTrigger` のホバーを `bg.sunken` に。
- ToggleGroup: `default` のホバーを `bg.sunken` に。`wrapped` のホバー `bg.input` を `bg.sunken` に。

### Step 1-4. 画面側の独自の listbox と ScheduleCalendar

- 対象: `src/app/(main)/sessions/new/_components/ParticipantsSection/styles.ts`・`src/app/(main)/sessions/[id]/styles.ts`・`src/app/(main)/scenarios/_components/SearchQueryInput/styles.ts`・`src/components/blocks/ScheduleCalendar/styles.ts`
- ParticipantsSection: `memberSearch_item` の `_hover` と `&[data-active=true]` を `bg.sunken` に（キーボードの現在位置は選択ではなく強調）。
- sessions/[id]: `bg.highlighted` を `bg.sunken` に。
- SearchQueryInput: `option` の `_selected`（キーボードの現在位置）を `bg.sunken` に。
- ScheduleCalendar: `primary.200` を `primary.subtleStrong` に。

### Review Checkpoint: Batch 1

- [ ] `pnpm exec panda codegen` → `pnpm typecheck` 通過
- [ ] biome 通過
- [ ] `pnpm vitest --maxWorkers=2 src/components/elements/select src/components/elements/combobox src/components/elements/dropdown src/components/elements/toggle-group "src/app/(main)/sessions/new" "src/app/(main)/scenarios/_components/SearchQueryInput"` 通過
- [ ] `git grep -nE "bg\.highlighted|colors-bg-highlighted|primary\.200|colors-primary-200" -- src` が0件
- [ ] `pnpm exec panda cssgen --outfile <一時ファイル>` の出力に `--colors-bg-highlighted`・`--colors-primary-200` が無く、`--colors-primary-subtle-strong` がある
- [ ] `/review-diff` → 指摘修正 → コミット
- [ ] ユーザーが Storybook の Select・Combobox・Dropdown で、ホバー（灰）・選択中（緑）・選択中にホバー（濃い緑）を見分けられるか確かめる

## Batch 2: 面のトークンの統合と、読み取り専用・無効の地をそろえる

10ファイル・約40行。

### Step 2-1. semanticTokens の更新

- 対象: `src/styles/semanticTokens.ts`
- `bg.readOnly`・`bg.input`・`bg.neutral`・`bg.control` を削除する。
- コメント: `bg.muted`「面より一段濃い地（小さなラベル・中立の状態のピル・選択中の項目・入力欄のホバー）」、`bg.raised`「手前に浮く白い面（メニュー・ポップオーバー・チェックやつまみの白い地）」、`bg.disabled`「操作できない入力欄・操作部の地。opacity.disabled と組み合わせ、ホバーでは変えない」。

### Step 2-2. 入力欄の読み取り専用と無効

- 対象: `src/styles/recipes/input.ts`・`textarea.ts`・`combobox.ts`
- input.ts: `_readOnly` と `'&:has(input[readonly])'` の `bg.readOnly` を `bg.sunken` に。ホバーの `bg.muted` に上書きされないこと（条件の順と `:has()` の詳細度）をユーザーが Storybook で確かめる。
- textarea.ts: base に `_readOnly: { bg: 'bg.sunken' }` を足す。
- combobox.ts: `variant.form.control`・`minimal.control` に `_disabled: { bg: 'bg.disabled' }` を足す（Select の trigger と同じ形）。

### Step 2-3. `bg.input`・`bg.neutral`・`bg.control` の付け替え

- 対象: `src/components/blocks/ReviewCard/styles.ts`・`src/components/elements/tags-input/styles.ts`・`src/components/elements/Pill/styles.ts`・`src/components/elements/checkbox/styles.ts`・`src/components/elements/radio-group/styles.ts`・`src/components/elements/slider/styles.ts`
- `bg.input` → `bg.muted`（ReviewCard・tags-input）、`bg.neutral` → `bg.muted`（Pill の gray）。同じ行の Pill の `text.neutral`（2か所、`token(colors.text.neutral)` を含む）→ `text.secondary`。
- `bg.control` → `bg.raised`（checkbox・radio-group×2・slider）。

### Review Checkpoint: Batch 2

- [ ] `pnpm exec panda codegen` → `pnpm typecheck` 通過
- [ ] biome 通過
- [ ] 該当部品の vitest 通過（input・textarea・combobox・Pill・checkbox・radio-group・slider・tags-input のうちテストがあるもの）
- [ ] `git grep -nE "bg\.(readOnly|input|neutral|control)['\")]|colors-bg-(read-only|input|neutral|control)\b" -- src` が0件。cssgen の出力にも無い
- [ ] `/review-diff` → 指摘修正 → コミット

## Batch 3: `text.onRaised` を `text.body` にまとめる

12ファイル・約15行。値は変わらない。

### Step 3-1. semanticTokens の更新

- `text.onRaised` を削除。`text.body` のコメントに「手前に浮く面（メニュー・モーダル）の本文・項目」を加える。

### Step 3-2. 参照の付け替え

- 対象: `src/app/(main)/sessions/[id]/schedule/availability/_components/WorkspaceLayoutFrame/styles.ts`・`src/components/blocks/FilterBottomSheet/styles.ts`・`src/components/elements/dropdown/styles.ts`・`src/components/elements/modal/styles.ts`(2)・`src/components/elements/tags-input/styles.ts`・`src/components/elements/toast/styles.ts`・`src/styles/recipes/combobox.ts`・`menu.ts`・`select.ts`(2)・`tabs.ts`・`toggle-group.ts`
- `text.onRaised` → `text.body`（13件）。

### Review Checkpoint: Batch 3

- [ ] `pnpm exec panda codegen` → `pnpm typecheck` 通過、biome 通過
- [ ] `pnpm vitest --maxWorkers=2 src/components/elements` 通過
- [ ] `git grep -nE "text\.onRaised|colors-text-on-raised" -- src` が0件。cssgen の出力にも無い
- [ ] `/review-diff` → コミット

## Batch 4: `text.neutral` の統合と、文字に使っている `icon.*` の付け替え

7ファイル・約15行。

### Step 4-1. semanticTokens の更新

- `text.neutral` を削除。`text.secondary` のコメントに「入力欄や中立の状態を示すラベル」を、`text.placeholder` のコメントを「プレースホルダー・無効の文字」にする。

### Step 4-2. `text.neutral` の残り

- 対象: `AvailabilityTimeBlockEditor/styles.ts`・`src/components/elements/file-upload/styles.ts`・`src/components/elements/switch/styles.ts`
- `text.neutral` → `text.secondary`。

### Step 4-3. 文字に使っている `icon.*`

- 対象: `src/components/elements/checkbox/styles.ts`・`switch/styles.ts`・`dropdown/styles.ts`・`avatar/styles.ts`
- `checkboxLabel` の `disabled.true.color`、`switchLabel` の `_disabled.color`、`dropdownItem` の `disabled.true.color` を `icon.muted` → `text.placeholder`。
- `avatarFallback` の `tone.primary.color` を `icon.primary` → `primary.text`。
- SVG アイコン・アイコンボタンの `icon.*` はそのまま。

### Review Checkpoint: Batch 4

- [ ] `pnpm exec panda codegen` → `pnpm typecheck` 通過、biome 通過
- [ ] checkbox・switch・dropdown・avatar・file-upload の vitest 通過
- [ ] `git grep -nE "text\.neutral|colors-text-neutral" -- src` が0件。cssgen の出力にも無い
- [ ] `git grep -nE "color: 'icon\." -- src` の結果がすべてアイコン
- [ ] `/review-diff` → コミット

## Batch 5: `error.textDark`・`primary` の数値の別名・`bg.warning` の統合

11ファイル・約25行。値は変わらない。

### Step 5-1. semanticTokens の更新

- `error.textDark`、`primary.50`・`100`・`600`・`700`・`800`、`bg.warning` を削除。`primary` の冒頭コメントを残るキー（300・500 と役割名）に合わせる。

### Step 5-2. `error.textDark` → `error.text`

- 対象: `src/app/(main)/feedback/_components/feedbackStatusStyles.ts`・`src/app/(main)/scenarios/import/_components/styles.ts`・`src/app/(main)/sessions/[id]/styles.ts`(3)・`src/app/(main)/sessions/[id]/_components/styles.ts`(2)・`src/components/blocks/ConfirmDialog/styles.ts`・`src/components/elements/modal/styles.ts`（9件）

### Step 5-3. `primary.50/100` と `bg.warning`

- 対象: `src/styles/recipes/button.ts`・`src/app/(main)/sessions/_components/CalendarView/styles.ts`・`src/components/elements/toast/styles.ts`・`src/styles/recipes/alert.ts`
- `primary.50` → `primary.subtleHover`（button.ts 2件）、`primary.100` → `primary.subtle`（button.ts・CalendarView・toast）、`bg.warning` → `warning.subtle`（alert.ts 2件）。

### Review Checkpoint: Batch 5

- [ ] `pnpm exec panda codegen` → `pnpm typecheck` 通過、biome 通過
- [ ] button・alert・toast・ConfirmDialog・sessions の vitest 通過
- [ ] `git grep -nE "error\.textDark|primary\.(50|100|600|700|800)['\")]|bg\.warning|colors-(error-text-dark|primary-(50|100|600|700|800)|bg-warning)\b" -- src` が0件。cssgen の出力にも無い
- [ ] `/review-diff` → コミット

## Batch 6: `border.paper` / `border.paperStrong` の付け替え（app 配下）

13ファイル・約25行。`semanticTokens.ts` は変えない（削除は Batch 7）。

### Step 6-1. 参照の付け替え

- 対象（括弧内は件数）: `src/app/(main)/about/_components/styles.ts`（paper 1・paperStrong 1）、`feedback/[id]/_components/styles.ts`(1)、`feedback/_components/VoteButton/styles.ts`（paper 1・paperStrong 1）、`profile/_components/styles.ts`(3)、`scenarios/import/_components/styles.ts`(3)、`scenarios/[id]/_components/ScenarioDetailPanel/styles.ts`(1)、`scenarios/_components/ScenarioCompactPane/styles.ts`(3)、`scenarios/_components/SearchQueryInput/styles.ts`(1)、`sessions/new/_components/ScenarioSelectSection/styles.ts`(2)、`sessions/[id]/schedule/availability/_components/WorkspaceStickyBar/styles.ts`(1)、`sessions/[id]/styles.ts`(1)、`sessions/_components/styles.ts`(1)、`src/app/_components/landing/heroStyles.ts`(1)
- `border.paper` → `border.subtle`、`border.paperStrong` → `border.default`。

### Review Checkpoint: Batch 6

- [ ] `pnpm typecheck` 通過、biome 通過
- [ ] `pnpm vitest --maxWorkers=2 src/app` 通過
- [ ] `git grep -nE "border\.paper" -- src/app` が0件
- [ ] `/review-diff` → コミット

## Batch 7: `border.paper` の残りと、使われていないトークンの削除

12ファイル・約35行。

### Step 7-1. 参照の付け替え（components・styles・テスト）

- 対象: `src/components/blocks/BottomNav/styles.ts`(2)・`CreationLayout/styles.ts`(3)・`SectionToc/styles.ts`(1)・`SpeedDialFAB/styles.ts`(2)・`ParticipantCard/styles.ts`（paperStrong 1）、`src/styles/recipes/button.ts`(2)・`chip.ts`(1)・`select.ts`(1)、`src/styles/sectionSurface.ts`(1)、`src/components/elements/button/button.test.tsx`(1)・`select/select.test.tsx`(1)
- `border.paper` → `border.subtle`、`border.paperStrong` → `border.default`。テストの期待値も替える。

### Step 7-2. 境界線のトークンを消す

- `border.paper`・`border.paperStrong` を削除。`border.subtle` に「面（カード・条件カード・検索欄）の 1px 境界線、区切り」、`border.default` に「面のホバー時・強調時の境界線、入力欄などの標準の線」とコメントを付ける。

### Step 7-3. 使われていない色以外のトークンを消す

- `shadows.xl`・`shadows.selectedHalo`・`shadows.subHeader`・`sizes.contentWidth.compact`・`sizes.contentWidth.wide` を削除。
- 直前に `git grep -nE "selectedHalo|subHeader|contentWidth\.(compact|wide)|shadows-(xl|selected-halo|sub-header)" -- src` で0件を確かめる。

### Review Checkpoint: Batch 7

- [ ] `pnpm exec panda codegen` → `pnpm typecheck` 通過、biome 通過
- [ ] `pnpm vitest --maxWorkers=2 src/components src/styles` 通過
- [ ] `git grep -nE "border\.paper|colors-border-paper" -- src` が0件。cssgen の出力に `--colors-border-paper`・`--colors-border-paper-strong`・`--shadows-selected-halo`・`--shadows-sub-header`・`--sizes-content-width-compact`・`--sizes-content-width-wide` が無い
- [ ] 下の「検証方法」の一括の grep が0件
- [ ] `/review-diff` → コミット

---

## ファイル一覧

### 新規ファイル

なし

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `src/styles/semanticTokens.ts` | 統合・削除・改名（`primary.subtleStrong`）・コメント（B1〜B5・B7） |
| `src/styles/recipes/select.ts` | 強調・選択の配色（B1）、onRaised（B3）、border.paper（B7） |
| `src/styles/recipes/combobox.ts` | 強調・選択の配色（B1）、無効の地（B2）、onRaised（B3） |
| `src/styles/recipes/menu.ts` | 強調（B1）、onRaised（B3） |
| `src/styles/recipes/toggle-group.ts` | 強調・wrapped のホバー（B1）、onRaised（B3） |
| `src/styles/recipes/input.ts`・`textarea.ts` | 読み取り専用（B2） |
| `src/styles/recipes/button.ts` | primary.50/100（B5）、border.paper（B7） |
| `src/styles/recipes/alert.ts` | bg.warning（B5） |
| `src/styles/recipes/tabs.ts`・`chip.ts`、`src/styles/sectionSurface.ts` | onRaised（B3）、border.paper（B7） |
| `src/components/elements/dropdown/styles.ts` | 強調・選択（B1）、onRaised（B3）、無効の文字（B4） |
| `src/components/elements/date-picker/styles.ts` | 強調（B1） |
| `src/components/elements/{Pill,checkbox,radio-group,slider,tags-input}/styles.ts`、`src/components/blocks/ReviewCard/styles.ts` | bg の統合（B2）。checkbox は無効のラベル（B4）、tags-input は onRaised（B3） |
| `src/components/elements/{modal,toast,switch,avatar,file-upload}/styles.ts` | onRaised・text.neutral・icon→text・textDark・primary.100（B3〜B5） |
| `src/components/blocks/{FilterBottomSheet,ConfirmDialog,ScheduleCalendar,BottomNav,CreationLayout,SectionToc,SpeedDialFAB,ParticipantCard}/styles.ts` | 各トークンの付け替え（B1・B3・B5・B7） |
| `src/components/elements/button/button.test.tsx`・`select/select.test.tsx` | 期待値（B7） |
| `src/app/(main)/**/styles.ts` ほか | 強調色・各トークンの付け替え（B1・B3〜B6） |

## 検証方法

### 自動テスト

```bash
pnpm exec panda codegen
pnpm typecheck
pnpm vitest --maxWorkers=2
pnpm exec panda cssgen --outfile <リポジトリ外の一時ファイル>
# 消したトークンが残っていないこと（0件）
git grep -nE "bg\.(highlighted|readOnly|input|neutral|control|warning)['\")]|text\.(onRaised|neutral)['\")]|error\.textDark|primary\.(50|100|200|600|700|800)['\")]|border\.paper|selectedHalo|subHeader|contentWidth\.(compact|wide)" -- src
grep -cE -- "--colors-(bg-(highlighted|read-only|input|neutral|control|warning)|text-(on-raised|neutral)|error-text-dark|primary-(50|100|200|600|700|800)|border-paper(-strong)?)\b|--shadows-(selected-halo|sub-header)|--sizes-content-width-(compact|wide)" <一時ファイル>
```

E2E と Storybook のビルドはユーザーの決まりで実行しない。

### 手動テスト（ユーザーが Storybook で行う）

- [ ] Select・Combobox・Dropdown: ホバーは灰、選択中は緑、選択中にホバー・キーボードで来ると濃い緑。Select の複数選択でも同じ
- [ ] Menu のホバーとキーボードの強調が灰（変更前と同じ）
- [ ] 参加者検索・シナリオ検索の候補で、ホバーとキーボードの現在位置が同じ灰
- [ ] ToggleGroup `wrapped` でホバーが見える
- [ ] Input・Textarea の読み取り専用が `bg.sunken` で、ホバーしても変わらない
- [ ] Input・Textarea・Select・Combobox・Checkbox・TagsInput の無効が `bg.disabled` と半透明
- [ ] Checkbox・Switch の無効のラベルと Dropdown の無効項目が `text.placeholder`。Avatar（primary）の文字が `primary.text`
- [ ] 配色（緑・青・クリーム＋紺）を切り替えても崩れない
