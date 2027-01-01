import { useId } from 'react';
import { Warning } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from './styles';

import { Avatar } from '@/components/elements/avatar/avatar';

import type { UnlinkedParticipant } from '../../../interface';

type UnlinkedParticipantsProps = {
  participants: UnlinkedParticipant[];
};

/** Discord を連携していないため、作ったチャンネルに入れない参加者 */
export const UnlinkedParticipants = ({
  participants,
}: UnlinkedParticipantsProps) => {
  const labelId = useId();
  return (
    <>
      <hr className={styles.unlinked_divider} />
      <div className={styles.unlinked}>
        <span id={labelId} className={styles.unlinked_label}>
          <Warning
            size={18}
            className={styles.unlinked_icon}
            aria-hidden="true"
          />
          Discord未連携でチャンネルに入れない参加者
        </span>
        <ul aria-labelledby={labelId} className={styles.unlinked_list}>
          {participants.map(({ userId, nickname, image }) => (
            <li key={userId} className={styles.unlinked_person}>
              <Avatar
                {...(isNil(image) ? {} : { src: image })}
                aria-hidden="true"
                size="xs"
                tone="neutral"
                initial={Array.from(nickname)[0] ?? ''}
              />
              <span className={styles.unlinked_name}>{nickname}</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
};
