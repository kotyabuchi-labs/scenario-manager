import { simulatePageReload } from '@storybook-mocks/pageReload';
import { expect, mocked, screen, waitFor, within } from 'storybook/test';

import {
  PageStoryFrame,
  pageStoryUser,
} from '../../../../../.storybook/components/PageStoryFrame';
import { systems, tags } from '../_components/ScenarioListPanel/fixtures';
import {
  DUPLICATE_MESSAGES,
  SCENARIO_CREATE_FAILED_MESSAGE,
} from '../saveFailedMessages';
import { ScenarioForm } from './_components/ScenarioForm';
import { CREATE_FORM_TEXTS } from './_components/scenarioFormTexts';
import { createScenarioAction } from './actions';
import ErrorPage from './error';

import { LoginRequired } from '@/components/blocks/AuthPrompt';
import { HandoutTypes } from '@/db/enum';
import { clearFormDrafts, saveFormDraft } from '@/lib/formDraft';
import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';
import type { ScenarioDraft } from './_components/scenarioDraft';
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
  // ほかの Story が残した入力を戻さない
  beforeEach: () => clearFormDrafts(),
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

export const Unconfirmed: Story = {
  ...Filled,
  name: '登録の結果が分からない',
  beforeEach: () => {
    mocked(createScenarioAction).mockImplementation(() =>
      Promise.reject(new TypeError('Failed to fetch')),
    );
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: '登録する' }));
    // 裏で送り直してから知らせる
    const message = await canvas.findByText(
      CREATE_FORM_TEXTS.unknownOutcome,
      {},
      { timeout: 10_000 },
    );
    await waitFor(() => expect(message).toBeVisible());
  },
};

export const MobileUnconfirmed: Story = {
  ...Unconfirmed,
  name: '登録の結果が分からない（スマホ）',
  globals: mobile,
};

const saveDuplicate: NonNullable<Story['play']> = async ({
  canvas,
  userEvent,
}) => {
  await userEvent.click(canvas.getByRole('button', { name: '登録する' }));
  await expect(
    await canvas.findByRole('link', { name: /登録済みのシナリオを見る/ }),
  ).toHaveAttribute('href', '/scenarios/registered');
};

export const Duplicate: Story = {
  ...Filled,
  name: '名前の重複',
  beforeEach: () => {
    mocked(createScenarioAction).mockResolvedValueOnce(
      err({
        message: DUPLICATE_MESSAGES.name,
        duplicate: { field: 'name', scenarioId: 'registered' },
      }),
    );
  },
  play: saveDuplicate,
};

export const DuplicateUrl: Story = {
  ...Filled,
  name: '配布URLの重複',
  beforeEach: () => {
    mocked(createScenarioAction).mockResolvedValueOnce(
      err({
        message: DUPLICATE_MESSAGES.distributeUrl,
        duplicate: { field: 'distributeUrl', scenarioId: 'registered' },
      }),
    );
  },
  play: saveDuplicate,
};

export const LoginExpired: Story = {
  ...Filled,
  name: 'ログイン切れ',
  beforeEach: () => {
    mocked(createScenarioAction).mockResolvedValueOnce(
      err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
    );
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: '登録する' }));
    const message = await screen.findByText(
      /^ログインが切れたため、シナリオを登録できませんでした。入力した内容は残っています。/,
    );
    await waitFor(() => expect(message).toBeVisible());
  },
};

export const MobileLoginExpired: Story = {
  ...LoginExpired,
  name: 'ログイン切れ（スマホ）',
  globals: mobile,
};

export const Restored: Story = {
  name: 'ログインし直して入力が戻った',
  beforeEach: () => {
    simulatePageReload();
    saveFormDraft('scenario-create', pageStoryUser.userId, {
      values: { ...filledValues, scenarioImageUrl: undefined },
      hadImage: true,
    } satisfies ScenarioDraft);
  },
  play: async ({ canvas }) => {
    const message = await canvas.findByText(
      'ログインの前に入力していた内容を戻しました。画像は、もう一度選んでください',
    );
    await waitFor(() => expect(message).toBeVisible());
    await expect(
      canvas.getByRole('textbox', { name: 'シナリオ名' }),
    ).toHaveValue(filledValues.name);
  },
};

export const LoadFailed: Story = {
  name: '読み込み失敗',
  render: () => (
    <ErrorPage
      error={new Error('システムとタグの一覧を取得できませんでした')}
      retry={() => {}}
    />
  ),
};

export const MobileLoadFailed: Story = {
  ...LoadFailed,
  name: '読み込み失敗（スマホ）',
  globals: mobile,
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
