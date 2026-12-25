---
name: mock-design
description: シナプレ管理くんの画面モック（Claude の Design Artifact「画面モック（フロストトーン）」）を作る・直す・点検する。アプリのトーンと、同じ意味の表示を全画面でそろえるルールに沿ってボードを書き、キャンバスに公開する。「モックを作って」「〇〇画面のモック」「モックを直して」「モックの表示がそろっているか確認」「モックが足りない画面を足して」で起動。実装（src/ のコード）だけの作業には使わない。
argument-hint: "[画面名や直したい内容]"
---

# 画面モック作成（フロストトーン）

UI 刷新の基準は、Claude の Design Artifact「画面モック（フロストトーン）」。このスキルは、そのキャンバスにボードを足す・直すときの手順と、アプリ全体のトーン・統一ルールをまとめたもの。

- キャンバス: https://claude.ai/artifact/SUeUkT6LwHbRTaAxPzee92
- トーンとトークン: [references/tone.md](references/tone.md)
- 統一ルール（同じ意味は同じ表示）: [references/consistency.md](references/consistency.md)
- 部品ファイル: `docs/designs/mocks/frost/parts/*.part.html`
- スクリプト: `scripts/gen.mjs`（部品からボードを組み立てる）、`scripts/audit.mjs`（全ボードの表示のずれを抜き出す）、`scripts/render.mjs`（ボードを手元で描いて PNG にする。下の「ボードを画像にする」）

## 大原則

1. **同じ意味のものは、どの画面でも同じ形で見せる。** 新しく描く前に、既存のボードで同じ意味のもの（日付、セッションの行、募集カード、参加者、状態、役割など）がどう出ているかを探し、その形をそのまま使う。画面ごとに作り分けない。
2. **形を変えるなら全画面で変える。** 1画面だけ良くしたくなったら、統一ルールを更新し、同じ表示を使う全ボードを同じ変更でそろえる。
3. **トーンを崩さない。** 色・面・影・角丸・文字は [references/tone.md](references/tone.md) の値だけを使う。新しい色や大きさを足さない。

## 手順

### Step 1. いまのボードを手元にそろえる

1. Artifact の `list`（scope `files`）でボードの一覧を見る。
2. 作る画面に近いボードと、同じ区分（シナリオ／セッション／募集／フィードバックなど）のボードを、Artifact の `read`（`paths`）で scratchpad に保存する。`project/canvas.json` も必ず読む（置き場所と順番が入っている）。
3. 同じ意味の表示がすでにあるかを探す。たとえば日付を出すなら、ほかのボードの日付ブロックを grep して形を写す。

### Step 2. 何をどこに描くか決める

- 実装の画面（`src/app/`）の型・項目・文言を確かめ、モックに出す項目と状態（空・エラー・権限の違いなど）を決める。実装にない中身を描くときは、報告で「実装にない」と明記する。
- 画面の骨組み（サイドメニュー、ヘッダー、左のパネル＋本体、詳細の左の一覧、目次）は [references/consistency.md](references/consistency.md) の「画面の骨組み」に従う。
- キャンバスでの置き場所: 区分ごとに1行で並べ、行の上に見出しを置く。ボードはその区分の行の右端に足し、使う機能のダイアログも同じ行に置く。横の間隔は 80（幅 1920 のボードは x が 2000 ずつ）、行と行の間は 640（前の行でいちばん背の高いボードの下端から）。1ボードは 1920×1080（縦に長い画面だけ `h` を変える）。ほかのボードと重ならないことを確かめる。
  - 区分（上から順）: ホーム・公開ページ／シナリオ／セッション（一覧・詳細・作成・参加申請）／セッション（日程調整・履歴・主催者の操作）／募集／フィードバック／フィードバック（画面の要素を選ぶ）／ユーザー・アカウント／通知／共通の部品・Discord／ダークテーマ
  - 見出しは `canvas.json` の `notes` の `cat-<区分>`（`{"x":0,"y":<行の y - 400>,"text":"<区分名>","kind":"title1","size":200,"maxW":<行の幅（4000 以上）>}`）。区分を足すときは、2枚以上まとまるものにして同じ形で足し、この一覧にも足す。
  - 行の高さが変わる（背の高いボードを足す・伸ばす）ときは、下の行と見出しの y も同じだけずらす。

### Step 3. ボードを書く

**新しいボードは部品ファイルで書く**（サイドメニューと共通 CSS が自動で同じものになるため）。

1. `docs/designs/mocks/frost/parts/<画面名>.part.html` を作る。書式:
   ```
   @@META {"title":"<ボードの題>（淡い緑）","nav":"session","guest":false}
   @@CSS
   （この画面だけの CSS。無ければ節ごと省く）
   @@BODY
     <div style="flex: 1 1 0; min-width: 0; min-height: 0; display: flex; flex-direction: column; gap: 20px">
       <header ...>…</header>
       …
     </div>
   @@SCRIPT
   class Component extends DCLogic { renderVals() { … } }
   ```
   - `nav`: `home` / `scenario` / `session` / `recruit` / `me` / `feedback` / `settings` / `none`（ほかの人のページなど、どれにも当たらないとき）。
   - `guest: true` で未ログインのサイドメニュー（マイページ・設定を出さない）。通知はサイドメニューに無く、ヘッダーのベルだけが入口（通知のボードは `none`）。
