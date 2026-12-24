import { CheckCircle } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from './styles';

import { Avatar } from '@/components/elements/avatar';
import { FormField } from '@/components/elements/form-field/form-field';
import { Input } from '@/components/elements/input';
import { USER_NAME_RULE, USER_NAME_TAKEN_MESSAGE } from '@/lib/profileFields';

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
  const userNameErrorId = `${userNameId}-error`;
  const nicknameId = `${formId}-nickname`;
  const nicknameErrorId = `${nicknameId}-error`;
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
        errorId={userNameErrorId}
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
          aria-describedby={[
            userNameHintId,
            hasUserNameError && userNameErrorId,
            isUserNameUnavailable && userNameUnavailableId,
          ]
            .filter(Boolean)
            .join(' ')}
          {...register('userName')}
        />
        <span id={userNameHintId} className={styles.fieldHint}>
          {USER_NAME_RULE}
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
            {USER_NAME_TAKEN_MESSAGE}
          </output>
        )}
      </FormField>

      <FormField
        id={nicknameId}
        label="表示名"
        required
        requiredText="必須"
        error={errors.nickname}
        errorId={nicknameErrorId}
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
          aria-describedby={hasNicknameError ? nicknameErrorId : undefined}
          {...register('nickname')}
        />
      </FormField>
    </form>
  );
};
