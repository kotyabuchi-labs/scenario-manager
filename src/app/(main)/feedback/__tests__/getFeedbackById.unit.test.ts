import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getFeedbackById } from '../adapter';

import type { Database } from '@/db/types';

const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn<typeof fetch>() }));
vi.mock('@/lib/supabase/server', async () => {
  const { createClient } = await vi.importActual<
    typeof import('@supabase/supabase-js')
  >('@supabase/supabase-js');
  return {
    createDbClient: async () =>
      createClient<Database>('http://localhost:9999', 'test-key', {
        global: { fetch: fetchMock },
        auth: { persistSession: false, autoRefreshToken: false },
      }),
  };
});

const FEEDBACK_ID = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
const elementRow = {
  feedback_id: FEEDBACK_ID,
  label: '保存',
  kind: 'BUTTON',
  selector: 'main > button',
  position_x: 12,
  position_y: 34,
  width: 56,
  height: 78,
  has_image: true,
};

const readElement = async (element: typeof elementRow | null) => {
  fetchMock.mockImplementation(async (input) => {
    const { pathname } = new URL(input instanceof Request ? input.url : input);
    return Response.json(
      pathname === '/rest/v1/feedbacks'
        ? [{ feedback_id: FEEDBACK_ID, status_history: [], element }]
        : [],
    );
  });
  const result = await getFeedbackById(FEEDBACK_ID);
  if (!result.success) throw result.error;
  return result.data?.element;
};

describe('getFeedbackById の添えられた要素', () => {
  beforeEach(() => {
    fetchMock.mockReset();
  });

  it('要素の内容と、画像を取得する API の URL を返す', async () => {
    expect(await readElement(elementRow)).toEqual({
      label: '保存',
      kind: 'BUTTON',
      selector: 'main > button',
      positionX: 12,
      positionY: 34,
      width: 56,
      height: 78,
      imageUrl: `/api/feedback/elements/${FEEDBACK_ID}/image`,
    });
  });

  it('画像の無い要素は、画像の URL を null にする', async () => {
    expect(
      await readElement({ ...elementRow, has_image: false }),
    ).toMatchObject({ label: '保存', imageUrl: null });
  });

  it('要素を読めないか添えられていないときは null を返す', async () => {
    expect(await readElement(null)).toBeNull();
  });
});
