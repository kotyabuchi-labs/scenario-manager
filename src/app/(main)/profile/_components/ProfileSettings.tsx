'use client';

import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { profileGrid, profileShell } from '../styles';
import { ProfileEditForm } from './ProfileEditForm';
import { ProfilePreview } from './ProfilePreview';
import { profileFormSchema } from './schema';

import type { UserRow } from '@/db/helpers';
import type { ProfileAccount } from '../viewModel';
import type { ProfileFormValues } from './schema';

type ProfileSettingsProps = {
  userId: UserRow['userId'];
  avatar: UserRow['image'];
  initialValues: ProfileFormValues;
  discordDmEnabled: UserRow['discordDmEnabled'];
  account: ProfileAccount;
};

/** 同じフォームの入力値を編集欄と公開プロフィールのプレビューに使う。 */
export const ProfileSettings = ({
  userId,
  avatar,
  initialValues,
  discordDmEnabled,
  account,
}: ProfileSettingsProps) => {
  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: initialValues,
    mode: 'onChange',
  });

  return (
    <div className={profileShell}>
      <div className={profileGrid}>
        <ProfilePreview
          userId={userId}
          avatar={avatar}
          control={form.control}
        />
        <FormProvider {...form}>
          <ProfileEditForm
            discordDmEnabled={discordDmEnabled}
            account={account}
          />
        </FormProvider>
      </div>
    </div>
  );
};