2. 組み立てる: `node .claude/skills/mock-design/scripts/gen.mjs <画面名> <scratchpad の project フォルダ>`
3. 共通 CSS のクラス（`panel` `surface` `card` `row` `hrow` `hlist` `u` / `u-host` `field` `opt` `ghost` `toc`）を使い、同じものを部品側で書き直さない。

**手書きのボード**（Home・SessionsMain など、部品ファイルが無いもの）は、`.dc.html` を直接直す。決まった置き換えが多いときは、置き換え前後の文字列と、当たった件数を確かめるスクリプトで直す（件数が想定と違えば止める）。

ボードの書き方（`{{}}` の埋め込み、`<sc-for>` / `<sc-if>`、`DCLogic`、`data-props` の `accent`）は既存のボードに合わせる。

### Step 4. 点検する

1. スクリプトの構文と、`<sc-for>` / `<sc-if>` の開き・閉じの数が合っているかを確かめる。
2. **全ボードのずれを点検する**: `node .claude/skills/mock-design/scripts/audit.mjs all <project フォルダ>`
   - 観点ごとに全ボードの値が並ぶ。同じ意味なのに値が違う行があれば、統一ルールに合わせて直す。
   - `focus` は、フォーカスの枠の決まり（[references/tone.md](references/tone.md) の「動き」）に反する行だけを出す。0 件にしてから公開する。`gen.mjs` も、部品に同じ違反があると止まる。
   - 観点: サイドメニュー、ヘッダー、h1・h2 の大きさ、パネル、主ボタン・補助ボタン、件数バッジ、アバター、状態の言葉と色、システムの色、役割の言葉、時間帯・日付の書き方。
3. [references/consistency.md](references/consistency.md) の「書く前・公開前の点検」を上から確かめる。

### Step 5. 公開する

- Artifact の `publish`。`url` はキャンバスの URL、`root` は scratchpad の Artifact フォルダ（`project/` の親）、`files` に変えたボードと `project/canvas.json`（置き場所を変えたとき）を `{"project/X.dc.html": "project/X.dc.html"}` の形で渡す。
- 新しいボードは `canvas.json` の `boards` と `order` に足す。
- 見た目の確認（スクリーンショット）はユーザーに頼まれたときだけ行う。確かめていないことは報告で「未確認」と書く。

### Step 6. 報告する

- 足した・直したボードを表で示す（画面、置き場所、中身）。
- 実装にない中身を描いたもの、統一ルールを変えたもの、モックと実装でずれていると気づいたものを分けて書く。
- モックで約束（表示する条件・文言・操作の結果）が増えた・変わったら、要件定義書と関連する定義書を同じ変更の中で直す（`tdd-workflow.md` の「決め事・仕様が変わったら」）。
- 統一ルールを変えたら、[references/consistency.md](references/consistency.md) を同じ変更の中で直す。実装へ伝える変更点の一覧が必要なら `docs/designs/` に書く（例: `docs/designs/mock-consistency-2026-12-02.md`）。

## ボードを画像にする（実装との見比べ）

キャンバスを開かずに、ボードを手元のブラウザで描いて PNG にできる。実装の画面（Storybook など）とモックを見比べるときに使う。キャンバスは組み込みのブラウザからクリックを受け付けず、ボードを拡大して撮れないため。

1. Artifact の `read_file`（`paths`）で、描くボードと `project/canvas.json` を scratchpad に保存する。手元の古い写しは使わず、毎回最新を取り寄せる。
2. `node .claude/skills/mock-design/scripts/render.mjs <project フォルダ> <出力フォルダ> Profile,UserDetail`
   - ボード名を省くと `canvas.json` の全ボードを撮る。大きさは `canvas.json` のボードの `w`×`h`。
   - `--viewport 390x844` で大きさを変えられる。ただし多くのボードは PC 幅だけで描いていて、`@media` が無い（スマホの形は別のボードがあるときだけ見比べられる）。
   - `--full` で、ボードの高さを超えた分も含めて撮る。
   - 描けなかったボードは `NG` と、そのボードのエラーを出す。
3. 実装側の画像と並べて見比べ、違いを「モックの値 / 実装の値」で報告する。数値の確認が要るときはボードのソース（`.dc.html` の CSS）も読む。

仕組み: ボードは先頭で `./support.js` を読み込む。`render.mjs` は小さなサーバーでボードを返し、`support.js` の代わりに `scripts/render/support.js`（キャンバスの実行環境の代わりに、`{{}}`・`<helmet>`・`<sc-if>`・`<sc-for>`・`on〜` のイベント・`DCLogic` の `setState` を描く最小の実装）を返す。ボードで新しい書式（`<dc-import>` など）を使い始めたら、このファイルに足す。

## やらないこと

- フォーカスの枠を `:focus`・`:focus-within` で書かない。フォーカス中の輪郭を描き込まない（枠はキーボード操作のときだけ。`:focus-visible` を使う）。
- 絵文字を使わない（アイコンは SVG で描く）。
- タブを使わない（詳細は節を縦に並べ、右に目次）。
- 色だけで情報を伝えない（状態は言葉のチップ、中止は「中止」と時間「—」など）。
- `prefers-reduced-motion` でアニメーションやトランジションを止めない。
- 旧案のボード（`Main` / `MainFlat` / `Detail`）を手本にしない。淡い緑のボードだけを手本にする。
- 前の試み（緑・セージトーン、Pencil、OpenPencil）の資料を参照・復活させない。
