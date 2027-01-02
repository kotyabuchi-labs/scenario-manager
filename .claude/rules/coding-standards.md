# コーディング規約

このファイルは基本的な規約のインデックスです。詳細な実装ガイドは個別のルールファイルを参照してください。

## ルールファイル一覧

| ファイル | 内容 |
|---------|------|
| `typescript-rules.md` | TypeScript厳格さ、型の導出原則（Single Source of Truth） |
| `react-rules.md` | コンポーネント定義、Server/Client Components、楽観的更新 |
| `styling-rules.md` | PandaCSS、スタイル定義ファイル、UIデザインガイドライン |
| `form-rules.md` | React Hook Form + Zod、URL状態管理（nuqs） |
| `error-handling.md` | Result型パターン、Null/Undefinedチェック |

---

## 1. 基本設定

### フォーマッター・リンター
- **ツール**: Biome
- **インデント**: スペース2つ
- **クォート**: シングルクォート
- **セミコロン**: あり（`biome.json` で指定せず Biome の既定 `always` を使う。`pnpm check` が付ける）

```bash
pnpm check    # lint + format を一括実行
pnpm lint     # lint のみ
pnpm format   # format のみ
```

---

## 2. 命名規則

### ファイル・フォルダ
| 対象 | 形式 | 例 |
|------|------|-----|
| コンポーネントフォルダ | PascalCase | `Button/`, `SearchForm/` |
| コンポーネントファイル | PascalCase | `Button.tsx`, `SearchForm.tsx` |
| ページディレクトリ | kebab-case | `scenarios/`, `game-sessions/` |
| ユーティリティ | camelCase | `formatDate.ts`, `useAuth.ts` |
| 定数ファイル | camelCase | `constants.ts`, `config.ts` |

### 変数・関数
| 対象 | 形式 | 例 |
|------|------|-----|
| 変数 | camelCase | `userName`, `isLoading` |
| 関数 | camelCase | `handleClick`, `fetchData` |
| 定数 | UPPER_SNAKE_CASE | `MAX_RETRY_COUNT`, `API_BASE_URL` |
| 型・インターフェース | PascalCase | `User`, `ScenarioFormProps` |
| Enum値 | UPPER_SNAKE_CASE | `UserRole.MEMBER`, `SessionPhase.RECRUITING` |

### 命名のルール
- **Boolean**: `is`, `has`, `can`, `should` プレフィックス
- **イベントハンドラ**: `handle` プレフィックス + 動詞
- **カスタムフック**: `use` プレフィックス

---

## 3. Import順序

Biomeの設定により自動整理される。手動で書く場合は以下の順序:

1. React関連
2. 外部パッケージ
3. 内部モジュール（lib）
4. 相対パス
5. 型のみのインポート

---

## 4. コメント

### 言語
- コメント、JSDoc、TODO: **日本語**
- 変数名、関数名: **英語**

### JSDoc
公開APIや複雑なロジックには必ず記述。

### TODO/FIXME
```typescript
// TODO: ページネーション対応
// FIXME: N+1クエリを修正
```

---

## 5. Gitコミット

### Conventional Commits形式
```
<type>(<scope>): <subject>

<body>

<footer>
```

### Type
| Type | 用途 |
|------|------|
| `feat` | 新機能 |
| `fix` | バグ修正 |
| `docs` | ドキュメントのみ |
| `style` | コードの意味に影響しない変更 |
| `refactor` | バグ修正でも機能追加でもないコード変更 |
| `perf` | パフォーマンス改善 |
| `test` | テスト追加・修正 |
| `chore` | ビルドプロセスやツールの変更 |

### ブランチと取り込み先
既定のブランチは develop。ふつうの変更は `origin/develop` から切り、develop に PR を出す。main は本番に出したものだけを持ち、`release/`・`hotfix/` の PR だけを受ける（`/release`）。

develop のルールセットはマージキューを必須にしている（Merge commit）。

