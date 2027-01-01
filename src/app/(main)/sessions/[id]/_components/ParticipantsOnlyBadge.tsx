import { LockSimple } from '@phosphor-icons/react/ssr';

import { Badge } from '@/components/elements/badge';

type ParticipantsOnlyBadgeProps = { className?: string };

/** 主催者と参加が確定した人のほかには見えない内容に添える札 */
export const ParticipantsOnlyBadge = ({
  className,
}: ParticipantsOnlyBadgeProps) => (
  <Badge
    size="xs"
    variant="muted"
    icon={<LockSimple size={12} aria-hidden="true" />}
    className={className}
  >
    参加者だけに表示
  </Badge>
);
