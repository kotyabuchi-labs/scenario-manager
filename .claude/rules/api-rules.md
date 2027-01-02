# API（Hono）

画面から呼ぶ保存と読み取りは、Hono の API で作る。今ある Server Action は、画面を移すときに置き換える（`docs/plans/vite-hono-migration.md`）。新しい Server Action は足さない。

| ファイル | 置くもの |
|---------|---------|
| `src/server/routes/<機能>.ts` | 登録（URL・送られてくる内容の検査・呼ぶ処理）。処理の中身は書かない |
| `src/server/api.ts` | 登録の一覧。機能を足したら `.route()` を1行足す |
| 機能の `actions.ts` / `viewModel.ts` | 処理の中身。保存は `actions.ts`、読み取りは `viewModel.ts`（`'use server'` は付けない） |
| `src/lib/api/` | 画面の側の共通の形（`api`・`save`・`readResult`） |

## 保存

```typescript
// src/server/routes/notifications.ts
.put(
  '/:notificationId/read',
  input('param', z.object({ notificationId: notificationIdSchema })),
  async (c) =>
    sendResult(
      c,
      await markNotificationReadAction(c.req.valid('param').notificationId),
    ),
)

// 画面
save(
  api.notifications[':notificationId'].read.$put({ param: { notificationId } }),
  { refetch: 'none' },
)
```

- `refetch` には、保存できたあとに取り直す相手を必ず書く。表示を呼ぶ側で書き換えるときや、画面を移るときは `'none'` にする。「戻る」で出るほかの画面の古い内容は、どちらでも `save` が消す。
- 応答が届かないときの送り直しは、これまでどおり `confirmSave`・`confirmRepeatableSave` に渡す。`save` は、結果の形でない応答（回数の制限・サーバーの障害）を例外にするので、届かなかったときと同じに扱われる。

## 読み取り

画面を開くときの読み取りは、`screenQuery` で1か所に書き、画面の `queries` と `useSuspenseQuery` の両方に渡す。1つの画面につき、できるだけ1本にまとめる。

```typescript
// scenarios/[id]/detailQuery.ts
export const scenarioDetailQuery = (scenarioId: string) =>
  screenQuery(['scenario', scenarioId], async () =>
    isValidUlid(scenarioId)
      ? readData(api.scenarios[':scenarioId'].$get({ param: { scenarioId } }))
      : null,
  );

// scenarios/[id]/page.spa.tsx
export const queries = ({ params }: ScreenInput<'id'>) => [scenarioDetailQuery(params.id)];

export default function ScenarioPage({ params }: ScreenInput<'id'>) {
  const { data } = useSuspenseQuery(scenarioDetailQuery(params.id));
```

- `queries` に並べたものは、画面を出す前に読み始める。並べ忘れると、画面を出してから読み始めて遅くなる。
- URL を直接開いたときは、`queries` の API を HTML から読み始める。ビルドのときに `queryFn` を動かして URL を集めるので、`queryFn` の中で最初に API を呼ぶ（呼ばないとビルドが止まる）。
- URL の動的な段（`params.id`）は、`isValidUlid` で形を確かめてから API に渡し、違えば `null` を返して「見つからない」にする（例: `scenarios/[id]/detailQuery.ts`）。ULID でないものは `encodeURIComponent` を通す。`api` は文字をそのまま URL に入れるので、`/scenarios/masters` などで別の API を呼んでしまう。
- 画面を出したあとに部品が呼ぶ一覧の検索など、`screenQuery` を使わない最初の読み取りは、`initialUrls` に URL を書く（例: `scenarios/(browse)/page.spa.tsx`）。最初に開いたときだけ先に読む。
- いつ読み直すかは Next.js の画面と同じ。リンクで開くたびに読み直し、「戻る」では前の内容を出し、`router.refresh()` で取り直す。画面の側で `invalidateQueries` や `staleTime` を書かない。
- 失敗は `readData` が例外にし、いちばん近い `error.spa.tsx` が出る。失敗を画面の中で出すときは、API が `ok` の中に入れて返す。
- 検索の候補など、画面を開いたあとの操作で読むものは `readResult(api.….$get(…))` で受け取る。

## 書き忘れたときに止めるもの

| 書き忘れ | 止めるもの |
|---------|-----------|
| 応答の失敗の確認（`save`・`readResult` を通さない呼び出し、画面からの `fetch`） | Biome（`no-bare-api-call`） |
| 保存のあとの取り直し | 型（`refetch` は省けない） |
| 送られてきた内容の検査 | Biome（`no-raw-request-input`） |
| 登録済みの利用者かの確認 | 台帳の検査（`HONO_UNCHECKED_VIEWER`）。誰が呼んでもよい登録だけ `allowGuest` を付ける |
| 失敗を `Error` のまま返す（応答にすると文言が消える） | 型（`sendResult`） |
| `next/*` への依存、別の呼び出し口 | `pnpm check:deps` |

処理の中で投げられた例外の記録と 500 の応答・送れる大きさの上限・別のサイトからの保存を断る確認は、`src/server/app.ts` が全部の登録にかける。登録ごとに書かない。

## テストと Storybook

- `src/lib/api/client.ts` は、単体・部品のテストと Storybook で自動的に、本物の登録をその場で呼ぶものに替わる。URL と内容の検査は本物のまま通るので、ID などの見本も本物の形にする。
- 差し替えるのは、これまでどおり `actions.ts` の関数（`vi.mock`・`sb.mock`）。通信や `api` のモックは書かない。
