import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isNil } from 'ramda';
import { describe, expect, it, vi } from 'vitest';

import { videoFixture } from './ScenarioDetailPanel/fixtures';
import { VideoSection } from './VideoSection';

import type { VideoLinkWithSession } from '../interface';

// Ark UI の部品を jsdom で操作するため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 15_000 });

const createVideo = (
  nickname: string,
  values: Partial<VideoLinkWithSession> = {},
): VideoLinkWithSession => ({
  ...videoFixture,
  videoLinkId: `video-${nickname}`,
  videoUrl: `https://www.youtube.com/watch?v=${nickname}`,
  spoiler: false,
  ...values,
  user: {
    userId: `user-${nickname}`,
    userName: `name-${nickname}`,
    nickname,
  },
});

const open = (videos: VideoLinkWithSession[]) => {
  const user = userEvent.setup();
  const { unmount } = render(
    <VideoSection headingId="videos" videos={videos} />,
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
      const youtube = [
        'https://www.youtube.com/watch?v=aoi',
        'https://m.youtube.com/watch?app=desktop&v=aoi&t=10',
        'https://youtu.be/aoi?t=10',
        'https://www.youtube.com/embed/aoi',
        'https://www.youtube.com/live/aoi?feature=share',
        'https://www.youtube.com/shorts/aoi',
      ];
      const others = [
        'https://www.nicovideo.jp/watch/sm9',
        'https://www.youtube.com/@channel',
      ];
      const urls = [...youtube, ...others];
      open(
        urls.map((videoUrl, index) =>
          createVideo(`投稿者${index + 1}`, { videoUrl }),
        ),
      );

      for (const [index, url] of urls.entries()) {
        const image = row(index + 1).querySelector('img');
        if (youtube.includes(url))
          expect(decodeURIComponent(image?.src ?? ''), url).toContain(
            'https://img.youtube.com/vi/aoi/',
          );
        else expect(image, url).toBeNull();
        expect(
          thumbnailLink(index + 1)?.querySelector('svg'),
          url,
        ).toBeInTheDocument();
        const nickname = `投稿者${index + 1}`;
        expect(
          inRow(index + 1).getByRole('link', { name: nickname }),
        ).toHaveAttribute('href', `/users/@name-${nickname}`);
      }
    },
  );

  it(
    'サムネイルとタイトルのリンクは、動画を別タブで開き、投稿者と順番で区別できる',
    {
      meta: {
        criteria: [
          'scenarios.video.list.open',
          'scenarios.video.a11y.link-name',
        ],
      },
    },
    () => {
      const videos = [createVideo('aoi'), createVideo('itsuki')];
      const covered = createVideo('umi', { spoiler: true });
      open([...videos, covered]);

      for (const [index, { videoUrl, user }] of videos.entries()) {
        const context = `（${user.nickname}の投稿、${index + 1}件目）`;
        const links = [
          inRow(index + 1).getByRole('link', {
            name: `YouTube動画を開く${context}`,
          }),
          inRow(index + 1).getByRole('link', {
            name: `YouTube動画${context}`,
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
        name: 'YouTube動画（umiの投稿、3件目）',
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
          videoUrl: 'https://www.youtube.com/watch?v=aoi',
        }),
        createVideo('niconico', {
          videoUrl: 'https://www.nicovideo.jp/watch/sm9',
        }),
      ]);
      expect(row(1)).toHaveTextContent('YouTube・投稿者');
      expect(row(2)).toHaveTextContent('ニコニコ動画・投稿者');
    },
  );
});

describe('動画のサイトの判定', () => {
  it('ホスト名が YouTube・ニコニコ動画のときだけ、そのサイトの動画として出す', () => {
    const sites = [
      ['https://youtube.com/watch?v=aoi', 'YouTube動画'],
      ['https://music.youtube.com/watch?v=aoi', 'YouTube動画'],
      ['https://youtu.be/aoi', 'YouTube動画'],
      ['https://nicovideo.jp/watch/sm9', 'ニコニコ動画'],
      ['https://sp.nicovideo.jp/watch/sm9', 'ニコニコ動画'],
      ['https://example.com/youtube.com/watch?v=aoi', '動画リンク'],
      ['https://example.com/?v=aoi&from=youtu.be', '動画リンク'],
      ['https://youtube.com.example.com/watch?v=aoi', '動画リンク'],
      ['https://notyoutube.com/watch?v=aoi', '動画リンク'],
      ['https://example.com/nicovideo.jp/watch/sm9', '動画リンク'],
      ['youtube.com/watch?v=aoi', '動画リンク'],
    ] as const;
    open(
      sites.map(([videoUrl], index) =>
        createVideo(`投稿者${index + 1}`, { videoUrl }),
      ),
    );

    for (const [index, [url, title]] of sites.entries()) {
      expect(
        inRow(index + 1).queryByRole('link', {
          name: `${title}（投稿者${index + 1}の投稿、${index + 1}件目）`,
        }),
        url,
      ).toBeInTheDocument();
      const image = row(index + 1).querySelector('img');
      if (title === 'YouTube動画') expect(image, url).toBeInTheDocument();
      else expect(image, url).toBeNull();
    }
  });
});

describe('動画のネタバレ', () => {
  const secret = (nickname: string) => createVideo(nickname, { spoiler: true });

  it(
    'ネタバレありの動画だけ、サムネイルの代わりに名前の付いたボタンを出す',
    {
      meta: {
        criteria: [
          'scenarios.video.spoiler.covered',
          'scenarios.video.a11y.spoiler-button-name',
        ],
      },
    },
    () => {
      open([createVideo('aoi'), secret('itsuki')]);

      expect(revealButton(1)).toBeNull();
      expect(thumbnailLink(1)?.querySelector('img')).toBeInTheDocument();

      expect(revealButton(2)).toHaveTextContent('ネタバレ表示');
      expect(revealButton(2)).toHaveAccessibleName(
        'ネタバレ表示（itsukiの投稿、2件目）',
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
        screen.getByRole('button', { name: /aoiの投稿、1件目/ }),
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
          screen.getByRole('button', { name: new RegExp(`${nickname}の投稿`) }),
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
