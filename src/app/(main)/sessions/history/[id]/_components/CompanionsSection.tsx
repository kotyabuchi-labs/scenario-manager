import { useId } from 'react';

import { ENDED_SESSION_SECTION_IDS } from '../sections';
import * as styles from './styles';

import { ParticipantCard } from '@/components/blocks/ParticipantCard';

import type { EndedSessionView } from '../interface';

type CompanionsSectionProps = Pick<
  EndedSessionView,
  'participants' | 'currentUserId'
>;

/** 確定した参加者の名前と役割を表示する。 */
export const CompanionsSection = ({
  participants,
  currentUserId,
}: CompanionsSectionProps) => {
  const titleId = useId();

  return (
    <section
      id={ENDED_SESSION_SECTION_IDS.companions}
      className={styles.companions_root}
      aria-labelledby={titleId}
      tabIndex={-1}
    >
      <h2 id={titleId} className={styles.section_title}>
        いっしょに遊んだ人
      </h2>
      {participants.length > 0 ? (
        // biome-ignore lint/a11y/noRedundantRoles lint/a11y/useSemanticElements: マーカーの無い一覧をSafariでも読み上げる。
        <ul className={styles.companions_list} role="list">
          {participants.map(({ userId, nickname, image, participantType }) => (
            <ParticipantCard
              key={userId}
              name={
                userId === currentUserId ? `${nickname}（あなた）` : nickname
              }
              image={image}
              participantType={participantType}
            />
          ))}
        </ul>
      ) : null}
    </section>
  );
};
