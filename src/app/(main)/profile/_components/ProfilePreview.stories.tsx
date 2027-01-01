import { useForm } from 'react-hook-form';

import { profileSettingsArgs } from '../__mocks__/profile';
import { ProfilePreview } from './ProfilePreview';

import type { Meta, StoryObj } from '@storybook/react';
import type { ComponentProps } from 'react';
import type { ProfileFormValues } from './schema';

type PreviewStoryProps = Omit<
  ComponentProps<typeof ProfilePreview>,
  'control'
> & {
  initialValues: ProfileFormValues;
};

const PreviewStory = ({ initialValues, ...props }: PreviewStoryProps) => {
  const { control } = useForm<ProfileFormValues>({
    defaultValues: initialValues,
  });
  return <ProfilePreview {...props} control={control} />;
};

const meta = {
  title: 'Pages/Profile/設定/Components/ProfilePreview',
  component: PreviewStory,
  args: {
    savedUserName: profileSettingsArgs.initialValues.userName,
    avatar: profileSettingsArgs.avatar,
    isDiscordLinked: profileSettingsArgs.isDiscordLinked,
    initialValues: profileSettingsArgs.initialValues,
  },
} satisfies Meta<typeof PreviewStory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const DiscordUnlinked: Story = {
  name: 'Discord未連携',
  args: { avatar: null, isDiscordLinked: false },
};

export const Empty: Story = {
  name: '空',
  args: { initialValues: { nickname: '', userName: '', bio: '' } },
};
