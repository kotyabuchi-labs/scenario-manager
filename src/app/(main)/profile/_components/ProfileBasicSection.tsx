import { useWatch } from 'react-hook-form';
import { isNil } from 'ramda';

import { type ProfileFormValues, profileFormSchema } from './schema';
import * as styles from './styles';

import { FieldError } from '@/components/elements/field-error/field-error';
import { Input } from '@/components/elements/input';
import { Textarea } from '@/components/elements/textarea';

import type { Control, FieldErrors, UseFormRegister } from 'react-hook-form';

const BIO_MAX_LENGTH = profileFormSchema.shape.bio.maxLength;

type ProfileBasicSectionProps = {
  control: Control<ProfileFormValues>;
  register: UseFormRegister<ProfileFormValues>;
  errors: FieldErrors<ProfileFormValues>;
  isPending: boolean;
};

/** プロフィールの編集欄と、入力ごとの補足またはエラーを表示する。 */
export const ProfileBasicSection = ({
  control,
  register,
  errors,
  isPending,
}: ProfileBasicSectionProps) => {
  const bio = useWatch({ control, name: 'bio' });
  const bioHasError = !isNil(errors.bio);

  return (
    <section
      className={styles.form_section}
      aria-labelledby="profile-basic-title"
    >
      <h2 id="profile-basic-title" className={styles.section_title}>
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
            aria-invalid={!isNil(errors.nickname)}
            aria-describedby="nickname-hint"
            focusStyle="field"
            {...register('nickname')}
          />
          <div id="nickname-hint" className={styles.field_hint}>
            {isNil(errors.nickname) ? (
              'セッションや募集に表示される名前です。50文字まで'
            ) : (
              <FieldError error={errors.nickname} />
            )}
          </div>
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
              '英数字・アンダースコア・ドット、2〜32文字。プロフィールのURLになります'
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
          placeholder="遊んでいるシステムや、好きな卓の雰囲気など"
          {...register('bio')}
        />
        <span
          id="bio-count"
          className={styles.field_count}
          data-invalid={bioHasError}
        >
          {bio.length} / {BIO_MAX_LENGTH}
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
