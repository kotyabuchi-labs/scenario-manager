# Ark UI + PandaCSS スタイリングパターン

## 概要

Ark UIコンポーネントにPandaCSSでスタイルを適用する際は、**SlotRecipe + createStyleContext**パターンを使用する。
直接`css()`でclassNameを指定すると、Ark UIの内部スタイルと競合する可能性がある。

## 推奨パターン

### 1. SlotRecipeの定義

`src/styles/recipes/`にSlotRecipeを作成する。

```typescript
// src/styles/recipes/select.ts
import { selectAnatomy } from '@ark-ui/react/select';
import { defineSlotRecipe } from '@pandacss/dev';

export const select = defineSlotRecipe({
  className: 'select',
  slots: selectAnatomy.keys(),  // Ark UIのanatomyからスロットを取得
  base: {
    root: { /* ... */ },
    trigger: { /* ... */ },
    positioner: {},  // z-index はここに書かない（下記「z-indexの適用場所」）
    content: {
      zIndex: 'dropdown',  // z-index は content に適用する
      /* ... */
    },
    item: { /* ... */ },
    // ...
  },
  variants: {
    variant: {
      form: { /* ... */ },
      minimal: { /* ... */ },
    },
  },
  defaultVariants: {
    variant: 'form',
  },
});
```

### 2. recipes/index.tsへの登録

```typescript
// src/styles/recipes/index.ts
import { select } from './select';

export const slotRecipes = {
  select,
  // 他のSlotRecipe...
};
```

### 3. createStyleContextでコンポーネント作成

```typescript
// src/components/elements/select/select.tsx
'use client';

import { Select as ArkSelect } from '@ark-ui/react/select';
import { Portal } from '@ark-ui/react/portal';
import { createStyleContext } from '@/lib/create-style-context';
import { type SelectVariantProps, select } from '@/styled-system/recipes';

const { withProvider, withContext } = createStyleContext(select);

// RootはwithProvider（StyleContextを提供）
const Root = withProvider<
  HTMLDivElement,
  SelectRootProps<SelectItem> & SelectVariantProps
>(ArkSelect.Root, 'root');

// 子コンポーネントはwithContext（StyleContextを消費）
const Trigger = withContext<HTMLButtonElement, TriggerProps>(
  ArkSelect.Trigger,
  'trigger',
);

const Positioner = withContext<HTMLDivElement, PositionerProps>(
  ArkSelect.Positioner,
  'positioner',
);

const Content = withContext<HTMLDivElement, ContentProps>(
  ArkSelect.Content,
  'content',
);

// 使用例
export const Select = ({ items, variant = 'form', ...props }) => {
  return (
    <Root variant={variant} {...props}>
      <ArkSelect.Control>
        <Trigger>...</Trigger>
      </ArkSelect.Control>
      <Portal>
        <Positioner>
          <Content>...</Content>
        </Positioner>
      </Portal>
    </Root>
  );
};
```

## 重要なポイント

### z-indexの適用場所（重要）

Ark UIのPositionerはインラインスタイルで次を設定する:

```
style="z-index: var(--z-index); --z-index: auto;"
```

そのため、SlotRecipeでpositionerに`zIndex`や`--z-index`を設定しても、インラインスタイルに上書きされる。
**z-indexはpositionerではなくcontentスロットに適用する**（`src/styles/recipes/select.ts`・`combobox.ts`・`menu.ts` の実装）。

```typescript
// NG - positionerへの適用（インラインスタイルに上書きされる）
positioner: { zIndex: 'dropdown' },
positioner: { '--z-index': 'zIndex.dropdown' },

// OK - contentへの適用
positioner: {},
content: {
  zIndex: 'dropdown',
  // ...
},
```

z-indexトークンは`src/styles/tokens/zIndex.ts`で定義している（値はファイルを正とする）:

| トークン | 用途 |
|---------|------|
| `raised` / `localOverlay` / `floatingControl` / `localDropdown` | 同じスタッキングコンテキスト内の重なり |
| `sticky` | 粘着要素（sticky header等） |
| `fixed` | 固定要素（FAB等） |
| `overlay` | オーバーレイ背景 |
| `modal` | モーダル、ダイアログ |
| `dropdown` | ドロップダウン、ポップオーバー、セレクト等（モーダル内のSelectにも対応するため `modal` より高い） |

### Portalの使用
- ドロップダウン系コンポーネントは`<Portal>`で囲む
- これによりDOMの最上位にレンダリングされ、z-index問題を軽減

### Anatomyの活用
- `@ark-ui/react/<component>` から `<component>Anatomy` をインポート
- `anatomy.keys()` でスロット名の配列を取得

### バリアントの受け渡し
- Rootコンポーネントの型に `& SelectVariantProps` を追加
- `variant` propsを渡すとSlotRecipeのバリアントが適用される

## 避けるべきパターン

```typescript
// NG: 直接css()でclassNameを指定
// Ark UIの内部スタイルと競合する可能性がある
<ArkSelect.Positioner className={css({ zIndex: 'dropdown' })}>

// NG: positionerにz-indexを設定（インラインスタイルに上書きされる）
positioner: { zIndex: 'dropdown' }

// OK: withContextでラップ + contentスロットにz-indexを設定
const Content = withContext(ArkSelect.Content, 'content');
// SlotRecipeで content: { zIndex: 'dropdown' } を設定
```

## 参考ファイル

- `src/styles/recipes/select.ts` - Selectのレシピ
- `src/styles/recipes/combobox.ts` - Comboboxのレシピ
- `src/styles/recipes/menu.ts` - Menuのレシピ
- `src/lib/create-style-context.tsx` - スタイルコンテキストユーティリティ
- `src/styles/tokens/zIndex.ts` - z-indexトークン定義

## 参考リンク

- [Ark UI Styling Guide](https://ark-ui.com/docs/guides/styling)
- [PandaCSS Slot Recipes](https://panda-css.com/docs/concepts/slot-recipes)
- [Park UI](https://park-ui.com) - Ark UI + PandaCSSの参考実装
