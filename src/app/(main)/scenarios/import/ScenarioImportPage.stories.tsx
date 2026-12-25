import { expect, mocked, waitFor, within } from 'storybook/test';

import { PageStoryFrame } from '../../../../../.storybook/components/PageStoryFrame';
import { systems, tags } from '../_components/ScenarioListPanel/fixtures';
import { SCENARIO_CREATE_FAILED_MESSAGE } from '../createFailedMessage';
import {
  boothParsed,
  emptyParsed,
  taltoParsed,
} from './__fixtures__/parsedScenario';
import { ImportPageContent } from './_components/ImportPageContent';
import { IMPORT_REVIEW_STATUS_ID } from './_components/ImportReviewForm';
import {
  createImportedScenarioAction,
  parseScenarioUrlAction,
} from './actions';
import { SCENARIO_PARSE_FAILED_MESSAGE } from './parseFailedMessage';

import { LoginRequired } from '@/components/blocks/AuthPrompt';
import { err, ok } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/インポート',
  component: ImportPageContent,
  args: { systems, tags, initialUrl: undefined },
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      appDirectory: true,
      navigation: { pathname: '/scenarios/import' },
    },
  },
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
  decorators: [
    (Story, { parameters }) => (
      <PageStoryFrame {...(parameters.isGuest === true ? { user: null } : {})}>
        <Story />
      </PageStoryFrame>
    ),
  ],
} satisfies Meta<typeof ImportPageContent>;

export default meta;
type Story = StoryObj<typeof meta>;
type PlayContext = Parameters<NonNullable<Story['play']>>[0];

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };
const boothUrl = boothParsed.sourceUrl;

const mockBoothParse = () => {
  mocked(parseScenarioUrlAction).mockResolvedValue(ok(boothParsed));
};

const submitUrl = async ({ canvas, userEvent }: PlayContext, url: string) => {
  const input = canvas.getByRole('textbox', { name: /^シナリオURL/ });
  await userEvent.type(input, url);
  await userEvent.click(canvas.getByRole('button', { name: '読み込む' }));
};

const openReview = async (context: PlayContext, url = boothUrl) => {
  await submitUrl(context, url);
  return within(
    await context.canvas.findByRole('form', {
      name: '読み込んだ内容を確かめる',
    }),
  );
};

const verifyBoothReview = async (context: PlayContext) => {
  const form = await openReview(context);
  const status = form
    .getAllByRole('status')
    .find(({ id }) => id === IMPORT_REVIEW_STATUS_ID);
  await expect(status).toHaveTextContent('4項目を読み込みました。');
  await waitFor(() => expect(status).toHaveFocus());

  const announcement = context.canvas.getByText('手順：確かめる');
  await expect(announcement).toHaveAttribute('aria-live', 'polite');

  const source = within(
    form.getByRole('complementary', { name: '読み込んだページ' }),
  );
  await expect(source.getByText('BOOTH')).toBeVisible();
};

export const Default: Story = { name: 'URL入力' };

export const Mobile: Story = {
  ...Default,
  name: 'URL入力（スマホ）',
  globals: mobile,
};

export const UnsupportedUrl: Story = {
  name: '対応外の URL',
  play: async (context) => {
    await submitUrl(context, 'https://example.com/x');
    const message = await context.canvas.findByText(
      'BOOTH か TALTO のページの URL を入力してください',
    );
    await expect(message).toBeVisible();
    await expect(parseScenarioUrlAction).not.toHaveBeenCalled();
  },
};

export const Parsing: Story = {
  name: '解析中',
  args: { initialUrl: boothUrl },
  beforeEach: () => {
    mocked(parseScenarioUrlAction).mockImplementation(
      () => new Promise(() => {}),
    );
  },
  play: async ({ canvas }) => {
    await expect(await canvas.findByText('URLを解析中...')).toBeVisible();
    await expect(canvas.getByRole('button', { name: /解析中/ })).toBeDisabled();
  },
};

