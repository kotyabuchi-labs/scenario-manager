import { LockSimple } from '@phosphor-icons/react/ssr';

import { Badge } from '@/components/elements/badge';

/** 主催者のほかには見えない節の、見出しに添える札 */
export const ManagerOnlyBadge = () => (
  <Badge
    size="xs"
    variant="muted"
    icon={<LockSimple size={12} aria-hidden="true" />}
  >
    主催者だけに表示
  </Badge>
);
