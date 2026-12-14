# UIデザインシステム

本プロジェクトのUIデザイン仕様。**UI実装時は必ずこのファイルを参照すること。**

> **コンポーネントの詳細な挙動**（ホイール操作、キーボード操作等）は `ui-component-behavior` メモリを参照。

テーマ: **モダン × ソフト × レイヤードUI** - 淡い緑みがかった白背景、カスタムブランドグリーン（#059568）ベース

---

## 1. カラーパレット（最重要）

**カラーの正は `src/styles/tokens/colors.ts`（OKLCH直書き）**。全ファミリーで同一の L/C ランプを共有し、色相(H)だけ変える「同一トーン」設計。基準 primary.500 = `oklch(0.674 0.103 148)`（≒#68A872、モックの登録ボタン採取色）。

> ⚠️ 以下のHEX値は**旧パレットの参考**で現行とは異なる（色味・形式とも）。実値は必ず colors.ts を参照し、ここに重複させない。

### トークンの2層構造（厳守）

> **正典は `.claude/rules/styling-rules.md` の「トークンの2層構造と追加ルール」**（Codex 用 AGENTS.md にもミラーされる）。ここはその要約・リコール用。変更時は styling-rules.md を先に直すこと。

色は必ずトークンで定義し、コンポーネントに生の色値をハードコードしない。トークンは **2層** に分け、役割を混ぜない。

| 層 | ファイル | 役割 | 命名 | 値の形式 |
|----|---------|------|------|---------|
| **base（`colors`）** | `src/styles/tokens/colors.ts`（+`colorValues.ts`） | **ベースカラーの定義そのもの**。色相・明度のパレット。意味は持たない | 色相＋段階（`green.500`, `gray.100`, `paperBorder.50`） | **すべて OKLCH** |
| **semantic（`semanticTokens`）** | `src/styles/semanticTokens.ts` | base に **意味・役割を与えた別名**。コンポーネントはこちらを参照 | 用途・役割（`bg.card`, `text.body`, `border.default`） | base への参照（`{colors.green.500}`） |

- **`colors` と `semanticTokens` は別物**。`colors` は「どんな色があるか」、`semanticTokens` は「その色を何に使うか」。semantic は必ず base を参照し、semantic に生の OKLCH を直書きしない。
- コンポーネントが参照するのは原則 **semantic トークン**（意味）。base を直接参照するのは、意味付けが不要な純粋な色相利用（例: 色相そのものを見せる色見本やバッジ）に限る。

### トークン追加ルール（乱立の再発防止）

> 背景: 整理前は **同じカラーコードのトークンが各所に乱立**していた（同じ色を別名で何度も定義）。これを繰り返さないための追加基準。

1. **まず既存で賄えないか探す**。新色を足す前に、`get_tokens` / `get_semantic_tokens`（PandaCSS MCP）や既存トークンで代用できないか必ず確認する。
2. **その追加は本当に必要か問う**。既存の役割トークンに寄せられるなら追加しない。「この画面専用」の色を増やさない。
3. **base への追加は OKLCH で**、同一 L/C ランプ・同一トーン設計を崩さない（色相のみ変える）。
4. **semantic の命名は汎用的・カテゴリー的に**。詳細で固有の名前（`scenarioDetailHeadDivider` 等）は避け、**再利用できる役割名**（`border.subtle`, `bg.card`, `text.secondary` 等）を付ける。1コンポーネント専用に見える名前は乱立の予兆。
5. 迷ったら**役割の粒度を上げて共有**する（「シナリオ詳細の枠線」ではなく「カード面の枠線=`paperBorder`」）。

### 背景色

```typescript
// 実値は semanticTokens.ts / colorValues.ts（OKLCH）。以下は対応の目安。
bg: {
  page: 'canvas',         // ページ背景（淡い緑みの白 oklch(0.975 0.004 150)）
  card: 'paper',          // カード面背景（純白ではなく僅かに緑みの白 oklch(0.988 0.005 120)）
  input: 'gray.100',      // 入力フィールド
  disabled: 'gray.200',   // 無効状態
}
```