export const AutoParseFailed: Story = {
  name: '自動解析の失敗',
  args: { initialUrl: boothUrl },
  beforeEach: () => {
    mocked(parseScenarioUrlAction).mockResolvedValue(
      err({ message: SCENARIO_PARSE_FAILED_MESSAGE }),
    );
  },
  play: async ({ canvas }) => {
    const alert = await canvas.findByTestId('auto-parse-error');
    await expect(alert).toBeVisible();
    await expect(alert).toHaveTextContent(SCENARIO_PARSE_FAILED_MESSAGE);
    await waitFor(() => expect(alert).toHaveFocus());
    const input = canvas.getByRole('textbox', { name: /^シナリオURL/ });
    await expect(input).toHaveValue(boothUrl);
  },
};

export const ReviewBooth: Story = {
  name: '確かめる（BOOTH）',
  beforeEach: mockBoothParse,
  play: verifyBoothReview,
};

export const BackToUrl: Story = {
  name: 'URLを入れ直す',
  beforeEach: mockBoothParse,
  play: async (context) => {
    const { canvas, userEvent } = context;
    const form = await openReview(context);
    await userEvent.click(form.getByRole('button', { name: 'URLを入れ直す' }));

    const heading = await canvas.findByRole('heading', {
      name: '配布ページの URL を貼ってください',
      level: 2,
    });
    await waitFor(() => expect(heading).toHaveFocus());
  },
};

export const ReviewTalto: Story = {
  name: '確かめる（TALTO・人数と時間なし）',
  beforeEach: () => {
    mocked(parseScenarioUrlAction).mockResolvedValue(
      ok({ ...taltoParsed, maxPlayer: emptyParsed.maxPlayer }),
    );
  },
  play: async (context) => {
    const form = await openReview(context, taltoParsed.sourceUrl);
    const source = within(
      form.getByRole('complementary', { name: '読み込んだページ' }),
    );
    await expect(source.getByText('TALTO')).toBeVisible();
    const rangeInputs = form.getAllByRole('spinbutton', {
      name: /^(最小|最大)プレイ(人数|時間)/,
    });
    await expect(rangeInputs).toHaveLength(4);
    for (const input of rangeInputs) {
      await expect(input).toHaveValue('');
    }
  },
};

export const ReviewMobile: Story = {
  name: '確かめる（スマホ）',
  beforeEach: mockBoothParse,
  globals: mobile,
  play: verifyBoothReview,
};

export const MissingChoices: Story = {
  name: '未選択で登録を押した',
  beforeEach: mockBoothParse,
  play: async (context) => {
    const form = await openReview(context);
    const submit = form.getByRole('button', { name: 'この内容で登録' });
    await expect(submit).toHaveAccessibleDescription(
      'ゲームシステムとハンドアウト形式を選んでください',
    );
    await context.userEvent.click(submit);

    await expect(
      await form.findByText('システムを選択してください'),
    ).toBeVisible();
    await expect(
      form.getByText('ハンドアウト形式を選択してください'),
    ).toBeVisible();
    const warning = form
      .getAllByRole('status')
      .find((status) => status.textContent?.startsWith('登録できません。'));
    await expect(warning).toHaveTextContent(
      '登録できません。ゲームシステムとハンドアウト形式を選んでください',
    );
  },
};

export const SubmitFailed: Story = {
  name: '登録失敗',
  beforeEach: () => {
    mockBoothParse();
    mocked(createImportedScenarioAction).mockResolvedValue(
      err({ message: SCENARIO_CREATE_FAILED_MESSAGE }),
    );
  },
  play: async (context) => {
    const { canvas, canvasElement, userEvent } = context;
    const form = await openReview(context);
    const system = form.getByRole('combobox', { name: 'ゲームシステム' });
    await userEvent.click(system);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      await body.findByRole('option', { name: 'クトゥルフ神話TRPG' }),
    );
    await userEvent.click(form.getByRole('radio', { name: '秘匿' }));
    await userEvent.click(form.getByRole('button', { name: 'この内容で登録' }));

    const message = await canvas.findByText(SCENARIO_CREATE_FAILED_MESSAGE);
    await waitFor(() => expect(message).toBeVisible());
  },
};

export const Guest: Story = {
  name: '未ログイン',
  parameters: { isGuest: true },
  render: () => (
    <LoginRequired
      title="配布ページから読み込む"
      message="シナリオを取り込むにはログインが必要です"
    />
  ),
};

export const MobileGuest: Story = {
  ...Guest,
  name: '未ログイン（スマホ）',
  globals: mobile,
};
