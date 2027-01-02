# スタイリング (PandaCSS)

## スタイル定義ファイル

- **CSSスタイルは同階層の`styles.ts`に定義し、インポートして使用する**
- コンポーネントファイル内にスタイル定義を書かない

```
src/components/elements/Button/
├── Button.tsx       # コンポーネント本体
├── styles.ts        # スタイル定義
└── index.ts

src/app/(main)/users/me/
├── page.tsx         # ページコンポーネント
├── styles.ts        # ページのスタイル
└── _components/
```

**styles.ts**:
```typescript
import { css, cva } from '@/styled-system/css'

// 静的スタイル
export const container = css({
  maxW: '800px',
  mx: 'auto',
  px: '4',
})

// バリアント付きスタイル
export const button = cva({
  base: { padding: '4', rounded: 'md' },
  variants: {
    variant: {
      primary: { bg: 'blue.500' },
      secondary: { bg: 'gray.500' },
    },
  },
})
```

## CSS関数の命名規則

- **camelCaseを使用する**
- 複数の要素がある場合は `コンポーネント名_要素名` の形式でアンダースコア区切り

```typescript
// OK - camelCase + アンダースコア区切り
export const editForm_container = css({ ... })
export const editForm_title = css({ ... })
export const editForm_submitButton = css({ ... })
export const card_header = css({ ... })

// NG - kebab-case
export const edit_form_container = css({ ... })
export const editFormContainer = css({ ... })  // 要素の区切りが不明瞭
```

**使用側**:
```typescript
import * as styles from './styles'

export const MyComponent = () => {
  return <div className={styles.container}>...</div>
}
```

## レシピの使用

```typescript
import { button } from '@/styled-system/recipes'

<button className={button({ variant: 'primary', size: 'md' })}>
```

## 別ファイルの値を `css()`・`cva()` に渡さない（必須）

PandaCSS はコンポーネント側の `css()`・`cva()`・`sva()` をビルド時に静的に読み取って CSS を作る。**別のファイルから import した値（定数・オブジェクト）は追えない**ため、クラス名だけが付いて CSS が生成されない（画面では高さや角丸が効かず、DOM 上はクラスが付いて見えるので気づきにくい）。

| 書き方 | 扱い |
|---|---|
| `css()`/`cva()` の中に値を直接書く、同じファイル内の定数を使う | OK |
| `import { controlSizes } from '@/styles/control'` を `cva({ variants: { size: controlSizes } })` に渡す | **禁止**（CSS が生成されない） |
| 複数の部品で共有したい大きさ・角丸・状態のスタイル | `src/styles/recipes/` の config recipe（`defineRecipe` / `defineSlotRecipe`）にする。config recipe は設定の読み込み時に評価されるので import した値が使える |
| 型だけの import（`import type { ControlSize }`） | OK |

- クラス名の文字列だけを確かめるテストでは、この不具合を拾えない。共有のスタイルを足したら、`pnpm exec panda cssgen --outfile <一時ファイル>` の出力に該当クラスの規則があるかを確かめる。
- 2026-11 に Input・Textarea などが `@/styles/control` の値を `cva()` に渡し、検索欄の高さが 0 になって E2E が落ちた。

## フォーカスの枠（必須）

**フォーカスの枠（輪郭・線・地の変化）は、キーボードで操作しているときだけ出す。明確な理由が無い限り `_focusVisible` を使い、`_focus` は使わない。** モックの CSS も同じ（`:focus-visible`）。

| 書きたいこと | 書き方 | 使わない |
|---|---|---|
| 要素自身のフォーカス | `_focusVisible` | `_focus`、`:focus` |
| 中の要素のフォーカスで外枠を変える | `_focusVisibleWithin`（生の CSS は `:has(:focus-visible)`） | `_focusWithin`、`:focus-within` |

- 文字の入力欄は、`_focusVisible` でもクリックで枠が出る。ブラウザの仕様で、どこに入力されるかを示すため（`src/styles/preset.ts` の `textEntrySelector`）。これを理由に `_focus` を使わない。
- 例外は、見た目の枠ではなく「フォーカスがあるか」の判定に使うとき（例: 文字を入力している間は下のナビを隠す）。`// biome-ignore lint/plugin: 理由` を付ける。
- `src/` は Biome のプラグイン（`biome-plugins/no-focus-condition.grit`）、モックは `gen.mjs` と `audit.mjs` が検出する。

## トークンの活用

- **トークンの確認にはPandaCSS MCPツールを使用する**（ファイル直読みより優先）
- スペーシング: 数値トークン (`4`, `8`, `16`) を使用
- マジックナンバー禁止

### 任意値 `'[...]'`（Biome で検出する）

