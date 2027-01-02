import { isNil } from 'ramda';
import { expect, mocked, within } from 'storybook/test';

import { pageStoryUser } from '../../../../../.storybook/components/PageStoryFrame';
import { SessionBrowseStoryFrame } from '../__mocks__/SessionBrowseStoryFrame';
import { LoginPrompt } from '../_components/LoginPrompt';
import { SessionsBrowse } from '../_components/SessionsBrowse';
import ErrorPage from '../error';
import { searchUsersAction } from '../memberSearch/actions';
import { MEMBER_SEARCH_FAILED_MESSAGE } from '../memberSearch/messages';
import { searchScenariosForSessionAction } from '../new/actions';
import { SCENARIO_SEARCH_FAILED_MESSAGE } from '../new/searchFailedMessages';
import sessionsMeta from '../SessionsPage.stories';
import { mockCreatingTemplate } from './__mocks__/channelTemplateMocks';
import { SessionDetailContent } from './_components/SessionDetailContent';
import contentMeta, {
  Cancelled as CancelledContent,
  Completed as CompletedContent,
  Default as DefaultContent,
  Empty as EmptyContent,
  AsGuest as GuestContent,
  InProgress as InProgressContent,
  MultipleDates as MultipleDatesContent,
  AsParticipant as ParticipantContent,
  Preparation as PreparationContent,
} from './_components/SessionDetailContent.stories';
import { SessionDetailSkeleton } from './_components/SessionDetailSkeleton';
import {
  cancelApplicationAction,
  deleteLinkAction,
  getChannelProgressAction,
  rescheduleSessionAction,
  updateSessionPhaseAction,
  upsertLinkAction,
} from './actions';
import { getInviteCandidatesAction } from './invite/actions';
import { INVITE_CANDIDATES_FAILED } from './invite/messages';
import { RESCHEDULE_FAILED_MESSAGE } from './messages';

import { err, ok } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const SESSION_ID = '01ARZ3NDEKTSV4RRFFQ69G5FAV';

