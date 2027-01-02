import { api } from '@/lib/api/client';
import { readData } from '@/lib/api/readData';
import { screenQuery } from '@/lib/api/screenQuery';

/** 絞り込みに使うシステムとタグ。取得できなかったときは null */
export const scenarioMastersQuery = screenQuery(['scenarios', 'masters'], () =>
  readData(api.scenarios.masters.$get()),
);
