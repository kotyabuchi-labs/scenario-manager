import { render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { RecruitmentsBrowseRoute } from './RecruitmentsBrowseRoute';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { createPublicSession } from '@/app/(main)/sessions/__mocks__/sessionMocks';
import { ok } from '@/types/result';

import type * as Navigation from 'next/navigation';
import type * as ScenariosAdapter from '../scenarios/adapter';

vi.mock(
  '@/lib/currentUser',
  () => import('@/__tests__/helpers/unavailableViewer'),
);
vi.mock('../scenarios/adapter', async (importOriginal) => ({
  ...(await importOriginal<typeof ScenariosAdapter>()),
  getAllSystems: async () => ok([]),
}));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof Navigation>()),
  usePathname: () => '/recruitments',
}));

afterEach(() => vi.restoreAllMocks());

it(
  '見ている人を確認できなくても、公開されている募集の一覧を出す',
  { meta: { criteria: ['recruitments.list.viewer-check-keeps'] } },
  async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      Response.json({
        sessions: [createPublicSession({ sessionName: '港町の募集' })],
        totalCount: 1,
      }),
    );

    render(await RecruitmentsBrowseRoute(), {
      wrapper: createQueryTestWrapper({ queryClient: createTestQueryClient() }),
    });

    expect(await screen.findByText('港町の募集')).toBeVisible();
  },
);
