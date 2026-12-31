'use client';

import { useMemo, useRef, useState } from 'react';
import {
  type FieldErrors,
  FormProvider,
  useForm,
  useWatch,
} from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { isNil } from 'ramda';

import { creationSections } from '../creationSections';
import {
  type SessionFormInput,
  type SessionFormValues,
  sessionFormSchema,
} from '../schema';
import { BasicInfoSection } from './BasicInfoSection';
import { OtherSection } from './OtherSection';
import { ParticipantsSection } from './ParticipantsSection';
import { ScenarioSelectSection } from './ScenarioSelectSection';
import { SessionCreationSidebar } from './SessionCreationSidebar';
import { SessionRecruitmentPreview } from './SessionRecruitmentPreview';
import { SessionSubmitBar } from './SessionSubmitBar';

import { creationLayout } from '@/components/blocks/CreationLayout';
import { ScrollArea } from '@/components/elements/scroll-area';
import { DEFAULT_TEMPLATE_ID } from '@/lib/channelTemplates/presets';
import { availableTemplateId } from '@/lib/channelTemplates/templateChoices';

import type { OwnChannelTemplate } from '@/lib/channelTemplates/templateChoices';
import type { UserSummary } from '../../memberSearch/actions';
import type { ScenarioSummary, SystemSummary } from '../interface';
import type { SessionDraft } from '../sessionDraft';

type SessionFormProps = {
  /** selection は、ID だけの値に対応する表示の情報 */
  onSubmit?: (
    data: SessionFormValues,
    selection: Pick<SessionDraft, 'scenario' | 'members'>,
  ) => void;
  /** 入力済みの状態で始めるための初期値。シナリオは initialScenario で渡す。 */
  defaultValues?: Partial<Omit<SessionFormInput, 'scenarioId'>> | undefined;
  isSubmitting?: boolean;
  errors?: FieldErrors<SessionFormInput>;
  systems: SystemSummary[];
  /** 自分のチャンネル構成のテンプレート。取得できなければ null */
  ownTemplates: OwnChannelTemplate[] | null;
  currentUserId?: string | undefined;
  creatorName?: string;
  initialScenario?: ScenarioSummary | undefined;
  /** defaultValues の招待した人の表示の情報 */
  initialMembers?: UserSummary[] | undefined;
};

const validateSessionForm = zodResolver(sessionFormSchema);

