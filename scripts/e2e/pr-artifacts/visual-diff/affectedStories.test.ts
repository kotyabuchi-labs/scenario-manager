import { describe, expect, it } from 'vitest';

import { selectAffectedStories } from './affectedStories';

import type { StoryEntry } from './affectedStories';

/** `依存先: [依存元...]` の形で preview-stats.json の modules を作る。 */
const stats = (graph: Record<string, string[]>) => ({
  modules: Object.entries(graph).map(([name, importers]) => ({
    id: `./${name}`,
    name: `./${name}`,
    reasons: importers.map((importer) => ({ moduleName: `./${importer}` })),
  })),
});

const story = (id: string, title: string, file: string): StoryEntry => ({
  id,
  title,
  name: id,
  importPath: `./${file}`,
  type: 'story',
});

const index = (...entries: StoryEntry[]) => ({
  entries: Object.fromEntries(entries.map((entry) => [entry.id, entry])),
});

// Button は SessionsPage（ページ）と Card（部品）から使われる。Badge はどのページにも出ない。
const GRAPH = stats({
  'src/components/elements/Button/Button.tsx': [
    'src/components/elements/Button/Button.stories.tsx',
    'src/app/(main)/sessions/SessionsPage.tsx',
    'src/components/blocks/Card/Card.tsx',
  ],
  'src/components/blocks/Card/Card.tsx': [
    'src/components/blocks/Card/Card.stories.tsx',
  ],
  'src/app/(main)/sessions/SessionsPage.tsx': [
    'src/app/(main)/sessions/SessionsPage.stories.tsx',
  ],
  'src/components/elements/Badge/Badge.tsx': [
    'src/components/elements/Badge/Badge.stories.tsx',
  ],
  'src/app/globals.css': ['.storybook/preview.ts'],
  '.storybook/preview.ts': [],
  'src/components/elements/Button/Button.stories.tsx': [],
  'src/components/blocks/Card/Card.stories.tsx': [],
  'src/app/(main)/sessions/SessionsPage.stories.tsx': [],
  'src/components/elements/Badge/Badge.stories.tsx': [],
});

const BUTTON = story(
  'elements-button--default',
  'Elements/Button',
  'src/components/elements/Button/Button.stories.tsx',
);
const CARD = story(
  'blocks-card--default',
  'Blocks/Card',
  'src/components/blocks/Card/Card.stories.tsx',
);
const SESSIONS = story(
  'pages-sessions-一覧--default',
  'Pages/Sessions/一覧',
  'src/app/(main)/sessions/SessionsPage.stories.tsx',
);
const SESSIONS_SP = story(
  'pages-sessions-一覧--sp',
  'Pages/Sessions/一覧',
  'src/app/(main)/sessions/SessionsPage.stories.tsx',
);
const BADGE = story(
  'elements-badge--default',
  'Elements/Badge',
  'src/components/elements/Badge/Badge.stories.tsx',
);
const ALL = index(BUTTON, CARD, SESSIONS, SESSIONS_SP, BADGE);

const select = (
  changedFiles: string[],
  overrides: Partial<Parameters<typeof selectAffectedStories>[0]> = {},
) =>
  selectAffectedStories({
    changedFiles,
    stats: GRAPH,
    headIndex: ALL,
    baseIndex: ALL,
    maxStories: 80,
    ...overrides,
  });

const ids = (entries: readonly StoryEntry[]) => entries.map(({ id }) => id);

describe('selectAffectedStories', () => {
  it('ページに出る部品の変更は、部品の Story ではなくページの Story を撮る', () => {
    const result = select(['src/components/elements/Button/Button.tsx']);

    expect(ids(result.selected)).toEqual([SESSIONS.id, SESSIONS_SP.id]);
    expect(result.fullRun).toBeNull();
  });

  it('どのページにも届かない部品の変更は、部品の Story で補う', () => {
    const result = select(['src/components/elements/Badge/Badge.tsx']);

    expect(ids(result.selected)).toEqual([BADGE.id]);
  });

  it('ページと部品の変更が混ざっていれば、それぞれの規則で合わせる', () => {
    const result = select([
      'src/components/elements/Button/Button.tsx',
      'src/components/elements/Badge/Badge.tsx',
    ]);

    expect(ids(result.selected)).toEqual([
      SESSIONS.id,
      SESSIONS_SP.id,
      BADGE.id,
    ]);
  });

  it('Story ファイル自体の変更は、その Story を撮る', () => {
    const result = select(['src/components/blocks/Card/Card.stories.tsx']);

    expect(ids(result.selected)).toEqual([CARD.id]);
  });

  it('Story に届かない変更だけなら何も撮らない', () => {
    const result = select(['src/lib/format.ts', 'README.md']);

    expect(result.selected).toEqual([]);
    expect(result.fullRun).toBeNull();
  });

  it('preview に届く変更は全件扱いにし、ページの Story を撮る', () => {
    const result = select(['src/app/globals.css']);

    expect(result.fullRun).toBe('src/app/globals.css');
    expect(ids(result.selected)).toEqual([SESSIONS.id, SESSIONS_SP.id]);
  });

  it.each([
    '.storybook/main.ts',
    'panda.config.ts',
    'src/styles/tokens/colors.ts',
    'postcss.config.cjs',
    'public/mascot.png',
    'next.config.ts',
    'package.json',
    'pnpm-lock.yaml',
  ])('グラフに出ない入力 %s は全件扱いにする', (file) => {
    expect(select([file]).fullRun).toBe(file);
  });

  it('上限を超えた Story は撮らずに一覧へ回す（ページを先に、次にタイトル順）', () => {
    const result = select(
      [
        'src/components/elements/Button/Button.tsx',
        'src/components/elements/Badge/Badge.tsx',
      ],
      { maxStories: 2 },
    );

    expect(ids(result.selected)).toEqual([SESSIONS.id, SESSIONS_SP.id]);
    expect(ids(result.skipped)).toEqual([BADGE.id]);
  });

  it('比較元にしか無いページの Story を削除として返す', () => {
    const result = select(
      ['src/app/(main)/sessions/SessionsPage.stories.tsx'],
      {
        headIndex: index(BUTTON, CARD, SESSIONS, BADGE),
      },
    );

    expect(ids(result.removed)).toEqual([SESSIONS_SP.id]);
    expect(ids(result.selected)).toEqual([SESSIONS.id]);
  });

  it('docs の項目は Story として扱わない', () => {
    const docs = { ...BADGE, id: 'elements-badge--docs', type: 'docs' };

    const result = select(['src/components/elements/Badge/Badge.tsx'], {
      headIndex: index(BADGE, docs),
    });

    expect(ids(result.selected)).toEqual([BADGE.id]);
  });
});
