import { expect, fn, userEvent, within } from 'storybook/test';

import { mockQuickSearch } from '../../../../.storybook/mocks/scenarioQuickSearch';
import { ScenarioQuickSearch } from './ScenarioQuickSearch';

import type { Meta, StoryObj } from '@storybook/react';

const search = async (canvasElement: HTMLElement, name: string) => {
  const canvas = within(canvasElement);
  await userEvent.type(
    canvas.getByRole('combobox', { name: 'シナリオ名' }),
    name,
  );
  return canvas;
};

const mobile = {
  globals: { viewport: { value: 'mobile1', isRotated: false } },
} satisfies Partial<StoryObj>;

const meta = {
  title: 'Blocks/ScenarioQuickSearch',
  component: ScenarioQuickSearch,
  args: { onOpen: fn() },
  beforeEach: () => mockQuickSearch(),
} satisfies Meta<typeof ScenarioQuickSearch>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

/** 6件以上あるので、5件と「すべて見る」が並ぶ。先頭の行が選ばれている。 */
export const Results: Story = {
  name: '結果あり',
  play: async ({ canvasElement }) => {
    const canvas = await search(canvasElement, '深海');
    await expect(
      await canvas.findByRole('option', { name: /深海より還る声/ }),
    ).toHaveAttribute('aria-selected', 'true');
    await expect(canvas.getAllByRole('option')).toHaveLength(6);
  },
};

export const NotFound: Story = {
  name: '見つからない',
  play: async ({ canvasElement }) => {
    const canvas = await search(canvasElement, '砂漠');
    await expect(
      await canvas.findByText(
        'シナリオが見つかりません。名前を確かめてください。',
      ),
    ).toBeVisible();
  },
};

/** 「再試行」を押すと検索し直し、今度は結果が出る（自分で押して確かめる）。 */
export const Failed: Story = {
  name: '失敗',
  beforeEach: () => mockQuickSearch({ mode: 'failedOnce' }),
  play: async ({ canvasElement }) => {
    const canvas = await search(canvasElement, '深海');
    await expect(await canvas.findByRole('alert')).toHaveTextContent(
      'シナリオを検索できませんでした',
    );
  },
};

export const Mobile: Story = { ...mobile, name: 'スマホ' };

export const ResultsMobile: Story = {
  ...Results,
  ...mobile,
  name: '結果あり（スマホ）',
};
