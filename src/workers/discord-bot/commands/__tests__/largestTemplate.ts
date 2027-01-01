/** 8人のセッションで、作れる上限の25個になるテンプレート */
export const LARGEST_TEMPLATE = [
  ...['PC', 'HO', '個別'].map((name) => ({
    name,
    kind: 'text',
    isPerPlayer: true,
    playerAccess: 'write',
    spectatorAccess: 'hidden',
    target: 'all',
    slots: [],
  })),
  {
    name: '一般',
    kind: 'text',
    isPerPlayer: false,
    playerAccess: 'write',
    spectatorAccess: 'hidden',
    target: 'all',
    slots: [],
  },
];
