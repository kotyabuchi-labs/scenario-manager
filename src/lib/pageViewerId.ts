import { getCurrentUserId } from '@/lib/currentUser';

/**
 * 画面を開いた利用者の ID。未ログインと、初回の登録を終えていない人は null。
 * 確認できなかったときは投げて、同じ階層の error.tsx に再試行の画面を出させる。
 */
export const getPageViewerId = async (): Promise<string | null> => {
  const viewer = await getCurrentUserId();
  if (viewer.success) return viewer.data;
  if (viewer.error.reason === 'unavailable')
    throw new Error(viewer.error.message);
  return null;
};
