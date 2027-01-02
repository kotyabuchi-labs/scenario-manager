'use client';

import { useId, useOptimistic, useState, useTransition } from 'react';
import { PencilSimple } from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { isNil } from 'ramda';

import { updateBasicInfoAction } from '../../actions';
import {
  type BasicInfoDraft,
  parseBasicInfoDraft,
} from '../../sessionFormDrafts';
import * as styles from '../../styles';
import { InviteCard } from '../InviteCard';
import { BasicInfoEditForm } from './BasicInfoEditForm';
import { useFocusOnClose } from './useFocusOnClose';

import { Button } from '@/components/elements/button/button';
import {
  ParticipantTypes,
  SessionPhases,
  SessionVisibilities,
} from '@/db/enum';
import { useFormDraft } from '@/hooks/useFormDraft';
import { formatDateJst } from '@/lib/formatters';
import { WITHDRAWN_USER_NAME } from '@/lib/withdrawnUser';
import { underlineLabel } from '@/styles/interaction';

import type { ReactNode } from 'react';
import type { ScenarioSystem, SessionDetailView } from '../../../interface';
import type { SessionBasicInfoValues } from '../../schema';

const CHANGED_NOTE =
  '基本情報はその間に変わっています。確かめてから保存してください';

type BasicInfoSectionProps = {
  /** 変わるたびに編集を開き、参加上限の人数にフォーカスする */
  capacityEditKey?: number;
  session: SessionDetailView;
  onUpdate?: typeof updateBasicInfoAction;
  showEditButton?: boolean;
  systems?: ScenarioSystem[];
  sectionPrefix?: string;
  onOptimisticUpdate?: (info: SessionBasicInfoValues) => void;
};

