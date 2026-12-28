import * as styles from './styles';

import { ParticipantRoleBadge } from '@/components/blocks/ParticipantRoleBadge';
import { Avatar } from '@/components/elements/avatar';
import { Badge } from '@/components/elements/badge';
import { ParticipantStatuses } from '@/db/enum';

import type { ReactNode } from 'react';
import type { ParticipantRole } from '@/components/blocks/ParticipantRoleBadge/labels';

type ParticipantCardProps =
  | {
      variant?: 'member' | 'schedule';
      name: string;
      nameId?: string;
      image?: string | null;
      participantType: Exclude<ParticipantRole, 'host'>;
      isHost?: boolean;
      detail?: ReactNode;
      /** 名前と役割のチップの間に置く欄や値（担当する PC など） */
      assignment?: ReactNode;
      /** assignment の欄のエラー。名前の下に出す */
      error?: ReactNode;
      /** 役割のチップの右に置く操作（メニューなど） */
      action?: ReactNode;
      children?: ReactNode;
    }
  | {
      variant: 'withdrawn';
      name: string;
      image?: string | null;
      detail?: ReactNode;
    }
  | { variant: 'vacant' };

/** 参加者の役割と補足、辞退した人、または空き席を一覧のカードとして表示する。 */
export const ParticipantCard = (props: ParticipantCardProps) => {
  if (props.variant === 'vacant') {
    return (
      <li className={styles.participantCard({ variant: 'vacant' })}>
        <span
          className={styles.participantCard_vacantAvatar}
          aria-hidden="true"
        />
        空き席
      </li>
    );
  }

  const { variant = 'member', name, image, detail } = props;
  const nameId = props.variant === 'withdrawn' ? undefined : props.nameId;

  return (
    <li className={styles.participantCard({ variant })}>
      <div className={styles.participantCard_header({ variant })}>
        <Avatar
          {...(image ? { src: image } : {})}
          aria-hidden="true"
          size="md-plus"
          tone="neutral"
          initial={Array.from(name)[0] ?? ''}
        />
        <div className={styles.participantCard_copy}>
          <span id={nameId} className={styles.participantCard_name}>
            {name}
          </span>
          {detail ? (
            <div className={styles.participantCard_detail}>{detail}</div>
          ) : null}
          {props.variant === 'withdrawn' ? null : props.error}
        </div>
        {props.variant === 'withdrawn' ? null : props.assignment}
        <div className={styles.participantCard_roles}>
          {props.variant === 'withdrawn' ? (
            <Badge size="xs" variant="subtle">
              {ParticipantStatuses.WITHDRAWN.label}
            </Badge>
          ) : (
            <>
              {props.isHost ? (
                <ParticipantRoleBadge participant="host" />
              ) : null}
              <ParticipantRoleBadge participant={props.participantType} />
            </>
          )}
        </div>
        {props.variant === 'withdrawn' ? null : props.action}
      </div>
      {props.variant === 'withdrawn' ? null : props.children}
    </li>
  );
};

export type { ParticipantCardProps };
