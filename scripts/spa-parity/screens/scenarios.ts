import { seedId } from '../seeded';

import type { Page } from '@playwright/test';
import type { ParityScreen } from '../types';

const LIST = '/scenarios';
const SCENARIO_ID = seedId('SCENARIO', 0);
const DETAIL = `${LIST}/${SCENARIO_ID}`;

const openFirstCard = (page: Page) =>
  page
    .getByRole('heading', { level: 2 })
    .getByRole('link')
    .filter({ visible: true })
    .first()
    .click();

export const screens: ParityScreen[] = [
  ...(['guest', 'member'] as const).flatMap((viewer): ParityScreen[] => [
    { name: `scenarios-${viewer}`, path: LIST, shows: '検索結果', viewer },
    { name: `scenario-${viewer}`, path: DETAIL, shows: 'レビュー', viewer },
  ]),
  {
    name: 'scenarios-filtered',
    path: `${LIST}?minPlayer=3&maxPlayer=4&sort=playtime_asc`,
    shows: '検索結果',
    viewer: 'guest',
  },
  {
    name: 'scenarios-empty',
    path: `${LIST}?q=${encodeURIComponent('どこにも無い名前')}`,
    shows: '見つかりません',
    viewer: 'guest',
  },
  {
    name: 'scenario-from-list',
    path: LIST,
    shows: 'レビュー',
    viewer: 'member',
    prepare: async (page) => {
      await openFirstCard(page);
      await page.waitForURL(/\/scenarios\/.+/);
    },
  },
  {
    name: 'scenario-loading',
    path: LIST,
    // 読み込み中の形には文言が無いので、外枠の入口で確かめる
    shows: 'シナリオ',
    viewer: 'guest',
    state: 'loading',
    prepare: openFirstCard,
  },
  {
    name: 'scenario-missing',
    path: `${LIST}/${seedId('SCENARIO', 9999)}`,
    shows: 'This page could not be found.',
    viewer: 'guest',
  },
  {
    name: 'scenarios-failed',
    path: LIST,
    shows: 'システムとタグの一覧を取得できませんでした',
    viewer: 'guest',
    state: 'failed',
  },
  {
    name: 'scenario-failed',
    path: DETAIL,
    shows: 'シナリオを読み込めませんでした',
    viewer: 'guest',
    state: 'failed',
  },
];
