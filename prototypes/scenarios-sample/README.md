# シナリオの一覧と詳細のサンプル（Vite + TanStack Router + Hono）

今の Next.js の画面を、静的な画面と薄い API に置き換えたらどうなるかを見比べるためのもの。
develop には取り込まず、デプロイもしない。今のアプリ（`src/`）は変えていない。

## 動かし方

Node.js 22 以上。リポジトリのルートに、今のアプリと同じ `.env` が要る。

1. リポジトリのルートで、今のアプリを起動する（ログインと、まだ移していない画面に使う）

   ```
   pnpm install
   pnpm dev
   ```

2. 別のターミナルで、このフォルダーに移って起動する

   ```
   cd prototypes/scenarios-sample
   pnpm install --ignore-workspace
   pnpm build
   pnpm start
   ```

3. http://localhost:3100/scenarios を開く

- ログインは http://localhost:3000 で先に済ませる。Cookie が共通なので、3100 でもログインした状態になる
- **つながる DB は `.env` のもの**。お気に入りやレビューの保存は、`pnpm dev` と同じ DB に入る
- コードを直したら、`pnpm build` のあとに `pnpm start` をやり直す

## 作り

| 場所 | 役割 |
|------|------|
| `src/router.tsx` | 画面の URL と読み込み。画面の部品は今の `src/` のものをそのまま使う |
| `src/scenarioDetailQuery.ts`・`src/ScenarioDetail.tsx` | 詳細を、一覧の情報か前に見た内容で先に出し、届いた分から埋める |
| `src/LoadingSections.tsx` | まだ届いていない部分だけの骨組み |
| `src/callAction.ts` | `'use server'` の関数を、ブラウザーから API で呼ぶ |
| `worker/index.ts` | API。今の viewModel・adapter・Route Handler・Server Action を呼ぶ |
| `src/shims/`・`worker/shims/` | `next/*` の代わり。全部移すときは、`src/` の側を直して無くす |

## まだ動かないもの

- フィードバックの送信、初回の登録、Discord の DM の案内
- シナリオの登録・編集と、ほかの画面（今のアプリの 3000 番に移る）
