'use client';

import { useId, useOptimistic, useRef, useState } from 'react';
import { ArrowSquareOut } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as pageStyles from '../../styles';
import { ManagerOnlyBadge } from '../ManagerOnlyBadge';
import { ChannelProgressBadge } from './ChannelProgressBadge';
import { ChannelProgressWatcher } from './ChannelProgressWatcher';
import { ChannelStateBadge } from './ChannelStateBadge';
import { ChannelTemplateCard } from './ChannelTemplateCard';
import { ChannelTemplatePicker } from './ChannelTemplatePicker';
import { DeleteChannelsDialog } from './DeleteChannelsDialog';
import { DeletionNotice } from './DeletionNotice';
import * as styles from './styles';

import { SectionLoadError } from '@/components/blocks/SectionLoadError';
import { Button } from '@/components/elements/button/button';
import { LinkButton } from '@/components/elements/link-button';
import { discordChannelUrl } from '@/lib/discordUrls';

import type { SessionChannelTemplateView } from '../../../interface';

type ChannelTemplateSectionProps = {
  sessionId: string;
  sessionName: string;
  /** 終わったセッションでチャンネルを消し終えたあとは、構成が無い */
  template: SessionChannelTemplateView | undefined;
  /** この画面を開いている間に、チャンネルを消し終えたか */
  isDeleted: boolean;
  onDeletionRequested: () => void;
};

/** `/channels` で作るチャンネルの構成と、作ったチャンネルの削除（主催者向け） */
export const ChannelTemplateSection = ({
  sessionId,
  sessionName,
  template,
  isDeleted,
  onDeletionRequested,
}: ChannelTemplateSectionProps) => {
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  // 閉じるまでの間に記録が消えても、確認の文を変えない
  const [targetCount, setTargetCount] = useState(0);
  const created = template?.status === 'created' ? template : undefined;
  const shown = template?.status === 'creating' ? template : created;
  const [isDeleting, showDeleting] = useOptimistic(
    created?.isDeleting ?? false,
  );

  return (
    <section className={pageStyles.detailSection} aria-labelledby={titleId}>
      <div className={pageStyles.sectionHeadingRow}>
        <h2
          ref={titleRef}
          id={titleId}
          tabIndex={-1}
          className={pageStyles.sectionTitle}
        >
          Discordのチャンネル
        </h2>
        <ManagerOnlyBadge />
      </div>
      {template?.status === 'unavailable' && (
        <SectionLoadError subject="チャンネル構成" />
      )}
      {!isNil(shown) && (
        <ChannelTemplateCard
          summary={shown.templateName}
          unlinkedParticipants={
            isNil(created) || isDeleting ? [] : created.unlinkedParticipants
          }
          state={
            isNil(created) ? (
              <ChannelProgressBadge>作成中</ChannelProgressBadge>
            ) : (
              <ChannelStateBadge
                isDeleting={isDeleting}
                isDeletionFailed={created.isDeletionFailed}
                channelCount={created.channelCount}
              />
            )
          }
        >
          {!isNil(created) &&
            !isDeleting &&
            !created.isDeletionFailed &&
            !isNil(created.openChannel) && (
              <LinkButton
                href={discordChannelUrl(
                  created.openChannel.guildId,
                  created.openChannel.channelId,
                )}
                target="_blank"
                rel="noopener noreferrer"
                size="sm"
                className={styles.templateCard_action}
              >
                Discordで開く
                <span className={styles.templateCard_newTab}>
                  （新しいタブで開く）
                </span>
                <ArrowSquareOut aria-hidden="true" />
              </LinkButton>
            )}
          {!isNil(created) && !isDeleting && (
            <Button
              ref={deleteRef}
              type="button"
              variant="ghost"
              status="secondary"
              size="sm"
              className={styles.templateCard_action}
              onClick={() => {
                setTargetCount(created.channelCount);
                setIsDialogOpen(true);
              }}
            >
              {created.isDeletionFailed ? '残りを削除' : 'チャンネルを削除'}
            </Button>
          )}
        </ChannelTemplateCard>
      )}
      {template?.status === 'selectable' && (
        <ChannelTemplatePicker
          sessionId={sessionId}
          templateId={template.templateId}
          ownTemplates={template.ownTemplates}
          othersTemplate={template.othersTemplate}
          unlinkedParticipants={template.unlinkedParticipants}
        />
      )}
      {template?.status !== 'unavailable' && (
        <DeletionNotice
          template={template}
          isDeleting={isDeleting}
          isDeleted={isDeleted}
        />
      )}
      {template?.status === 'creating' && (
        <ChannelProgressWatcher sessionId={sessionId} waitingFor="creating" />
      )}
      {created?.isDeleting && (
        <ChannelProgressWatcher sessionId={sessionId} waitingFor="deleting" />
      )}
      <DeleteChannelsDialog
        sessionId={sessionId}
        sessionName={sessionName}
        channelCount={targetCount}
        open={isDialogOpen}
        onOpenChange={({ open }) => setIsDialogOpen(open)}
        onSubmit={() => showDeleting(true)}
        onRequested={onDeletionRequested}
        // 削除が始まると開いたボタンは無くなるので、見出しに移す
        finalFocus={() => deleteRef.current ?? titleRef.current}
      />
    </section>
  );
};
