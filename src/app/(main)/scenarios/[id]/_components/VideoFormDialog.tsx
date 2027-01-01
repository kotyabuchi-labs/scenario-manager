'use client';

import { type RefObject, useId } from 'react';
import { isNil } from 'ramda';

import { CheckVideoListButton } from './CheckVideoListButton';
import { VideoForm } from './VideoForm';

import { Button } from '@/components/elements/button/button';
import { Modal, ModalDismissButton } from '@/components/elements/modal';

import type { RegistrableSession } from '../interface';
import type { VideoFormInput } from '../schema';
import type { VideoFormFailure } from './useVideoChanges';

type VideoFormDialogProps = {
  open: boolean;
  onClose: () => void;
  scenarioName: string;
  sessions: RegistrableSession[];
  /** 開いたときに入れておく内容 */
  initialValues: VideoFormInput;
  onSubmit: (input: VideoFormInput) => void;
  /** 登録できなかった理由 */
  failure: VideoFormFailure | null;
  /** 登録できたか分からないか。一覧を確かめるボタンを出す */
  isSaveUnknown: boolean;
  /** 閉じて一覧を読み直す */
  onCheckList: () => void;
  /** 送信のボタン。ログインの案内を閉じたあとのフォーカスの戻り先に使う */
  submitRef: RefObject<HTMLButtonElement | null>;
  /** 閉じ終わったとき */
  onExitComplete: () => void;
};

/** プレイ動画を登録するフォームのダイアログ。閉じるとフォームが外れ、開き直すと initialValues に戻る。 */
export const VideoFormDialog = ({
  open,
  onClose,
  scenarioName,
  sessions,
  initialValues,
  onSubmit,
  failure,
  isSaveUnknown,
  onCheckList,
  submitRef,
  onExitComplete,
}: VideoFormDialogProps) => {
  const formId = useId();
  const isUrlFailure = failure?.field === 'videoUrl';
  return (
    <Modal
      open={open}
      onOpenChange={(details) => {
        if (!details.open) onClose();
      }}
      title="動画を登録"
      description={scenarioName}
      alert={isNil(failure) || isUrlFailure ? null : failure.message}
      alertAction={
        isSaveUnknown ? (
          <CheckVideoListButton onClick={() => onCheckList()} />
        ) : null
      }
      onExitComplete={onExitComplete}
      mobileSheet
      footer={
        <>
          <ModalDismissButton onClick={onClose}>キャンセル</ModalDismissButton>
          <Button
            ref={submitRef}
            type="submit"
            form={formId}
            status="primary"
            size="md"
          >
            登録する
          </Button>
        </>
      }
    >
      <VideoForm
        id={formId}
        sessions={sessions}
        initialValues={initialValues}
        urlError={isUrlFailure ? failure.message : null}
        onSubmit={(input) => onSubmit(input)}
      />
    </Modal>
  );
};

export type { VideoFormDialogProps };
