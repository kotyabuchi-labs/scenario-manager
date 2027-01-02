import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { expect } from 'storybook/test';

import { recapFixture } from '../__mocks__/endedSessionView';
import { type SessionRecapValues, sessionRecapSchema } from '../schema';
import { SessionRecapFields } from './SessionRecapFields';
import * as styles from './styles';

import type { Meta, StoryObj } from '@storybook/react';

type FieldsStoryProps = { initialValues: SessionRecapValues };

const FieldsStory = ({ initialValues }: FieldsStoryProps) => {
  const form = useForm<SessionRecapValues>({
    resolver: zodResolver(sessionRecapSchema),
    mode: 'onChange',
    defaultValues: initialValues,
  });
  return (
    <FormProvider {...form}>
      <form className={styles.recap_form}>
        <SessionRecapFields />
      </form>
    </FormProvider>
  );
};

const meta = {
  title: 'Pages/Sessions/共通/Components/SessionRecapFields',
  component: FieldsStory,
  args: { initialValues: { result: '', body: '' } },
} satisfies Meta<typeof FieldsStory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Filled: Story = {
  name: '入力済み',
  args: { initialValues: recapFixture },
};

/** 文字数の上限を超えて入力すると、欄の下に知らせる */
export const TooLong: Story = {
  name: '上限を超えた入力',
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(
      canvas.getByRole('textbox', { name: '結果' }),
      'あ'.repeat(31),
    );
    await expect(
      await canvas.findByText('結果は30文字以内で入力してください'),
    ).toBeVisible();
  },
};
