import type { ScenarioSystem, Tag } from '../../interface';

export const systems = [
  {
    systemId: 'coc',
    name: 'クトゥルフ神話TRPG',
    color: 'oklch(0.674 0.103 245)',
  },
  { systemId: 'insane', name: 'インセイン', color: 'oklch(0.674 0.103 20)' },
] satisfies Pick<ScenarioSystem, 'systemId' | 'name' | 'color'>[];

export const tags = [
  { tagId: 'mystery', name: 'ミステリー', color: null },
  { tagId: 'horror', name: 'ホラー', color: 'oklch(0.674 0.103 20)' },
  { tagId: 'modern', name: '現代日本', color: null },
] satisfies Pick<Tag, 'tagId' | 'name' | 'color'>[];

export const mobile = {
  viewport: { value: 'smartphone390', isRotated: false },
};
export const coverImage = '/storybook/scenario-umibe.jpg';