**更新（2026-07）**: カード背景は純白（`#FFFFFF`）から **`paper`（淡い緑みの白）** に変更。あわせてカード面用の薄ボーダー・極淡グリーン面のトークンを追加した。

```typescript
// カード面のレイヤード表現用トークン（colorValues.ts）
paper: 'oklch(0.988 0.005 120)',      // カード面背景（bg.card）
canvas: 'oklch(0.975 0.004 150)',     // ページ背景（bg.page）
paperBorder: {                         // カード面用の緑みグレー薄ボーダー（gray と同一 L ランプ・色相のみ緑 H=120）
  50:  'oklch(0.965 0.006 120)',       // 主カードの枠
  100: 'oklch(0.935 0.009 120)',       // 内側サブカード枠 / メタ区切り線
  200: 'oklch(0.875 0.012 120)',
},
lightGreen: {                          // ほぼ白の極淡グリーン面（ボックス内側相当）
  bg:     'oklch(0.985 0.010 148)',
  border: 'oklch(0.930 0.022 148)',
},
```

### プライマリ（カスタムブランドグリーン、#059568ベース）

```typescript
primary: {
  50:  '#E9FCF2',  // 最も淡い（選択状態の背景等）
  100: '#D1F5E3',  // チップ選択時
  200: '#AAE8C9',
  300: '#6FCEA3',
  400: '#34B181',
  500: '#059568',  // メインカラー（ボタン、アクティブ状態）
  600: '#0B7552',  // ホバー時
  700: '#085F41',  // アクティブ時
  800: '#074A33',  // テキスト用
  900: '#083826',
}
```

### グレー（H=264 blue-gray tint）

```typescript
gray: {
  50:  '#F6F7F7',  // 背景のバリエーション
  100: '#EAEBED',  // 入力フィールド背景
  200: '#D5D7DB',  // ボーダー、無効状態
  300: '#B4B7BF',  // ボーダー
  400: '#9398A3',  // プレースホルダー
  500: '#777E8C',  // サブテキスト
  600: '#5B6374',
  700: '#475061',  // 本文テキスト
  800: '#383F4C',  // 見出しテキスト
  900: '#292F3A',
}
```

### アクセント

```typescript
accent: {
  orange: '#A57230',   // 警告（orange.500）
  red: '#D54443',      // エラー、削除（red.500）
  purple: '#9659DA',   // システムバッジ（purple.500）
}
```

### その他のカラー

```typescript
orange: {
  50:  '#FEF5EC',
  100: '#FBE8D2',  // 警告背景
  200: '#F8D0A3',
  300: '#EEA74B',
  400: '#C78A3C',  // レーティング filled
  500: '#A57230',
  600: '#835923',
  700: '#6B471A',
  800: '#553711',  // 警告テキスト
}

red: {
  50:  '#FDF4F4',  // エラー背景
  100: '#FAE6E3',
  200: '#F6CCC8',
  300: '#EF9F98',
  400: '#E96C66',
  500: '#D54443',  // エラーデフォルト
  600: '#AA3433',  // エラーホバー、エラーテキスト
  700: '#8A2827',
  800: '#6F1D1D',  // エラーテキスト(dark)
}

purple: {
  50:  '#F8F5FD',
  100: '#EEE8F9',  // パープルサブトル
  500: '#9659DA',  // パープルデフォルト
  600: '#7A3DB8',  // パープルホバー
  800: '#4E2478',  // パープルテキスト
}

info: {
  50:  '#F3F7FD',
  100: '#E3ECF9',  // 情報背景
  200: '#C8D9F3',
  500: '#437BD9',  // 情報デフォルト
  600: '#2C60B5',  // 情報ホバー
  800: '#173C78',  // 情報テキスト
}
```

### 色の使用ガイドライン

- **背景**: ページは `canvas`（淡い緑みの白）、カード面は `paper`（純白ではなく僅かに緑みの白）
- **テキスト**: gray.800（見出し）、gray.700（本文）、gray.500（サブ）
- **プライマリ**: primary.500をメインに、ホバーで600、アクティブで700
- **エラー**: red.500（#D54443）
- **blue-gray tintのグレーを使用**: 純粋なグレーではなくH=264の色相あり

---

## 2. 影・角丸・余白

### シャドウ（コンポーネント別）

