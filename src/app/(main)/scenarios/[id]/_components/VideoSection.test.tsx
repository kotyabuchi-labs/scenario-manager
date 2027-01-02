import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isNil } from 'ramda';
import { describe, expect, it, vi } from 'vitest';

import { videoFixture } from './ScenarioDetailPanel/fixtures';
import { VideoSection } from './VideoSection';

import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { JotaiProvider } from '@/components/providers/JotaiProvider';

import type { VideoLinkWithSession } from '../interface';

vi.mock('../actions');
vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => '/scenarios',
  useRouter: () => ({ refresh: vi.fn() }),
}));

// Ark UI の部品を jsdom で操作するため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 15_000 });

const createVideo = (
  nickname: string,
  values: Partial<VideoLinkWithSession> = {},
) =>
  ({
    ...videoFixture,
    videoLinkId: `video-${nickname}`,
    videoUrl: `https://www.youtube.com/watch?v=${nickname.padEnd(11, '_')}`,
    title: `${nickname}の動画`,
    spoiler: false,
    ...values,
    user: {
      userId: `user-${nickname}`,
      userName: `name-${nickname}`,
      nickname,
    },
  }) satisfies VideoLinkWithSession;

const open = (videos: VideoLinkWithSession[]) => {
  const user = userEvent.setup();
  const { unmount } = render(
    <JotaiProvider>
      <AuthPromptProvider>
        <VideoSection
          headingId="videos"
          videos={videos}
          scenarioId="scenario"
          scenarioName="深海より還る声"
          registrableSessions={[]}
        />
      </AuthPromptProvider>
    </JotaiProvider>,
  );
  return { user, unmount };
};

const rows = () => screen.getAllByRole('listitem');
const row = (position: number) => {
  const item = rows()[position - 1];
  if (isNil(item)) throw new Error(`${position}件目の動画がありません`);
  return item;
};
const inRow = (position: number) => within(row(position));
const thumbnailLink = (position: number) =>
  inRow(position).queryByRole('link', { name: /を開く/ });
const revealButton = (position: number) =>
  inRow(position).queryByRole('button');
const revealAll = () =>
  screen.queryByRole('checkbox', { name: 'ネタバレ表示' });

describe('動画の一覧', () => {
  it('登録した人が退会した動画は、名前の代わりに「退会した利用者」をリンクにせずに出す', () => {
    open([{ ...createVideo('登録者'), user: null }]);

    expect(inRow(1).getByText(/登録: 退会した利用者$/)).toBeVisible();
    expect(
      inRow(1)
        .getAllByRole('link')
        .map((link) => link.getAttribute('aria-label') ?? link.textContent),
    ).toEqual([
      '登録者の動画を開く（退会した利用者の登録、1件目）',
      '登録者の動画（退会した利用者の登録、1件目）',
    ]);
  });

  it(
    '行に、YouTube ならその動画のサムネイル、それ以外は再生の印と、登録した人へのリンクを出す',
    {
      meta: {
        criteria: [
          'users.url.site-links#video-poster',
          'scenarios.video.list.row',
        ],
      },
    },
    () => {
      const youtube = 'https://www.youtube.com/watch?v=jNQXAC9IVRw';
      const urls = [youtube, 'https://www.nicovideo.jp/watch/sm9'];
      open(
        urls.map((videoUrl, index) =>
          createVideo(`登録者${index + 1}`, { videoUrl }),
        ),
      );

      for (const [index, url] of urls.entries()) {
        const image = row(index + 1).querySelector('img');
        if (url === youtube)
          expect(decodeURIComponent(image?.src ?? ''), url).toContain(
            'https://img.youtube.com/vi/jNQXAC9IVRw/',
          );
        else expect(image, url).toBeNull();
        expect(
          thumbnailLink(index + 1)?.querySelector('svg'),
          url,
        ).toBeInTheDocument();
        const nickname = `登録者${index + 1}`;
        expect(
          inRow(index + 1).getByRole('link', { name: nickname }),
        ).toHaveAttribute('href', `/users/@name-${nickname}`);
      }
    },
  );

  it(
    'サムネイルとタイトルのリンクは、動画を別タブで開き、登録した人と順番で区別できる',
    {
      meta: {
        criteria: [
          'scenarios.video.list.open',
          'scenarios.video.a11y.link-name-registrant',
        ],
      },
    },
    () => {
      const videos = [createVideo('aoi'), createVideo('itsuki')];
      const covered = createVideo('umi', { spoiler: true });
      open([...videos, covered]);

      for (const [index, { videoUrl, title, user }] of videos.entries()) {
        const context = `（${user.nickname}の登録、${index + 1}件目）`;
        const links = [
          inRow(index + 1).getByRole('link', {
            name: `${title}を開く${context}`,
          }),
          inRow(index + 1).getByRole('link', {
            name: `${title}${context}`,
          }),
        ];
        for (const link of links) {
          expect(link).toHaveAttribute('href', videoUrl);
          expect(link).toHaveAttribute('target', '_blank');
        }
      }

      // ネタバレを隠している動画も、タイトルからは開ける
      expect(revealButton(3)).toBeVisible();
      const coveredTitle = inRow(3).getByRole('link', {
        name: 'umiの動画（umiの登録、3件目）',
      });
      expect(coveredTitle).toHaveAttribute('href', covered.videoUrl);
      expect(coveredTitle).toHaveAttribute('target', '_blank');
    },
  );

  it(
    'YouTube とニコニコ動画の行には、配信元の名前を出す',
    { meta: { criteria: ['scenarios.video.list.platform'] } },
    () => {
      open([
        createVideo('youtube', {
          videoUrl: 'https://www.youtube.com/watch?v=jNQXAC9IVRw',
        }),
        createVideo('niconico', {
          videoUrl: 'https://www.nicovideo.jp/watch/sm9',
        }),
      ]);
      expect(row(1)).toHaveTextContent('YouTube・登録: youtube');
      expect(row(2)).toHaveTextContent('ニコニコ動画・登録: niconico');
    },
  );

  it(
    '登録した人が入力したタイトルを出し、ネタバレありでも隠さない',
    { meta: { criteria: ['scenarios.video.list.entered-title'] } },
    () => {
      open([
        createVideo('aoi', { title: '深海卓 前編' }),
        createVideo('umi', { title: '深海卓 後編', spoiler: true }),
      ]);
      expect(inRow(1).getByText('深海卓 前編')).toBeVisible();
      expect(revealButton(2)).toBeVisible();
      expect(inRow(2).getByText('深海卓 後編')).toBeVisible();
    },
  );
});

