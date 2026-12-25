import { expect, mocked, waitFor, within } from 'storybook/test';

import { PageStoryFrame } from '../../../../../.storybook/components/PageStoryFrame';
import { systems, tags } from '../_components/ScenarioListPanel/fixtures';
import { SCENARIO_CREATE_FAILED_MESSAGE } from '../createFailedMessage';
import { ScenarioForm } from './_components/ScenarioForm';
import { createScenarioAction } from './actions';

import { LoginRequired } from '@/components/blocks/AuthPrompt';
import { HandoutTypes } from '@/db/enum';
import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';
import type { ScenarioFormInput } from './_components/schema';

const meta = {
  title: 'Pages/Scenarios/作成',
  component: ScenarioForm,
  args: { systems, tags },
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true, navigation: { pathname: '/scenarios/new' } },
  },
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
  decorators: [
    (Story, { parameters }) => (
      <PageStoryFrame {...(parameters.isGuest === true ? { user: null } : {})}>
        <Story />
      </PageStoryFrame>
    ),
  ],
} satisfies Meta<typeof ScenarioForm>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };
const boothUrl = 'https://booth.pm/ja/items/12345';
const filledValues = {
  name: '潮騒の向こうへ',
  scenarioSystemId: 'coc7',
  handoutType: HandoutTypes.PUBLIC.value,
  author: '白波書房',
  description: '灯台の明かりが消えた夜、探索者たちは小さな港町を訪れる。',
  tagIds: ['closed'],
  minPlayer: 2,
  maxPlayer: 3,
  minPlaytime: 120,
  maxPlaytime: 180,
  distributeUrl: 'https://example.com/scenarios/shiosai',
} satisfies Partial<ScenarioFormInput>;

export const Default: Story = { name: '空' };

export const Mobile: Story = {
  ...Default,
  name: '空（スマホ）',
  globals: mobile,
};

export const Filled: Story = {
  name: '入力済み',
  args: { defaultValues: filledValues },
  play: async ({ canvas }) => {
    const preview = within(
      canvas.getByRole('complementary', { name: '一覧での見え方' }),
    );
    await expect(
      preview.getByRole('heading', { name: filledValues.name, level: 3 }),
    ).toBeVisible();
    await expect(preview.getByText('クトゥルフ神話TRPG')).toBeVisible();
    await expect(preview.getByText('クローズド')).toBeVisible();
    await expect(preview.getByText('2〜3人')).toBeVisible();
    await expect(preview.getByText('2〜3時間')).toBeVisible();
  },
};

export const MobileFilled: Story = {
  ...Filled,
  name: '入力済み（スマホ）',
  globals: mobile,
};

export const ValidationError: Story = {
  name: '入力エラー',
  play: async ({ canvas, userEvent }) => {
    const form = within(canvas.getByRole('form', { name: 'シナリオを登録' }));
    const submit = form.getByRole('button', { name: '登録する' });
    await expect(submit).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(submit);

    await expect(await form.findByText('シナリオ名は必須です')).toBeVisible();
    await expect(form.getByText('システムを選択してください')).toBeVisible();
    await expect(
      form.getByText('ハンドアウト形式を選択してください'),
    ).toBeVisible();
    await expect(form.getByRole('status')).toHaveTextContent(
      'シナリオ名・ゲームシステム・ハンドアウト形式を入力してください',
    );
  },
};

export const Submitting: Story = {
  ...Filled,
  name: '送信中',
  beforeEach: () => {
    mocked(createScenarioAction).mockImplementationOnce(
      () => new Promise(() => {}),
    );
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: '登録する' }));
    await expect(
      await canvas.findByRole('button', { name: /登録中/ }),
    ).toHaveAttribute('aria-disabled', 'true');
  },
};

export const Failed: Story = {
  ...Filled,
  name: '登録失敗',
  beforeEach: () => {
    mocked(createScenarioAction).mockResolvedValueOnce(
      err({ message: SCENARIO_CREATE_FAILED_MESSAGE }),
    );
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: '登録する' }));
    const message = await canvas.findByText(SCENARIO_CREATE_FAILED_MESSAGE);
    // メッセージは上から滑り込むので、表示し終わるまで待つ
    await waitFor(() => expect(message).toBeVisible());
  },
};

export const ImportBanner: Story = {
  name: '誘導の帯',
  args: { defaultValues: { distributeUrl: boothUrl } },
  play: async ({ canvas }) => {
    const banner = await canvas.findByRole('note');
    await expect(banner).toHaveTextContent(
      'この配布ページからシナリオ情報を読み込めます。',
    );
    await expect(
      within(banner).getByRole('link', { name: 'URLから読み込む' }),
    ).toHaveAttribute(
      'href',
      `/scenarios/import?url=${encodeURIComponent(boothUrl)}`,
    );
  },
};

export const Guest: Story = {
  name: '未ログイン',
  parameters: { isGuest: true },
  render: () => (
    <LoginRequired
      title="シナリオ登録"
      message="シナリオを登録するにはログインが必要です"
    />
  ),
};

export const MobileGuest: Story = {
  ...Guest,
  name: '未ログイン（スマホ）',
  globals: mobile,
};
