import { describe, expect, it } from 'vitest';

import { createSurfaceCallbackFixture as setup } from '../fixtures/surfaceCallbacks';

const SESSION = 'page:src/app/sessions/[id]/page.tsx';
const pages = {
  [SESSION]: '/sessions/[id]',
  'page:src/app/sessions/history/page.tsx': '/sessions/history',
  'page:src/app/users/[...slug]/page.tsx': '/users/[...slug]',
  'page:src/app/sessions/[id]/apply/page.tsx': '/sessions/[id]/apply',
};

const resolutionsOf = (count: number, source: string) => {
  const { candidate, resolve } = setup(source, {}, pages);
  const { bindings } = resolve(
    Array.from({ length: count }, (_, position) =>
      candidate(position, { event: 'navigate' }),
    ),
  );
  return bindings.map(({ branches }) => branches[0]?.resolution);
};

describe('差し込みのあるリンク先', () => {
  it('差し込みが区切り1つをまるごと占めるリンクを、その位置が動的なページに対応づける', () => {
    expect(
      resolutionsOf(
        2,
        `
declare const id: string;
declare const session: { gameSessionId: string; count: number };
const observed = [\`/sessions/\${id}\`, \`/sessions/\${session.gameSessionId}/apply\`];`,
      ),
    ).toEqual([
      { kind: 'resolved', targetIds: [SESSION] },
      {
        kind: 'resolved',
        targetIds: ['page:src/app/sessions/[id]/apply/page.tsx'],
      },
    ]);
  });

  it('「@」のあとを差し込みが占めるリンクも、その位置が動的なページに対応づける', () => {
    expect(
      resolutionsOf(
        1,
        `
declare const name: string;
const observed = [\`/sessions/@\${name}\`];`,
      ),
    ).toEqual([{ kind: 'resolved', targetIds: [SESSION] }]);
  });

  it('区切りの一部だけの差し込み・呼出・未定義を含む値・クエリ付き・catch-allは確定しない', () => {
    const resolutions = resolutionsOf(
      6,
      `
declare const id: string;
declare const maybe: string | undefined;
declare function encode(value: string): string;
const observed = [\`/sessions/s-\${id}\`, \`/sessions/@\${id}-\${id}\`, \`/sessions/\${encode(id)}\`, \`/sessions/\${maybe}\`, \`/sessions/\${id}?tab=1\`, \`/users/\${id}\`];`,
    );
    for (const resolution of resolutions)
      expect(resolution).toMatchObject({ kind: 'unresolved' });
  });
});
