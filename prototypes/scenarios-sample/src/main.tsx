import { RouterProvider } from '@tanstack/react-router';
import { createRoot } from 'react-dom/client';

import { createAppRouter } from './router';

import { bodyStyle } from '@/app/styles';

import '@/app/globals.css';

document.body.className = bodyStyle;
const root = document.getElementById('root');
if (root === null) throw new Error('rootがありません');
createRoot(root).render(<RouterProvider router={createAppRouter()} />);
