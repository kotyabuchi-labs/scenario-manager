'use client';

import { useOptimistic, useRef, useTransition } from 'react';
import { isNil } from 'ramda';

import { updateSessionChannelTemplateAction } from '../../actions';
import { CHANNEL_TEMPLATE_FAILED_MESSAGE } from '../../messages';
import { ChannelTemplateCard } from './ChannelTemplateCard';
import * as styles from './styles';

import { useLoginExpiredPrompt } from '@/components/blocks/AuthPrompt';
import { ChannelTemplateSelect } from '@/components/blocks/ChannelTemplateSelect';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import { describeTemplate } from '@/lib/channelTemplates/templateChoices';
import { confirmRepeatableSave } from '@/lib/confirmSave';
import {
  isLoginExpired,
  saveFailureMessage,
  unconfirmedMessage,
} from '@/lib/saveFailureMessage';

import type { PropsWithChildren } from 'react';
import type { SessionChannelTemplateView } from '../../../interface';

type ChannelTemplatePickerProps = PropsWithChildren<{
  sessionId: string;
}> &
  Omit<Extract<SessionChannelTemplateView, { status: 'selectable' }>, 'status'>;

/**
 * チャンネル構成を選ぶカード。選ぶ欄の隣に children の操作を置く。選ぶとすぐに保存し、失敗したら元の構成に戻す。
 * 失敗は画面の上部に出す。作成済みと分かって欄が無くなっても、理由を残すため
 */
export const ChannelTemplatePicker = ({
  sessionId,
  templateId,
  ownTemplates,
  othersTemplate,
  unlinkedParticipants,
  children,
}: ChannelTemplatePickerProps) => {
  const [optimisticId, showOptimistic] = useOptimistic(templateId);
  const [, startTransition] = useTransition();
  const { addMessage, clearOperation } = useSystemMessageActions();
  const { showLoginExpired } = useLoginExpiredPrompt();
  // 続けて選んだときは前の変更を待つ。前の送り直しが、あとに選んだ構成を上書きしないように
  const previousSave = useRef<Promise<unknown>>(Promise.resolve());
  const operation = `channel-template:${sessionId}`;

  const handleSelect = (nextId: string) => {
    clearOperation(operation);
    startTransition(async () => {
      showOptimistic(nextId);
      const saving = previousSave.current.then(() =>
        confirmRepeatableSave(() =>
          updateSessionChannelTemplateAction(sessionId, nextId),
        ),
      );
      previousSave.current = saving;
      const result = await saving;
      if (isNil(result)) {
        addMessage(
          'danger',
          unconfirmedMessage('チャンネル構成を変更できた'),
          operation,
        );
        return;
      }
      if (result.success) {
        // 続けて選んだとき、先の失敗を残さない
        clearOperation(operation);
      } else if (isLoginExpired(result.error)) {
        showLoginExpired(CHANNEL_TEMPLATE_FAILED_MESSAGE);
      } else {
        addMessage(
          'danger',
          'reason' in result.error
            ? saveFailureMessage(CHANNEL_TEMPLATE_FAILED_MESSAGE, result.error)
            : result.error.message,
          operation,
        );
      }
    });
  };

  return (
    <ChannelTemplateCard
      summary={describeTemplate(optimisticId, ownTemplates, othersTemplate)}
      unlinkedParticipants={unlinkedParticipants}
    >
      <div className={styles.templateSelect}>
        <ChannelTemplateSelect
          aria-label="チャンネル構成"
          ownTemplates={ownTemplates}
          othersTemplate={othersTemplate}
          value={optimisticId}
          onChange={handleSelect}
        />
      </div>
      {children}
    </ChannelTemplateCard>
  );
};
