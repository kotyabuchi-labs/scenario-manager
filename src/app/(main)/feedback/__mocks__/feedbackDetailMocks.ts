import { exampleFeedback, feedbackWithScreenshot } from './feedbackMocks';

import type {
  CommentWithUser,
  FeedbackDetail,
  FeedbackElementDetail,
  FeedbackModerationInfo,
  MergedFeedback,
} from '../interface';

export const mockComments = [
  {
    commentId: 'comment-1',
    content:
      '夜にシナリオを読むことが多いので、ダークモードがあると助かります。',
    feedbackId: exampleFeedback.feedbackId,
    userId: 'user-2',
    isOfficial: false,
    createdAt: '2026-11-19T10:00:00Z',
    updatedAt: '2026-11-19T10:00:00Z',
    user: { userId: 'user-2', nickname: 'はなこ', image: null },
  },
  {
    commentId: 'comment-2',
    content: 'ご要望ありがとうございます。次のアップデートで対応予定です。',
    feedbackId: exampleFeedback.feedbackId,
    userId: 'user-admin',
    isOfficial: true,
    createdAt: '2026-11-21T09:00:00Z',
    updatedAt: '2026-11-21T09:00:00Z',
    user: { userId: 'user-admin', nickname: '管理者', image: null },
  },
  {
    commentId: 'comment-3',
    content: '賛成です！システム設定に連動するオプションもあると嬉しいですね。',
    feedbackId: exampleFeedback.feedbackId,
    userId: 'user-3',
    isOfficial: false,
    createdAt: '2026-11-25T07:30:00Z',
    updatedAt: '2026-11-25T07:30:00Z',
    user: { userId: 'user-3', nickname: 'じろう', image: null },
  },
] satisfies CommentWithUser[];

export const mockDuplicateFeedback = {
  feedbackId: '01ARZ3NDEKTSV4RRFFQ69G5FB1',
  title: '夜に画面がまぶしい',
  status: 'DUPLICATE',
  createdAt: '2026-11-20T12:00:00Z',
} satisfies MergedFeedback;

export const mockMergedFeedbacks: MergedFeedback[] = [
  mockDuplicateFeedback,
  {
    feedbackId: '01ARZ3NDEKTSV4RRFFQ69G5FB2',
    title: '夜間に使える暗いテーマがほしい',
    status: 'DUPLICATE',
    createdAt: '2026-11-23T12:00:00Z',
  },
];

/** 運営以外に渡るときの、運営だけが読む項目。 */
export const hiddenModerationInfo: FeedbackModerationInfo = {
  adminNote: null,
  pageUrl: null,
  browserInfo: null,
};

export const mockFeedbackDetail: FeedbackDetail = {
  ...exampleFeedback,
  ...hiddenModerationInfo,
  description:
    '夜間に使用する際、画面が明るすぎて目が疲れます。\n\nセッション中は通話アプリと並べて開いたまま使うので、暗い配色があると助かります。OSの設定に合わせて自動で切り替わると嬉しいです。',
  updatedAt: '2026-11-25T10:00:00Z',
  priority: 'HIGH',
  commentCount: mockComments.length,
  comments: mockComments,
  statusHistory: [
    { status: 'TRIAGED', changedAt: '2026-11-20T10:00:00Z' },
    { status: 'PLANNED', changedAt: '2026-11-25T10:00:00Z' },
  ],
  element: null,
  mergedFeedbacks: mockMergedFeedbacks,
};

/** 運営だけに渡る、投稿に添えられた画面の要素。 */
export const mockFeedbackElement: FeedbackElementDetail = {
  label: '夜鳴きの街 オープンキャンペーン',
  kind: 'LINK',
  selector:
    'main > div:nth-of-type(2) > article:nth-of-type(1) > a:nth-of-type(1)',
  positionX: 500,
  positionY: 188,
  width: 674,
  height: 159,
  imageUrl: '/storybook/scenario-umibe.jpg',
};

/** 運営だけに渡る、送ったときの情報。 */
export const mockFeedbackContext = {
  pageUrl: 'https://scenario-manager.example.com/recruitments',
  browserInfo:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/143.0.0.0 | 1920x1080',
  appVersion: '5e895ce0123456789abcdef0123456789abcdef0',
} satisfies Partial<FeedbackDetail>;

export const mockFeedbackDetailWithScreenshot: FeedbackDetail = {
  ...feedbackWithScreenshot,
  ...hiddenModerationInfo,
  comments: [],
  mergedFeedbacks: [],
  statusHistory: [],
  element: null,
};
