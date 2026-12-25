import { useWatch } from 'react-hook-form';
import { isNil } from 'ramda';

import * as styles from './styles';
import { UserNameStatusMessage } from './UserNameStatusMessage';
import { useUserNameCheck } from './useUserNameCheck';

import { PolicyNote } from '@/components/blocks/PolicyNote';
import { Avatar } from '@/components/elements/avatar';
import { FormField } from '@/components/elements/form-field/form-field';
import { Input } from '@/components/elements/input';
import { USER_NAME_RULE } from '@/lib/profileFields';

import type { ComponentProps } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import type { SignupFormValues } from './schema';

type SignupBasicFormProps = {
  form: UseFormReturn<SignupFormValues>;
  formId: string;
  onSubmit: ComponentProps<'form'>['onSubmit'];
  avatarUrl: string | undefined;
};

export const SignupBasicForm = ({
  form,
  formId,
  onSubmit,
  avatarUrl,
}: SignupBasicFormProps) => {
  const {
    control,
    register,
    formState: { errors },
  } = form;
  const { status, checkUserName } = useUserNameCheck(
    useWatch({ control, name: 'userName' }),
  );
  const userNameId = `${formId}-username`;
  const userNameHintId = `${userNameId}-hint`;
  const userNameStatusId = `${userNameId}-status`;
  const userNameErrorId = `${userNameId}-error`;
  const nicknameId = `${formId}-nickname`;
  const nicknameErrorId = `${nicknameId}-error`;
  const hasUserNameError = !isNil(errors.userName);
  // 登録を押して分かった重複などのエラーがあるときは、同じ内容を2つ並べない
  const userNameStatus = hasUserNameError ? undefined : status;
  const isUserNameTaken = userNameStatus === 'taken';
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
      {/* 背の低い画面でも、スクロールせずに「次へ」を押す前に目に入るよう、入力欄より先に置く */}
      <PolicyNote />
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
        {/* biome-ignore lint/a11y/noStaticElementInteractions: 押す操作ではなく、中の欄からフォーカスが外れたことを受け取るだけ */}
        <div onBlur={checkUserName}>
          <Input
            id={userNameId}
            type="text"
            size="lg"
            focusStyle="field"
            placeholder="例: taro_trpg"
            required
            hasError={hasUserNameError}
            aria-invalid={hasUserNameError || isUserNameTaken}
            aria-describedby={[
              userNameHintId,
              hasUserNameError && userNameErrorId,
              isUserNameTaken && userNameStatusId,
            ]
              .filter(Boolean)
              .join(' ')}
            {...register('userName')}
          />
        </div>
        <div>
          <p id={userNameHintId} className={styles.fieldHint}>
            {USER_NAME_RULE}
          </p>
          <UserNameStatusMessage
            id={userNameStatusId}
            status={userNameStatus}
          />
        </div>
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
