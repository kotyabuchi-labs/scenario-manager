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

### push 前に最新の main を取り込む
main のルールセットは「最新の main を取り込んでいること」を必須にしている（strict）。古いまま push すると、取り込みと CI の流し直しで二度手間になるため、PR のブランチに push する前に毎回確かめる。

1. push の直前に `git fetch origin` を実行する
2. `git merge-base --is-ancestor origin/main HEAD` で、origin/main が HEAD に入っているかを確かめる（終了コード 0 なら取り込み済み）
3. 入っていなければ origin/main をマージする（rebase・force-push はしない）。マージのあと、`pnpm quality:changed` などの検査を流し直してから push する
4. 台帳が変わった場合は、マージ後の head で E2E の承認値を作り直す
5. 別のセッションやサブエージェントに push を任せるときも、依頼文にこの手順を書く

lefthook の pre-push（`scripts/pre-push-check.mjs`）も、push するブランチに origin/main が入っているかを確かめ、入っていなければ push を止める。あわせて、`src`・`e2e`・`scripts/e2e`・`supabase` を変えたブランチでは、CI の E2E plan と同じ台帳の静的検査（`pnpm e2e:ledger:check --base origin/main`、1〜2分）を流し、台帳の更新忘れなどを push の前に止める（承認値の食い違いだけのときは警告にとどめる）。フックは手順2の確認と台帳の検査を代わりに行うだけなので、手順3〜4（検査の流し直し・承認値の作り直し）は自分で行う。

### PR を作ったら構成図を判断する
PR の Artifacts タブのうち、画面の見比べ（Visual Diff）は CI（`pr-visual-diff.yml`）が push のたびに自動で付ける。構成図（Architecture）は自動では付かないので、PR を作ったら（`/build-feature` の流れでも、バグ修正や単発の PR でも）、データの流れ・層の分け方・3ファイル以上のつながり・CI や開発用の道具の流れが変わるかを確かめ、変わるなら `/pr-artifact` で付ける。変わらなければ付けない。

### PR を作ったら Auto-fix をオンにする
Claude Desktop の Auto-fix は、PR の CI の失敗・main との衝突・レビューのコメントをセッションに知らせ、直して push させる仕組みで、PR ごとにオンにする（プロジェクト全体の既定の設定は無い）。PR を作ったら（サブセッションが作るときも）、`ccd_pr` の `bind_pr` で PR を結び、`set_monitor` で Auto-fix をオンにする。自動モードの判定などでオンにできなかったときは、そのことと PR の番号をユーザーに伝え、そのセッションに「PR を Auto-fix して」とはっきり指示してもらってから、もう一度 `set_monitor` を呼ぶ（アプリの PR の表示には Auto-fix の切り替えが無い）。自動マージはオンにしない。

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
| `actions.ts` | Server Actions（必要な場合） |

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
