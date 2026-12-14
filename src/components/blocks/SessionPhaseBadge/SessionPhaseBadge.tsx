import { Badge, type BadgeVariant } from '@/components/elements/badge';
import { SessionPhases } from '@/db/enum';

const phaseBadgeVariant = {
  RECRUITING: 'recruiting',
  PREPARATION: 'info',
  IN_PROGRESS: 'success',
  COMPLETED: 'success',
  CANCELLED: 'error',
} satisfies Record<keyof typeof SessionPhases, BadgeVariant>;

type SessionPhaseBadgeProps = {
  phase: string;
  className?: string;
};

/** セッションの状態を共通の表示名と配色で表示する。 */
export const SessionPhaseBadge = ({
  phase,
  className,
}: SessionPhaseBadgeProps) => {
  const sessionPhase = Object.values(SessionPhases).find(
    ({ value }) => value === phase,
  );

  return (
    <Badge
      className={className}
      variant={sessionPhase ? phaseBadgeVariant[sessionPhase.value] : 'neutral'}
    >
      {sessionPhase?.label ?? phase}
    </Badge>
  );
};
