import { describe, expect, it } from 'vitest';

import { markGateStep, planGateSteps } from './gateSteps';

const AT = '2026-12-16T05:00:00.000Z';
const LATER = '2026-12-16T05:03:00.000Z';

describe('planGateSteps', () => {
  it('まだ始まっていない段として末尾に足す', () => {
    expect(
      planGateSteps([{ id: 'check:ci', status: 'passed' }], ['a', 'b']),
    ).toEqual([
      { id: 'check:ci', status: 'passed' },
      { id: 'a', status: 'pending' },
      { id: 'b', status: 'pending' },
    ]);
  });

  it('同じ名前の段も、全件の流し直しの分として別に足す', () => {
    expect(
      planGateSteps([{ id: 'integration', status: 'passed' }], ['integration']),
    ).toEqual([
      { id: 'integration', status: 'passed' },
      { id: 'integration', status: 'pending' },
    ]);
  });
});

describe('markGateStep', () => {
  it('始まった段に始まった時刻を入れる', () => {
    expect(
      markGateStep([{ id: 'a', status: 'pending' }], 'a', 'running', AT),
    ).toEqual([{ id: 'a', status: 'running', startedAt: AT }]);
  });

  it.each([
    'passed',
    'failed',
  ] as const)('%sになった段に終わった時刻を入れ、始まった時刻を残す', (status) => {
    expect(
      markGateStep(
        [{ id: 'a', status: 'running', startedAt: AT }],
        'a',
        status,
        LATER,
      ),
    ).toEqual([{ id: 'a', status, startedAt: AT, finishedAt: LATER }]);
  });

  it('同じ名前が複数あれば、後に足した方を変える', () => {
    expect(
      markGateStep(
        [
          { id: 'a', status: 'passed', startedAt: AT, finishedAt: AT },
          { id: 'a', status: 'pending' },
        ],
        'a',
        'running',
        LATER,
      ),
    ).toEqual([
      { id: 'a', status: 'passed', startedAt: AT, finishedAt: AT },
      { id: 'a', status: 'running', startedAt: LATER },
    ]);
  });

  it('予定に無い段は末尾に足す', () => {
    expect(markGateStep([], 'a', 'running', AT)).toEqual([
      { id: 'a', status: 'running', startedAt: AT },
    ]);
  });
});
