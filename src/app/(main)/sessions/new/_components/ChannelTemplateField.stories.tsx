import { FormProvider, useForm } from 'react-hook-form';
import { expect, screen, userEvent, waitFor } from 'storybook/test';

import { RetryRecovers } from '../../../../../../.storybook/components/RetryRecovers';
import { mockOwnTemplates } from '../../__mocks__/ownTemplates';
import { ChannelTemplateField } from './ChannelTemplateField';

import type { Meta, StoryObj } from '@storybook/react';
import type { SessionFormInput } from '../schema';

const meta = {
  title: 'Pages/Sessions/作成/Components/ChannelTemplateField',
  component: ChannelTemplateField,
  args: { ownTemplates: mockOwnTemplates },
  decorators: [
    function Decorator(Story) {
      return (
        <FormProvider {...useForm<SessionFormInput>()}>
          <Story />
        </FormProvider>
      );
    },
  ],
} satisfies Meta<typeof ChannelTemplateField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const NoOwnTemplates: Story = {
  name: '自分のテンプレートなし',
  args: { ownTemplates: [] },
};

export const LongNameMobile: Story = {
  name: '長い名前（スマホ）',
  args: {
    ownTemplates: mockOwnTemplates.map((template) => ({
      ...template,
      name: '長いキャンペーン用の構成'.repeat(4),
    })),
  },
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
  play: async ({ canvas, canvasElement }) => {
    await userEvent.click(canvas.getByRole('combobox'));
    const [option] = await screen.findAllByRole('option', {
      name: /長いキャンペーン/,
    });
    await userEvent.click(option as HTMLElement);
    await waitFor(() =>
      expect(canvas.getByRole('combobox')).toHaveTextContent(
        /長いキャンペーン/,
      ),
    );
    const { scrollWidth, clientWidth } = canvasElement;
    await expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  },
};

export const LoadFailed: Story = {
  name: '取得失敗',
  args: { ownTemplates: null },
  render: (args) => (
    <RetryRecovers
      failed={<ChannelTemplateField {...args} />}
      recovered={<ChannelTemplateField ownTemplates={mockOwnTemplates} />}
    />
  ),
};