`panda.config.ts` の `strictTokens` は有効だが、`'[...]'` はその逃げ道として型を通る。そのため Biome のプラグイン（`biome-plugins/*.grit`、`biome.json` の overrides）で検出する。どれも error で、`pnpm check` と lefthook（ステージしたファイル）のコミットで止まる（移行の経緯は 計画 panda-token-cleanup（6a40b053））。

| 書き方 | 扱い |
|---|---|
| `fontSize: '[13px]'`、`h: '[41px]'`、`opacity: '[0.5]'` など、トークンで表せる値 | **禁止**。トークンに置き換える。無ければ役割名でトークンを足す（下の「トークンの2層構造と追加ルール」） |
| `color: '[text.default]'` のようにトークン名を `[]` で包む | **禁止（error）**。無効な CSS になり、ブラウザに黙って捨てられる。`'text.default'` と書く |
| `calc()`・`env()`・`min()`・`max()`・`clamp()`・`minmax()`・`repeat()`・`var(--…)`・割合・`vh`/`dvh`/`vw`・グラデーション・`translate`/`rotate`/`scale`/`blur` | 許す（プラグインが対象外にしている） |
| `gridTemplateColumns`・`gridRow` などの grid、`transitionProperty`、`mask`・`filter`・`clipPath`・`content` | 許す（トークンの無いプロパティ） |
| 上のどれにも当たらない正当な値（線の太さ `1px` など、トークンが用意されるまでのもの） | `// biome-ignore lint/plugin: 理由` を付ける。理由の無い ignore は書かない |
| 生の色（`#hex`・`rgb()`・`rgba()`・`oklch()`・`hsl()`） | 禁止。色トークンを参照する。例外は `lib/tagColor.ts`・`lib/systemColor.ts`（DB 由来の動的色）・`GoogleIcon`（決められた色のまま使う公式のマーク）とトークンの定義ファイル |
| `style={{…}}` | 禁止。例外は CSS 変数の注入（動的色・実行時の割合や位置）だけで、`biome-ignore` に理由を書く |

### PandaCSS MCP（トークン確認時は必ず使用）

トークン・レシピ・パターンを確認する際は、ファイルを直接読む前にPandaCSS MCPツールを使用すること。
MCPツールはPandaCSSが設定を解析済みの構造化データとして返すため、正確な実効値を取得できる。

| 用途 | MCPツール | 従来の方法（非推奨） |
|------|-----------|-------------------|
| トークン値の確認 | `get_tokens` | `src/styles/tokens/*.ts` を読む |
| セマンティックトークン確認 | `get_semantic_tokens` | `src/styles/semanticTokens.ts` を読む |
| カラーパレット確認 | `get_color_palette` | `src/styles/tokens/colors.ts` を読む |
| レシピ・バリアント確認 | `get_recipes` | `src/styles/recipes/*.ts` を読む |
| パターン確認 | `get_patterns` | ドキュメントを確認 |
| 使用状況分析 | `get_usage_report` | Grep で検索 |

**注意**: トークンの**追加・変更**時は引き続き該当ファイルを直接編集する。MCPは読み取り専用。

## トークンの2層構造と追加ルール（乱立防止・厳守）

色は必ずトークンで定義し、コンポーネントに生の色値をハードコードしない。トークンは **2層** に分け、役割を混ぜない。

| 層 | ファイル | 役割 | 命名 | 値の形式 |
|----|---------|------|------|---------|
| **base（`colors`）** | `src/styles/tokens/colors.ts`（+`colorValues.ts`） | **ベースカラーの定義そのもの**。色相・明度のパレット。意味は持たない | 色相＋段階（`accent.500`, `mist.100`, `purple.500`） | **すべて OKLCH** |
| **semantic（`semanticTokens`）** | `src/styles/semanticTokens.ts` | base に **意味・役割を与えた別名**。コンポーネントはこちらを参照 | 用途・役割（`bg.card`, `text.body`, `border.default`） | base への参照（`{colors.accent.500}`） |

- **`colors` と `semanticTokens` は別物**。`colors`＝「どんな色があるか」、`semanticTokens`＝「その色を何に使うか」。semantic は必ず base を参照し、**semantic やコンポーネントに生の色値（oklch/hex）を直書きしない**。
- コンポーネントが参照するのは原則 **semantic トークン**。base を直接参照するのは意味付け不要な純粋な色相利用（例: 色相そのものを見せる色見本やバッジ）に限る。

**トークン追加ルール（同じ色のトークンを乱立させないため）:**

1. **まず既存で賄えないか探す**（PandaCSS MCP の `get_tokens` / `get_semantic_tokens` で確認）。
2. **その追加は本当に必要か問う**。既存の役割トークンに寄せられるなら追加しない。「この画面専用」の色を増やさない。
3. **base への追加は OKLCH で**、同一 L/C ランプ・同一トーン設計を崩さない（色相のみ変える）。
4. **semantic の命名は汎用的・カテゴリー的に**。詳細で固有の名前（`scenarioDetailHeadDivider` 等）は避け、**再利用できる役割名**（`border.subtle`, `bg.card`, `text.secondary`）を付ける。画面名プレフィックス（`landing.*` 等）は乱立の予兆。

