import { describe, expect, it } from 'vitest';

import {
  ALL_STATUSES,
  DEFAULT_FEEDBACK_FILTERS,
  DEFAULT_STATUSES,
  getActiveFeedbackFilterCount,
  loadFeedbackSearchParams,
  serializeFeedbackSearchParams,
} from '../searchParams';

import { extractValues, FeedbackStatuses } from '@/db/enum';

describe('フィードバック一覧の検索パラメータ', () => {
  it('既定の4状態と投票数順で検索する', () => {
    expect(ALL_STATUSES).toEqual(extractValues(FeedbackStatuses));
    expect(DEFAULT_STATUSES).toEqual([
      'NEW',
      'TRIAGED',
      'PLANNED',
      'IN_PROGRESS',
    ]);
    const params = loadFeedbackSearchParams(new URLSearchParams());
    expect(params).toEqual({ ...DEFAULT_FEEDBACK_FILTERS, sort: 'votes' });
    expect(getActiveFeedbackFilterCount(params)).toBe(0);
    expect(serializeFeedbackSearchParams('/feedback', params)).toBe(
      '/feedback',
    );
  });

  it('すべての状態を外したURLを既定値と区別する', () => {
    const params = loadFeedbackSearchParams('?statuses=');
    expect(params.statuses).toEqual([]);
    expect(getActiveFeedbackFilterCount(params)).toBe(1);
    expect(serializeFeedbackSearchParams('/feedback', params)).toBe(
      '/feedback?statuses=',
    );
  });

  it('種類と自分の投稿を併用し、状態を選択肢の順に読み込む', () => {
    const params = loadFeedbackSearchParams(
      '?category=BUG&mine=true&statuses=DONE,NEW,NEW,UNKNOWN',
    );
    expect(params).toMatchObject({
      category: 'BUG',
      mine: true,
      statuses: ['NEW', 'DONE'],
    });
    expect(getActiveFeedbackFilterCount(params)).toBe(3);
  });
});
