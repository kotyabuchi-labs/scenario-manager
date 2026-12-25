import { expect } from 'storybook/test';

import { ScenarioSubmitBar } from './ScenarioSubmitBar';
import { CREATE_FORM_TEXTS, EDIT_FORM_TEXTS } from './scenarioFormTexts';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/作成/Components/ScenarioSubmitBar',
  component: ScenarioSubmitBar,
  parameters: { nextjs: { appDirectory: true } },
  args: {
    missingFields: ['シナリオ名', 'ゲームシステム', 'ハンドアウト形式'],
    isSubmitted: false,
    isSubmitting: false,
    texts: CREATE_FORM_TEXTS,
    cancelHref: '/scenarios',
  },
} satisfies Meta<typeof ScenarioSubmitBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  name: '既定',
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('status')).toBeEmptyDOMElement();
    await expect(
      canvas.getByRole('button', { name: '登録する' }),
    ).toHaveAccessibleDescription(
      /^シナリオ名・ゲームシステム・ハンドアウト形式を入力してください/,
    );
  },
};

export const RequiredFieldsMissing: Story = {
  name: '登録を押したあとに必須項目が未入力',
  args: { isSubmitted: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('status')).toHaveTextContent(
      /^登録できません。/,
    );
  },
};

export const Ready: Story = {
  name: '必須項目を入力済み',
  args: { missingFields: [] },
};

export const Submitting: Story = {
  name: '登録中',
  args: { missingFields: [], isSubmitting: true },
};

export const Edit: Story = {
  name: '編集で必須項目が未入力',
  args: { isSubmitted: true, texts: EDIT_FORM_TEXTS },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('status')).toHaveTextContent(
      /^保存できません。/,
    );
  },
};
