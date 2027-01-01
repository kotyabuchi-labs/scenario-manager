import type { FeedbackDeletion } from '../interface';

export const exampleDeletions: FeedbackDeletion[] = [
  {
    deletionId: '00000000-0000-4000-8000-000000000003',
    category: 'OTHER',
    title: 'いっしょに遊べる人を探しています',
    description: '連絡はこちらまでお願いします。\n（連絡先）',
    postedAt: '2026-12-30T12:14:00Z',
    reason: '個人の連絡先が書かれていたため',
    deletedAt: '2026-12-31T01:02:00Z',
    author: { nickname: 'あかね' },
    moderator: { nickname: 'みなと' },
  },
  {
    deletionId: '00000000-0000-4000-8000-000000000002',
    category: 'BUG',
    title: 'テスト',
    description: 'テストテスト',
    postedAt: '2026-12-28T00:40:00Z',
    reason: '試しに送ったもので、中身が無かったため',
    deletedAt: '2026-12-28T03:31:00Z',
    author: { nickname: 'そら' },
    moderator: { nickname: 'みなと' },
  },
  {
    deletionId: '00000000-0000-4000-8000-000000000001',
    category: 'FEATURE',
    title: 'もっとちゃんと作って',
    description: '（ほかの利用者を中傷する文が続く）',
    postedAt: '2026-12-20T14:55:00Z',
    reason: 'ほかの利用者を名指しで中傷する内容だったため',
    deletedAt: '2026-12-20T23:16:00Z',
    author: null,
    moderator: { nickname: 'こはる' },
  },
];
