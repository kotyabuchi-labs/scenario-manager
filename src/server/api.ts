import { Hono } from 'hono';

import { feedbackRoutes } from './routes/feedback';
import { notificationRoutes } from './routes/notifications';
import { reviewRoutes } from './routes/reviews';
import { scenarioRoutes } from './routes/scenarios';
import { signupRoutes } from './routes/signup';
import { videoRoutes } from './routes/videos';
import { viewerRoutes } from './routes/viewer';

/** API の登録の一覧。画面の側の型と、テスト・Storybook がその場で呼ぶ API も、ここから作る。 */
export const api = new Hono()
  .basePath('/api')
  .route('/feedback', feedbackRoutes)
  .route('/notifications', notificationRoutes)
  .route('/reviews', reviewRoutes)
  .route('/scenarios', scenarioRoutes)
  .route('/signup', signupRoutes)
  .route('/videos', videoRoutes)
  .route('/viewer', viewerRoutes);

export type Api = typeof api;
