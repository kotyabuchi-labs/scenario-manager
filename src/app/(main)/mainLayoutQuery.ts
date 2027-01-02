import { api } from '@/lib/api/client';
import { readData } from '@/lib/api/readData';
import { screenQuery } from '@/lib/api/screenQuery';

/** 外枠の内容。外枠は画面を移っても出たままなので、router.refresh() のときだけ取り直す。 */
export const mainLayoutQuery = screenQuery(['viewer'], () =>
  readData(api.viewer.$get()),
);
