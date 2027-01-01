import { PolicyDocument } from './PolicyDocument';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/PolicyDocument',
  component: PolicyDocument,
  tags: ['autodocs'],
  args: {
    title: '文書の題名',
    intro: 'この文書で定めることを、はじめに1文で示します。',
    enactedOn: '2026年12月25日',
    sections: [
      {
        id: 'sec-with-items',
        title: '箇条書きのある節',
        lead: '初めの文のあとに、項目を並べます。',
        items: ['1つ目の項目', '2つ目の項目'],
      },
      {
        id: 'sec-lead-only',
        title: '文だけの節',
        lead: '項目が無い節は、初めの文だけを表示します。',
      },
    ],
    contactLead: 'お問い合わせは、次のメールアドレスで受け付けます。',
  },
} satisfies Meta<typeof PolicyDocument>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const Revised: Story = {
  name: '改定後',
  args: { revisedOn: '2026年12月31日' },
};
