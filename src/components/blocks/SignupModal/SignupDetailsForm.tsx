import { useWatch } from 'react-hook-form';
import { isNil } from 'ramda';

import { SIGNUP_DETAILS_MAX_LENGTH } from './schema';
import * as styles from './styles';

import { FormField } from '@/components/elements/form-field/form-field';
import { Textarea } from '@/components/elements/textarea';

import type { ComponentProps } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import type { SignupStep2Input, SignupStep2Values } from './schema';

type SignupDetailsFormProps = {
  form: UseFormReturn<SignupStep2Input, unknown, SignupStep2Values>;
  formId: string;
  onSubmit: ComponentProps<'form'>['onSubmit'];
};

export const SignupDetailsForm = ({
  form,
  formId,
  onSubmit,
}: SignupDetailsFormProps) => {
  const {
    register,
    control,
    formState: { errors },
  } = form;
  const bio = useWatch({ control, name: 'bio' }) ?? '';
  const favoriteScenarios =
    useWatch({ control, name: 'favoriteScenarios' }) ?? '';
  const bioId = `${formId}-bio`;
  const bioCountId = `${bioId}-count`;
  const scenariosId = `${formId}-favorite-scenarios`;
  const scenariosCountId = `${scenariosId}-count`;

  return (
    <form
      id={formId}
      onSubmit={onSubmit}
      className={styles.stepForm}
      noValidate
    >
      <div className={styles.optionalIntro}>
        <h3 className={styles.optionalTitle}>追加情報（任意）</h3>
        <p>スキップして後から設定することもできます</p>
      </div>
      <FormField
        id={bioId}
        label={`自己紹介（${SIGNUP_DETAILS_MAX_LENGTH}文字以内）`}
        error={errors.bio}
      >
        <Textarea
          id={bioId}
          rows={3}
          focusStyle="field"
          maxLength={SIGNUP_DETAILS_MAX_LENGTH}
          aria-describedby={bioCountId}
          aria-invalid={!isNil(errors.bio)}
          placeholder="例: TRPGが大好きです。CoC7版をメインに遊んでいます。"
          {...register('bio')}
        />
        <span id={bioCountId} className={styles.charCounter}>
          {bio.length} / {SIGNUP_DETAILS_MAX_LENGTH}文字
        </span>
      </FormField>

      <FormField
        id={scenariosId}
        label={`好きなシナリオ（${SIGNUP_DETAILS_MAX_LENGTH}文字以内）`}
        error={errors.favoriteScenarios}
      >
        <Textarea
          id={scenariosId}
          rows={2}
          focusStyle="field"
          maxLength={SIGNUP_DETAILS_MAX_LENGTH}
          aria-describedby={scenariosCountId}
          aria-invalid={!isNil(errors.favoriteScenarios)}
          placeholder="例: 狂気山脈、悪霊の家"
          {...register('favoriteScenarios')}
        />
        <span id={scenariosCountId} className={styles.charCounter}>
          {favoriteScenarios.length} / {SIGNUP_DETAILS_MAX_LENGTH}文字
        </span>
      </FormField>
    </form>
  );
};
