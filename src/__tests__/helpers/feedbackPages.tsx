import { configure, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { unstable_rethrow } from 'next/navigation';
import { NextRequest } from 'next/server';
import { isNil } from 'ramda';
import { vi } from 'vitest';

import { seedFeedbackDb } from './feedbackDb';
import { mockShellWidth, WIDE } from './mockShellWidth';
import { mockVisibleClientRects } from './mockVisibleClientRects';
import { handleNavigation } from './nextServerMocks';
import { createQueryTestWrapper, createTestQueryClient } from './queryClient';

import { MainLayoutContent } from '@/app/(main)/_components/MainLayoutContent/MainLayoutContent';
import FeedbackDeletionsError from '@/app/(main)/(moderation)/feedback/deletions/error';
import FeedbackDeletionsPage from '@/app/(main)/(moderation)/feedback/deletions/page';
import {
  exampleFeedback,
  feedbackViewerId,
} from '@/app/(main)/feedback/__mocks__/feedbackMocks';
import { FeedbackShell } from '@/app/(main)/feedback/_components/FeedbackShell';
import FeedbackDetailError from '@/app/(main)/feedback/[id]/error';
import FeedbackDetailPage from '@/app/(main)/feedback/[id]/page';
import { FeedbackBrowseRoute } from '@/app/(main)/feedback/FeedbackBrowseRoute';
import { GET as searchFeedbackApi } from '@/app/api/feedback/search/route';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { AuthProvider } from '@/context';

import type { RenderResult } from '@testing-library/react';
import type { UrlUpdateEvent } from 'nuqs/adapters/testing';

// 画面全体の描画と検索の待ち（400ms）を含むので、負荷が高いと既定の1秒では足りない
configure({ asyncUtilTimeout: 3000 });

const MEMBER = {
  userId: feedbackViewerId,
  role: 'MEMBER' as const,
  nickname: '閲覧者',
};
export const MODERATOR = { ...MEMBER, role: 'MODERATOR' as const };

type Post = Parameters<typeof seedFeedbackDb>[0]['posts'][number];

/** 番号の大きい投稿ほど新しい。ID も投稿の順に並ぶ（ULID と同じ） */
export const createPost = (
  number: number,
  title: string,
  overrides: Partial<Post> = {},
): Post => ({
  ...exampleFeedback,
  feedbackId: `01KFEED${String(number).padStart(19, '0')}`,
  createdAt: new Date(Date.UTC(2026, 9, 1, number)).toISOString(),
  title,
  status: 'NEW',
  voteCount: 0,
  commentCount: 0,
  ...overrides,
});

type SetupFeedbackOptions = Partial<Parameters<typeof seedFeedbackDb>[0]> & {
  /** 開く URL（例: `/feedback?sort=newest`） */
  url?: string;
  /** ヘッダーやクイック操作を含む、アプリの外枠ごと描画する。`/feedback` 以外の URL も開ける */
  withLayout?: boolean;
};

/**
 * フィードバックの画面を、DB の応答だけを差し替えて外枠ごと描画する。検索 API と DB への問い合わせは本物を通る。
 * 呼び出すテストで `@/lib/supabase/server` を feedbackDb の supabaseServer に、`next/navigation` と `next/link` を
 * nextServerMocks の navigationMock と createLinkMock に差し替えておく。描画し直しを起こす操作をするなら
 * `next/cache` も cacheMock に差し替える。
 */
export const setupFeedback = async ({
  url = '/feedback',
  posts = [],
  viewer = MEMBER,
  withLayout = false,
  ...db
}: SetupFeedbackOptions = {}) => {
  const user = userEvent.setup();
  const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
  seedFeedbackDb({ posts, viewer, ...db });
  mockVisibleClientRects();
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const requestUrl = new URL(String(input), 'http://localhost');
    return requestUrl.pathname === '/api/feedback/search'
      ? searchFeedbackApi(new NextRequest(requestUrl))
      : // 外枠のベルが読む、通知の要約
        Response.json({ unreadCount: 0, latest: [] });
  });
  mockShellWidth(WIDE);
  const authUser = isNil(viewer)
    ? null
    : { ...viewer, userName: 'viewer', discordId: null, avatar: null };

  let mounted:
    | Pick<RenderResult, 'container' | 'rerender' | 'unmount'>
    | undefined;
  /** いまの URL の画面を、サーバーで描画したときと同じように組み立てる */
  const buildFeedbackPage = async () => {
    const { pathname, search } = window.location;
    const [, section, id] = pathname.split('/');
    if (section !== 'feedback') return null;
    if (id === 'deletions') {
      return FeedbackDeletionsPage().catch((error: unknown) => {
        unstable_rethrow(error);
        return (
          <FeedbackDeletionsError error={error} retry={() => void refresh()} />
        );
      });
    }
    const list = await FeedbackBrowseRoute();
    const detail = isNil(id)
      ? null
      : await FeedbackDetailPage({
          params: Promise.resolve({ id }),
          searchParams: Promise.resolve(
            Object.fromEntries(new URLSearchParams(search)),
          ),
        }).catch((error: unknown) => {
          // 「見つからない」などの Next.js の合図は、error.tsx には届かない
          unstable_rethrow(error);
          return (
            <FeedbackDetailError error={error} retry={() => void refresh()} />
          );
        });
    return <FeedbackShell list={list}>{detail}</FeedbackShell>;
  };
  const buildPage = async () => {
    const page = await buildFeedbackPage();
    return (
      <AuthProvider initialUser={authUser}>
        <JotaiProvider>
          <SystemMessage />
          {withLayout ? (
            <MainLayoutContent
              isAuthenticated={!isNil(viewer)}
              discordDmPrompt={null}
            >
              {page}
            </MainLayoutContent>
          ) : (
            <AuthPromptProvider>{page}</AuthPromptProvider>
          )}
        </JotaiProvider>
      </AuthProvider>
    );
  };
  /** URL を開き直す。画面の状態も取得の結果も残らない */
  const open = async (href: string) => {
    mounted?.unmount();
    window.history.replaceState(null, '', href);
    const page = await buildPage();
    onUrlUpdate.mockClear();
    mounted = render(page, {
      wrapper: createQueryTestWrapper({
        queryClient: createTestQueryClient(),
        searchParams: window.location.search,
        onUrlUpdate,
      }),
    });
  };
  /** 画面の状態を残したまま、サーバーで描画した内容だけを新しくする */
  const refresh = async () => {
    const current = mounted;
    const page = await buildPage();
    // 組み立てている間に、開き直したり閉じたりした画面には描かない
    if (current === mounted && current?.container.isConnected) {
      current.rerender(page);
    }
  };
  let followed: Promise<void> | undefined;
  handleNavigation({
    refresh: () => refresh(),
    push: (href) => {
      window.history.pushState(null, '', href);
      void refresh();
    },
    follow: (href) => {
      followed = open(href);
    },
    revalidatePath: (path, type) => {
      const { pathname } = window.location;
      if (type === 'layout' ? pathname.startsWith(path) : pathname === path) {
        void refresh();
      }
    },
  });
  await open(url);

  return {
    user,
    unmount: () => mounted?.unmount(),
    /** いまの URL を開き直す */
    reload: () => open(`${window.location.pathname}${window.location.search}`),
    /** リンクを押し、行き先を最初から開く */
    follow: async (link: HTMLElement) => {
      followed = undefined;
      await user.click(link);
      if (isNil(followed)) throw new Error('リンクを押しても移動しません');
      await followed;
    },
    /** 画面が最後に書いた URL を、別のタブで開いたときと同じように最初から開く */
    openWrittenUrl: () => {
      const search = onUrlUpdate.mock.lastCall?.[0].searchParams;
      if (isNil(search)) throw new Error('URL がまだ書き換わっていません');
      return open(`${window.location.pathname}?${search}`);
    },
  };
};

export const listPane = () =>
  within(screen.getByRole('region', { name: 'フィードバック一覧' }));

/** 一覧に出ているカード */
export const cards = () => listPane().queryAllByTestId('feedback-card');
/** 一覧に出ている投稿の題名（上から順） */
export const cardTitles = () =>
  cards().map((card) => within(card).getByRole('heading').textContent);
export const card = (title: string) => {
  const found = cards().find((item) => within(item).queryByText(title));
  if (isNil(found)) throw new Error(`カードがありません: ${title}`);
  return within(found);
};
/** 左に常設の絞り込み */
export const filterPanel = () =>
  within(screen.getByRole('region', { name: '絞り込み' }));
export const detailPane = () =>
  within(screen.getByRole('region', { name: 'フィードバック詳細' }));
