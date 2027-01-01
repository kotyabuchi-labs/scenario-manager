'use client';

import * as styles from './styles';

import { Alert } from '@/components/elements/alert/alert';
import {
  useSystemMessageActions,
  useSystemMessages,
} from '@/hooks/useSystemMessage';

/**
 * 画面の上部のメッセージ。
 * 読み上げの領域は、中身が変わったときに読まれるので、メッセージが無くても置いておく。
 */
export const SystemMessage = () => {
  const messages = useSystemMessages();
  const { removeMessage } = useSystemMessageActions();

  return (
    <div className={styles.container} aria-live="polite">
      {messages.map((msg) => (
        <Alert
          key={msg.id}
          status={msg.level}
          variant="subtle"
          title={msg.message}
          onActionClick={() => removeMessage(msg.id)}
          nextStep={msg.nextStep}
        />
      ))}
    </div>
  );
};
