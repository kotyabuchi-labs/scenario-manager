import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

import { createQueryTestWrapper, createTestQueryClient } from './queryClient';

import {
  scenarios as fixtureScenarios,
  systems,
  tags,
} from '@/app/(main)/scenarios/_components/ScenarioListPanel/fixtures';
import { ScenariosContent } from '@/app/(main)/scenarios/_components/ScenariosContent';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { TwoPaneStateContext } from '@/components/blocks/TwoPaneLayout';
import { JotaiProvider } from '@/components/providers/JotaiProvider';

import type { UserEvent } from '@testing-library/user-event';
import type { UrlUpdateEvent } from 'nuqs/adapters/testing';
import type { ReactNode } from 'react';
import type {
  ScenarioCategoryCounts,
  ScenarioListItem,
  SearchResult,
} from '@/app/(main)/scenarios/interface';

const SEARCH_API_PATH = '/api/scenarios/search';

const VIEWER_CATEGORY_COUNTS: ScenarioCategoryCounts = {
  all: 128,
  fav: 12,
  played: 34,
  unplayed: 94,
};

type SelectScenarios = (query: URLSearchParams) => ScenarioListItem[];

/** 検索 API の代わり。選んだシナリオから、要求された範囲（limit・offset）だけを返す。 */
const createSearchApi =
  (
    select: SelectScenarios,
    categoryCounts: ScenarioCategoryCounts,
  ): typeof fetch =>
  async (input) => {
    const { pathname, searchParams } = new URL(
      String(input),
      'http://localhost',
    );
    if (pathname !== SEARCH_API_PATH) {
      throw new Error(`想定していない取得です: ${pathname}`);
    }
    const matched = select(searchParams);
    const offset = Number(searchParams.get('offset'));
    const result: SearchResult = {
      scenarios: matched.slice(
        offset,
        offset + Number(searchParams.get('limit')),
      ),
      totalCount: matched.length,
      categoryCounts,
    };
    return Response.json(result);
  };

type SetupScenarioBrowseOptions = {
  searchParams?: string;
  /** 条件に一致するシナリオ。省くと、条件にかかわらず同じ6件 */
  select?: SelectScenarios;
  /** 分類の件数。省くと、ログイン済みの利用者の件数 */
  categoryCounts?: ScenarioCategoryCounts;
  /** 詳細を開いて、左に縮めた一覧を出した状態にする */
  isDetailOpen?: boolean;
  /** 一覧と同じ取得結果の保管場所を使って、横に出す画面 */
  beside?: ReactNode;
  /** URL をテスト用の代わりではなく window.history に書き、「戻る」を試せるようにする（searchParams・onUrlUpdate・lastUrl は使えない） */
  useBrowserHistory?: boolean;
};

/**
 * シナリオ一覧の画面を、検索 API だけを差し替えて描画する。
 * 呼び出すテストで `next/navigation` の usePathname と `@/context` の useAuth をモックしておく。
 */
export const setupScenarioBrowse = ({
  searchParams = '',
  select = () => fixtureScenarios,
  categoryCounts = VIEWER_CATEGORY_COUNTS,
  isDetailOpen = false,
  beside,
  useBrowserHistory = false,
}: SetupScenarioBrowseOptions = {}) => {
  const user = userEvent.setup();
  const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
  const fetcher = vi.fn<typeof fetch>(createSearchApi(select, categoryCounts));
  vi.stubGlobal('fetch', fetcher);
  const Wrapper = createQueryTestWrapper({
    queryClient: createTestQueryClient(),
    ...(useBrowserHistory
      ? { useBrowserHistory }
      : { searchParams, onUrlUpdate }),
  });
  const { unmount } = render(
    <JotaiProvider>
      <SystemMessage />
      <AuthPromptProvider>
        <TwoPaneStateContext.Provider
          value={{ isDetailOpen, isListVisible: true, openedInApp: false }}
        >
          <ScenariosContent systems={systems} tags={tags} />
        </TwoPaneStateContext.Provider>
        {beside}
      </AuthPromptProvider>
    </JotaiProvider>,
    { wrapper: Wrapper },
  );

  return {
    user,
    onUrlUpdate,
    fetcher,
    unmount,
    /** 最後に書いた URL のクエリ */
    lastUrl: () => onUrlUpdate.mock.lastCall?.[0].searchParams,
    /** 検索 API への要求（条件だけ。取得する範囲は除く） */
    requests: () =>
      fetcher.mock.calls.map(([input]) => {
        const query = new URL(String(input), 'http://localhost').searchParams;
        query.delete('limit');
        query.delete('offset');
        return decodeURIComponent(query.toString());
      }),
  };
};

export const searchBox = () =>
  screen.getByRole('combobox', { name: 'フリーワード検索' });

/** 左に常設の絞り込み */
export const filterPanel = () =>
  within(screen.getByRole('region', { name: '絞り込み' }));

/** 並び替えを選ぶ */
export const chooseSort = async (user: UserEvent, name: string) => {
  await user.click(screen.getByRole('combobox', { name: '並び替え' }));
  await user.click(await screen.findByRole('option', { name }));
};

/** 一覧に出ているカード（詳細へのリンクを持つシナリオ名）の名前 */
export const cardNames = () =>
  screen
    .queryAllByRole('heading', { level: 2 })
    .filter((heading) => heading.querySelector('a[data-scenario-id]'))
    .map((heading) => heading.textContent);