| いつ | 流すもの |
|------|---------|
| develop への PR | lint・依存の向き・未使用コード・型・unit・道具のテスト・台帳と、変更に直接関係するテスト |
| develop のマージキュー | 台帳・lint・依存の向き・未使用コード・型・道具のテストだけ（「develop の先端＋PR」の組み合わせを確かめる） |
| 6時間ごと（変更があるときだけ） | develop の全件。落ちたら Issue「全件テスト失敗」に出る |
| main への PR | `Release gate`（出すコミットで全件が通った証拠・main とのマージ結果・本番用のビルド） |

1. PR の CI（E2E verification gate）が通ったら、「Merge when ready」でキューに入れる
2. キューの CI が落ちたら PR はキューから外れる。原因を直して push し、もう一度キューに入れる
3. develop を取り込むのは、コンフリクトを解くときと、develop 側の変更が PR に要るときだけ（rebase・force-push はしない）。main は取り込まない（hotfix のブランチと、hotfix を develop に戻す PR を除く）
4. 台帳の移行記録（`migrations.json` の `base`）は PR の分岐点（`git merge-base origin/develop HEAD`。hotfix は `origin/main`）で書く。develop を取り込んだら書き直す（`docs/testing/e2e-ledger-howto.md`）
5. 対応した Issue は、develop に入った時点で閉じる（PR の本文の `Closes #…` もこのとき効く）。本番に出るのは次のリリース

### Vite + Hono への移行の PR（vite-hono）
移行（`docs/plans/vite-hono-migration.md`）の PR は、develop ではなく大元のブランチ `vite-hono` に集める。全部の画面を移し終えたら、まとめて develop に入れる。移行に関係しない変更は、今までどおり develop に出す。

- `origin/vite-hono` から切り、`vite-hono` に PR を出す。CI は develop への PR と同じものが流れ、入るたびに全件も流れる（落ちたら Issue「全件テスト失敗（vite-hono）」に出る）
- マージキューは無い。PR の CI（E2E verification gate）が通ったことを確かめてから Merge commit で入れる
- PR の分岐点は `git merge-base origin/vite-hono HEAD`。ほかの規約の `origin/develop` は `origin/vite-hono` と読み替える
- 移行の PR を始める前に、develop に新しい変更があれば `vite-hono` に取り込む PR を先に入れる（rebase・force-push はしない）

lefthook の pre-push（`scripts/pre-push-check.mjs`）は、`src`・`e2e`・`scripts/e2e`・`supabase` を変えたブランチで、CI の E2E plan と同じ台帳の静的検査（`pnpm e2e:ledger:check --base <分岐点>`、1〜2分）を流し、台帳の更新忘れなどを push の前に止める（承認値の食い違いだけのときは警告にとどめる）。

### develop に入ったらリリース Issue に書き足す
次のリリースで手で行うことは、開いている Issue「リリース vX.Y.Z」にまとめる（`gh issue list --state open --search 'リリース v in:title'`）。次のどれかを含む PR が develop に入ったら（キューに入れただけではまだ）、その PR を担当したセッションが、Issue の本文を読み直してから、無い行だけを足す。ほかの行とチェックは変えない。

| PR に含まれるもの | 足す行 |
|------|------|
| マイグレーション | `- [ ] <ファイル名（.sql を除く）>` を「マイグレーション」の節に、番号順で |
| 環境変数・secrets の追加や変更 | 名前と設定する場所を、マージの前か後かの節に。リポジトリは公開なので値は書かない |

- 開いている Issue が無ければ、番号と足す行をユーザーに示し、承認を得てから作る（ラベルは付けない）。番号は最後に出したバージョンから、機能の追加があれば真ん中を、急ぎの修正だけなら最後を上げる
- hotfix を develop に戻す PR の分は、本番に適用済みなので足さない
- GitHub に書き込めない、または develop に入るのを見届けられないセッションは、足す行をそのままユーザーに伝える

### 脆弱性の修正 PR（Dependabot）
脆弱性のあるライブラリの更新は、Dependabot が本番用と開発用の2組にまとめて develop に PR を出す（`.github/dependabot.yml`）。

- 自動ではマージしない。変更の履歴と lockfile の差分を読み、CI が通ったらキューに入れる
- 本番のビルドは develop への PR の CI では流れない。Next.js・OpenNext・wrangler とその依存が変わるときは、手元で `pnpm build:cloudflare` を流す
- 大きな版上げが混ざる・CI が落ちるときは、別のブランチで1つずつ上げる。develop に入ると、Dependabot の PR は自動で閉じる
- 上流が版を固定していて上げられないものは PR にならず、警告だけが残る。上流の更新を待ち、`overrides` で差し替えるのは、アプリから実際に影響を受けるときだけにする

