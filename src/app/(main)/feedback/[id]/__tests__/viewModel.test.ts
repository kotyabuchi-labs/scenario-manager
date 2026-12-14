import { describe, expect, it } from 'vitest';

import { buildStatusProgress } from '../viewModel';

const createdAt = '2026-11-18T00:00:00Z';
const triagedAt = '2026-11-20T00:00:00Z';
const plannedAt = '2026-11-25T00:00:00Z';
const nextTriagedAt = '2026-11-26T00:00:00Z';
const emptyFeedback = { createdAt, statusHistory: [], mergedIntoId: null };

describe('buildStatusProgress', () => {
  it('履歴から各段階の日付と、今の段階を返す', () => {
    expect(
      buildStatusProgress({
        ...emptyFeedback,
        status: 'PLANNED',
        statusHistory: [
          { status: 'TRIAGED', changedAt: triagedAt },
          { status: 'PLANNED', changedAt: plannedAt },
        ],
      }),
    ).toEqual({
      kind: 'steps',
      steps: [
        { status: 'NEW', state: 'reached', changedAt: createdAt },
        { status: 'TRIAGED', state: 'reached', changedAt: triagedAt },
        { status: 'PLANNED', state: 'current', changedAt: plannedAt },
        { status: 'IN_PROGRESS', state: 'upcoming', changedAt: null },
        { status: 'DONE', state: 'upcoming', changedAt: null },
      ],
    });
  });

  it('新規の投稿は履歴が空でも作成日を表示する', () => {
    expect(buildStatusProgress({ ...emptyFeedback, status: 'NEW' })).toEqual({
      kind: 'steps',
      steps: [
        { status: 'NEW', state: 'current', changedAt: createdAt },
        { status: 'TRIAGED', state: 'upcoming', changedAt: null },
        { status: 'PLANNED', state: 'upcoming', changedAt: null },
        { status: 'IN_PROGRESS', state: 'upcoming', changedAt: null },
        { status: 'DONE', state: 'upcoming', changedAt: null },
      ],
    });
  });

  it('状態が戻ったら同じ状態になった最後の日を使い、先の段階の日を隠す', () => {
    expect(
      buildStatusProgress({
        ...emptyFeedback,
        status: 'TRIAGED',
        statusHistory: [
          { status: 'TRIAGED', changedAt: triagedAt },
          { status: 'PLANNED', changedAt: plannedAt },
          { status: 'TRIAGED', changedAt: nextTriagedAt },
        ],
      }),
    ).toEqual({
      kind: 'steps',
      steps: [
        { status: 'NEW', state: 'reached', changedAt: createdAt },
        { status: 'TRIAGED', state: 'current', changedAt: nextTriagedAt },
        { status: 'PLANNED', state: 'upcoming', changedAt: null },
        { status: 'IN_PROGRESS', state: 'upcoming', changedAt: null },
        { status: 'DONE', state: 'upcoming', changedAt: null },
      ],
    });
  });

  it('既存の投稿で状態の履歴がない場合は到達済みとして日付を省く', () => {
    expect(
      buildStatusProgress({ ...emptyFeedback, status: 'IN_PROGRESS' }),
    ).toEqual({
      kind: 'steps',
      steps: [
        { status: 'NEW', state: 'reached', changedAt: createdAt },
        { status: 'TRIAGED', state: 'reached', changedAt: null },
        { status: 'PLANNED', state: 'reached', changedAt: null },
        { status: 'IN_PROGRESS', state: 'current', changedAt: null },
        { status: 'DONE', state: 'upcoming', changedAt: null },
      ],
    });
  });

  it('対応しない場合はその状態と日付を返す', () => {
    expect(
      buildStatusProgress({
        ...emptyFeedback,
        status: 'WONT_FIX',
        statusHistory: [{ status: 'WONT_FIX', changedAt: triagedAt }],
      }),
    ).toEqual({
      kind: 'closed',
      status: 'WONT_FIX',
      changedAt: triagedAt,
      mergedIntoId: null,
    });
  });

  it('重複の場合は日付と統合先を返す', () => {
    expect(
      buildStatusProgress({
        ...emptyFeedback,
        status: 'DUPLICATE',
        statusHistory: [{ status: 'DUPLICATE', changedAt: triagedAt }],
        mergedIntoId: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
      }),
    ).toEqual({
      kind: 'closed',
      status: 'DUPLICATE',
      changedAt: triagedAt,
      mergedIntoId: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
    });
  });
});
