import { api } from '@/lib/api/client';
import { readData } from '@/lib/api/readData';
import { screenQuery } from '@/lib/api/screenQuery';

/** 詳細の表示データ。シナリオが無いときは null */
export const scenarioDetailQuery = (scenarioId: string) =>
  screenQuery(['scenarios', scenarioId], () =>
    readData(api.scenarios[':scenarioId'].$get({ param: { scenarioId } })),
  );
