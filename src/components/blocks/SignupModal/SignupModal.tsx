'use client';

import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { SignupAccountRow } from './SignupAccountRow';
import { SignupBasicForm } from './SignupBasicForm';
import { SignupCompletion } from './SignupCompletion';
import { SignupCompletionFooter } from './SignupCompletionFooter';
import { SignupDetailsFooter } from './SignupDetailsFooter';
import { SignupDetailsForm } from './SignupDetailsForm';
import { SignupFinalDetailsFooter } from './SignupFinalDetailsFooter';
import { SignupNotificationFooter } from './SignupNotificationFooter';
import { SignupSteps } from './SignupSteps';
import {
  LEAVE_SIGNUP_FAILED_MESSAGE,
  signupFormSchema,
  signupStep2Schema,
} from './schema';
import * as styles from './styles';

import { DiscordDmExplanation } from '@/components/blocks/DiscordDmConsent';
import { PolicyNote } from '@/components/blocks/PolicyNote';
import { Avatar } from '@/components/elements/avatar';
import { Button } from '@/components/elements/button/button';
import { Modal } from '@/components/elements/modal';
import { api } from '@/lib/api/client';
import { save } from '@/lib/api/save';
import { confirmSave } from '@/lib/confirmSave';
import { unconfirmedMessage } from '@/lib/saveFailureMessage';

import type { AuthUser } from '@/context';
import type { LoginProvider } from '@/lib/loginProvider';
import type {
  SignupFormValues,
  SignupStep2Input,
  SignupStep2Values,
} from './schema';

type RegisteredUser = Pick<AuthUser, 'userId' | 'userName' | 'nickname'>;

type SignupModalProps = {
  isOpen: boolean;
  /** 「はじめる」で呼ぶ。登録した内容は、登録を経ずに完了の画面を開いたとき（Story など）だけ null になる */
  onComplete: (registeredUser: RegisteredUser | null) => void;
  /** 「別の方法でログイン」で、ログインしていない状態に戻ったあとに呼ぶ */
  onLeave: () => void;
  provider: LoginProvider;
  /** いま使っているアカウントの名前 */
  accountName: string | null;
  defaultUserName?: string;
  defaultNickname?: string;
  avatarUrl?: string;
  initialStep?: 1 | 2 | 3 | 4;
  defaultBio?: string;
  defaultFavoriteScenarios?: string;
};

// 案内は、背の低い画面で本文と一緒に隠れないよう、本文ではなくボタンと同じフッターに置く
const renderBasicFooter = (formId: string, policyNoteId: string) => (
  <>
    <PolicyNote id={policyNoteId} />
    <Button
      type="submit"
      form={formId}
      aria-describedby={policyNoteId}
      suffix={<ArrowRight size={16} aria-hidden />}
    >
      次へ
    </Button>
  </>
);