const meta = {
  title: 'Pages/Sessions/詳細',
  component: SessionDetailContent,
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      appDirectory: true,
      navigation: { pathname: `/sessions/${SESSION_ID}` },
    },
  },
  args: { ...contentMeta.args, ...DefaultContent.args },
  render: (args) => (
    <SessionDetailContent
      {...args}
      session={{ ...args.session, gameSessionId: SESSION_ID }}
    />
  ),
  decorators: [
    (Story, { args }) => {
      const userId = args.currentUserId;
      return (
        <SessionBrowseStoryFrame
          basePath="/sessions"
          user={isNil(userId) ? null : { ...pageStoryUser, userId }}
          list={
            isNil(userId) ? (
              <LoginPrompt message="参加予定を確認するにはログインが必要です" />
            ) : (
              <SessionsBrowse {...sessionsMeta.args} viewerId={userId} />
            )
          }
        >
          <Story />
        </SessionBrowseStoryFrame>
      );
    },
  ],
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
} satisfies Meta<typeof SessionDetailContent>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default = {
  name: '既定',
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const pane = canvas.queryByRole('region', { name: 'セッション一覧' });
    if (isNil(pane)) {
      const detail = canvas.getByRole('region', { name: 'セッション詳細' });
      await expect(
        within(detail).getByRole('link', { name: '一覧に戻る' }),
      ).toBeVisible();
      return;
    }
    const compactList = await within(pane).findByRole('navigation', {
      name: 'セッション',
    });
    const selected = await within(compactList).findByRole('link', {
      name: DefaultContent.args.session.sessionName,
    });
    await expect(selected).toHaveAttribute('aria-current', 'page');
    await expect(
      canvas.getAllByRole('link', { name: '一覧に戻る' }),
    ).toHaveLength(1);
  },
} satisfies Story;
export const Mobile = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
  play: Default.play,
} satisfies Story;
export const Loading: Story = {
  name: '読み込み中',
  render: () => <SessionDetailSkeleton />,
};
export const MobileLoading: Story = {
  name: '読み込み中（スマホ）',
  ...Loading,
  globals: Mobile.globals,
};
export const AsParticipant: Story = { ...ParticipantContent, name: '参加者' };
export const AsGuest: Story = { ...GuestContent, name: 'ゲスト' };
/** キャラクターシートを登録していない参加者。「登録」から URL を入れられる。 */
export const AsParticipantWithoutSheet: Story = {
  name: '参加者（キャラシ未提出）',
  args: {
    ...ParticipantContent.args,
    session: {
      ...meta.args.session,
      ...ParticipantContent.args?.session,
      participants: (ParticipantContent.args?.session?.participants ?? []).map(
        (participant) => ({
          ...participant,
          characterSheetUrl: null,
          hasCharacterSheet: false,
        }),
      ),
    },
  },
};
/** ログイン済みで、まだ参加していない人。参加申請のダイアログを開ける。 */
export const AsVisitor: Story = {
  name: '未参加',
  args: { ...GuestContent.args, currentUserId: '01HVISITOR0000000000000001' },
};
export const AsPending: Story = {
  name: '承認待ち',
  args: {
    ...AsParticipant.args,
    currentUserId: '01HPLAYER000000000000000002',
    participantStatus: 'PENDING',
    timeline: (AsParticipant.args?.timeline ?? []).filter(
      ({ type }) => type !== 'approved',
    ),
  },
};
/** 募集の締め切りが失敗する主催者。閉じて開き直すとエラーが消える。 */
export const CloseRecruitingFailed: Story = {
  name: '募集の締め切りに失敗',
  beforeEach: () => {
    mocked(updateSessionPhaseAction).mockResolvedValueOnce(
      err({ message: 'セッションの状態を変更できませんでした' }),
    );
  },
};
/** リンクを保存するときに、ログインが切れている主催者。 */
export const SaveLinkLoginExpired: Story = {
  name: 'リンクの保存でログイン切れ',
  beforeEach: () => {
    mocked(upsertLinkAction).mockResolvedValueOnce(
      err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
    );
  },
};
/** リンクの削除が失敗する主催者。閉じて開き直すとエラーが消える。 */
export const DeleteLinkFailed: Story = {
  name: 'リンクの削除に失敗',
  beforeEach: () => {
    mocked(deleteLinkAction).mockResolvedValueOnce(
      err({ message: 'リンクを削除できませんでした' }),
    );
  },
};
/** 申請の取り消しが失敗する承認待ちの人。閉じて開き直すとエラーが消える。 */
export const CancelApplicationFailed: Story = {
  ...AsPending,
  name: '申請の取り消しに失敗',
  beforeEach: () => {
    mocked(cancelApplicationAction).mockResolvedValueOnce(
      err({ message: '参加申請を取り消せませんでした' }),
    );
  },
};
/** 基本情報の編集で、シナリオの検索が最初の1回だけ失敗する主催者。再試行すると候補が出る。 */
export const ScenarioSearchFailed: Story = {
  name: 'シナリオの検索に失敗',
  beforeEach: () => {
    mocked(searchScenariosForSessionAction).mockResolvedValueOnce(
      err({ message: SCENARIO_SEARCH_FAILED_MESSAGE }),
    );
  },
};
/** 参加者の追加で、利用者の検索が最初の1回だけ失敗する主催者。再試行すると候補が出る。 */
export const MemberSearchFailed: Story = {
  name: '利用者の検索に失敗',
  beforeEach: () => {
    mocked(searchUsersAction).mockResolvedValueOnce(
      err({ message: MEMBER_SEARCH_FAILED_MESSAGE }),
    );
  },
};
/** URL を知っている人だけの募集の主催者。「メンバーを招待」の欄が出る。 */
export const LinkOnly: Story = {
  name: 'URLを知っている人だけ',
  args: {
    session: { ...DefaultContent.args.session, visibility: 'LINK_ONLY' },
  },
};
/** 招待の候補の読み込みが最初の1回だけ失敗する主催者。再試行すると候補が出る。 */
export const InviteCandidatesFailed: Story = {
  ...LinkOnly,
  name: '招待の候補の読み込みに失敗',
  beforeEach: () => {
    mocked(getInviteCandidatesAction).mockResolvedValueOnce(
      err({ message: INVITE_CANDIDATES_FAILED }),
    );
  },
};
/** 招待する人の検索が最初の1回だけ失敗する主催者。再試行すると候補が出る。 */
export const InviteSearchFailed: Story = {
  ...LinkOnly,
  name: '招待する人の検索に失敗',
  beforeEach: () => {
    mocked(searchUsersAction).mockResolvedValueOnce(
      err({ message: MEMBER_SEARCH_FAILED_MESSAGE }),
    );
  },
};
export const Empty: Story = { ...EmptyContent, name: '空' };
export const Preparation: Story = { ...PreparationContent, name: '準備中' };
/** ほかの主催者がチャンネルを作っている途中に開いた主催者。 */
export const ChannelsCreating: Story = {
  name: '準備中（チャンネルの作成中）',
  args: {
    ...PreparationContent.args,
    channelTemplate: mockCreatingTemplate,
  },
  beforeEach: () => {
    mocked(getChannelProgressAction).mockResolvedValue(ok('creating'));
  },
};
export const PreparationSeatsFull: Story = {
  name: '準備中（満席）',
  args: {
    ...PreparationContent.args,
    session: {
      ...PreparationContent.args.session,
      maxParticipantCount: 2,
      remainingSeatCount: 0,
    },
  },
};
/** 募集の再開が最初の1回だけ失敗する主催者。閉じて開き直すとエラーが消える。 */
export const ReopenRecruitingFailed: Story = {
  ...PreparationContent,
  name: '募集の再開に失敗',
  beforeEach: () => {
    mocked(updateSessionPhaseAction).mockResolvedValueOnce(
      err({ message: 'セッションの状態を変更できませんでした' }),
    );
  },
};
export const MultipleDates: Story = {
  ...MultipleDatesContent,
  name: '複数日程',
};
/** 日程の再調整が最初の1回だけ失敗する主催者。どちらの日程も開始時刻を過ぎている。 */
export const RescheduleFailed: Story = {
  ...MultipleDatesContent,
  name: '日程の再調整に失敗',
  beforeEach: () => {
    mocked(rescheduleSessionAction).mockResolvedValueOnce(
      err({ message: RESCHEDULE_FAILED_MESSAGE }),
    );
  },
};
export const InProgress: Story = { ...InProgressContent, name: '開催中' };
export const Completed: Story = { ...CompletedContent, name: '完了' };
export const Cancelled: Story = { ...CancelledContent, name: '中止' };

