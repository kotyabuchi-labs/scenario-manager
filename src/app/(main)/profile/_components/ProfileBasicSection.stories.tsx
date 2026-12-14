import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { profileSettingsArgs } from '../__mocks__/profile';
import { ProfileBasicSection } from './ProfileBasicSection';
import { profileFormSchema } from './schema';

import type { Meta, StoryObj } from '@storybook/react';
import type { ProfileFormValues } from './schema';

type BasicSectionStoryProps = {
  initialValues: ProfileFormValues;
  isPending: boolean;
};

const BasicSectionStory = ({
  initialValues,
  isPending,
}: BasicSectionStoryProps) => {
  const {
    control,
    register,
    trigger,
    formState: { errors },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: initialValues,
    mode: 'onChange',
  });

  // 初期値の時点でエラーを出し、エラーの見た目を確かめられるようにする
  useEffect(() => {
    void trigger();
  }, [trigger]);

  return (
    <ProfileBasicSection
      control={control}
      register={register}
      errors={errors}
      isPending={isPending}
    />
  );
};

const meta = {
  title: 'Pages/Profile/設定/Components/ProfileBasicSection',
  component: BasicSectionStory,
  args: {
    initialValues: profileSettingsArgs.initialValues,
    isPending: false,
  },
} satisfies Meta<typeof BasicSectionStory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Invalid: Story = {
  name: '入力エラー',
  args: {
    initialValues: {
      nickname: '',
      userName: 'a!',
      bio: 'あ'.repeat(501),
    },
  },
};

export const Pending: Story = { name: '承認待ち', args: { isPending: true } };
