import { isNil } from 'ramda';

import { waitForMockRetry } from '../../../../../.storybook/mocks/actionDelay';
import { SessionBrowseStoryFrame } from '../../sessions/__mocks__/SessionBrowseStoryFrame';
import {
  createPublicSession,
  createScenarioSystem,
} from '../../sessions/__mocks__/sessionMocks';

import type { ComponentProps } from 'react';
import type { RecruitmentBrowse } from '../_components/RecruitmentBrowse';

export const recruitmentId = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
export const recruitmentDetailPath = `/recruitments/${recruitmentId}`;

const coc = createScenarioSystem();
const emoklore = createScenarioSystem({
  systemId: '01HSYSTEM00000000000000002',
  name: 'エモクロアTRPG',
  color: 'oklch(0.674 0.103 153)',
});
const shinobigami = createScenarioSystem({
  systemId: '01HSYSTEM00000000000000003',
  name: 'シノビガミ',
  color: 'oklch(0.674 0.103 20)',
});
const systems = [coc, emoklore, shinobigami];

// 開催日順の既定表示では日程が未定の募集を最後に置く。
const sessions = [
  createPublicSession({
    gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAW',
    sessionName: '星降る夜の約束',
    scenarioName: '星降る夜の約束',
    sessionDescription: '星祭りを前に、不思議な手紙が届きます。',
    systemName: emoklore.name,
    systemColor: emoklore.color,
    scheduleDate: '2026-12-13T21:00:00+09:00',
    schedulePhase: 'CONFIRMED',
    isBeginnerFriendly: true,
    participantCount: 3,
    remainingSeatCount: 1,
    createdAt: '2026-11-19T10:00:00Z',
  }),
  createPublicSession({
    gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAX',
    sessionName: '霧の港町',
    scenarioName: '霧の港町',
    sessionDescription: '立ちこめる霧の先に、消えた灯台を探します。',
    scheduleDate: '2026-12-20T13:00:00+09:00',
    schedulePhase: 'CONFIRMED',
    participantCount: 1,
    remainingSeatCount: 3,
    createdAt: '2026-11-23T10:00:00Z',
  }),
  createPublicSession({
    gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAY',
    sessionName: '雨上がりのアトリエ',
    scenarioName: '雨上がりのアトリエ',
    sessionDescription: 'アトリエに残された絵を手がかりに真相を追います。',
    systemName: shinobigami.name,
    systemColor: shinobigami.color,
    sessionPhase: 'PREPARATION',
    scheduleDate: '2026-12-27T20:00:00+09:00',
    schedulePhase: 'CONFIRMED',
    participantCount: 4,
    remainingSeatCount: 0,
    createdAt: '2026-11-26T10:00:00Z',
  }),
  createPublicSession({ gameSessionId: recruitmentId }),
];

export const recruitmentFiltersQuery = new URLSearchParams({
  systems: coc.systemId,
  phases: 'RECRUITING',
  q: '灯台',
}).toString();

type FetchInput = Parameters<typeof fetch>[0];

const toSearchParams = (input: FetchInput) =>
  new URL(String(input), 'http://storybook.local').searchParams;

/** 一覧 API の条件と並び順で、合成した募集を絞り込む。 */
const searchRecruitments = (input: FetchInput) => {
  const searchParams = toSearchParams(input);
  const keyword = (searchParams.get('q') ?? '').toLowerCase();
  const phases = searchParams.get('phases')?.split(',');
  const systemIds = searchParams.get('systems')?.split(',');
  const systemNames = systems
    .filter(({ systemId }) => systemIds?.includes(systemId))
    .map(({ name }) => name);
  const dateFrom = searchParams.get('dateFrom');
  const dateTo = searchParams.get('dateTo');
  const filtered = sessions.filter(
    ({
      scheduleDate,
      scenarioName,
      sessionDescription,
      sessionName,
      sessionPhase,
      systemName,
    }) => {
      const date = scheduleDate?.slice(0, 10);
      return (
        (isNil(phases) || phases.includes(sessionPhase)) &&
        (isNil(systemIds) || systemNames.includes(systemName)) &&
        (isNil(dateFrom) || (!isNil(date) && date >= dateFrom)) &&
        (isNil(dateTo) || (!isNil(date) && date <= dateTo)) &&
        [sessionName, sessionDescription, scenarioName].some((value) =>
          value.toLowerCase().includes(keyword),
        )
      );
    },
  );
  const sort = searchParams.get('sort');
  if (sort === 'created_desc') {
    filtered.sort((left, right) =>
      right.createdAt.localeCompare(left.createdAt),
    );
  }
  if (sort === 'seats_desc') {
    filtered.sort(
      (left, right) =>
        (right.remainingSeatCount ?? 0) - (left.remainingSeatCount ?? 0),
    );
  }
  return filtered;
};

/** 開催日で絞ったときに外れる、日程が未定の募集の件数。 */
const countUndated = (input: FetchInput) => {
  const url = new URL(String(input), 'http://storybook.local');
  const { searchParams } = url;
  if (!searchParams.has('dateFrom') && !searchParams.has('dateTo')) return {};
  searchParams.delete('dateFrom');
  searchParams.delete('dateTo');
  const undated = searchRecruitments(url).filter(({ scheduleDate }) =>
    isNil(scheduleDate),
  );
  return { undatedCount: undated.length };
};

export const recruitmentListArgs = {
  systems,
  fetcher: async (input: FetchInput) => {
    const filtered = searchRecruitments(input);
    return Response.json({
      sessions: filtered,
      totalCount: filtered.length,
      ...countUndated(input),
    });
  },
} satisfies ComponentProps<typeof RecruitmentBrowse>;

// 「もっと見る」を出すため、最初のページだけ件数を減らす。
const FIRST_PAGE_COUNT = 2;

/** 最初のページで一部を返し、続きを2ページ目で返す。 */
export const pagedRecruitmentFetcher = async (input: FetchInput) => {
  const filtered = searchRecruitments(input);
  const isFirstPage = Number(toSearchParams(input).get('offset') ?? 0) === 0;
  return Response.json({
    sessions: isFirstPage
      ? filtered.slice(0, FIRST_PAGE_COUNT)
      : filtered.slice(FIRST_PAGE_COUNT),
    totalCount: filtered.length,
  });
};

const recoveringFetch = { hasFailed: false, hasRecovered: false };

/** 再試行の Story を開くたびに、最初の取得を失敗させ直す。 */
export const resetRecoveringRecruitmentFetcher = () => {
  recoveringFetch.hasFailed = false;
  recoveringFetch.hasRecovered = false;
};

/** 最初の取得だけ失敗し、再試行すると少し待ってから成功する。 */
export const recoveringRecruitmentFetcher = async (input: FetchInput) => {
  if (!recoveringFetch.hasFailed) {
    recoveringFetch.hasFailed = true;
    return new Response(null, { status: 500 });
  }
  if (!recoveringFetch.hasRecovered) {
    await waitForMockRetry();
    recoveringFetch.hasRecovered = true;
  }
  return recruitmentListArgs.fetcher(input);
};

/** 実画面の外枠を、募集一覧と詳細の Story で再利用する。 */
export const RecruitmentsStoryFrame = ({
  user,
  searchParams,
  list,
  children,
}: Omit<ComponentProps<typeof SessionBrowseStoryFrame>, 'basePath'>) => (
  <SessionBrowseStoryFrame
    user={user}
    {...(isNil(searchParams) ? {} : { searchParams })}
    basePath="/recruitments"
    list={list}
  >
    {children}
  </SessionBrowseStoryFrame>
);
