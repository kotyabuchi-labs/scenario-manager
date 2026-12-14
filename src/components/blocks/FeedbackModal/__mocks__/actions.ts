import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';
import { ulid } from 'ulid';

import { ok } from '@/types/result';

import type * as Actions from '../actions';

export const createFeedbackAction = fn<typeof Actions.createFeedbackAction>(
  async (_formData) => {
    await waitForMockAction();
    return ok({ feedbackId: ulid() });
  },
);

export const updateFeedbackAction = fn<typeof Actions.updateFeedbackAction>(
  async () => {
    await waitForMockAction();
    return ok(undefined);
  },
);

export const checkRateLimitAction = fn<typeof Actions.checkRateLimitAction>(
  async () => {
    await waitForMockAction();
    return ok({ isLimited: false, remaining: 999 });
  },
);
