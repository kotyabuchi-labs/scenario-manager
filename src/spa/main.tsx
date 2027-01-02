import { RouterProvider } from '@tanstack/react-router';
import { isNil } from 'ramda';
import { createRoot } from 'react-dom/client';

import { createScreenRouter } from './router';

import { getQueryClient } from '@/lib/queryClient';

import '@/app/globals.css';

// 別のページから「戻る」で、閉じる前の状態のまま出たとき。その間のログインやログアウトを反映する
window.addEventListener('pageshow', ({ persisted }) => {
  if (persisted) void getQueryClient().invalidateQueries();
});

const root = document.getElementById('root');
if (isNil(root)) throw new Error('画面を描く場所がありません');
createRoot(root).render(<RouterProvider router={createScreenRouter()} />);
