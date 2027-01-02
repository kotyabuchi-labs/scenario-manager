import { getQueryClient } from '@/lib/queryClient';

const SCREEN = 'screen';

/** 画面（page.spa.tsx・layout.spa.tsx）の読み取り1つ */
type ScreenQuery = {
  queryKey: readonly unknown[];
  queryFn: () => Promise<unknown>;
  staleTime: number;
};

/**
 * 画面を開くときの読み取り。`screenQuery(['名前', …], () => readData(api.….$get(…)))` と書き、
 * `useSuspenseQuery(…)` と、画面の `queries` に渡す。
 *
 * Next.js のページと同じ間だけ使い回す。表示している間は取り直さず、リンクで開くたびに読み直し、
 * 「戻る」「進む」では前の内容を出す。保存のあとは `save` の refetch で取り直す。
 */
export const screenQuery = <Data>(
  key: readonly unknown[],
  read: () => Promise<Data>,
) => ({
  queryKey: [SCREEN, ...key],
  queryFn: read,
  staleTime: Number.POSITIVE_INFINITY,
});

/** 表示していない画面の内容を捨て、「戻る」でも読み直させる。 */
export const forgetHiddenScreens = () =>
  getQueryClient().removeQueries({ queryKey: [SCREEN], type: 'inactive' });

/** 表示している画面の内容を取り直す。 */
export const refetchShownScreens = () =>
  getQueryClient().invalidateQueries({ queryKey: [SCREEN] });

export type { ScreenQuery };
