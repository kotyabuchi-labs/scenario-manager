import { useState } from 'react';
import { expect, waitFor, within } from 'storybook/test';

import { ScenarioRegisterDialog } from './ScenarioRegisterDialog';

import { Button } from '@/components/elements/button/button';

import type { Meta, StoryObj } from '@storybook/react';

const meta: Meta<typeof ScenarioRegisterDialog> = {
  title: 'Blocks/ScenarioRegisterDialog',
  component: ScenarioRegisterDialog,
  tags: ['autodocs'],
};

export default meta;

type Story = StoryObj<typeof ScenarioRegisterDialog>;

export const Trigger: Story = {
  name: '開くボタン',
  render: () => (
    <ScenarioRegisterDialog>
      <Button>シナリオを登録</Button>
    </ScenarioRegisterDialog>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: 'シナリオを登録' }),
    );

    const dialog = within(
      await within(canvasElement.ownerDocument.body).findByRole('dialog', {
        name: 'シナリオを登録',
      }),
    );
    await waitFor(() =>
      expect(dialog.getByRole('button', { name: '閉じる' })).toHaveFocus(),
    );
    await expect(
      dialog.getByRole('link', { name: '手動で入力' }),
    ).toHaveAttribute('href', '/scenarios/new');
    await expect(
      dialog.getByRole('link', { name: 'URLから読み込む' }),
    ).toHaveAttribute('href', '/scenarios/import');
  },
};

export const Controlled: Story = {
  name: '外部で制御',
  render: () => {
    const [open, setOpen] = useState(false);

    return (
      <>
        <Button onClick={() => setOpen(true)}>登録方法を選ぶ</Button>
        <ScenarioRegisterDialog
          open={open}
          onOpenChange={({ open: nextOpen }) => setOpen(nextOpen)}
        />
      </>
    );
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const trigger = canvas.getByRole('button', { name: '登録方法を選ぶ' });
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(trigger);

    const dialog = await body.findByRole('dialog', { name: 'シナリオを登録' });
    await userEvent.click(
      within(dialog).getByRole('button', { name: '閉じる' }),
    );

    await waitFor(() => expect(body.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(trigger).toHaveFocus());
  },
};
