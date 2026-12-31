import { createListCollection, Listbox } from '@ark-ui/react/listbox';
import { isNil } from 'ramda';

import { quickSearchRows } from '../../../../.storybook/mocks/scenarioQuickSearch';
import { ScenarioQuickSearchOption } from './ScenarioQuickSearchOption';

import type { Meta, StoryObj } from '@storybook/react';

const [withImage, withoutImage] = quickSearchRows;
if (isNil(withImage) || isNil(withoutImage)) {
  throw new Error('見本の行が足りません');
}

const meta = {
  title: 'Blocks/ScenarioQuickSearchOption',
  component: ScenarioQuickSearchOption,
  args: { scenario: withImage, isHighlighted: false },
  render: (args) => (
    <Listbox.Root
      collection={createListCollection({ items: [args.scenario.scenarioId] })}
      highlightedValue={args.isHighlighted ? args.scenario.scenarioId : null}
    >
      <Listbox.Label>検索結果</Listbox.Label>
      <Listbox.Content>
        <ScenarioQuickSearchOption {...args} />
      </Listbox.Content>
    </Listbox.Root>
  ),
} satisfies Meta<typeof ScenarioQuickSearchOption>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const Highlighted: Story = {
  name: '選んだ行',
  args: { isHighlighted: true },
};
export const WithoutImage: Story = {
  name: '画像なし',
  args: { scenario: withoutImage },
};
export const LongName: Story = {
  name: '長い名前',
  args: {
    scenario: { ...withoutImage, name: '深い海の底の図書館で'.repeat(10) },
    isHighlighted: true,
  },
};
