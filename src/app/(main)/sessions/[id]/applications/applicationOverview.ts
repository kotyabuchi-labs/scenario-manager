import type {
  ApplicationSessionSummary,
  ApplicationWithUser,
} from './interface';
import type { ApplicationSearchParams } from './searchParams';

type OptimisticStatus = 'CONFIRMED' | 'REJECTED';
type EffectiveStatus = ApplicationWithUser['participantStatus'] | 'REJECTED';

type ApplicationListItem = {
  application: ApplicationWithUser;
  optimisticStatus: OptimisticStatus | undefined;
  /** 絞り込みに合っていて表示するか。false でも通信中の申請は失敗の表示のために残す */
  isVisible: boolean;
};

const getDisplayName = ({ user }: ApplicationWithUser) =>
  user.nickname || user.userName;

const matchesStatus = (
  status: ApplicationSearchParams['status'],
  participantStatus: EffectiveStatus,
) =>
  status === 'all'
    ? participantStatus !== 'REJECTED'
    : (status === 'pending' && participantStatus === 'PENDING') ||
      (status === 'confirmed' && participantStatus === 'CONFIRMED');

const matchesQuery = ({ user }: ApplicationWithUser, query: string) =>
  user.userName.toLowerCase().includes(query) ||
  (user.nickname ?? '').toLowerCase().includes(query);

type SeatSummary = Pick<
  ApplicationSessionSummary,
  'maxParticipantCount' | 'remainingSeatCount'
>;

/**
 * 楽観的な承認・拒否を反映して、件数・席・一覧を組み立てる。
 * 拒否した申請は一覧と件数から外す（サーバーでは行ごと消える）。
 */
export const getApplicationOverview = (
  applications: readonly ApplicationWithUser[],
  optimisticStatuses: ReadonlyMap<string, OptimisticStatus>,
  { status, sort, q }: ApplicationSearchParams,
  { maxParticipantCount, remainingSeatCount }: SeatSummary,
) => {
  const counts = { all: 0, pending: 0, confirmed: 0 };
  const pendingUserIds: string[] = [];
  let optimisticPlayerApprovals = 0;
  let confirmedPlayerCount = 0;
  let spectatorCount = 0;
  const query = q.trim().toLowerCase();
  const items: ApplicationListItem[] = [];

  for (const application of applications) {
    const optimisticStatus = optimisticStatuses.get(application.userId);
    const effectiveStatus: EffectiveStatus =
      optimisticStatus ?? application.participantStatus;

    if (effectiveStatus !== 'REJECTED') counts.all += 1;
    if (effectiveStatus === 'PENDING') {
      counts.pending += 1;
      pendingUserIds.push(application.userId);
    }
    if (effectiveStatus === 'CONFIRMED') {
      counts.confirmed += 1;
      if (application.participantType === 'SPECTATOR') spectatorCount += 1;
      if (application.participantType === 'PLAYER') {
        confirmedPlayerCount += 1;
        if (application.participantStatus === 'PENDING') {
          optimisticPlayerApprovals += 1;
        }
      }
    }

    if (!matchesQuery(application, query)) continue;
    const isVisible = matchesStatus(status, effectiveStatus);
    // 通信中に絞り込みから外れた申請も、失敗したときにエラーを出せるよう残す。
    if (isVisible || matchesStatus(status, application.participantStatus)) {
      items.push({ application, optimisticStatus, isVisible });
    }
  }

  items.sort(({ application: a }, { application: b }) => {
    if (sort === 'name') {
      return getDisplayName(a).localeCompare(getDisplayName(b), 'ja');
    }
    const aTime = a.appliedAt ?? '';
    const bTime = b.appliedAt ?? '';
    return sort === 'newest'
      ? bTime.localeCompare(aTime)
      : aTime.localeCompare(bTime);
  });

  // 上限なし（0）では DB が残席を数えないため、承認済みのプレイヤーを数える。
  // 残席の値が上限と食い違っても、使用席数が負にならないよう下限を切る。
  const occupied =
    maxParticipantCount === 0
      ? confirmedPlayerCount
      : Math.max(
          0,
          maxParticipantCount - remainingSeatCount + optimisticPlayerApprovals,
        );

  return {
    counts,
    /** 絞り込みにかかわらず、承認待ちの全員（一括拒否の対象） */
    pendingUserIds,
    items,
    visibleCount: items.filter(({ isVisible }) => isVisible).length,
    occupied,
    isPlayerSeatFull:
      maxParticipantCount > 0 && occupied >= maxParticipantCount,
    spectatorCount,
  };
};

/**
 * 応答を待っている承認も反映した、今の GM を返す。
 * GM の枠の承認を続けて送ると、先に承認した人が入れ替わる。
 */
export const getExpectedKeeper = (
  applications: readonly ApplicationWithUser[],
  optimisticStatuses: ReadonlyMap<string, OptimisticStatus>,
  keeper: ApplicationSessionSummary['keeper'],
): ApplicationSessionSummary['keeper'] => {
  const approved = [...optimisticStatuses]
    .flatMap(([approvedId, optimisticStatus]) =>
      optimisticStatus === 'CONFIRMED'
        ? applications.filter(
            ({ userId, participantType }) =>
              userId === approvedId && participantType === 'KEEPER',
          )
        : [],
    )
    .at(-1);
  return approved?.user ?? keeper;
};

export type { ApplicationListItem, OptimisticStatus };