> DB 由来の動的色（`tags.color`）は例外系統。OKLCH 保存＋CSS変数注入で `Tag`→`Pill tone="custom"` に隔離する（下記「データ駆動の動的色」）。

## UI Design Guidelines

プロジェクト全体のUIトーン: **モダン × ソフト × レイヤードUI**

**UI を実装するときは、まず Serena メモリ `ui-design-system` を読む**（正本の場所と、トーンの要点をまとめている）。

| 原則 | 説明 |
|------|------|
| ボーダーレス基調 | 境界線は基調として避け、面の明るさの差で見分ける。浮かせる面は影で表す。border が最適な箇所では意図的に使ってよい（下記） |
| 面で区切る | 各情報ブロックは「面」として認識できること |
| 明るさと影で階層化 | 重なりは面の明るさの差で、手前に浮く面は影で表現する |
| 余白で構造化 | 背景色と余白によって情報の階層を表現する |
| セマンティックHTML | 見た目ではなく意味に基づいて要素を選択 |

**border の使い分け（基調はボーダーレス、border は限定許可）**

判断基準は elevation の意味: **浮かせたい＝影 / 同じ高さで区切りたい＝border**。

| border を使う（最適な場面） | border を使わない |
|------|------|
| フォーカスリング（`borders.focusRing`。`_focusVisible` で出す） | カードの輪郭（面の明るさの差で見分ける） |
| 入力欄のアフォーダンスが必要な箇所 | 浮かせたい面（メニュー/ダイアログ。影で表す） |
| 高密度な表・リスト行の区切り（影だと重い） | チップ/タグの外形 |
| 同一 elevation の面どうしの境界 | ホバーの表現（地の色を変える。持ち上げない） |
| 半透明背景・画像上の要素の輪郭（影が効かない） | |
| 選択/アクティブ状態の強調（例: 選択カードに `primary` border） | |

border は必ず既存トークン（`border.{default,subtle,focus,error}` / `borders.soft`）を参照する。`1px solid #...` のハードコードは禁止。

**実装パターン** - セマンティックトークンを使用:
- カード: `card` レシピ（`src/styles/recipes/card.ts`）を使う。線も影も付けず、地（`bg.card`）とパネルの明るさの差で見分ける。押せるカードはホバーで `bg.cardHover` に変える。`shadow: 'card.default'` は、パネルの外に浮かせる面に使う
- チップ: `chip` レシピ（`src/styles/recipes/chip.ts`）を使う。地は `bg.subtle`、選択中は `bg.selectedStrong`
- オーバーレイ: `bg: 'overlay.light'` または `'overlay.dark'`
- 区切り線: `border-top`ではなく`<hr>`要素を使用
- 入力フィールド: `input` レシピを使う。線は引かず、半透明の地 `bg.field` で形を示す（どの面の上でも下地との差がそろう）。案内文字は `text.fieldHint`、`_focusVisible` で `focusRing` を出す

**重要**: 新しい色・影・サイズを追加する場合は、必ず`src/styles/semanticTokens.ts`にトークンとして定義し、コンポーネントではトークン名を参照すること。コンポーネント側のスタイルに生の色値（`rgba(...)`, `oklch(...)`等）を直接書かない。

**カラートークンは OKLCH 直書き**: パレット本体 `src/styles/tokens/colors.ts` は **OKLCH** で定義する（色相のファミリーは同一の L/C ランプを共有し色相のみ変える。`mist`・`accent`・`danger`・`status` は `tone.ts` で生成する）。これは**トークン定義ファイルの話**で、コンポーネント側は引き続きトークン名を参照する（生の oklch を直書きしない）。

### 例外: データ駆動の動的色（DB管理カラー）

DB 等から来る**動的な色**（例: `tags.color`）はクラス事前生成が不可能なため、以下を限定的に許可する。**静的な色はこの例外の対象外**（OKLCH のトークンを参照する）。

| 通常の禁止 | 動的色での例外 |
|---|---|
| OKLCH 形式 | **OKLCH を許可**（基準色を保存し、明度を振って bg/text を導出するとコントラストを担保しやすい） |
| インラインスタイル（style属性） | **CSS 変数注入に限り `style` を許可**（例: `style={{ '--pill-bg': ..., '--pill-text': ... }}`） |

実装の隔離: 動的色は専用コンポーネント（例: `Tag` → `Pill` の `tone="custom"`）に閉じ込め、汎用コンポーネントには波及させない。導出ロジックは `src/lib/tagColor.ts`。
