import { render } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import FeedbackPage from '@/app/(main)/feedback/page';
import RecruitmentsPage from '@/app/(main)/recruitments/page';
import ScenariosPage from '@/app/(main)/scenarios/(browse)/page';
import SessionsPage from '@/app/(main)/sessions/(browse)/page';
import SessionHistoryPage from '@/app/(main)/sessions/history/page';
import { ok } from '@/types/result';

vi.mock('@/lib/currentUser', () => ({
  getCurrentUserId: async () => ok('viewer'),
}));
vi.mock('@/app/(main)/feedback/getFeedbackAuth', () => ({
  getFeedbackAuth: async () => ({ user: { userId: 'viewer' }, role: null }),
}));

const PAGES = [
  {
    name: 'セッション',
    Page: SessionsPage,
    apis: ['/api/sessions/upcoming', '/api/sessions/upcoming'],
  },
  {
    name: '過去のセッション',
    Page: SessionHistoryPage,
    apis: ['/api/sessions/history', '/api/sessions/history/overview'],
  },
  { name: '募集', Page: RecruitmentsPage, apis: ['/api/sessions/search'] },
  { name: 'シナリオ', Page: ScenariosPage, apis: ['/api/scenarios/search'] },
  {
    name: 'フィードバック',
    Page: FeedbackPage,
    apis: ['/api/feedback/search'],
  },
];

const removePreloads = () => {
  for (const link of document.querySelectorAll('link[rel="preload"]')) {
    link.remove();
  }
};

beforeEach(removePreloads);
afterEach(() => {
  vi.unstubAllGlobals();
});

describe.each(PAGES)('$nameの一覧の先読み', ({ Page, apis }) => {
  it('画面の中の移動では先読みせず、あとの取り直しに古い応答を残さない', async () => {
    render(await Page({ searchParams: Promise.resolve({}) }));

    expect(document.querySelectorAll('link[rel="preload"]')).toHaveLength(0);
  });

  it('最初の HTML には、一覧の API の先読みを入れる', async () => {
    const page = await Page({ searchParams: Promise.resolve({}) });
    vi.stubGlobal('window', undefined);

    const html = renderToString(page);

    const hrefs = [...html.matchAll(/<link [^>]*href="([^"?]*)/g)].map(
      ([, href]) => href,
    );
    expect(hrefs).toEqual(apis);
  });
});
