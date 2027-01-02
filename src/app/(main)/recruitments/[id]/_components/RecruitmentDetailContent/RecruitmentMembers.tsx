import * as styles from './styles';

import { participantName } from '@/app/(main)/sessions/participantName';
import { BrowsePanelHeader } from '@/components/blocks/BrowsePanel';
import { ParticipantCard } from '@/components/blocks/ParticipantCard';
import { Badge } from '@/components/elements/badge';
import { Card } from '@/components/elements/card/card';
import { ParticipantStatuses, ParticipantTypes } from '@/db/enum';

import type { SessionDetailView } from '@/app/(main)/sessions/interface';

type RecruitmentMembersProps = {
  id: string;
  label: string;
  session: SessionDetailView;
};

/** 確定した参加者と、プレイヤーが入れる空き席を表示する。 */
export const RecruitmentMembers = ({
  id,
  label,
  session,
}: RecruitmentMembersProps) => {
  const participants = session.participants.filter(
    ({ participantStatus }) =>
      participantStatus === ParticipantStatuses.CONFIRMED.value,
  );
  const occupiedSeatCount = participants.filter(
    ({ participantType }) =>
      participantType !== ParticipantTypes.SPECTATOR.value,
  ).length;
  const hasCapacity = session.maxParticipantCount > 0;
  const emptySeats = Array.from(
    { length: hasCapacity ? session.remainingSeatCount : 0 },
    (_, index) => `empty-${index + 1}`,
  );

  return (
    <section id={id} aria-labelledby={`${id}-title`} className={styles.section}>
      <BrowsePanelHeader
        id={`${id}-title`}
        layout="detail"
        title={
          <>
            {label}{' '}
            <Badge size="sm" variant="muted">
              {hasCapacity
                ? `${occupiedSeatCount} / ${session.maxParticipantCount}人`
                : `${participants.length}人`}
            </Badge>
          </>
        }
      />
      {participants.length === 0 && emptySeats.length === 0 ? (
        <Card asChild radius="md" padding="none" className={styles.description}>
          <p>確定した参加者はいません</p>
        </Card>
      ) : (
        <ul className={styles.members_list}>
          {participants.map((participant) => (
            <ParticipantCard
              key={participant.userId}
              name={participantName(participant)}
              image={participant.user?.image ?? null}
              participantType={participant.participantType}
              isHost={participant.userId === session.creator.userId}
            />
          ))}
          {emptySeats.map((seat) => (
            <ParticipantCard key={seat} variant="vacant" />
          ))}
        </ul>
      )}
    </section>
  );
};
