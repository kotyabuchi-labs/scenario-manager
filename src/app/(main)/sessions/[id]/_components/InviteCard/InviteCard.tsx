'use client';

import { useId } from 'react';
import { LinkSimple } from '@phosphor-icons/react/ssr';

import { InviteDialog } from './InviteDialog';
import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { useCopyToClipboard } from '@/hooks/useCopyToClipboard';

import type { SessionParticipantView } from '../../../interface';

type InviteCardProps = {
  sessionId: string;
  participants: SessionParticipantView[];
  /** 作成者と GM。参加者の一覧にいなくても、招待の候補では選べない */
  organizerIds: string[];
};

const getRecruitmentUrl = (sessionId: string) =>
  `${location.origin}/recruitments/${sessionId}`;

/** URL を知っている人だけの募集に、主催者がメンバーを誘うための欄。 */
export const InviteCard = ({
  sessionId,
  participants,
  organizerIds,
}: InviteCardProps) => {
  const headingId = useId();
  const { copyResult, copy } = useCopyToClipboard();

  const handleCopy = () => copy(getRecruitmentUrl(sessionId));

  return (
    <section aria-labelledby={headingId} className={styles.inviteCard}>
      <h3 id={headingId} className={styles.inviteCard_title}>
        メンバーを招待
      </h3>
      <div className={styles.inviteCard_actions}>
        <InviteDialog
          sessionId={sessionId}
          participants={participants}
          organizerIds={organizerIds}
        />
        <Button
          type="button"
          variant="subtle"
          status="secondary"
          prefix={<LinkSimple size={16} aria-hidden="true" />}
          onClick={handleCopy}
        >
          URLをコピー
        </Button>
      </div>
      <p aria-live="polite" className={styles.inviteCard_result()}>
        {copyResult === 'success' ? 'コピーしました' : null}
      </p>
      <p role="alert" className={styles.inviteCard_result({ isError: true })}>
        {copyResult === 'error' ? 'コピーできませんでした' : null}
      </p>
      {copyResult === 'error' && (
        <p className={styles.inviteCard_url}>{getRecruitmentUrl(sessionId)}</p>
      )}
    </section>
  );
};