### PR を作ったら構成図を判断する
PR の Artifacts タブのうち、画面の見比べ（Visual Diff）は CI（`pr-visual-diff.yml`）が push のたびに自動で付ける。構成図（Architecture）は自動では付かないので、PR を作ったら（`/build-feature` の流れでも、バグ修正や単発の PR でも）、データの流れ・層の分け方・3ファイル以上のつながり・CI や開発用の道具の流れが変わるかを確かめ、変わるなら `/pr-artifact` で付ける。変わらなければ付けない。

### PR を作ったら Auto-fix をオンにする
Codex では、ドラフトを含む PR の作成後に `pr-writing` スキルの手順で、その PR の監視と自動修正を設定する。ユーザーが監視を希望しない場合は設定しない。自動マージはオンにしない。

Claude Desktop の Auto-fix は、PR の CI の失敗・develop との衝突・レビューのコメントをセッションに知らせ、直して push させる仕組みで、PR ごとにオンにする（プロジェクト全体の既定の設定は無い）。PR を作ったら（サブセッションが作るときも）、`ccd_pr` の `bind_pr` で PR を結び、`set_monitor` で Auto-fix をオンにする。自動モードの判定などでオンにできなかったときは、そのことと PR の番号をユーザーに伝え、そのセッションに「PR を Auto-fix して」とはっきり指示してもらってから、もう一度 `set_monitor` を呼ぶ（アプリの PR の表示には Auto-fix の切り替えが無い）。自動マージはオンにしない。

---

## 6. テスト

### ファイル配置
コンポーネントと同階層に配置:
```
Button/
├── Button.tsx
├── Button.test.tsx      # ユニットテスト
└── Button.stories.tsx   # Storybook（ビジュアルテスト）
```

### 命名
```typescript
describe('Button', () => {
  it('クリック時にonClickが呼ばれる', () => { ... })
  it('disabled時はクリックできない', () => { ... })
})
```

---

## 7. ディレクトリ構造

### ページディレクトリの構成
```
src/app/(main)/scenarios/
├── page.tsx           # ページコンポーネント（Server Component）
├── styles.ts          # ページのスタイル定義
├── interface.ts       # ページで扱う型定義
├── adapter.ts         # DB操作関数
├── _components/       # ページ固有のコンポーネント
└── [id]/              # 動的ルート
```

### ファイルの責務
| ファイル | 責務 |
|----------|------|
| `page.tsx` | UIレンダリング、Server Component |
| `styles.ts` | スタイル定義（css, cva） |
| `interface.ts` | 型定義（Supabase生成型から導出） |
| `adapter.ts` | DB操作（Supabase Client） |
| `_components/` | ページ固有のUIコンポーネント |
| `actions.ts` | 保存の処理（必要な場合。画面からは API を通して呼ぶ。`api-rules.md`） |

---

## 8. セマンティックHTML

**見た目ではなく意味に基づいてHTML要素を選択する。**

| 目的 | 正しい要素 | 誤った実装 |
|------|-----------|-----------|
| セクション区切り | `<hr>` | `border-top`を持つ`<div>` |
| ナビゲーション | `<nav>` | `<div>` |
| メインコンテンツ | `<main>` | `<div>` |
| ボタン | `<button>` | クリック可能な`<div>` |
| リンク | `<a>` | クリック可能な`<span>` |

見出しの階層:
- `<h1>`〜`<h6>`は階層構造を守る
- 見た目のサイズはCSSで調整

---

## 9. 禁止事項

- `any`型の使用
- `!`（Non-null assertion）の使用
- `console.log`の本番コードへの残留
- マジックナンバー・マジックストリング
- インラインスタイル（style属性）
- `var`の使用
- `==`による比較（`===`を使用）
- 未使用のimport・変数
- フォームの状態管理に`useState`を使用すること
- Zodを使用しないフォームバリデーション
- セマンティックHTMLを無視した実装
- URLと同期すべき状態を`useState`で管理すること
