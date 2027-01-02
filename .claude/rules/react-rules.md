# React コンポーネントルール

## 定義スタイル

- **一般コンポーネント**: アロー関数 + `export const` で定義
- **Next.js固有ファイル** (`page.tsx`, `layout.tsx`等): `export default function` で定義

```typescript
// 一般コンポーネント（アロー関数）
export const Button = ({ variant, onClick }: ButtonProps) => {
  return <button onClick={onClick}>{/* ... */}</button>
}

// Next.js固有ファイル（function宣言）
export default function HomePage() {
  return <main>...</main>
}
```

## ディレクトリ構造

```
src/components/elements/Button/
├── Button.tsx           # コンポーネント本体
├── styles.ts            # スタイル定義
├── Button.stories.tsx   # Storybook
├── Button.test.tsx      # テスト（必要な場合）
└── index.ts             # エクスポート（フォルダー名で import するところがあるときだけ）
```

**index.ts**:
```typescript
export { Button } from './Button'
export type { ButtonProps } from './Button'
```

## エクスポート形式

- **ファイル末尾での`export default`は禁止**
- Next.js固有ファイル: `export default function 関数名()` で直接定義
- その他のファイル: `export const` で直接定義

```typescript
// NG - ファイル末尾でのexport default
const MyComponent = () => { ... }
export default MyComponent  // ❌

// OK - 定義時に直接export
export const MyComponent = () => { ... }  // ✅
export default function PageComponent() { ... }  // ✅（page.tsx等のみ）
```

## コンポーネントの分離

- **1ファイル1コンポーネントを原則とする**
- 複数のコンポーネントを同一ファイルに定義しない
- 関連するコンポーネントは`_components/`ディレクトリに分離

```
src/app/(auth)/login/
├── page.tsx              # メインのページコンポーネントのみ
├── styles.ts             # ページのスタイル定義
└── _components/
    ├── LoginContent.tsx  # ログインフォーム本体
    ├── LoginFallback.tsx # ローディング表示
    └── DiscordIcon.tsx   # アイコンコンポーネント
```

## コンポーネントの責務

1つのコンポーネントが抱えるものを絞る。原則は `engineering-principles.md` の「モジュール化し、関心事を分離する」。予防的に分けすぎない（同原則の「いちばん単純な実装」）。

### データの取得・組み立て

- DB 操作は `adapter.ts`、ページが表示に使う形への組み立て（複数 adapter の呼び出し・認証状態との合成）は同階層の `viewModel.ts` に置く（例: `scenarios/[id]/viewModel.ts`）。
- `page.tsx` は viewModel を呼んで描画するだけにする。UI コンポーネントの中でデータ取得や整形をしない。

### 状態とイベント処理

- 状態・副作用・イベント処理が表示の見通しを悪くするほど増えたら、カスタムフック（`useXxx.ts`）に切り出す。1か所でしか使わないフックはそのコンポーネントと同じ階層に置き、複数画面で使うものだけ `src/hooks/` に置く。
- 表示コンポーネントは props を受け取って描画することに専念させる。ただし Server Action は、Storybook でモックするためだけに props や引数で外から渡す形にしない。部品の中で `actions.ts` から import してよい（モックは下の「保存の処理（`actions.ts`）のモック」の `sb.mock` で行う）。

### 置き場所

| 置き場所 | 置くもの |
|---------|---------|
| `src/components/elements/` | 業務に依存しない基本部品（Button, Select, Input, Badge 等） |
| `src/components/blocks/` | 複数画面で使う複合部品（SideMenu, FilterPanel, SectionToc 等） |
| `src/app/**/_components/` | その画面だけで使う部品 |

- まず `_components/` に置き、**2つ目の画面で必要になった時点で** `blocks/`（または `elements/`）へ移す。先回りして共通化しない。

### import の向き（自動で検査する）

`pnpm check:deps`（dependency-cruiser、設定は `.dependency-cruiser.mjs`）が CI で止める。型だけの import・Story・テストは対象外。

| 決まり | 直し方 |
|------|------|
| `elements/` は `blocks/` を import しない | その部品を `blocks/` に置く |
| `src/components/` は `src/app/` を import しない | 両方が使うものは `src/lib/` か共通部品の側に置き、画面だけのものは props で渡す |
| 部品とフックは `adapter.ts`（`〇〇Adapter.ts` を含む）・`src/lib/supabase/server.ts` を import しない | 取得は `viewModel.ts`、更新は `actions.ts` から行う |
| `page.tsx` は同じ2つを import しない | `viewModel.ts` を通す |
| 循環 import をしない | 両方が使うものを別のファイルに分ける |

