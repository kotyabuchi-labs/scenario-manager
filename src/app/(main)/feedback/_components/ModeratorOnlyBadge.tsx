import { LockSimple } from '@phosphor-icons/react/ssr';

import { Badge } from '@/components/elements/badge';

/** 運営だけが読める内容に付ける印。 */
export const ModeratorOnlyBadge = () => (
  <Badge size="xs" icon={<LockSimple size={12} aria-hidden="true" />}>
    運営だけに公開
  </Badge>
);