/** 初回ログイン時のプロフィール設定を案内する。 */
export const SignupModal = ({
  isOpen,
  defaultUserName = '',
  defaultNickname = '',
  avatarUrl,
  initialStep = 1,
  defaultBio = '',
  defaultFavoriteScenarios = '',
  onComplete,
  onLeave,
  provider,
  accountName,
}: SignupModalProps) => {
  const [step, setStep] = useState(initialStep);
  const [serverError, setServerError] = useState<string | null>(null);
  /** 画面が変わったことを、フォーカスの移動とは別に読み上げる文。 */
  const [announcement, setAnnouncement] = useState('');
  const [registeredUser, setRegisteredUser] = useState<RegisteredUser | null>(
    null,
  );
  const [answer, setAnswer] = useState<boolean | null>(null);
  const [isSubmitting, startTransition] = useTransition();
  const [isLeaving, startLeaving] = useTransition();
  const hasDmStep = provider === 'discord';
  const unconfirmedKey = useRef<string | null>(null);
  const previousStep = useRef(step);
  const notificationHeadingRef = useRef<HTMLHeadingElement>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  const formId = useId();
  const policyNoteId = useId();

  const step1Form = useForm<SignupFormValues>({
    resolver: zodResolver(signupFormSchema),
    defaultValues: { userName: defaultUserName, nickname: defaultNickname },
  });
  const step2Form = useForm<SignupStep2Input, unknown, SignupStep2Values>({
    resolver: zodResolver(signupStep2Schema),
    defaultValues: {
      bio: defaultBio,
      favoriteScenarios: defaultFavoriteScenarios,
    },
  });
  const { setFocus: focusStep1 } = step1Form;
  const { setFocus: focusStep2 } = step2Form;

  useEffect(() => {
    // 初回は Modal がフォーカスし、開いたまま手順が変わった場合はここで移す。
    const didStepChange = previousStep.current !== step;
    previousStep.current = step;
    if (!isOpen || !didStepChange) return;

    if (step === 1) focusStep1('userName');
    if (step === 2) focusStep2('bio');
    if (step === 3) notificationHeadingRef.current?.focus();
    if (step === 4) startRef.current?.focus();
  }, [focusStep1, focusStep2, isOpen, step]);

  const handleStep1Submit = step1Form.handleSubmit(() => {
    // ログインをやめている途中で先の手順に進ませない
    if (isLeaving) return;
    setServerError(null);
    setStep(2);
  });

  const handleLeave = () => {
    setServerError(null);
    startLeaving(async () => {
      try {
        const result = await save(api.signup.$delete(), { refetch: 'none' });
        if (result.success) onLeave();
        else setServerError(result.error.message);
      } catch {
        // 応答が届かなくても、もう一度押せば続きから片付く
        setServerError(LEAVE_SIGNUP_FAILED_MESSAGE);
      }
    });
  };

  const handleSkip = () => {
    step2Form.reset({ bio: '', favoriteScenarios: '' });
    setAnnouncement('追加情報をスキップしました');
    setStep(3);
  };

  const submit = (discordDmEnabled: boolean) => {
    if (isSubmitting) return;
    setServerError(null);
    setAnnouncement('');

    startTransition(async () => {
      const input = {
        ...step1Form.getValues(),
        ...step2Form.getValues(),
        discordDmEnabled,
      };
      const result = await confirmSave(
        unconfirmedKey,
        JSON.stringify(input),
        (isResend) =>
          save(api.signup.$post({ json: { input, isResend } }), {
            refetch: 'none',
          }),
      );
      if (isNil(result)) {
        setServerError(unconfirmedMessage('ユーザー登録を完了できた'));
        return;
      }
      if (!result.success) {
        const { field, message } = result.error;
        if (field === 'userName') {
          setStep(1);
          step1Form.setError('userName', { message });
        } else {
          setServerError(message);
        }
        return;
      }
      setAnnouncement('登録が完了しました！');
      setRegisteredUser({
        userId: result.data,
        userName: input.userName,
        nickname: input.nickname,
      });
      setStep(4);
    });
  };

  const handleAnswer = (discordDmEnabled: boolean) => {
    if (isSubmitting) return;
    setAnswer(discordDmEnabled);
    submit(discordDmEnabled);
  };

  const handleStep2Submit = step2Form.handleSubmit(() => {
    if (!hasDmStep) {
      submit(false);
      return;
    }
    setAnnouncement('');
    setStep(3);
  });

  const handleBack = (previous: 1 | 2) => {
    setServerError(null);
    setAnnouncement('');
    setStep(previous);
  };

  const getInitialFocus = () => {
    if (step === 3) return () => notificationHeadingRef.current;
    if (step === 4) return () => startRef.current;
    return 'field';
  };

  const renderContent = () => {
    switch (step) {
      case 1:
        return (
          <>
            <SignupAccountRow
              provider={provider}
              accountName={accountName}
              isRestarting={isLeaving}
              onRestart={handleLeave}
            />
            <SignupBasicForm
              form={step1Form}
              formId={formId}
              onSubmit={handleStep1Submit}
              avatar={
                // Google の画像はプロフィールに写さないので、見せない
                provider === 'discord' ? (
                  <Avatar
                    {...(avatarUrl ? { src: avatarUrl } : {})}
                    alt="アバター"
                    size="xl-plus"
                  />
                ) : null
              }
            />
          </>
        );
      case 2:
        return (
          <SignupDetailsForm
            form={step2Form}
            formId={formId}
            onSubmit={handleStep2Submit}
          />
        );
      case 3:
        return <DiscordDmExplanation headingRef={notificationHeadingRef} />;
      case 4:
        return <SignupCompletion />;
    }
  };

  const renderFooter = () => {
    switch (step) {
      case 1:
        return renderBasicFooter(formId, policyNoteId);
      case 2:
        return hasDmStep ? (
          <SignupDetailsFooter
            formId={formId}
            onBack={() => handleBack(1)}
            onSkip={handleSkip}
          />
        ) : (
          <SignupFinalDetailsFooter
            formId={formId}
            isSubmitting={isSubmitting}
            onBack={() => handleBack(1)}
          />
        );
      case 3:
        return (
          <SignupNotificationFooter
            submittingAnswer={isSubmitting ? answer : null}
            onBack={() => handleBack(2)}
            onAnswer={handleAnswer}
          />
        );
      case 4:
        return (
          <SignupCompletionFooter
            startRef={startRef}
            registeredUser={registeredUser}
            onComplete={onComplete}
          />
        );
    }
  };

  return (
    <Modal
      open={isOpen}
      onOpenChange={() => {
        // プロフィール設定は登録が完了するまで続ける。
      }}
      title="プロフィール設定"
      size="md"
      showCloseButton={false}
      closeOnInteractOutside={false}
      closeOnEscape={false}
      initialFocus={getInitialFocus()}
      alert={serverError}
      footer={renderFooter()}
    >
      <output className={styles.visuallyHidden}>{announcement}</output>
      {step !== 4 && <SignupSteps step={step} hasDmStep={hasDmStep} />}
      {renderContent()}
    </Modal>
  );
};

export type { RegisteredUser, SignupModalProps };
