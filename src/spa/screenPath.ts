import { isNil } from 'ramda';

/**
 * ビルドした画面を置く、public の下のフォルダー。E2E のビルドどうし・手元のビルドと混ざらないよう分ける。
 * @internal ビルドの設定だけで使う
 */
export const toBuildFolder = (e2eBuildId: string | undefined) =>
  isNil(e2eBuildId) ? 'spa' : `spa-${e2eBuildId}`;

/** 画面のフォルダー（src/app から見たパス）の1段を、URL の1段にする。`(main)` のような束ねるだけの段は null。 */
export const toUrlSegment = (segment: string) => {
  if (segment.startsWith('(')) return null;
  return segment.startsWith('[') ? `:${segment.slice(1, -1)}` : segment;
};

/** src/app から見たファイルの一覧から、画面の URL を並べる。`(main)/scenarios/[id]/page.spa.tsx` は `/scenarios/:id`。 */
export const listScreenPaths = (
  files: readonly string[],
  fileName: 'page.tsx' | 'page.spa.tsx',
) =>
  files.flatMap((file) => {
    const segments = file.split(/[\\/]/);
    if (segments.pop() !== fileName) return [];
    return `/${segments.flatMap((segment) => toUrlSegment(segment) ?? []).join('/')}`;
  });