export const MobileParticipant: Story = {
  name: '参加者（スマホ）',
  ...AsParticipant,
  globals: Mobile.globals,
};
export const MobileGuest: Story = {
  name: 'ゲスト（スマホ）',
  ...AsGuest,
  globals: Mobile.globals,
};
export const MobilePending: Story = {
  name: '承認待ち（スマホ）',
  ...AsPending,
  globals: Mobile.globals,
};
export const MobileEmpty: Story = {
  name: '空（スマホ）',
  ...Empty,
  globals: Mobile.globals,
};
export const MobilePreparation: Story = {
  name: '準備中（スマホ）',
  ...Preparation,
  globals: Mobile.globals,
};
export const MobileMultipleDates: Story = {
  name: '複数日程（スマホ）',
  ...MultipleDates,
  globals: Mobile.globals,
};
export const MobileInProgress: Story = {
  name: '開催中（スマホ）',
  ...InProgress,
  globals: Mobile.globals,
};
export const MobileCompleted: Story = {
  name: '完了（スマホ）',
  ...Completed,
  globals: Mobile.globals,
};
export const MobileCancelled: Story = {
  name: '中止（スマホ）',
  ...Cancelled,
  globals: Mobile.globals,
};
export const Failed: Story = {
  name: '取得失敗',
  render: () => (
    <ErrorPage
      error={new Error('セッションを取得できませんでした')}
      retry={() => {}}
    />
  ),
};
export const MobileFailed: Story = {
  name: '取得失敗（スマホ）',
  ...Failed,
  globals: Mobile.globals,
};
