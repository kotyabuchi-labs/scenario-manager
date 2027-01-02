import { composeStories } from '@storybook/react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { mockSession } from '../__mocks__/detailMocks';

import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import {
  createDetail,
  MANAGERS,
  openAsManager,
  openSessionDetail,
  player,
  region,
} from '@/__tests__/helpers/sessionDetail';
import * as sessionFormStories from '@/app/(main)/sessions/new/_components/SessionForm.stories';

vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => `/sessions/${mockSession.gameSessionId}`,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('../actions', () => import('@/__tests__/helpers/sessionDetailActions'));
vi.mock('../adapter', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../adapter')>()),
  getSessionDetail: vi.fn(),
}));
vi.mock('../../../scenarios/adapter', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../scenarios/adapter')>()),
  getAllSystems: vi.fn(),
}));
vi.mock('../channelTemplateViewModel', () => ({
  loadChannelTemplateView: vi.fn(),
}));
vi.mock('../schedule/availability/adapter', () => ({
  hasUserAvailabilitySubmission: vi.fn(),
}));
vi.mock('@/lib/pageViewerId', () => ({ getPageViewerId: vi.fn() }));
vi.mock('@/app/(main)/sessions/new/actions', () => ({
  searchScenariosForSessionAction: vi.fn(),
}));
vi.mock('@/app/(main)/sessions/memberSearch/actions');

// 画面全体を描画して入力するため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 15_000 });

const { Default: SessionForm } = composeStories(sessionFormStories);

const CHOICES = ['全体公開', 'フォロワーのみ', 'URLを知っている人だけ'];
const DESCRIPTIONS = [
  '募集一覧に表示されます',
  'GMのフォロワーにだけ表示されます',
  '募集一覧には表示されません',
];

type Scope = ReturnType<typeof within>;

const visibilityGroup = (scope: Scope) =>
  within(scope.getByRole('radiogroup', { name: '公開範囲' }));

/** 3つのうち選んだ1つだけがオンになり、それぞれの選択肢に見え方が出る */
const expectChoices = async (form: Scope) => {
  const user = userEvent.setup();
  const group = visibilityGroup(form);
  expect(
    group.getAllByRole('radio').map((radio) => radio.closest('label')),
  ).toEqual(CHOICES.map((name) => group.getByText(name).closest('label')));

  for (const [index, name] of CHOICES.entries()) {
    expect(group.getByRole('radio', { name })).toHaveAccessibleDescription(
      DESCRIPTIONS[index],
    );
  }

  for (const choice of ['フォロワーのみ', 'URLを知っている人だけ']) {
    await user.click(group.getByRole('radio', { name: choice }));
    expect(
      CHOICES.filter(
        (name) => group.getByRole<HTMLInputElement>('radio', { name }).checked,
      ),
    ).toEqual([choice]);
  }
};

beforeEach(() => {
  mockVisibleClientRects();
  return () => {
    vi.restoreAllMocks();
    vi.resetAllMocks();
  };
});

describe('公開範囲の入力', () => {
  it(
    '作成画面と基本情報の編集で、3つから1つ選べて、それぞれの見え方が選択肢の中に表示される',
    { meta: { criteria: ['sessions.visibility.choice-cards'] } },
    async () => {
      const { unmount } = render(<SessionForm />);
      await expectChoices(within(document.body));
      unmount();

      await openAsManager();
      await userEvent.click(
        screen.getByRole('button', { name: '基本情報を編集' }),
      );
      await expectChoices(region('基本情報'));
    },
  );

  it(
    '作成画面を開くと「全体公開」が選ばれている',
    { meta: { criteria: ['sessions.visibility.default'] } },
    () => {
      render(<SessionForm />);
      const group = visibilityGroup(within(document.body));
      expect(group.getByRole('radio', { name: '全体公開' })).toBeChecked();
      expect(
        group.getByRole('radio', { name: 'フォロワーのみ' }),
      ).not.toBeChecked();
      expect(
        group.getByRole('radio', { name: 'URLを知っている人だけ' }),
      ).not.toBeChecked();
    },
  );
});

describe('募集の URL のコピー', () => {
  const linkOnly = {
    sessionPhase: 'RECRUITING',
    visibility: 'LINK_ONLY',
  } as const;
  const COPY = { name: 'URLをコピー' };

  it(
    'URL を知っている人だけの募集中の詳細で、主催者が押すと、募集の詳細の URL をコピーして知らせる',
    { meta: { criteria: ['sessions.visibility.copy-link'] } },
    async () => {
      const user = userEvent.setup();
      const session = createDetail(linkOnly);
      for (const viewerId of MANAGERS) {
        await navigator.clipboard.writeText('');
        await openSessionDetail({ session, viewerId });
        await user.click(screen.getByRole('button', COPY));

        expect(await screen.findByText('コピーしました')).toBeVisible();
        expect(await navigator.clipboard.readText()).toBe(
          `${location.origin}/recruitments/${session.gameSessionId}`,
        );
      }
    },
  );

  it('コピーできなければ、できなかったことを知らせ、URL を文字で出す', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(
      new DOMException('許可されていません', 'NotAllowedError'),
    );
    await openAsManager(linkOnly);
    await user.click(screen.getByRole('button', COPY));

    expect(await screen.findByText('コピーできませんでした')).toBeVisible();
    // 手で写せるよう、URL を文字で出す
    expect(
      screen.getByText(
        `${location.origin}/recruitments/${mockSession.gameSessionId}`,
      ),
    ).toBeVisible();
  });

  it('全体公開・募集中でないとき・主催者でない人には出さない', async () => {
    await openAsManager({ ...linkOnly, visibility: 'PUBLIC' });
    expect(screen.queryByRole('button', COPY)).not.toBeInTheDocument();

    await openAsManager({ ...linkOnly, sessionPhase: 'PREPARATION' });
    expect(screen.queryByRole('button', COPY)).not.toBeInTheDocument();

    await openSessionDetail({
      session: createDetail(linkOnly),
      viewerId: player.userId,
    });
    expect(screen.queryByRole('button', COPY)).not.toBeInTheDocument();
  });
});
