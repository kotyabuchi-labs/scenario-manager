'use client';

import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight } from '@phosphor-icons/react/ssr';

import { registerUser } from './actions';
import { SignupBasicForm } from './SignupBasicForm';
import { SignupCompletion } from './SignupCompletion';
import { SignupDetailsFooter } from './SignupDetailsFooter';
import { SignupDetailsForm } from './SignupDetailsForm';
import { SignupNotificationFooter } from './SignupNotificationFooter';
import { SignupSteps } from './SignupSteps';
import { signupFormSchema, signupStep2Schema } from './schema';

import { DiscordDmExplanation } from '@/components/blocks/DiscordDmConsent';
import { Button } from '@/components/elements/button/button';
import { Modal } from '@/components/elements/modal';

import type { Ref } from 'react';
import type {
  SignupFormValues,
  SignupStep2Input,
  SignupStep2Values,
} from './schema';

type SignupModalProps = {
  isOpen: boolean;
  onComplete: () => void;
  defaultUserName?: string;
  defaultNickname?: string;
  avatarUrl?: string;
  isCheckingUserName?: boolean;
  userNameAvailable?: boolean;
  initialStep?: 1 | 2 | 3 | 4;
  defaultBio?: string;
  defaultFavoriteScenarios?: string;
};

const renderBasicFooter = (formId: string) => (
  <Button
    type="submit"
    form={formId}
    suffix={<ArrowRight size={16} aria-hidden />}
  >
    次へ
  </Button>
);

const renderCompletionFooter = (
  startRef: Ref<HTMLButtonElement>,
  onComplete: () => void,
) => (
  <Button ref={startRef} type="button" w="full" onClick={onComplete}>
    はじめる
  </Button>
);

/** 初回ログイン時のプロフィール設定を案内する。 */
export const SignupModal = ({
  isOpen,
  defaultUserName = '',
  defaultNickname = '',
  avatarUrl,
  isCheckingUserName = false,
  userNameAvailable,
  initialStep = 1,
  defaultBio = '',
  defaultFavoriteScenarios = '',
  onComplete,
}: SignupModalProps) => {
  const [step, setStep] = useState(initialStep);
  const [serverError, setServerError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<boolean | null>(null);
  const [isSubmitting, startTransition] = useTransition();
  const previousStep = useRef(step);
  const notificationHeadingRef = useRef<HTMLHeadingElement>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  const formId = useId();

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
    setStep(2);
  });

  const handleStep2Submit = step2Form.handleSubmit(() => {
    setStep(3);
  });
  const handleSkip = () => {
    step2Form.reset({ bio: '', favoriteScenarios: '' });
    setStep(3);
  };

  const handleAnswer = (discordDmEnabled: boolean) => {
    if (isSubmitting) return;
    setServerError(null);
    setAnswer(discordDmEnabled);

    startTransition(async () => {
      try {
        const result = await registerUser({
          ...step1Form.getValues(),
          ...step2Form.getValues(),
          discordDmEnabled,
        });
        if (!result.success) {
          if (result.field === 'userName') {
            setStep(1);
            step1Form.setError('userName', { message: result.error });
          } else {
            setServerError(result.error);
          }
          return;
        }
        setStep(4);
      } catch {
        setServerError('ユーザー登録に失敗しました');
      }
    });
  };

  const handleNotificationBack = () => {
    setServerError(null);
    setStep(2);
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
          <SignupBasicForm
            form={step1Form}
            formId={formId}
            onSubmit={handleStep1Submit}
            avatarUrl={avatarUrl}
            isCheckingUserName={isCheckingUserName}
            userNameAvailable={userNameAvailable}
          />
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
        return renderBasicFooter(formId);
      case 2:
        return (
          <SignupDetailsFooter
            formId={formId}
            onBack={() => setStep(1)}
            onSkip={handleSkip}
          />
        );
      case 3:
        return (
          <SignupNotificationFooter
            submittingAnswer={isSubmitting ? answer : null}
            onBack={handleNotificationBack}
            onAnswer={handleAnswer}
          />
        );
      case 4:
        return renderCompletionFooter(startRef, onComplete);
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
      {step !== 4 && <SignupSteps step={step} />}
      {renderContent()}
    </Modal>
  );
};

export type { SignupModalProps };