export const BasicInfoSection = ({
  capacityEditKey = 0,
  session,
  onUpdate = updateBasicInfoAction,
  showEditButton = false,
  systems = [],
  sectionPrefix,
  onOptimisticUpdate,
}: BasicInfoSectionProps) => {
  const router = useRouter();
  const [isReloading, startReload] = useTransition();
  const [isEditing, setIsEditing] = useState(false);
  const editButtonRef = useFocusOnClose(isEditing);
  const [capacityFocusKey, setCapacityFocusKey] = useState(0);
  const [openedCapacityEditKey, setOpenedCapacityEditKey] =
    useState(capacityEditKey);
  if (capacityEditKey !== openedCapacityEditKey) {
    setOpenedCapacityEditKey(capacityEditKey);
    setIsEditing(true);
    setCapacityFocusKey(capacityEditKey);
  }
  const [draft, setDraft] = useState<BasicInfoDraft>();
  const { keepDraftForLogin, removeDraft } = useFormDraft({
    name: `session-basic-info:${session.gameSessionId}`,
    parse: parseBasicInfoDraft,
    getNote: ({ updatedAt }) =>
      updatedAt === session.updatedAt ? undefined : CHANGED_NOTE,
    onRestore: (restored) => {
      setDraft(restored);
      setIsEditing(true);
    },
  });
  /** 編集を閉じる。戻した入力は、次に開いたときには使わない */
  const closeEditing = () => {
    setIsEditing(false);
    setCapacityFocusKey(0);
    setDraft(undefined);
  };
  /** 保存の間だけ true。フォームの transition が終わると戻る */
  const [isSaving, setIsSaving] = useOptimistic(false);
  const titleId = useId();
  const descriptionTitleId = useId();
  const initialInfo: SessionBasicInfoValues = {
    sessionName: session.sessionName,
    sessionDescription: session.sessionDescription,
    maxParticipantCount: session.maxParticipantCount,
    isBeginnerFriendly: session.isBeginnerFriendly,
    visibility: session.visibility,
    scenarioId: session.scenario?.scenarioId ?? null,
  };
  const [optimisticInfo, setOptimisticInfo] = useOptimistic(initialInfo);
  const scenarioName = session.scenario?.name ?? '未設定';
  const [shownScenarioName, setShownScenarioName] = useOptimistic(scenarioName);
  const isScenarioChanged =
    optimisticInfo.scenarioId !== initialInfo.scenarioId;
  const canEditScenario =
    showEditButton &&
    (session.sessionPhase === 'RECRUITING' ||
      session.sessionPhase === 'PREPARATION');
  const keeper = session.keeper;
  const keeperParticipant = session.participants.find(
    ({ userId }) => userId === keeper?.userId,
  );
  const canInvite =
    showEditButton &&
    session.sessionPhase === SessionPhases.RECRUITING.value &&
    optimisticInfo.visibility === SessionVisibilities.LINK_ONLY.value;
  const items: [string, ReactNode][] = [
    [
      'シナリオ',
      isNil(optimisticInfo.scenarioId) ? (
        shownScenarioName
      ) : (
        <Link
          key="scenario"
          href={`/scenarios/${optimisticInfo.scenarioId}`}
          className={styles.detailScenarioLink}
        >
          {shownScenarioName}
        </Link>
      ),
    ],
    // 選び直したシナリオのシステムは、保存が終わるまで分からない
    ...(isScenarioChanged
      ? []
      : ([['システム', session.scenario?.system?.name ?? '未設定']] satisfies [
          string,
          ReactNode,
        ][])),
    [
      '最大人数',
      optimisticInfo.maxParticipantCount === 0
        ? '制限なし'
        : `${optimisticInfo.maxParticipantCount}人（${ParticipantTypes.PLAYER.shortLabel}）`,
    ],
    ['公開範囲', SessionVisibilities[optimisticInfo.visibility].label],
    [
      ParticipantTypes.KEEPER.shortLabel,
      isNil(keeper)
        ? '未設定'
        : (keeperParticipant?.user?.nickname ??
          keeper.userName ??
          WITHDRAWN_USER_NAME),
    ],
    ['作成日', formatDateJst(session.createdAt)],
  ];

  return (
    <>
      <section
        id={sectionPrefix ? `${sectionPrefix}-basic` : undefined}
        aria-labelledby={titleId}
        className={styles.detailSection}
      >
        <div className={styles.sectionHeadingRow}>
          <h2 id={titleId} className={styles.sectionTitle}>
            基本情報
          </h2>
          {showEditButton && !isEditing && (
            <Button
              ref={editButtonRef}
              type="button"
              size="xs"
              variant="subtle"
              status="secondary"
              className={styles.sectionAction}
              prefix={<PencilSimple size={16} aria-hidden="true" />}
              aria-label="基本情報を編集"
              onClick={() => setIsEditing(true)}
            >
              <span className={underlineLabel}>編集</span>
            </Button>
          )}
        </div>
        {isEditing ? (
          <BasicInfoEditForm
            sessionId={session.gameSessionId}
            initialValues={optimisticInfo}
            expectedUpdatedAt={session.updatedAt}
            onUpdate={onUpdate}
            draft={draft}
            onLoginExpired={(expired, finalFocusRef) =>
              keepDraftForLogin(
                '基本情報を保存できませんでした',
                expired,
                finalFocusRef,
              )
            }
            onSaved={() => {
              removeDraft();
              closeEditing();
            }}
            onCancel={closeEditing}
            onReload={() =>
              // 最新の内容が届いてから閉じる。先に閉じると、古い内容のまま編集を開き直せる
              startReload(() => {
                router.refresh();
                closeEditing();
              })
            }
            isReloading={isReloading}
            onOptimisticUpdate={(values, name) => {
              setIsSaving(true);
              setOptimisticInfo(values);
              setShownScenarioName(isNil(values.scenarioId) ? '未設定' : name);
              onOptimisticUpdate?.(values);
            }}
            scenario={session.scenario}
            systems={canEditScenario ? systems : undefined}
            capacityFocusKey={capacityFocusKey}
          />
        ) : null}
        {(!isEditing || isSaving) && (
          <dl className={styles.info_details}>
            {items.map(([label, value]) => (
              <div key={label} className={styles.info_detailItem}>
                <dt className={styles.info_detailLabel}>{label}</dt>
                <dd className={styles.info_valueText}>{value}</dd>
              </div>
            ))}
          </dl>
        )}
        {canInvite && !isEditing && (
          <InviteCard
            sessionId={session.gameSessionId}
            participants={session.participants}
            organizerIds={session.managerIds}
          />
        )}
      </section>
      {optimisticInfo.sessionDescription && (
        <section
          id={sectionPrefix ? `${sectionPrefix}-description` : undefined}
          aria-labelledby={descriptionTitleId}
          className={styles.detailSection}
        >
          <h2 id={descriptionTitleId} className={styles.sectionTitle}>
            募集内容
          </h2>
          <p className={styles.basicInfo_description}>
            {optimisticInfo.sessionDescription}
          </p>
        </section>
      )}
    </>
  );
};

export type { BasicInfoSectionProps };
