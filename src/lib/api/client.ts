import { hc } from 'hono/client';

import type { Api } from '@/server/api';

const client = hc<Api>('/');

/** API の呼び出し口。保存は save、読み取りは readResult に渡す。 */
export const api = client.api;
