'use client';

import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { ProfileEditForm } from './ProfileEditForm';
import { ProfilePreview } from './ProfilePreview';
import { profileFormSchema } from './schema';

import { settings_grid, settings_shell } from '@/styles/settingsPage';

import type { UserRow } from '@/db/helpers';
import type { ProfileFormValues } from './schema';

type ProfileSettingsProps = {
  avatar: UserRow['image'];
  isDiscordLinked: boolean;
  initialValues: ProfileFormValues;
};

/** 同じフォームの入力値を編集欄と公開プロフィールのプレビューに使う。 */
export const ProfileSettings = ({
  avatar,
  isDiscordLinked,
  initialValues,
}: ProfileSettingsProps) => {
  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: initialValues,
    mode: 'onChange',
  });

  return (
    <div className={settings_shell}>
      <div className={settings_grid}>
        <ProfilePreview
          savedUserName={initialValues.userName}
          avatar={avatar}
          isDiscordLinked={isDiscordLinked}
          control={form.control}
        />
        <FormProvider {...form}>
          <ProfileEditForm />
        </FormProvider>
      </div>
    </div>
  );
};
