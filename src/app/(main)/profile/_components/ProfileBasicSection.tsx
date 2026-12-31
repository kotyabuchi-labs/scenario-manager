import { useFormContext, useWatch } from 'react-hook-form';
import { isNil } from 'ramda';

import * as styles from './styles';

import { FieldError } from '@/components/elements/field-error/field-error';
import { Input } from '@/components/elements/input';
import { Textarea } from '@/components/elements/textarea';
import {
  NICKNAME_MAX_LENGTH,
  PROFILE_TEXT_MAX_LENGTH,
  USER_NAME_RULE,
} from '@/lib/profileFields';
import { settings_section, settings_sectionTitle } from '@/styles/settingsPage';

import type { ProfileFormValues } from './schema';

type ProfileBasicSectionProps = {
  isPending: boolean;
};

/** プロフィールの編集欄と、入力ごとの補足またはエラーを表示する。 */
export const ProfileBasicSection = ({
  isPending,
}: ProfileBasicSectionProps) => {
  const {
    control,
    register,
    formState: { errors },
  } = useFormContext<ProfileFormValues>();
  const [nickname, bio] = useWatch({ control, name: ['nickname', 'bio'] });
  const nicknameHasError = !isNil(errors.nickname);
  const bioHasError = !isNil(errors.bio);

  return (
    <section className={settings_section} aria-labelledby="profile-basic-title">
      <h2 id="profile-basic-title" className={settings_sectionTitle}>
        プロフィール
      </h2>
      <div className={styles.form_fields}>
        <div className={styles.field}>
          <label htmlFor="nickname" className={styles.field_label}>
            表示名 <span className={styles.field_required}>必須</span>
          </label>
          <Input
            id="nickname"
            required
            readOnly={isPending}
            aria-invalid={nicknameHasError}
            aria-describedby={
              nicknameHasError
                ? 'nickname-count nickname-error'
                : 'nickname-count'
            }
            focusStyle="field"
            {...register('nickname')}
          />
          <span
            id="nickname-count"
            className={styles.field_count}
            data-invalid={nicknameHasError}
          >
            {nickname.length} / {NICKNAME_MAX_LENGTH}
          </span>
          {nicknameHasError ? (
            <div id="nickname-error">
              <FieldError error={errors.nickname} />
            </div>
          ) : null}
        </div>

        <div className={styles.field}>
          <label htmlFor="userName" className={styles.field_label}>
            ユーザーID <span className={styles.field_required}>必須</span>
          </label>
          <Input
            id="userName"
            required
            readOnly={isPending}
            aria-invalid={!isNil(errors.userName)}
            aria-describedby="userName-hint"
            prefix={<span aria-hidden="true">@</span>}
            autoCapitalize="none"
            spellCheck={false}
            focusStyle="field"
            {...register('userName')}
          />
          <div id="userName-hint" className={styles.field_hint}>
            {isNil(errors.userName) ? (
              USER_NAME_RULE
            ) : (
              <FieldError error={errors.userName} />
            )}
          </div>
        </div>
      </div>

      <div className={styles.field}>
        <label htmlFor="bio" className={styles.field_label}>
          自己紹介
        </label>
        <Textarea
          id="bio"
          rows={4}
          autoGrow
          readOnly={isPending}
          aria-invalid={bioHasError}
          hasError={bioHasError}
          aria-describedby={bioHasError ? 'bio-count bio-error' : 'bio-count'}
          focusStyle="field"
          placeholder="例: エモクロアをよく遊びます。まったり進む卓が好きです。"
          {...register('bio')}
        />
        <span
          id="bio-count"
          className={styles.field_count}
          data-invalid={bioHasError}
        >
          {bio.length} / {PROFILE_TEXT_MAX_LENGTH}
        </span>
        {bioHasError ? (
          <div id="bio-error">
            <FieldError error={errors.bio} />
          </div>
        ) : null}
      </div>
    </section>
  );
};
