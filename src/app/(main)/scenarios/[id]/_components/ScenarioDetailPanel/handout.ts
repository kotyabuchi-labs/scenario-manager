import type { ScenarioDetail } from '../../interface';

/** ハンドアウト種別の表示文言を返す。 */
export const getHandoutText = (type: ScenarioDetail['handoutType']): string => {
  switch (type) {
    case 'NONE':
      return 'HOなし';
    case 'PUBLIC':
      return '公開HO';
    case 'SECRET':
      return '秘匿HO';
    default:
      // DB外の値が来た場合のフォールバック（通常は到達しない）
      return 'HO不明';
  }
};