- 決める前からあった違反は `.dependency-cruiser-known-violations.json` に記録してある。直したら `pnpm exec depcruise src --baseline --baseline-mode shrink-only` で記録から消す。新しい違反を記録に足して通さない。
- 記録にあるファイルの移動や名前の変更で止まったときだけ、`pnpm exec depcruise src --baseline` で書き直し、件数が増えていないことを差分で確かめる。

### 使われていないコード（自動で検査する）

Knip（設定は `knip.jsonc`）が、使われていないファイル・export・依存を CI で止める。見つかったものは消す（`engineering-principles.md` の1）。

| コマンド | 見つけるもの |
|------|------|
| `pnpm check:unused` | どこからも使われていないもの |
| `pnpm check:unused-prod` | Story とテストだけが使っているもの |

- `styles.ts` に置く Story の枠など、Story やテストのためだけの export には `/** @internal Story だけで使う */` を付ける。
- 部品は、使う画面と同じ PR で足す。部品だけを先に入れると止まる。

### 見た目のバリエーション

- 共通部品の見た目の違いは、その部品の**レシピのバリアント**（`src/styles/recipes/*.ts` / 部品の `styles.ts` の `cva`）で表す。使う側で上書きスタイルを重ねて別物にしない。
- 既存の共通部品で表せない見た目が必要になったら、**専用の部品を作り直さず**、共通部品にバリアントを追加する（またはレシピを直す）。全画面の見た目を1か所で揃えるため。

### 分ける目安

- 1つのコンポーネントの中で、独立して名前を付けられる塊（ヘッダー、一覧の1行、空状態など）が増え、ファイルを読んで全体を把握しにくくなったら `_components/` に分ける。行数そのものではなく、責務が2つ以上になったかで判断する。

## Storybook（必須）

**すべてのUIコンポーネントにStorybookを用意する。**

データやアカウントを用意しなくても各状態を確認できるようにするため、コンポーネント作成・リファクタリング時にStoriesファイルも必ず作成する。

### 対象
- `src/components/elements/` 配下の基本コンポーネント
- `src/components/blocks/` 配下の複合コンポーネント
- `src/app/*/_components/` 配下のページ固有コンポーネント（ダイアログ、モーダル、フォーム等）

### ページ全体のStory（必須）

- ページの新規作成・主要な改修では、部品単体に加えてページ全体のStoryを用意する。
- 実画面と共有するレイアウトを使い、ヘッダー・サイドメニュー・モバイルナビを含める。Story専用にアプリの外枠を複製しない。
- 認証・データ取得・更新はモックで完結させ、実アカウントやDB接続なしで確認できるようにする。
- PCとスマホで確認し、一覧・詳細・空状態・読み込み中・エラー・権限差など、そのページに必要な状態を揃える。

### Story Titleの形式（必須）

- ページ全体: `Pages/<機能名>/<画面名>`。例: `Pages/Sessions/一覧`、`Pages/Sessions/詳細`、`Pages/Recruitments/一覧`。
- ページ固有部品: `Pages/<機能名>/<画面名>/Components/<部品名>`。
- 機能の中で複数の画面が使う部品: `Pages/<機能名>/共通/Components/<部品名>`。
- 置き場所で分ける共通部品: `src/components/elements` は `Elements/<部品名>`、`src/components/blocks` は `Blocks/<部品名>`、`src/app/(main)/_components` は `Layouts/<部品名>`、トークンは `Tokens/<名前>`。
- `<部品名>` はファイル名（コンポーネント名）と同じにする。`Loading` のような汎用名にしない。
- 2ペインの画面は、一覧を開いた状態を `一覧`、詳細を開いた状態を `詳細` に置く。詳細の左に出す縮めた一覧の部品も `詳細` に置く。
- 機能名は `Sessions`、`Recruitments`、`Scenarios`、`Home`、`Feedback` などルートの責務に合わせ、画面名は `一覧`、`詳細`、`履歴`、`作成` など日本語に揃える。
- `meta.title` は静的な文字列で記述する。Title変更時は固定Story IDを参照するテストやリンクも更新する。

### Story の表示名（必須）

- すべて日本語にする。英語の書き出し名（`Default` など）のままにせず、`name: '既定'` のように付ける。
- PC 版を既定として名前に何も付けない。スマホ版は `<元の名前>（スマホ）`、既定のスマホ版は `スマホ` とする。
- 表示名を変えても Story ID は変わらない（ID はタイトルと書き出し名から作られる）。

