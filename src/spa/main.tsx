import { RouterProvider } from '@tanstack/react-router';
import { isNil } from 'ramda';
import { createRoot } from 'react-dom/client';

import { createScreenRouter } from './router';

import '@/app/globals.css';

const root = document.getElementById('root');
if (isNil(root)) throw new Error('画面を描く場所がありません');
createRoot(root).render(<RouterProvider router={createScreenRouter()} />);