export const SessionForm = ({
  onSubmit,
  defaultValues,
  isSubmitting = false,
  errors: externalErrors,
  systems,
  ownTemplates,
  currentUserId,
  creatorName = '',
  initialScenario,
  initialMembers = [],
}: SessionFormProps) => {
  const formMethod = useForm<SessionFormInput>({
    // 「スケジュール調整」の間は、隠れている日時の誤りで作成を止めない
    resolver: (values, context, options) =>
      validateSessionForm(
        values.scheduleType === 'specify'
          ? values
          : { ...values, scheduleCandidates: [] },
        context,
        options,
      ),
    defaultValues: {
      sessionName: defaultValues?.sessionName ?? '',
      sessionDescription: defaultValues?.sessionDescription ?? '',
      scenarioId: initialScenario?.scenarioId ?? null,
      scheduledAt: defaultValues?.scheduledAt ?? null,
      scheduleCandidates: defaultValues?.scheduleCandidates ?? [],
      recruitedPlayerCount: defaultValues?.recruitedPlayerCount ?? 0,
      tools: defaultValues?.tools ?? null,
      isBeginnerFriendly: defaultValues?.isBeginnerFriendly ?? false,
      visibility: defaultValues?.visibility ?? 'PUBLIC',
      scheduleType: defaultValues?.scheduleType ?? 'later',
      creatorParticipantType: defaultValues?.creatorParticipantType ?? 'KEEPER',
      invitedMembers: defaultValues?.invitedMembers ?? [],
      channelTemplateId:
        defaultValues?.channelTemplateId ?? DEFAULT_TEMPLATE_ID,
    },
  });
  const { handleSubmit, control, setValue, formState } = formMethod;

  const scrollViewportRef = useRef<HTMLDivElement>(null);
  // 表示用の情報を保持し、選択の有無と ID は RHF の値で判断する。
  const [scenarioDetails, setScenarioDetails] = useState(initialScenario);
  const [memberUsers, setMemberUsers] = useState(initialMembers);
  const scenarioId = useWatch({ name: 'scenarioId', control });
  const selectedScenario =
    scenarioDetails?.scenarioId === scenarioId
      ? (scenarioDetails ?? null)
      : null;

  const invitedMembers = useWatch({ name: 'invitedMembers', control }) ?? [];
  const creatorParticipantType =
    useWatch({ name: 'creatorParticipantType', control }) ?? 'KEEPER';
  const invitedMembersWithCreator = useMemo(() => {
    const merged = [...invitedMembers];
    if (currentUserId) {
      merged.unshift({
        userId: currentUserId,
        participantType: creatorParticipantType,
      });
    }
    const seen = new Set<string>();
    return merged.filter((member) => {
      if (seen.has(member.userId)) return false;
      seen.add(member.userId);
      return true;
    });
  }, [creatorParticipantType, currentUserId, invitedMembers]);

  const chosenTemplateId =
    useWatch({ name: 'channelTemplateId', control }) ?? DEFAULT_TEMPLATE_ID;
  // 一覧を取得できていないときは、選んだものが残っているか分からないので変えない
  const channelTemplateId = isNil(ownTemplates)
    ? chosenTemplateId
    : availableTemplateId(chosenTemplateId, ownTemplates);

  const handleScenarioSelect = (scenario: ScenarioSummary | null) => {
    setValue('scenarioId', scenario?.scenarioId ?? null, { shouldDirty: true });
    setScenarioDetails(scenario ?? undefined);
  };

  const onFormSubmit = (data: SessionFormInput) => {
    const scheduleCandidates =
      data.scheduleType === 'specify'
        ? (data.scheduleCandidates ?? []).filter(
            (candidate) => candidate.from.trim() !== '',
          )
        : [];
    const scheduledAt =
      data.scheduleType === 'later'
        ? null
        : scheduleCandidates.length > 0
          ? scheduleCandidates.reduce<string | null>((min, candidate) => {
              const current = candidate.from;
              if (!min) return current;
              // biome-ignore lint/plugin: どちらも同じ読み方で前後を比べるだけで、9時間のずれは起きない。書き換えると、この操作の台帳に管理者の承認が要る
              return new Date(current) < new Date(min) ? current : min;
            }, null)
          : data.scheduledAt || null;
    const normalizedData: SessionFormValues = {
      sessionName: data.sessionName,
      sessionDescription: data.sessionDescription,
      scenarioId: data.scenarioId || null,
      scheduledAt,
      scheduleCandidates,
      recruitedPlayerCount: data.recruitedPlayerCount ?? null,
      tools: data.tools || null,
      isBeginnerFriendly: data.isBeginnerFriendly ?? false,
      visibility: data.visibility ?? 'PUBLIC',
      invitedMembers: data.invitedMembers ?? [],
      scheduleType: data.scheduleType ?? 'later',
      creatorParticipantType: data.creatorParticipantType ?? 'KEEPER',
      channelTemplateId,
    };
    onSubmit?.(normalizedData, {
      scenario: selectedScenario,
      members: memberUsers.filter(({ user_id }) =>
        normalizedData.invitedMembers.some(({ userId }) => userId === user_id),
      ),
    });
  };

  return (
    <FormProvider {...formMethod}>
      <div className={creationLayout.creationShell}>
        <div className={creationLayout.creationGrid}>
          <SessionCreationSidebar scrollViewportRef={scrollViewportRef} />
          <div className={creationLayout.creationWorkspaceSurface}>
            <form
              className={creationLayout.creationWorkspace}
              aria-labelledby="create-session-title"
              onSubmit={handleSubmit(onFormSubmit)}
            >
              <ScrollArea
                className={creationLayout.creationScrollArea}
                viewportClassName={creationLayout.creationScrollViewport}
                viewportRef={scrollViewportRef}
                scrollbar="hidden"
              >
                <div className={creationLayout.creationSections}>
                  {/* サーバー側エラーを優先し、なければクライアント側の検証結果を表示する。 */}
                  <BasicInfoSection
                    id={creationSections.basic.id}
                    errors={externalErrors ?? formState.errors}
                  />
                  <ScenarioSelectSection
                    id={creationSections.scenario.id}
                    systems={systems}
                    selectedScenario={selectedScenario}
                    onSelect={handleScenarioSelect}
                    invitedMembers={invitedMembersWithCreator}
                  />
                  <ParticipantsSection
                    id={creationSections.participants.id}
                    memberUsers={memberUsers}
                    onMemberAdd={(user) =>
                      setMemberUsers((current) => [
                        ...current.filter(
                          ({ user_id }) => user_id !== user.user_id,
                        ),
                        user,
                      ])
                    }
                  />
                  <OtherSection
                    id={creationSections.settings.id}
                    ownTemplates={ownTemplates}
                  />
                </div>
              </ScrollArea>
              <SessionSubmitBar isSubmitting={isSubmitting} />
              <SessionRecruitmentPreview
                scenario={selectedScenario}
                creatorName={creatorName}
                currentUserId={currentUserId}
                memberUsers={memberUsers}
              />
            </form>
          </div>
        </div>
      </div>
    </FormProvider>
  );
};
