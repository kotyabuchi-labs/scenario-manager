'use client';

import { useId, useOptimistic, useRef, useState } from 'react';
import { isNil } from 'ramda';

import * as pageStyles from '../../styles';
import { ManagerOnlyBadge } from '../ManagerOnlyBadge';
import { ChannelProgressBadge } from './ChannelProgressBadge';
import { ChannelProgressWatcher } from './ChannelProgressWatcher';
import { ChannelStateBadge } from './ChannelStateBadge';
import { ChannelTemplateCard } from './ChannelTemplateCard';
import { ChannelTemplatePicker } from './ChannelTemplatePicker';
import { CreateChannelsDialog } from './CreateChannelsDialog';
import { DeleteChannelsDialog } from './DeleteChannelsDialog';
import { DeletionNotice } from './DeletionNotice';
import { NewTabLabel } from './NewTabLabel';
import * as styles from './styles';
import { useChannelCreation } from './useChannelCreation';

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

/** セッションのチャンネルの構成と、チャンネルの作成・削除（主催者向け） */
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
  const createRef = useRef<HTMLButtonElement>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  // 閉じるまでの間に記録が消えても、確認の文を変えない
  const [targetCount, setTargetCount] = useState(0);
  const creation = useChannelCreation(sessionId, () => setIsCreateOpen(false));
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
                <NewTabLabel>Discordで開く</NewTabLabel>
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
                setIsDeleteOpen(true);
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
        >
          <Button
            ref={createRef}
            type="button"
            size="md"
            className={styles.templateCard_action}
            onClick={() => {
              creation.reset();
              setIsCreateOpen(true);
            }}
          >
            チャンネルを作成
          </Button>
        </ChannelTemplatePicker>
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
      <CreateChannelsDialog
        sessionId={sessionId}
        open={isCreateOpen}
        onOpenChange={({ open }) => {
          if (!open) creation.cancelCheck();
          setIsCreateOpen(open);
        }}
        onSelectionChange={() => creation.reset()}
        onCreate={(guild) => creation.create(guild)}
        missing={creation.missing}
        onBack={() => creation.reset()}
        onProceed={(guildId) => creation.proceed(guildId)}
        waitingFor={creation.waitingFor}
        creationError={creation.errorMessage}
        finalFocus={() => createRef.current ?? titleRef.current}
      />
      <DeleteChannelsDialog
        sessionId={sessionId}
        sessionName={sessionName}
        channelCount={targetCount}
        open={isDeleteOpen}
        onOpenChange={({ open }) => setIsDeleteOpen(open)}
        onSubmit={() => showDeleting(true)}
        onRequested={onDeletionRequested}
        // 削除が始まると開いたボタンは無くなるので、見出しに移す
        finalFocus={() => deleteRef.current ?? titleRef.current}
      />
    </section>
  );
};
