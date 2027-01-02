'use client';

import { useId, useOptimistic, useRef, useState } from 'react';
import { isNil } from 'ramda';

import { CHANNELS_NOT_CREATED_MESSAGE } from '../../messages';
import * as pageStyles from '../../styles';
import { ManagerOnlyBadge } from '../ManagerOnlyBadge';
import { ChannelProgressBadge } from './ChannelProgressBadge';
import { ChannelProgressWatcher } from './ChannelProgressWatcher';
import { ChannelResultNotice } from './ChannelResultNotice';
import { ChannelStateBadge } from './ChannelStateBadge';
import { ChannelTemplateCard } from './ChannelTemplateCard';
import { ChannelTemplatePicker } from './ChannelTemplatePicker';
import { CreateChannelsDialog } from './CreateChannelsDialog';
import { CreationNotice } from './CreationNotice';
import { DeleteChannelsDialog } from './DeleteChannelsDialog';
import { NewTabLabel } from './NewTabLabel';
import * as styles from './styles';
import { templateNameOf } from './templateNameOf';
import { useChannelCreation } from './useChannelCreation';
import { useCreationOutcome } from './useCreationOutcome';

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
  /** 作成を頼んだ。前に消した話は終わり */
  onCreationStarted: () => void;
};

/** セッションのチャンネルの構成と、チャンネルの作成・削除（主催者向け） */
export const ChannelTemplateSection = ({
  sessionId,
  sessionName,
  template,
  isDeleted,
  onDeletionRequested,
  onCreationStarted,
}: ChannelTemplateSectionProps) => {
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const createRef = useRef<HTMLButtonElement>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  // 閉じ切るまで背景は読み上げの対象から外れているので、結果の文を入れるのを待つ
  const [isCreateClosed, setIsCreateClosed] = useState(true);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  // 閉じるまでの間に記録が消えても、確認の文を変えない
  const [targetCount, setTargetCount] = useState(0);
  const creation = useChannelCreation(
    sessionId,
    () => onCreationStarted(),
    () => setIsCreateOpen(false),
  );
  const created = template?.status === 'created' ? template : undefined;
  const { outcome, clearOutcome } = useCreationOutcome(template?.status);
  const selectable = template?.status === 'selectable' ? template : undefined;
  const isCreating =
    template?.status === 'creating' ||
    (!isNil(selectable) && creation.waitingFor === 'creation');
  const failure =
    creation.failure ??
    (outcome === 'stopped'
      ? { message: CHANNELS_NOT_CREATED_MESSAGE }
      : undefined);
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
      {(isCreating || !isNil(created)) && (
        <ChannelTemplateCard
          summary={templateNameOf(template)}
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
                clearOutcome();
                setTargetCount(created.channelCount);
                setIsDeleteOpen(true);
              }}
            >
              {created.isDeletionFailed ? '残りを削除' : 'チャンネルを削除'}
            </Button>
          )}
        </ChannelTemplateCard>
      )}
      {!isNil(selectable) && !isCreating && (
        <ChannelTemplatePicker
          sessionId={sessionId}
          templateId={selectable.templateId}
          ownTemplates={selectable.ownTemplates}
          othersTemplate={selectable.othersTemplate}
          unlinkedParticipants={selectable.unlinkedParticipants}
        >
          <Button
            ref={createRef}
            type="button"
            size="md"
            className={styles.templateCard_action}
            onClick={() => {
              creation.reset();
              clearOutcome();
              setIsCreateOpen(true);
              setIsCreateClosed(false);
            }}
          >
            チャンネルを作成
          </Button>
        </ChannelTemplatePicker>
      )}
      <CreationNotice
        failure={
          isNil(selectable) || isCreating || isCreateOpen ? undefined : failure
        }
      />
      {template?.status !== 'unavailable' && (
        <ChannelResultNotice
          template={template}
          isDeleting={isDeleting}
          isDeleted={isDeleted && !isCreating}
          isCreated={outcome === 'created' && isCreateClosed}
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
          if (!open) creation.leave();
          setIsCreateOpen(open);
        }}
        onClosed={() => setIsCreateClosed(true)}
        onSelectionChange={() => creation.reset()}
        onCreate={(guild) => creation.create(guild)}
        missing={creation.missing}
        onBack={() => creation.reset()}
        onProceed={(guildId) => creation.proceed(guildId)}
        waitingFor={creation.waitingFor}
        failure={creation.failure}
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
