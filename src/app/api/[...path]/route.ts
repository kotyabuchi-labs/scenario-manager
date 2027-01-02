import { app } from '@/server/app';

const handle = (request: Request) => app.fetch(request);

/** Hono に移した API（src/server/api.ts）の受け口。Next.js に残る route.ts のほうが先に選ばれる。 */
export {
  handle as DELETE,
  handle as GET,
  handle as PATCH,
  handle as POST,
  handle as PUT,
};
