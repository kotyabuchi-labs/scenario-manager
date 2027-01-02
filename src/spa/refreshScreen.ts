import { startTransition } from 'react';

import { getQueryClient } from '@/lib/queryClient';

/**
 * 画面に出ている内容を取り直す（next/navigation の router.refresh の代わり）。
 * 取り直しが終わるまで、呼んだ操作の送信中の表示と楽観的更新を保つ。
 */
export const refreshScreen = () =>
  startTransition(async () => {
    await getQueryClient().invalidateQueries();
  });