```typescript
shadows: {
  // 汎用
  sm: '0 1px 2px rgba(0, 0, 0, 0.05)',
  md: '0 1px 3px rgba(0, 0, 0, 0.10)',
  lg: '0 4px 6px rgba(0, 0, 0, 0.10)',
  xl: '0 8px 16px rgba(0, 0, 0, 0.15)',

  // コンポーネント別
  card: {
    default: '0 4px 16px rgba(0, 0, 0, 0.06)',
    hover: '0 8px 24px rgba(0, 0, 0, 0.10)',
  },
  button: {
    primary: '0 2px 4px rgba(5, 149, 104, 0.25)',
    secondary: '0 1px 3px rgba(0, 0, 0, 0.10)',
    destructive: '0 2px 4px rgba(213, 68, 67, 0.25)',
  },
  menu: '0 4px 16px rgba(0, 0, 0, 0.08)',
  dialog: '0 8px 24px rgba(0, 0, 0, 0.12)',
  header: '0 2px 8px rgba(0, 0, 0, 0.05)',
  panel: '0 4px 16px rgba(0, 0, 0, 0.04)',
  toast: '0 4px 12px rgba(0, 0, 0, 0.08)',
  fab: '0 4px 12px rgba(5, 149, 104, 0.25)',
}
```

### 角丸

| 用途 | サイズ | PandaCSSトークン |
|------|--------|-----------------|
| カード、パネル | 16px | `2xl` |
| チップ、タグ、ボタン | 12px | `xl` |
| 入力フィールド | 8px | `lg` または `md` |

> **Note**: borderRadius は厳密なトークン使用の対象外。計算値（例: `calc(...)` やコンテキストに応じた値）の使用も許容される。

### セクション間の余白

| 場所 | トークン |
|------|---------|
| 検索パネル → 結果ヘッダー | `mb: 'lg'` |
| 結果ヘッダー → カードリスト | `mb: 'lg'` |
| パネル内のセクション間 | divider の `my: 'lg'` |

---

## 3. コンポーネントパターン

### カード（レイヤードカード / 2026-07 更新）

```typescript
{
  bg: 'card.bg',              // paper（淡い緑みの白）。純白ではない
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'paperBorder.50',  // 薄い緑みグレー枠。内側サブカードは paperBorder.100
  borderRadius: '2xl',       // 16px
  overflow: 'hidden',
  boxShadow: 'card.default',  // 0 4px 16px（薄影で浮遊感）
  transition: 'all {durations.slow} ease',
  _hover: {
    boxShadow: 'card.hover',  // 0 8px 24px
    transform: 'translateY(-2px)',
  },
}
```

**重要（更新）**: カード面は **`paper` 背景 ＋ `paperBorder` 薄ボーダー ＋ ソフト影の併用**（レイヤードカード）。旧「border は使わず影のみ」から変更。ごく薄い緑みグレー枠で面の輪郭を締めつつ、影で浮遊感を残す。border 値は必ず `paperBorder.*` トークンを参照（ハードコード禁止）。

> 実装参照: `src/app/(main)/scenarios/[id]/_components/ScenarioDetailPanel/styles.ts`（`mainCard` / `sectionCard` / `head`）。
> **追従漏れ**: 一覧の `ScenarioCard` は現状まだ純白＋影のみ・ボーダーなし。新方針への移行は別タスク。

### チップ（選択可能なタグ）

```typescript
// 非選択
{
  bg: 'gray.100',       // #EAEBED
  color: 'gray.600',    // #5B6374
  borderRadius: '12px',
  _hover: {
    bg: 'gray.200',     // #D5D7DB
  },
}

// 選択時
{
  bg: 'primary.100',    // #D1F5E3
  color: 'primary.800', // #074A33
}
```

### 入力フィールド

```typescript
{
  px: 'md',
  py: 'sm',
  border: 'none',
  borderRadius: 'lg',
  bg: 'gray.100',          // #EAEBED
  _hover: { bg: 'gray.200' },  // #D5D7DB
  _focus: {
    bg: 'gray.200',
    outline: '2px solid',
    outlineColor: 'primary.500',  // #059568
  },
}
```

### ボタン

