import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';

import { mockOwnTemplates } from '../../__mocks__/ownTemplates';
import { createSession } from '../adapter';
import NewSessionPage from '../page';

import { renderRoute } from '@/__tests__/helpers/renderRoute';
import { getAllSystems } from '@/app/(main)/scenarios/adapter';
import SessionsErrorPage from '@/app/(main)/sessions/error';
import { getOwnChannelTemplates } from '@/app/(main)/settings/channel-templates/adapter';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { getCurrentUser } from '@/db/currentUser';
import { userFacingError } from '@/lib/actionFailure';
import { TEMPLATE_MISSING_MESSAGE } from '@/lib/channelTemplates/missingTemplate';
import { getCurrentUserId } from '@/lib/currentUser';
import { err, ok } from '@/types/result';

import type { UserRow } from '@/db/helpers';

/** 画面から Server Action までを通す。差し替えるのは DB と利用者の確認。 */

const { push, refresh } = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock('../adapter');
vi.mock('@/app/(main)/scenarios/adapter');
vi.mock('@/app/(main)/settings/channel-templates/adapter');
vi.mock('@/db/currentUser');
vi.mock('@/lib/currentUser');
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ push, refresh }),
}));

vi.setConfig({ testTimeout: 30_000 });

const LABEL = 'Discordのチャンネル構成';
const templates = mockOwnTemplates.map((template) => ({
  ...template,
  updatedAt: '2026-03-01T00:00:00Z',
  shareId: null,
}));
const OWN = templates[0]?.templateId;

const load = async () => (
  <JotaiProvider>
    <SystemMessage />
    {await NewSessionPage()}
  </JotaiProvider>
);
const open = async () => {
  const { rerender } = await renderRoute(load, SessionsErrorPage);
  return {
    /** サーバーから届く新しい表示に替える */
    receive: async () => {
      const page = await load();
      act(() => rerender(page));
    },
  };
};
const select = () => screen.getByRole('combobox', { name: LABEL });
const chooseOwn = async () => {
  await userEvent.click(select());
  await userEvent.click(
    await screen.findByRole('option', { name: /いつもの CoC 卓/ }),
  );
};
const fillRequired = async () => {
  await userEvent.type(
    screen.getByRole('textbox', { name: 'セッション名' }),
    '深海卓',
  );
  await userEvent.type(
    screen.getByRole('textbox', { name: '募集文' }),
    '遊びましょう',
  );
};
const submit = async () =>
  userEvent.click(
    await screen.findByRole('button', { name: 'セッションを作成' }),
  );
const sentTemplates = () =>
  vi
    .mocked(createSession)
    .mock.calls.map(([{ channelTemplateId }]) => channelTemplateId);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getCurrentUserId).mockResolvedValue(ok('user-1'));
  vi.mocked(getCurrentUser).mockResolvedValue(
    ok({ userId: 'user-1', userName: 'akane', nickname: 'あかね' } as UserRow),
  );
  vi.mocked(getAllSystems).mockResolvedValue(ok([]));
  vi.mocked(getOwnChannelTemplates).mockResolvedValue(ok(templates));
  vi.mocked(createSession).mockResolvedValue(
    ok({ gameSessionId: '01KD0000000000000000000001' }) as never,
  );
});

it(
  '開いたときは「標準」が選ばれている',
  { meta: { criteria: ['sessions.channel-template.select.default#create'] } },
  async () => {
    await open();
    expect(select()).toHaveTextContent('標準');
    await fillRequired();
    await submit();
    await waitFor(() => expect(sentTemplates()).toEqual(['standard']));
  },
);

it('選んだテンプレートが作成する前に消えていたら、作成せずに知らせ、標準に戻った欄から選び直せる', async () => {
  const { receive } = await open();
  await fillRequired();
  await chooseOwn();
  vi.mocked(createSession).mockResolvedValueOnce(
    err(userFacingError(TEMPLATE_MISSING_MESSAGE)),
  );
  await submit();
  expect(await screen.findByText(TEMPLATE_MISSING_MESSAGE)).toBeVisible();
  expect(push).not.toHaveBeenCalled();

  vi.mocked(getOwnChannelTemplates).mockResolvedValue(ok([]));
  await receive();
  expect(select()).toHaveTextContent('標準');
  expect(screen.getByRole('textbox', { name: 'セッション名' })).toHaveValue(
    '深海卓',
  );
  await submit();
  await waitFor(() => expect(push).toHaveBeenCalledOnce());
  expect(sentTemplates()).toEqual([OWN, 'standard']);
});

it(
  'テンプレートを取得できなければ、欄の代わりに失敗と再試行を出し、ほかの入力と作成はできる',
  {
    meta: {
      criteria: ['sessions.channel-template.error.load-failed'],
      commonEvidence: ['session-new-channel-template-load-failed'],
    },
  },
  async () => {
    vi.mocked(getOwnChannelTemplates).mockResolvedValueOnce(
      err(new Error('relation is down')),
    );
    const { receive } = await open();
    expect(
      screen.getByText('チャンネル構成を取得できませんでした'),
    ).toBeVisible();
    expect(screen.queryByText(/relation/)).toBeNull();
    expect(screen.queryByRole('combobox', { name: LABEL })).toBeNull();
    await fillRequired();

    await userEvent.click(screen.getByRole('button', { name: '再試行' }));
    expect(refresh).toHaveBeenCalledOnce();
    expect(createSession).not.toHaveBeenCalled();
    await receive();
    await chooseOwn();
    expect(screen.getByRole('textbox', { name: 'セッション名' })).toHaveValue(
      '深海卓',
    );
    await submit();
    await waitFor(() => expect(sentTemplates()).toEqual([OWN]));
  },
);
