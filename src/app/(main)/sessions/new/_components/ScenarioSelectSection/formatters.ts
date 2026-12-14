import { HandoutTypes } from '@/db/enum';

import type { ScenarioSummary } from '../../interface';

/** ハンドアウト種別の表示名 */
export const formatHandoutType = (type: ScenarioSummary['handoutType']) => {
  const label = HandoutTypes[type].label;
  return type === HandoutTypes.NONE.value ? `HO${label}` : `${label}HO`;
};
