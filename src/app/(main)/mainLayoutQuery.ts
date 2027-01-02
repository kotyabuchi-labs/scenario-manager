import { queryOptions } from '@tanstack/react-query';

import { api } from '@/lib/api/client';
import { readData } from '@/lib/api/readData';

/** 外枠の内容。画面を移っても取り直さず、router.refresh() のときだけ取り直す。 */
export const mainLayoutQuery = queryOptions({
  queryKey: ['mainLayout'],
  queryFn: () => readData(api.viewer.$get()),
  staleTime: Number.POSITIVE_INFINITY,
  gcTime: Number.POSITIVE_INFINITY,
});
