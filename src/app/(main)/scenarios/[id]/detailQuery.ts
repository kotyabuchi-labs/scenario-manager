import { api } from '@/lib/api/client';
import { readData } from '@/lib/api/readData';
import { screenQuery } from '@/lib/api/screenQuery';
import { isValidUlid } from '@/lib/validateUlid';

/** 詳細の表示データ。シナリオが無いときは null */
export const scenarioDetailQuery = (scenarioId: string) =>
  screenQuery(['scenario', scenarioId], async () =>
    // URL の文字をそのまま送ると、/scenarios/masters で別の API を呼んでしまう
    isValidUlid(scenarioId)
      ? readData(api.scenarios[':scenarioId'].$get({ param: { scenarioId } }))
      : null,
  );
