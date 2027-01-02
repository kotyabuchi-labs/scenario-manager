'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { isNil } from 'ramda';

import {
  DISCORD_DM_ANSWER_FAILURE_MESSAGES,
  type DiscordDmAnswerFailure,
} from './schema';

import {
  DiscordDmAnswerButtons,
  DiscordDmExplanation,
} from '@/components/blocks/DiscordDmConsent';
import {
  Modal,
  ModalDismissButton,
  ScreenCoverMark,
} from '@/components/elements/modal';
import { api } from '@/lib/api/client';
import { save } from '@/lib/api/save';
import { confirmSave } from '@/lib/confirmSave';
import { unconfirmedMessage } from '@/lib/saveFailureMessage';

type DiscordDmPromptProps = {
  /**
   * 確認を表示する利用者。回答がこの人のものかを、保存するときに確かめる。
   * 閉じたことや失敗を次の人に引き継がないよう、使う側で key にも渡す。
   */
  userId: string;
  /** Discord を連携した人がログインしたあと、まだ答えていないか。 */
  needsAnswer: boolean;
};

/** 登録済みの利用者に、DM 通知を受け取るかを1回だけ尋ねる。答えるまで閉じられない。 */
export const DiscordDmPrompt = ({
  userId,
  needsAnswer,
}: DiscordDmPromptProps) => {
  const router = useRouter();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [isClosed, setIsClosed] = useState(false);
  const [answer, setAnswer] = useState<boolean | null>(null);
  const [failure, setFailure] = useState<DiscordDmAnswerFailure | null>(null);
  const [isPending, startTransition] = useTransition();
  const unconfirmedKey = useRef<string | null>(null);
  // もう答えられないので、質問の代わりに理由と「閉じる」を出す
  const isUnanswerable =
    failure?.reason === 'viewer-changed' ||
    failure?.reason === 'already-answered';

  useEffect(() => {
    // 押した回答ボタンが「閉じる」に替わって消えるので、フォーカスを引き継ぐ
    if (isUnanswerable) closeRef.current?.focus();
  }, [isUnanswerable]);

  const handleClose = () => {
    setIsClosed(true);
    // 別の画面での回答やログインの変化に、この画面も合わせる。読む前に替わらないよう、閉じてから行う
    if (failure?.reason === 'viewer-changed') {
      // 取り直しでは、ヘッダーなどが持つ前の利用者の情報が残るので、ページごと読み直す
      window.location.reload();
      return;
    }
    router.refresh();
  };

  const handleAnswer = (enabled: boolean) => {
    if (isPending) return;
    setFailure(null);
    setAnswer(enabled);

    startTransition(async () => {
      const result = await confirmSave(
        unconfirmedKey,
        String(enabled),
        (isResend) =>
          save(
            api.viewer['discord-dm'].$put({
              json: { answer: { viewerId: userId, enabled }, isResend },
            }),
            { refetch: router },
          ),
      );
      if (isNil(result)) {
        setFailure({
          reason: 'failed',
          message: unconfirmedMessage('回答を保存できた'),
        });
        return;
      }
      if (result.success) {
        setIsClosed(true);
        return;
      }
      // 未ログインなどの文は全操作で共通で、保存しなかったことが伝わらない
      setFailure(
        result.error.reason === 'viewer-changed'
          ? {
              reason: 'viewer-changed',
              message: DISCORD_DM_ANSWER_FAILURE_MESSAGES['viewer-changed'],
            }
          : result.error,
      );
    });
  };

  return (
    <Modal
      // 答えられないと分かったあとに画面が取り直されても、その文を読んで閉じるまでは開いておく
      open={!isClosed && (needsAnswer || isUnanswerable)}
      onOpenChange={handleClose}
      title="Discordの通知"
      dismissible={isUnanswerable}
      showCloseButton={false}
      initialFocus={() => headingRef.current}
      alert={failure?.message ?? null}
      footer={
        isUnanswerable ? (
          <ModalDismissButton ref={closeRef} onClick={handleClose}>
            閉じる
          </ModalDismissButton>
        ) : (
          <DiscordDmAnswerButtons
            submittingAnswer={isPending ? answer : null}
            loadingText="保存中..."
            onAnswer={handleAnswer}
          />
        )
      }
    >
      <ScreenCoverMark />
      {isUnanswerable ? null : <DiscordDmExplanation headingRef={headingRef} />}
    </Modal>
  );
};

export type { DiscordDmPromptProps };
