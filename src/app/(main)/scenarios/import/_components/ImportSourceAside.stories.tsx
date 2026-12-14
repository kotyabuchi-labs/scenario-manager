import { mobile } from '../../new/_components/fixtures';
import { previewStoryFrame } from '../../new/_components/styles';
import { boothParsed, taltoParsed } from '../__fixtures__/parsedScenario';
import { ImportSourceAside } from './ImportSourceAside';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/インポート/Components/ImportSourceAside',
  component: ImportSourceAside,
  args: { parsed: boothParsed },
  decorators: [
    (Story) => (
      <div className={previewStoryFrame}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ImportSourceAside>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Booth: Story = { name: 'BOOTHの配布ページ' };

export const Talto: Story = {
  name: 'TALTOの配布ページ（題名なし）',
  args: { parsed: taltoParsed },
};

export const BoothMobile: Story = {
  ...Booth,
  name: 'BOOTHの配布ページ（スマホ）',
  globals: mobile,
};

export const TaltoMobile: Story = {
  ...Talto,
  name: 'TALTOの配布ページ（題名なし・スマホ）',
  globals: mobile,
};
