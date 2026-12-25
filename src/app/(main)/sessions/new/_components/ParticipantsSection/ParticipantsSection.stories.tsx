import { useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';

import { ParticipantsSection } from './ParticipantsSection';

import { ParticipantTypes } from '@/db/enum';

import type { Meta, StoryObj } from '@storybook/react';
import type { SessionFormInput } from '../../schema';

const meta = {
  title: 'Pages/Sessions/作成/Components/ParticipantsSection',
  component: ParticipantsSection,
  args: { memberUsers: [], onMemberAdd: () => {} },
  render: function Render(args) {
    const form = useForm<SessionFormInput>({
      defaultValues: {
        creatorParticipantType: ParticipantTypes.KEEPER.value,
        invitedMembers: [],
      },
    });

    const [memberUsers, setMemberUsers] = useState(args.memberUsers);

    return (
      <FormProvider {...form}>
        <form>
          <ParticipantsSection
            {...args}
            memberUsers={memberUsers}
            onMemberAdd={(user) =>
              setMemberUsers((current) => [...current, user])
            }
          />
        </form>
      </FormProvider>
    );
  },
} satisfies Meta<typeof ParticipantsSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { name: '空' };

export const WithInvitations: Story = {
  name: '招待あり',
  play: async ({ canvas, userEvent }) => {
    // 入力が落ち着くまでの待ち（300ms）とモックの応答（800ms）で1秒を超えるため、既定より長く待つ
    const searchTimeout = { timeout: 3000 };
    const input = canvas.getByRole('combobox', { name: 'メンバーを招待' });
    await userEvent.type(input, 'amamiya');
    await userEvent.click(
      await canvas.findByRole('option', { name: /雨宮/ }, searchTimeout),
    );
    await userEvent.type(input, 'kuro');
    await userEvent.click(
      await canvas.findByRole('option', { name: /kuro/ }, searchTimeout),
    );
  },
};
