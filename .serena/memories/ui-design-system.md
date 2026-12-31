# UIデザインシステム

UI を実装・レビューするときの入口。値はここに写さず、下の正本を見る（写しは古くなるため）。
部品ごとの細かな挙動（ホイール・キーボード操作など）は `ui-component-behavior` メモリにある。

## 正本の場所

| 知りたいこと | 正本 |
|---|---|
| 画面の構造・並び・見た目 | 画面モック（フロストトーン）: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92 |
| トーン（色・文字・角丸・余白・動き・線と影） | `.skillshare/skills/mock-design/references/tone.md` |
| 同じ意味の表示のそろえ方（日付ブロック・カード・チップ・ダイアログなど） | `.skillshare/skills/mock-design/references/consistency.md` |
| トークンの2層構造・追加ルール・border の使い分け・任意値の禁止 | `.claude/rules/styling-rules.md` |
| トークンの値 | `src/styles/tokens/`・`src/styles/semanticTokens.ts`（確認は PandaCSS MCP の `get_tokens` / `get_semantic_tokens`） |
| 共通部品の見た目 | `src/styles/recipes/` |

モックの HEX や px は見た目の基準で、実装ではトークンに置き換える。

## トーンの要点

テーマは **モダン × ソフト × レイヤードUI**。淡い緑がかった灰色の地に、半透明のパネルと明るいカードを重ねる。色は少なく、階層は面の明るさと余白で表す。

- **面**: ページは `bg.page`、パネルは `bg.panel`、カードは `bg.card`、一段沈んだ面は `bg.sunken` / `bg.subtle`、手前に浮く面は `bg.raised`。
- **カード**: `card` レシピを使う。線も影も付けず、パネルとの明るさの差で見分ける。押せるカードはホバーで `bg.cardHover` に変える。
- **影**: メニュー・ダイアログ・本文の上に浮く面だけに使う（`menu`・`dialog`・`glass`・`card` の各トークン）。
- **線**: 入力欄のフォーカス、選択中、点線の空き席・未定、押せるボタンの輪郭、画像や半透明の上の面に限る。区切り線は `<hr>`。
- **入力欄・チップ**: `input`・`chip` レシピを使う。入力欄は線を引かず、半透明の地 `bg.field` で形を示す。
- **ホバー**: 地・線・下線の色を `durations.fast` で変える。持ち上げる・拡大する動きは使わない。
- **フォーカス**: `_focusVisible` で `focusRing`（2px の輪郭）を出す。`_focus` は使わない（`styling-rules.md` の「フォーカスの枠」）。
- **コントラスト比**: 目標値で、必須ではない（`.claude/rules/accessibility.md`）。

## 確かめること

- [ ] モックの該当する画面と、構造・並びが合っているか
- [ ] 同じ意味の表示が、ほかの画面と同じ形になっているか
- [ ] 色・影・角丸・余白がトークンを参照しているか
- [ ] 既存の部品・レシピで表せるものを、作り直していないか
- [ ] PC とスマホの両方で崩れないか
