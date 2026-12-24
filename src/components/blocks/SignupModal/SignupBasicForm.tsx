import { CheckCircle } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from './styles';

import { Avatar } from '@/components/elements/avatar';
import { FormField } from '@/components/elements/form-field/form-field';
import { Input } from '@/components/elements/input';

import type { ComponentProps } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import type { SignupFormValues } from './schema';

type SignupBasicFormProps = {
  form: UseFormReturn<SignupFormValues>;
  formId: string;
  onSubmit: ComponentProps<'form'>['onSubmit'];
  avatarUrl: string | undefined;
  isCheckingUserName: boolean;
  userNameAvailable: boolean | undefined;
};

export const SignupBasicForm = ({
  form,
  formId,
  onSubmit,
  avatarUrl,
  isCheckingUserName,
  userNameAvailable,
}: SignupBasicFormProps) => {
  const {
    register,
    formState: { errors },
  } = form;
  const userNameId = `${formId}-username`;
  const userNameHintId = `${userNameId}-hint`;
  const userNameUnavailableId = `${userNameId}-unavailable`;
  const nicknameId = `${formId}-nickname`;
  const isUserNameUnavailable =
    !isCheckingUserName && userNameAvailable === false;
  const hasUserNameError = !isNil(errors.userName);
  const hasNicknameError = !isNil(errors.nickname);

  return (
    <form
      id={formId}
      onSubmit={onSubmit}
      className={styles.stepForm}
      noValidate
    >
      <p className={styles.intro}>
        はじめに、あなたのプロフィールを設定しましょう
      </p>
      <Avatar
        {...(avatarUrl ? { src: avatarUrl } : {})}
        alt="アバター"
        size="xl-plus"
      />

      <FormField
        id={userNameId}
        label="ユーザーID"
        required
        requiredText="必須"
        error={errors.userName}
      >
        <Input
          id={userNameId}
          type="text"
          size="lg"
          focusStyle="field"
          placeholder="例: taro_trpg"
          required
          hasError={hasUserNameError}
          aria-invalid={hasUserNameError || isUserNameUnavailable}
          aria-describedby={
            isUserNameUnavailable
              ? `${userNameHintId} ${userNameUnavailableId}`
              : userNameHintId
          }
          {...register('userName')}
        />
        <span id={userNameHintId} className={styles.fieldHint}>
          英数字・アンダースコア・ドット（2〜32文字）
        </span>
        {isCheckingUserName && (
          <output className={styles.fieldHint}>確認中...</output>
        )}
        {!isCheckingUserName && userNameAvailable === true && (
          <output className={styles.usernameStatusAvailable}>
            <CheckCircle size={14} aria-hidden />
            使用可能
          </output>
        )}
        {isUserNameUnavailable && (
          <output id={userNameUnavailableId} className={styles.errorText}>
            このユーザーIDは既に使用されています
          </output>
        )}
      </FormField>

      <FormField
        id={nicknameId}
        label="表示名"
        required
        requiredText="必須"
        error={errors.nickname}
      >
        <Input
          id={nicknameId}
          type="text"
          size="lg"
          focusStyle="field"
          placeholder="例: 太郎"
          required
          hasError={hasNicknameError}
          aria-invalid={hasNicknameError}
          {...register('nickname')}
        />
      </FormField>
    </form>
  );
};
