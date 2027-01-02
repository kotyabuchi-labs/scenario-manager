import { expect, mocked, screen, waitFor, within } from 'storybook/test';

import {
  PageStoryFrame,
  pageStoryUser,
} from '../../../../../../.storybook/components/PageStoryFrame';
import { systems, tags } from '../../_components/ScenarioListPanel/fixtures';
import { ScenarioForm } from '../../new/_components/ScenarioForm';
import { EDIT_FORM_TEXTS } from '../../new/_components/scenarioFormTexts';
import {
  DUPLICATE_MESSAGES,
  SCENARIO_UPDATE_FAILED_MESSAGE,
} from '../../saveFailedMessages';
import { ScenarioEditDenied } from './_components/ScenarioEditDenied';
import { updateScenarioAction } from './actions';
import ErrorPage from './error';
import ScenarioEditLoading from './loading';

import { LoginRequired } from '@/components/blocks/AuthPrompt';
import { HandoutTypes } from '@/db/enum';
import { clearFormDrafts, saveFormDraft } from '@/lib/formDraft';
import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';
import type { ScenarioDraft } from '../../new/_components/scenarioDraft';
import type { ScenarioFormInput } from '../../new/_components/schema';

const SCENARIO_ID = '01K00000000000000000000SEA';
const values = {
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
  scenarioImage: null,
  scenarioImageUrl: '',
  distributeUrl: 'https://example.com/scenarios/shiosai',
} satisfies ScenarioFormInput;

const meta = {
  title: 'Pages/Scenarios/編集',
  component: ScenarioForm,
  args: { scenarioId: SCENARIO_ID, systems, tags, defaultValues: values },
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      appDirectory: true,
      navigation: { pathname: `/scenarios/${SCENARIO_ID}/edit` },
    },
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
type Play = NonNullable<Story['play']>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };

const save: Play = async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole('button', { name: '保存する' }));
};

const saveDuplicate: Play = async (context) => {
  await save(context);
  await expect(
    await context.canvas.findByRole('link', {
      name: /登録済みのシナリオを見る/,
    }),
  ).toHaveAttribute('href', '/scenarios/registered');
};

export const Default: Story = { name: '既定' };

export const Mobile: Story = { name: 'スマホ', globals: mobile };

export const WithImage: Story = {
  name: '表紙の画像あり',
  args: {
    defaultValues: {
      ...values,
      scenarioImageUrl: '/storybook/scenario-umibe.jpg',
    },
  },
};

export const ValidationError: Story = {
  name: '入力エラー',
  play: async (context) => {
    const { canvas, userEvent } = context;
    await userEvent.clear(canvas.getByRole('textbox', { name: 'シナリオ名' }));
    await save(context);
    await expect(await canvas.findByText('シナリオ名は必須です')).toBeVisible();
    await expect(
      within(canvas.getByRole('form', { name: 'シナリオを編集' })).getByRole(
        'status',
      ),
    ).toHaveTextContent('保存できません。シナリオ名を入力してください');
  },
};

export const Submitting: Story = {
  name: '保存中',
  beforeEach: () => {
    mocked(updateScenarioAction).mockImplementationOnce(
      () => new Promise(() => {}),
    );
  },
  play: async (context) => {
    await save(context);
    await expect(
      await context.canvas.findByRole('button', { name: /保存中/ }),
    ).toHaveAttribute('aria-disabled', 'true');
  },
};

export const Unconfirmed: Story = {
  name: '保存の結果が分からない',
  beforeEach: () => {
    mocked(updateScenarioAction).mockImplementation(() =>
      Promise.reject(new TypeError('Failed to fetch')),
    );
  },
  play: async (context) => {
    await save(context);
    // 裏で送り直してから知らせる
    const message = await context.canvas.findByText(
      EDIT_FORM_TEXTS.unknownOutcome,
      {},
      { timeout: 10_000 },
    );
    await waitFor(() => expect(message).toBeVisible());
  },
};

export const MobileUnconfirmed: Story = {
  ...Unconfirmed,
  name: '保存の結果が分からない（スマホ）',
  globals: mobile,
};

export const DuplicateName: Story = {
  name: '名前の重複',
  beforeEach: () => {
    mocked(updateScenarioAction).mockResolvedValueOnce(
      err({
        message: DUPLICATE_MESSAGES.name,
        duplicate: { field: 'name', scenarioId: 'registered' },
      }),
    );
  },
  play: saveDuplicate,
};

export const MobileDuplicateName: Story = {
  ...DuplicateName,
  name: '名前の重複（スマホ）',
  globals: mobile,
};

export const DuplicateUrl: Story = {
  name: '配布URLの重複',
  beforeEach: () => {
    mocked(updateScenarioAction).mockResolvedValueOnce(
      err({
        message: DUPLICATE_MESSAGES.distributeUrl,
        duplicate: { field: 'distributeUrl', scenarioId: 'registered' },
      }),
    );
  },
  play: saveDuplicate,
};

export const Failed: Story = {
  name: '保存失敗',
  beforeEach: () => {
    mocked(updateScenarioAction).mockResolvedValueOnce(
      err({ message: SCENARIO_UPDATE_FAILED_MESSAGE }),
    );
  },
  play: async (context) => {
    await save(context);
    const message = await context.canvas.findByText(
      SCENARIO_UPDATE_FAILED_MESSAGE,
    );
    // メッセージは上から滑り込むので、表示し終わるまで待つ
    await waitFor(() => expect(message).toBeVisible());
  },
};

export const LoginExpired: Story = {
  name: 'ログイン切れ',
  beforeEach: () => {
    mocked(updateScenarioAction).mockResolvedValueOnce(
      err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
    );
  },
  play: async (context) => {
    await save(context);
    const message = await screen.findByText(
      /^ログインが切れたため、シナリオを更新できませんでした。入力した内容は残っています。/,
    );
    await waitFor(() => expect(message).toBeVisible());
  },
};

export const Restored: Story = {
  name: 'ログインし直して入力が戻った',
  beforeEach: () => {
    saveFormDraft(`scenario-edit:${SCENARIO_ID}`, pageStoryUser.userId, {
      values: { ...values, name: '直した名前', scenarioImageUrl: undefined },
      hadImage: false,
    } satisfies ScenarioDraft);
  },
  play: async ({ canvas }) => {
    const message = await canvas.findByText(
      'ログインの前に入力していた内容を戻しました',
    );
    await waitFor(() => expect(message).toBeVisible());
    await expect(
      canvas.getByRole('textbox', { name: 'シナリオ名' }),
    ).toHaveValue('直した名前');
  },
};

export const Loading: Story = {
  name: '読み込み中',
  render: () => <ScenarioEditLoading />,
};

export const LoadFailed: Story = {
  name: '読み込み失敗',
  render: () => (
    <ErrorPage error={new Error('statement timeout')} retry={() => {}} />
  ),
};

export const MobileLoadFailed: Story = {
  ...LoadFailed,
  name: '読み込み失敗（スマホ）',
  globals: mobile,
};

export const Denied: Story = {
  name: '編集できない利用者',
  render: () => <ScenarioEditDenied scenarioId={SCENARIO_ID} />,
};

export const MobileDenied: Story = {
  ...Denied,
  name: '編集できない利用者（スマホ）',
  globals: mobile,
};

export const Guest: Story = {
  name: '未ログイン',
  parameters: { isGuest: true },
  render: () => (
    <LoginRequired
      title="シナリオを編集"
      message="シナリオを編集するにはログインが必要です"
    />
  ),
};
