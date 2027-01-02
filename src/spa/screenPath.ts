/** 画面のフォルダー（src/app から見たパス）の1段を、URL の1段にする。`(main)` のような束ねるだけの段は null。 */
export const toUrlSegment = (segment: string) => {
  if (segment.startsWith('(')) return null;
  return segment.startsWith('[') ? `:${segment.slice(1, -1)}` : segment;
};

/** `(main)/scenarios/[id]/page.spa.tsx` を `/scenarios/:id` にする。 */
export const toScreenPath = (file: string) =>
  `/${file
    .split('/')
    .slice(0, -1)
    .flatMap((segment) => toUrlSegment(segment) ?? [])
    .join('/')}`;