describe('動画のネタバレ', () => {
  const secret = (nickname: string) => createVideo(nickname, { spoiler: true });

  it(
    'ネタバレありの動画だけ、サムネイルの代わりに名前の付いたボタンを出す',
    {
      meta: {
        criteria: [
          'scenarios.video.spoiler.covered',
          'scenarios.video.a11y.spoiler-button-registrant',
        ],
      },
    },
    () => {
      open([createVideo('aoi'), secret('itsuki')]);

      expect(revealButton(1)).toBeNull();
      expect(thumbnailLink(1)?.querySelector('img')).toBeInTheDocument();

      expect(revealButton(2)).toHaveTextContent('ネタバレ表示');
      expect(revealButton(2)).toHaveAccessibleName(
        'ネタバレ表示（itsukiの登録、2件目）',
      );
      expect(thumbnailLink(2)).toBeNull();
      expect(row(2).querySelector('img')).toBeNull();
    },
  );

  it(
    '「ネタバレ表示」を押した動画だけが開き、開き直すとまた隠れる',
    {
      meta: {
        criteria: [
          'scenarios.video.spoiler.reveal-one',
          'scenarios.video.spoiler.not-persisted',
        ],
      },
    },
    async () => {
      const videos = [secret('aoi'), secret('itsuki')];
      const { user, unmount } = open(videos);
      await user.click(
        screen.getByRole('button', { name: /aoiの登録、1件目/ }),
      );

      expect(thumbnailLink(1)).toHaveAttribute('href', videos[0]?.videoUrl);
      expect(thumbnailLink(1)?.querySelector('img')).toBeInTheDocument();
      expect(revealButton(1)).toBeNull();
      expect(revealButton(2)).toBeVisible();
      expect(thumbnailLink(2)).toBeNull();
      unmount();

      open(videos);
      expect(revealButton(1)).toBeVisible();
      expect(thumbnailLink(1)).toBeNull();
    },
  );

  it(
    '見出しの横のスイッチで、ネタバレありの動画をまとめて開き、隠す',
    { meta: { criteria: ['scenarios.video.spoiler.switch'] } },
    async () => {
      const { user, unmount } = open([
        createVideo('aoi'),
        secret('itsuki'),
        secret('uta'),
      ]);
      const covered = () =>
        [1, 2, 3].filter((position) => !isNil(revealButton(position)));
      const reveal = (nickname: string) =>
        user.click(
          screen.getByRole('button', { name: new RegExp(`${nickname}の登録`) }),
        );
      const toggleAll = async () => {
        const control = revealAll();
        if (isNil(control)) throw new Error('スイッチがありません');
        await user.click(control);
      };

      expect(revealAll()).not.toBeChecked();
      await reveal('itsuki');
      expect(revealAll()).not.toBeChecked();
      await reveal('uta');
      expect(revealAll()).toBeChecked();

      await toggleAll();
      expect(revealAll()).not.toBeChecked();
      expect(covered()).toEqual([2, 3]);

      await reveal('uta');
      await toggleAll();
      expect(revealAll()).toBeChecked();
      expect(covered()).toEqual([]);
      unmount();

      open([createVideo('aoi')]);
      expect(revealAll()).toBeNull();
    },
  );
});
