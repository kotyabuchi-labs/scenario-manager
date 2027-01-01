import { simulatePageReload } from '@storybook-mocks/pageReload';
import { expect, fn, mocked, screen, waitFor } from 'storybook/test';

import {
  PageStoryFrame,
  pageStoryUser,
} from '../../../../../.storybook/components/PageStoryFrame';
import { mockOwnTemplates } from '../__mocks__/ownTemplates';
import ErrorPage from '../error';
import { searchUsersAction } from '../memberSearch/actions';
import { MEMBER_SEARCH_FAILED_MESSAGE } from '../memberSearch/messages';
import { filledSessionValues, mockSystems } from './__mocks__/sessionFormMocks';
import { scenarioFixture } from './_components/ScenarioSelectSection/fixtures';
import { SessionFormContainer } from './_components/SessionFormContainer';
import {
  createSessionAction,
  searchScenariosForSessionAction,
} from './actions';
import {
  SESSION_CREATE_FAILED_MESSAGE,
  SESSION_CREATE_UNKNOWN_MESSAGE,
} from './schema';
import { SCENARIO_SEARCH_FAILED_MESSAGE } from './searchFailedMessages';

import { LoginRequired } from '@/components/blocks/AuthPrompt';
import { clearFormDrafts, saveFormDraft } from '@/lib/formDraft';
import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';
import type { SessionDraft } from './sessionDraft';

const meta = {
  title: 'Pages/Sessions/作成',
  component: SessionFormContainer,
  args: {
    systems: mockSystems,
    ownTemplates: mockOwnTemplates,
    currentUserId: pageStoryUser.userId,
    creatorName: pageStoryUser.nickname ?? '',
  },
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true, navigation: { pathname: '/sessions/new' } },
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
} satisfies Meta<typeof SessionFormContainer>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };

export const Default: Story = { name: '空' };

export const Mobile: Story = { name: '空（スマホ）', globals: mobile };

export const Filled: Story = {
  name: '入力済み',
  args: {
    defaultValues: filledSessionValues,
    initialScenario: scenarioFixture,
  },
};

export const MobileFilled: Story = {
  ...Filled,
  name: '入力済み（スマホ）',
  globals: mobile,
};

export const Submitting: Story = {
  ...Filled,
  name: '送信中',
  beforeEach: () => {
    mocked(createSessionAction).mockImplementationOnce(
      () => new Promise(() => {}),
    );
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: 'セッションを作成' }),
    );
    await expect(
      await canvas.findByRole('button', { name: /作成中/ }),
    ).toHaveAttribute('aria-disabled', 'true');
  },
};

export const MobileSubmitting: Story = {
  ...Submitting,
  name: '送信中（スマホ）',
  globals: mobile,
};

export const Failed: Story = {
  ...Filled,
  name: '送信エラー',
  beforeEach: () => {
    mocked(createSessionAction).mockResolvedValueOnce(
      err({ message: SESSION_CREATE_FAILED_MESSAGE }),
    );
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: 'セッションを作成' }),
    );
    const message = await canvas.findByText(SESSION_CREATE_FAILED_MESSAGE);
    // メッセージは滑り込んで表示されるので、見えるまで待つ
    await waitFor(() => expect(message).toBeVisible());
    await expect(
      canvas.getByRole('textbox', { name: 'セッション名' }),
    ).toHaveValue(filledSessionValues.sessionName);
  },
};

export const MobileFailed: Story = {
  ...Failed,
  name: '送信エラー（スマホ）',
  globals: mobile,
};

export const Unconfirmed: Story = {
  ...Filled,
  name: '作成の結果が分からない',
  beforeEach: () => {
    mocked(createSessionAction).mockImplementation(() =>
      Promise.reject(new TypeError('Failed to fetch')),
    );
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: 'セッションを作成' }),
    );
    // 裏で送り直してから知らせる
    const message = await canvas.findByText(
      SESSION_CREATE_UNKNOWN_MESSAGE,
      {},
      { timeout: 10_000 },
    );
    await waitFor(() => expect(message).toBeVisible());
  },
};

export const MobileUnconfirmed: Story = {
  ...Unconfirmed,
  name: '作成の結果が分からない（スマホ）',
  globals: mobile,
};

export const TemplatesLoadError: Story = {
  ...Filled,
  name: 'チャンネル構成の取得失敗',
  args: { ...Filled.args, ownTemplates: null },
};

export const MobileTemplatesLoadError: Story = {
  ...TemplatesLoadError,
  name: 'チャンネル構成の取得失敗（スマホ）',
  globals: mobile,
};

export const LoginExpired: Story = {
  ...Filled,
  name: 'ログイン切れ',
  beforeEach: () => {
    mocked(createSessionAction).mockResolvedValueOnce(
      err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
    );
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: 'セッションを作成' }),
    );
    const message = await screen.findByText(
      /^ログインが切れたため、セッションを作成できませんでした。入力した内容は残っています。/,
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
    saveFormDraft('session-create', pageStoryUser.userId, {
      values: { ...filledSessionValues, invitedMembers: [] },
      scenario: scenarioFixture,
      members: [],
    } satisfies SessionDraft);
  },
  play: async ({ canvas }) => {
    const message = await canvas.findByText(
      'ログインの前に入力していた内容を戻しました',
    );
    await waitFor(() => expect(message).toBeVisible());
    await expect(
      canvas.getByRole('textbox', { name: 'セッション名' }),
    ).toHaveValue(filledSessionValues.sessionName);
  },
};

export const LoadFailed: Story = {
  name: '取得失敗',
  render: () => (
    <ErrorPage
      error={new Error('システムの一覧を取得できませんでした')}
      retry={fn()}
    />
  ),
};

export const MobileLoadFailed: Story = {
  ...LoadFailed,
  name: '取得失敗（スマホ）',
  globals: mobile,
};

/** 参加者とシナリオの検索が、それぞれ最初の1回だけ失敗する。再試行すると候補が出る。 */
export const SearchFailed: Story = {
  name: '検索の失敗',
  beforeEach: () => {
    mocked(searchUsersAction).mockResolvedValueOnce(
      err({ message: MEMBER_SEARCH_FAILED_MESSAGE }),
    );
    mocked(searchScenariosForSessionAction).mockResolvedValueOnce(
      err({ message: SCENARIO_SEARCH_FAILED_MESSAGE }),
    );
  },
};

export const Guest: Story = {
  name: '未ログイン',
  parameters: { isGuest: true },
  render: () => (
    <LoginRequired
      title="新規セッション"
      message="セッションを作成するにはログインが必要です"
    />
  ),
};

export const MobileGuest: Story = {
  ...Guest,
  name: '未ログイン（スマホ）',
  globals: mobile,
};
