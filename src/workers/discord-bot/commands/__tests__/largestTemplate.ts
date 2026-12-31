/** 8人のセッションで、作れる上限の25個になるテンプレート */
export const LARGEST_TEMPLATE = [
  ...['PC', 'HO', '個別'].map((name) => ({
    name,
    kind: 'text',
    audience: 'per_player',
    readOnly: false,
    slots: [],
  })),
  {
    name: '一般',
    kind: 'text',
    audience: 'players',
    readOnly: false,
    slots: [],
  },
];
