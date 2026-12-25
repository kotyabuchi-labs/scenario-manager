import { PolicySection } from './PolicySection';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/PolicySection',
  component: PolicySection,
  args: {
    section: {
      id: 'sec-example',
      title: '節の見出し',
      lead: '初めの文のあとに、項目を並べます。',
      items: ['1つ目の項目', '2つ目の項目'],
    },
  },
} satisfies Meta<typeof PolicySection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const LeadOnly: Story = {
  name: '文だけ',
  args: {
    section: {
      id: 'sec-example',
      title: '節の見出し',
      lead: '項目が無い節は、初めの文だけを表示します。',
    },
  },
};

export const WithClosing: Story = {
  name: '結びの文あり',
  args: {
    section: {
      id: 'sec-example',
      title: '節の見出し',
      lead: '次の場合があります。',
      items: ['1つ目の場合', '2つ目の場合'],
      closing: '項目の全体に掛かる文は、箇条書きのあとに置きます。',
    },
  },
};
