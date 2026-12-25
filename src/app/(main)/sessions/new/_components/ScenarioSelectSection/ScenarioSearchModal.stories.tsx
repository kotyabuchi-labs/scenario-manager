import { expect, fn, mocked, waitFor, within } from 'storybook/test';

import { searchScenariosForSessionAction } from '../../actions';
import { SMART_FILTER_FAILED_MESSAGE } from '../../searchFailedMessages';
import { ScenarioSearchModal } from './ScenarioSearchModal';

import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/作成/Components/ScenarioSearchModal',
  component: ScenarioSearchModal,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
  args: {
    onOpenChange: fn(),
    onSelect: fn(),
    invitedMembers: [],
  },
} satisfies Meta<typeof ScenarioSearchModal>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * モーダルを開くと最初の検索結果が表示される
 */
export const Default: Story = {
  name: '既定',
  args: {
    open: true,
    systems: [
      { systemId: '01HSYSTEM00000000001AA', name: 'クトゥルフ神話TRPG' },
      { systemId: '01HSYSTEM00000000002BB', name: 'ソード・ワールド2.5' },
      { systemId: '01HSYSTEM00000000003CC', name: 'インセイン' },
    ],
  },
  play: async ({ canvasElement }) => {
    const dialog = await within(canvasElement.ownerDocument.body).findByRole(
      'dialog',
      { name: 'シナリオを選ぶ' },
    );
    const candidates = await within(dialog).findByRole('radiogroup', {
      name: 'シナリオの候補',
    });
    const result = await within(candidates).findByRole('radio', {
      name: /深海より還る声.*2〜3人.*4〜5時間.*潮見ルカ/,
    });
    await expect(result).toBeVisible();
    const idInput = within(dialog).getByLabelText(
      'シナリオIDまたは詳細URLで検索',
    );
    await waitFor(() => expect(idInput).toHaveFocus());
  },
};

/**
 * システム一覧なしの状態
 */
export const NoSystems: Story = {
  name: 'システムなし',
  args: {
    open: true,
    systems: [],
  },
};

/**
 * 絞り込みの条件を確認できなかった状態
 */
export const SmartFilterFailed: Story = {
  name: '条件の確認の失敗',
  args: { open: true, systems: [] },
  beforeEach: () => {
    mocked(searchScenariosForSessionAction).mockResolvedValueOnce(
      err({ message: SMART_FILTER_FAILED_MESSAGE }),
    );
  },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const alert = await body.findByRole('alert');
    await waitFor(() => expect(alert).toBeVisible());
  },
};
