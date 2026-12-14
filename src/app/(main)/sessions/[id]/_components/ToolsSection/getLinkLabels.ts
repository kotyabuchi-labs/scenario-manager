import { SessionLinkTypes } from '@/db/enum';

import type { SessionLink } from '../../../interface';

/** リンクタイプ名と、ラベルが未指定の場合にも使える表示名を返す。 */
export const getLinkLabels = ({ label, linkType }: SessionLink) => {
  const typeLabel = SessionLinkTypes[linkType].label;
  return { typeLabel, displayLabel: label ?? typeLabel };
};
