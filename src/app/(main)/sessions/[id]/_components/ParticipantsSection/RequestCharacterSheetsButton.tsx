'use client';

import { useId, useRef, useTransition } from 'react';
import { BellRinging } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { requestCharacterSheetsAction } from '../../actions';
import { CHARACTER_SHEET_REQUEST_FAILED_MESSAGE } from '../../schema';
import * as styles from '../../styles';

import {
  createLoginExpiredRequest,
  useAuthPrompt,
} from '@/components/blocks/AuthPrompt';
import { Button } from '@/components/elements/button/button';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import { confirmSave } from '@/lib/confirmSave';
import { isLoginExpired, unconfirmedMessage } from '@/lib/saveFailureMessage';
import { underlineLabel } from '@/styles/interaction';

import type { MessageLevel } from '@/store/systemMessage';
import type { CharacterSheetRequestStatus } from '../../schema';

type RequestCharacterSheetsButtonProps = {
  sessionId: string;
  /** 促す相手（確定したプレイヤーのうちキャラシが未登録の人）の数 */
  pendingCount: number;
};

const NO_TARGETS_MESSAGE = 'キャラシが未登録のプレイヤーはいません';

/** 依頼の結果ごとに、画面の上部に出すメッセージ。 */
const RESULT_MESSAGES = {
  SENT: { level: 'success', message: 'キャラシの登録を促しました' },
  ALREADY_REQUESTED_TODAY: { level: 'info', message: '今日はもう送りました' },
  NO_PENDING_PLAYERS: { level: 'info', message: NO_TARGETS_MESSAGE },
} as const satisfies Record<
  CharacterSheetRequestStatus,
  { level: MessageLevel; message: string }
>;

/**
 * キャラシが未登録のプレイヤーに、登録を促す通知を送るボタン（GM・作成者向け）。
 * 促す相手がいなければ押せない状態で出し、理由は読み上げにだけ添える。結果は画面の上部で知らせる。
 */
export const RequestCharacterSheetsButton = ({
  sessionId,
  pendingCount,
}: RequestCharacterSheetsButtonProps) => {
  const hintId = useId();
  const unconfirmedKey = useRef<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { addMessage, clearOperation } = useSystemMessageActions();
  const openAuthPrompt = useAuthPrompt();
  const operation = `character-sheet-request:${sessionId}`;
  const hasTargets = pendingCount > 0;

  const handleClick = () => {
    if (!hasTargets) return;
    clearOperation(operation);
    startTransition(async () => {
      const result = await confirmSave(
        unconfirmedKey,
        'character-sheet-request',
        (isResend) => requestCharacterSheetsAction(sessionId, isResend),
      );
      if (isNil(result)) {
        addMessage(
          'danger',
          unconfirmedMessage('キャラシの登録を促せた'),
          operation,
        );
        return;
      }
      if (!result.success && isLoginExpired(result.error)) {
        openAuthPrompt(
          createLoginExpiredRequest(CHARACTER_SHEET_REQUEST_FAILED_MESSAGE, {
            isInputKept: false,
          }),
        );
        return;
      }
      if (!result.success) {
        addMessage('danger', result.error.message, operation);
        return;
      }
      const { level, message } = RESULT_MESSAGES[result.data.status];
      addMessage(level, message, operation);
    });
  };

  return (
    <div className={styles.participants_remind}>
      <Button
        type="button"
        variant="subtle"
        status="secondary"
        size="xs"
        className="group"
        loading={isPending}
        // disabled にするとフォーカスが外れ、理由も読み上げられないので aria-disabled で伝える
        aria-disabled={!hasTargets}
        aria-describedby={hasTargets ? undefined : hintId}
        onClick={handleClick}
      >
        <BellRinging size={16} aria-hidden="true" />
        <span className={underlineLabel}>キャラシの登録を促す</span>
      </Button>
      {!hasTargets && (
        <p id={hintId} className={styles.participants_remindHint}>
          {NO_TARGETS_MESSAGE}
        </p>
      )}
    </div>
  );
};
