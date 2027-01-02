import { RedirectSignal } from './shims/navigation';

/** 保存のあとに、開いている画面のデータを取り直す処理。router.tsx が入れる */
let refreshScreen: () => Promise<void> = async () => {};
export const setRefreshScreen = (refresh: () => Promise<void>) => {
  refreshScreen = refresh;
};

type ActionResponse = { value?: unknown; redirect?: string };

/**
 * 'use server' の関数の、ブラウザー側の代わり（vite.config.ts が差し替える）。
 * 関数が revalidatePath を呼んでいたら、Next と同じく、取り直した内容が届いてから返す。
 */
export const callAction = async (path: string, args: unknown[]) => {
  const response = await fetch(`/api/actions/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(args),
  });
  if (!response.ok) throw new Error(`保存の応答が ${response.status} でした`);
  const { value, redirect } = (await response.json()) as ActionResponse;
  if (redirect !== undefined) throw new RedirectSignal(redirect);
  if (response.headers.has('x-revalidated')) await refreshScreen();
  return value;
};
