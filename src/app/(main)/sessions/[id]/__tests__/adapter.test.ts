import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  deleteSessionLink,
  updateSessionBasicInfo,
  upsertSessionLink,
} from '../adapter';

import { createDbClient } from '@/lib/supabase/server';

import type { Database } from '@/db/types';

// クエリは実SDKで組み立て、すべてのリクエストを各テストのfetchで受ける。
const { createClient } = await vi.importActual<
  typeof import('@supabase/supabase-js')
>('@supabase/supabase-js');

vi.mock('@/lib/supabase/server', () => ({ createDbClient: vi.fn() }));

const mockDb = (respond: (request: Request) => Response) => {
  vi.mocked(createDbClient).mockResolvedValue(
    createClient<Database>('https://supabase.example.test', 'test-key', {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: async (input, init) => respond(new Request(input, init)),
      },
    }),
  );
};

afterEach(() => {
  vi.mocked(createDbClient).mockReset();
});

it('存在しないシナリオを選んで基本情報を保存すると、理由を返す', async () => {
  mockDb(() =>
    Response.json(
      { code: '23503', message: 'violates foreign key constraint' },
      { status: 409 },
    ),
  );

  expect(
    await updateSessionBasicInfo(
      'session',
      {
        sessionName: '霧の夜',
        sessionDescription: '募集文',
        maxParticipantCount: 0,
        isBeginnerFriendly: true,
        visibility: 'PUBLIC',
        scenarioId: 'missing',
      },
      '2026-12-01T00:00:00+00:00',
    ),
  ).toMatchObject({
    success: false,
    error: { message: '指定されたシナリオが見つかりません' },
  });
});

describe('ほかのセッションのリンク', () => {
  type LinkRow = { link_id: string; session_id: string; url: string };

  /** 絞り込みに合う行だけを書き換える、リンクの表の代わり。 */
  const seedLinks = (links: LinkRow[]) => {
    const table = { links };
    mockDb((request) => {
      const { searchParams } = new URL(request.url);
      const isTarget = (link: LinkRow) =>
        (['link_id', 'session_id'] as const).every((column) => {
          const filter = searchParams.get(column);
          return filter === null || filter === `eq.${link[column]}`;
        });
      const targets = table.links.filter(isTarget);
      if (request.method === 'DELETE') {
        table.links = table.links.filter((link) => !isTarget(link));
        return new Response(null, { status: 204 });
      }
      return targets.length === 1
        ? Response.json(targets[0])
        : Response.json({ message: '0 rows' }, { status: 406 });
    });
    return table;
  };
  const LINKS: LinkRow[] = [
    { link_id: 'own', session_id: 'session', url: 'https://example.com/own' },
    { link_id: 'other', session_id: 'else', url: 'https://example.com/other' },
  ];

  it('リンクの ID を渡されても書き換えず、自分のセッションのリンクだけを直せる', async () => {
    seedLinks(LINKS);
    const save = (linkId: string) =>
      upsertSessionLink('session', {
        linkId,
        linkType: 'OTHER',
        url: 'https://example.com/changed',
      });

    expect(await save('other')).toMatchObject({ success: false });
    expect(await save('own')).toMatchObject({
      success: true,
      data: { linkId: 'own' },
    });
  });

  it('リンクの ID を渡されても消さず、自分のセッションのリンクだけを消せる', async () => {
    const table = seedLinks(LINKS);

    await deleteSessionLink('session', 'other');
    expect(table.links).toEqual(LINKS);

    await deleteSessionLink('session', 'own');
    expect(table.links).toEqual([LINKS[1]]);
  });
});