```typescript
// Primary
{
  bg: 'primary.500',    // #059568
  color: 'white',
  _hover: { bg: 'primary.600' },  // #0B7552
  _active: { bg: 'primary.700' }, // #085F41
  boxShadow: '0 2px 4px rgba(5, 149, 104, 0.25)',
}

// Secondary
{
  bg: 'white',
  color: 'gray.700',    // #475061
  border: '1px solid',
  borderColor: 'gray.300',  // #B4B7BF
  _hover: { bg: 'gray.50' },  // #F6F7F7
}

// Destructive
{
  bg: 'red.500',         // #D54443
  color: 'white',
  _hover: { bg: 'red.600' },  // #AA3433
  boxShadow: '0 2px 4px rgba(213, 68, 67, 0.25)',
}
```

### 区切り線

**CSS の border-top ではなく `<hr>` 要素を使用**（セマンティックHTML）

```tsx
<hr className={styles.divider} />
```

---

## 4. 禁止パターン

| 禁止 | 理由 | 代替 |
|------|------|------|
| 生の色値をコンポーネントに直書き | 一貫性が崩れる | トークン名を参照。**カラートークン本体（colors.ts）は OKLCH で定義**するのが現行方針（旧HEX禁止は撤回）。DB動的色は Tag→Pill tone="custom" |
| カード輪郭に `1px solid #...` をハードコード | 一貫性が崩れる | **カード面は `paperBorder.*` 薄ボーダー ＋ `card.default` 影を併用**（トークン参照。生値の直書き禁止） |
| ハードコードされた色を直接使用 | 一貫性が崩れる | セマンティックトークンを使用 |
| `w: '48px', h: '48px'` でアイコンサイズ | ページ間で不統一 | `fontSize` トークン |
| Tailwindカラー値の使用 | 実装はカスタムパレット | `colors.ts`の値を使用 |

---

## 5. 実装チェックリスト

### 必須（実装前に確認）
- [ ] 色はトークン（colors.ts=OKLCH / semanticTokens）を参照しているか（生値の直書きをしていないか）
- [ ] 影はコンポーネント別トークンを使用しているか
- [ ] カード面は `paper` 背景 ＋ `paperBorder` 薄ボーダー ＋ `card.default` 影になっているか（border 値はトークン参照）
- [ ] ページ背景は `bg.page`（=`canvas` 淡い緑みの白）、カード背景は `bg.card`（=`paper`）を使用しているか

### 統一性（実装後に確認）
- [ ] シナリオ一覧とセッション一覧で同じスタイルを使っているか
- [ ] ボタンのバリアントは適切か

---

## 6. 設計原則

### デザインコンセプト

**モダン × ソフト × レイヤードUI**

| 原則 | 説明 |
|------|------|
| レイヤードカード（更新） | **カード面は `paper` 背景 ＋ `paperBorder` 薄ボーダー ＋ ソフト影を併用**（ごく薄い緑みグレー枠＋浮遊感）。旧「カードはボーダーレス・影のみ」から更新。border が最適な他の箇所（フォーカスリング/入力欄/高密度な表の区切り/同一elevation面の境界/半透明・画像上の輪郭/選択強調）も意図的に使ってよい。判断基準=浮かせたい:影/同高さで区切り:border。border はトークン参照（カード面=`paperBorder.*` / 汎用=`border.*`・`borders.soft`。ハードコード禁止） |
| ソフト | 角丸、柔らかい影で優しい印象 |
| レイヤード | 影の強弱＋薄ボーダーで奥行きと階層を表現 |
| 淡い背景 | ページは `canvas`、カード面は `paper`（いずれも淡い緑みの白）でコンテンツを引き立てる |

### インタラクション

- **ホバー**: `translateY(-1〜2px)` + 影の強調
- **トランジション**: `all {durations.slow} ease`（カード）、`all {durations.normal} ease-in-out`（チップ）
- **フォーカス**: 2px のフォーカスリングで明示

### アクセシビリティ（WCAG AA）

- 通常テキスト: コントラスト比 4.5:1 以上
- 大きいテキスト: コントラスト比 3:1 以上
- UIコンポーネント: コントラスト比 3:1 以上
