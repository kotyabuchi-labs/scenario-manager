import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';
import { ulid } from 'ulid';

import { ok } from '@/types/result';

import type * as Actions from '../actions';

export const parseScenarioUrlAction = fn<typeof Actions.parseScenarioUrlAction>(
  async (url) => {
    await waitForMockAction();
    return ok({
      title: { value: 'サンプルシナリオ', confidence: 'high' },
      author: { value: 'サンプル作者', confidence: 'high' },
      minPlayer: { value: 2, confidence: 'high' },
      maxPlayer: { value: 4, confidence: 'high' },
      minPlaytime: null,
      maxPlaytime: null,
      sourceType: url.includes('talto.cc') ? 'talto' : 'booth',
      sourceUrl: url,
    });
  },
);

export const createImportedScenarioAction = fn<
  typeof Actions.createImportedScenarioAction
>(async () => {
  await waitForMockAction();
  return ok({ scenarioId: ulid() });
});