### 対象外
- `page.tsx`, `layout.tsx` 等のNext.js固有ファイルそのもの（非同期のデータ取得を除いた表示部分と共通レイアウトでページStoryを構成する）
- `styles.ts`, `schema.ts`, `adapter.ts` 等の非UIファイル

### Stories に含めるべき状態
- デフォルト状態
- 主要なバリエーション（Props違い）
- インタラクション状態（入力中、送信中、エラー等）
- エッジケース（データなし、長文テキスト等）

### 保存の処理（`actions.ts`）のモック（`sb.mock` で統一）

Hono の API に移した処理も、同じく `actions.ts` の関数を差し替える。API の呼び出し（`src/lib/api/client.ts`）は、`preview.ts` が本物の登録につなぐので、Story ごとの用意は要らない（`api-rules.md`）。

Server Action は、部品を props 化せずに、Storybook 10 の **`sb.mock`** でモジュールごと差し替える（Vitest の `vi.mock` と同じ考え方）。ボタンを押したときの挙動を、全 Story で揃えるため。

- **登録**: `.storybook/preview.ts` で `actions.ts` を登録する。`sb.mock` は `preview.ts` でしか登録できない。パスは `preview.ts` からの相対パスで拡張子を付ける（`@/` の別名は使えない）。

  ```typescript
  import { sb } from 'storybook/test'

  sb.mock(import('../src/app/(main)/feedback/actions.ts'))
  ```

- **既定の動き**: 登録した `actions.ts` の隣に `__mocks__/actions.ts` を置き、すべての関数を「一定時間待ってから成功を返す」実装にする。送信中の表示（`isPending`・楽観的更新・`aria-disabled`）を Story で確かめられるようにするため、すぐには成功させない。
- **待ち時間**: 各モックに `setTimeout` の数値を直書きせず、`.storybook/mocks/` の共通の待ち時間と待つ関数を使う（1か所を変えれば全体の待ち時間が変わる）。
- **Story ごとの変更**: 失敗・長い待ち・特定の戻り値は、Story の `beforeEach` で `mocked(関数).mockResolvedValue(...)` / `mockImplementation(...)` で変える。呼ばれたかどうかは `play` で `expect(関数).toHaveBeenCalledWith(...)` で確かめられる。

  ```typescript
  import { mocked } from 'storybook/test'

  import { setVoteAction } from '../actions'

  export const VoteFailed: Story = {
    beforeEach: () => {
      mocked(setVoteAction).mockResolvedValue(err(new Error('投票できませんでした')))
    },
  }
  ```

- **新しく `actions.ts` を作ったら**、同じ変更の中で `__mocks__/actions.ts` と `preview.ts` の登録を足す。
- Server Action を Storybook のためだけに props や引数で差し替える口（`onToggle?: typeof setVoteAction` のようなもの）を足さない。
- フォームの送信など、親から受け取ること自体が部品の責務になっている props（`onSubmit` など）は、そのまま args でモックしてよい。`sb.mock` の対象は、部品が `actions.ts` から直接 import している Server Action。

---

## Server Components / Client Components

- デフォルトはServer Component
- Client Componentには`'use client'`をファイル先頭に記述
- ファイル名での区別はしない

```typescript
// Client Component
'use client'

import { useState } from 'react'

export const Counter = () => {
  const [count, setCount] = useState(0)
  // ...
}
```

## Propsの受け取り

```typescript
// 分割代入で受け取る
export const Button = ({ variant, size = 'md', children }: ButtonProps) => {
  // ...
}

// children を含む場合
type ButtonProps = {
  variant: 'primary' | 'secondary'
} & React.PropsWithChildren
```

## 楽観的更新（Optimistic Updates）

**すべての更新系操作で楽観的更新を使用する。**

```typescript
import { useOptimistic, useTransition } from 'react';

const MyComponent = ({ value, onUpdate }: Props) => {
  const [, startTransition] = useTransition();
  const [optimisticValue, setOptimisticValue] = useOptimistic(value);

  const handleClick = () => {
    setOptimisticValue(!optimisticValue);  // 即座にUIを更新
    startTransition(async () => {
      await onUpdate();  // バックグラウンドでServer Action実行
    });
  };

  return <button onClick={handleClick}>{optimisticValue ? 'ON' : 'OFF'}</button>;
};
```

**理由**: ユーザーは操作の結果を即座に確認でき、UXが向上する。サーバーエラー時は自動的にロールバックされる。
