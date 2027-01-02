import { Hono } from 'hono';

import { feedbackRoutes } from './routes/feedback';
import { notificationRoutes } from './routes/notifications';
import { signupRoutes } from './routes/signup';
import { viewerRoutes } from './routes/viewer';

/** API の登録の一覧。画面の側の型と、テスト・Storybook がその場で呼ぶ API も、ここから作る。 */
export const api = new Hono()
  .basePath('/api')
  .route('/feedback', feedbackRoutes)
  .route('/notifications', notificationRoutes)
  .route('/signup', signupRoutes)
  .route('/viewer', viewerRoutes);

export type Api = typeof api;
