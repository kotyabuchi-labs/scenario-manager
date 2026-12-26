import { isNil } from 'ramda';

import { bindDiscovery } from './discoveryBindings';
import { discoverySchema } from './discoverySchema';
import {
  FEEDBACK_ELEMENT_CASES,
  FEEDBACK_ELEMENT_FIXTURE,
  feedbackElementCase,
} from './feedbackElementIsolatedPolicy';
import {
  NOTIFICATION_INBOX_CASES,
  NOTIFICATION_INBOX_FIXTURE,
  notificationInboxCase,
} from './notificationIsolatedPolicy';
import {
  SCENARIO_CREATE_CASES,
  SCENARIO_CREATE_FIXTURE,
  SCENARIO_CREATE_VARIANT,
  scenarioCreateCase,
} from './scenarioCreateIsolatedPolicy';
import {
  SESSION_DETAIL_CASES,
  SESSION_DETAIL_VARIANT,
  sessionDetailCase,
} from './sessionDetailIsolatedPolicy';
import {
  SESSION_JOURNEY_CASES,
  SESSION_JOURNEY_FIXTURE,
  sessionJourneyCase,
} from './sessionJourneyIsolatedPolicy';

import { isDeepStrictEqual } from 'node:util';

import type { Ledger } from '../../e2e/ledger/schema';
import type { DiscoveredTest } from './discoverySchema';

const PROJECTS = ['chromium', 'mobile-chrome'];
const APPLICATION_CASE = 'session-application-round-trip';
/** ログインが切れてから申請を送る case。申請は作られず、見ている側の利用者も使わない。PC だけで流す。 */
export const APPLICATION_SIGNED_OUT_CASE = 'session-application-signed-out';
const APPLICATION_SIGNED_OUT_PROJECT = 'chromium';
const APPLICATION_FIXTURE = 'session-application';
/** 参加者が保存したスケジュールを主催者が見る case。ほかの日程の case と、操作する立場が逆になる。 */
export const SCHEDULE_SUBMIT = {
  caseId: 'schedule-submit-persist',
  variant: 'submit',
  operator: 'confirmed-player',
  observer: 'creator-only',
} as const;
/** 主催者が日程の再調整を始め、参加者が出し直す case。 */
export const SCHEDULE_RESCHEDULE = {
  caseId: 'session-reschedule-persist',
  variant: 'reschedule',
  operator: 'creator-only',
  observer: 'confirmed-player',
} as const;
/** 再調整の case で、候補を作るために参加者と一緒にスケジュールを出し直す GM。 */
export const SCHEDULE_RESCHEDULE_COMPANION = 'keeper-only';
/** 日程の fixture で、立場と variant が1通りに決まる case。 */
const SCHEDULE_ROUND_TRIPS = [SCHEDULE_SUBMIT, SCHEDULE_RESCHEDULE];
const FEEDBACK_VOTE_CASE = 'feedback-vote-round-trip';
const FEEDBACK_VOTE_FIXTURE = 'feedback-vote';
const FEEDBACK_VOTE_RENDER_TARGETS = [
  'function:src/app/(main)/feedback/_components/VoteButton/VoteButton.tsx#VoteButton',
  'surface:081b495731149ccd3fe73b75aba763b89d36f11d0c1c0fa957b464cdb888ccd8',
];
const APPLICATION_ACTIONS = [
  'action:src/app/(main)/sessions/[id]/actions.ts#applyToSessionAction',
  'action:src/app/(main)/sessions/[id]/actions.ts#cancelApplicationAction',
];
const APPLICATION_RENDER_SURFACES = new Set([
  'surface:c874aebdc9ba82dbf38dac7811c644c4f07afcbb15affb8ad54373065714ef82',
  'surface:6daf1657e38e81d2547e0cb644e1fbf3ba9db78b2a959a1446143562b5bc5afd',
  'surface:bad4143e8a7d9719fed0e20c2242ff5bc2a09263a46cd2654e69926bbdcf50e0',
]);
const APPLICATION_SIGNED_OUT_CHECKS = [
  {
    target:
      'action:src/app/(main)/sessions/[id]/actions.ts#applyToSessionAction',
    aspect: 'authorization',
    layer: 'browser',
  },
];
/** 日程の fixture で、表示だけを確かめる case の操作に使える立場。 */
const READ_ONLY_OPERATORS = ['creator-only', 'keeper-only', 'confirmed-player'];
const control = (values: { type: string }[]) =>
  values.some(({ type }) => ['skip', 'fixme', 'fail'].includes(type));
type ScheduleExpectation = {
  test: DiscoveredTest;
  caseId: string;
  variant: string;
  binding: string;
  fixture:
    | 'schedule'
    | typeof APPLICATION_FIXTURE
    | typeof FEEDBACK_VOTE_FIXTURE
    | typeof FEEDBACK_ELEMENT_FIXTURE
    | typeof NOTIFICATION_INBOX_FIXTURE
    | typeof SCENARIO_CREATE_FIXTURE
    | typeof SESSION_JOURNEY_FIXTURE;
  operator: string;
  observer: string | undefined;
};
/** isolated の実行に割り当てた actor と variant が、fixture ごとの決まりに合うか。 */
const hasExpectedIsolatedActors = ({
  fixture,
  caseId,
  operator,
  observer,
  variant,
  isReadOnly,
}: {
  fixture: ScheduleExpectation['fixture'];
  caseId: string;
  operator: string | undefined;
  observer: string | undefined;
  variant: string;
  isReadOnly: boolean;
}) => {
  if (fixture === NOTIFICATION_INBOX_FIXTURE)
    return (
      operator === 'applicant' &&
      isNil(observer) &&
      variant === notificationInboxCase(caseId)?.variant
    );
  if (fixture === FEEDBACK_ELEMENT_FIXTURE)
    return isDeepStrictEqual(
      { variant, operator, observer },
      { observer: undefined, ...feedbackElementCase(caseId) },
    );
  if (fixture === SCENARIO_CREATE_FIXTURE)
    return (
      operator === 'creator-only' &&
      isNil(observer) &&
      variant === SCENARIO_CREATE_VARIANT
    );
  if (fixture === SESSION_JOURNEY_FIXTURE)
    return isDeepStrictEqual(
      { caseId, variant, operator, observer },
      sessionJourneyCase(caseId),
    );
  const detail = sessionDetailCase(caseId);
  if (!isNil(detail))
    return (
      operator === detail.operator &&
      observer === detail.observer &&
      variant === SESSION_DETAIL_VARIANT
    );
  if (caseId === APPLICATION_SIGNED_OUT_CASE)
    return (
      operator === 'applicant' && isNil(observer) && variant === 'signed-out'
    );
  if (fixture === APPLICATION_FIXTURE)
    return (
      operator === 'applicant' &&
      observer === 'creator-only' &&
      variant === 'applicant'
    );
  if (fixture === FEEDBACK_VOTE_FIXTURE)
    return operator === 'outsider' && isNil(observer) && variant === 'voter';
  const roundTrip = SCHEDULE_ROUND_TRIPS.find((item) => item.caseId === caseId);
  if (!isNil(roundTrip))
    return isDeepStrictEqual(
      { caseId, variant, operator, observer },
      roundTrip,
    );
  return (
    (isReadOnly
      ? READ_ONLY_OPERATORS.includes(operator ?? '')
      : ['creator-only', 'keeper-only'].includes(operator ?? '')) &&
    (isNil(observer) ||
      (observer === 'confirmed-player' && operator !== observer)) &&
    (caseId !== 'schedule-confirm-persist' || !isNil(observer))
  );
};

/** case の ID から、使うべき fixture の種類を決める。 */
const isolatedFixtureOf = (caseId: string): ScheduleExpectation['fixture'] => {
  if (
    [APPLICATION_CASE, APPLICATION_SIGNED_OUT_CASE].includes(caseId) ||
    !isNil(sessionDetailCase(caseId))
  )
    return APPLICATION_FIXTURE;
  if (caseId === FEEDBACK_VOTE_CASE) return FEEDBACK_VOTE_FIXTURE;
  if (!isNil(notificationInboxCase(caseId))) return NOTIFICATION_INBOX_FIXTURE;
  if (!isNil(feedbackElementCase(caseId))) return FEEDBACK_ELEMENT_FIXTURE;
  if (!isNil(scenarioCreateCase(caseId))) return SCENARIO_CREATE_FIXTURE;
  if (!isNil(sessionJourneyCase(caseId))) return SESSION_JOURNEY_FIXTURE;
  return 'schedule';
};

/** isolatedの実登録と照合し、日程4条件と申請・投票の両projectを必須にする。 */
export const createScheduleExpectations = (
  ledger: Ledger,
  input: unknown,
): ScheduleExpectation[] => {
  const discovery = discoverySchema.parse(input);
  if (
    discovery.profile !== 'isolated' ||
    discovery.errors.length > 0 ||
    discovery.projects.length !== 2 ||
    PROJECTS.some(
      (name) =>
        discovery.projects.filter(
          (project) =>
            project.name === name &&
            project.repeatEach === 1 &&
            project.dependencies.length === 0,
        ).length !== 1,
    )
  )
    throw new Error('isolatedの列挙設定が一致しません。');
  const { registrations, issues } = bindDiscovery(ledger, [discovery]);
  if (issues.length > 0) throw new Error('isolated caseの登録対応が不正です。');
  const cases = ledger.scenarios
    .flatMap(({ cases }) => cases)
    .filter(
      (item) =>
        item.layer === 'browser' &&
        item.executions.some(({ profile }) => profile === 'isolated'),
    );
  const expected: ScheduleExpectation[] = [];
  for (const item of cases.filter(({ status }) => status === 'implemented')) {
    const fixture = isolatedFixtureOf(item.caseId);
    if (item.fixture !== fixture)
      throw new Error('isolated caseのfixtureが一致しません。');
    if (
      item.caseId === APPLICATION_SIGNED_OUT_CASE &&
      (!isDeepStrictEqual(item.testBindings, ['main']) ||
        !isDeepStrictEqual(item.roles, ['operator']) ||
        !isDeepStrictEqual(item.checks, APPLICATION_SIGNED_OUT_CHECKS))
    )
      throw new Error('ログインが切れた参加申請の検証が不足しています。');
    if (
      item.caseId === APPLICATION_CASE &&
      (!isDeepStrictEqual(item.testBindings, ['main']) ||
        !isDeepStrictEqual([...item.roles].sort(), ['observer', 'operator']) ||
        item.executions.length !== PROJECTS.length ||
        item.checks.filter(({ aspect }) => aspect === 'persist').length !==
          APPLICATION_ACTIONS.length ||
        new Set(item.checks.map(({ target }) => target)).size !==
          item.checks.length ||
        item.checks.some(
          ({ target, aspect, layer }) =>
            aspect !== 'persist' &&
            (aspect !== 'render' ||
              layer !== 'browser' ||
              !APPLICATION_RENDER_SURFACES.has(target)),
        ) ||
        APPLICATION_ACTIONS.some(
          (target) =>
            !item.checks.some(
              (check) =>
                check.target === target &&
                check.aspect === 'persist' &&
                check.layer === 'browser',
            ),
        ))
    )
      throw new Error('参加申請の登録条件または永続化の検証が不足しています。');
    if (
      fixture === FEEDBACK_VOTE_FIXTURE &&
      (!isDeepStrictEqual(item.testBindings, ['main']) ||
        !isDeepStrictEqual(item.roles, ['operator']) ||
        item.executions.length !== PROJECTS.length ||
        PROJECTS.some(
          (project) =>
            item.executions.filter(
              (execution) =>
                execution.profile === 'isolated' &&
                execution.project === project,
            ).length !== 1,
        ) ||
        item.checks.length !== FEEDBACK_VOTE_RENDER_TARGETS.length ||
        FEEDBACK_VOTE_RENDER_TARGETS.some(
          (target) =>
            !item.checks.some(
              (check) =>
                check.target === target &&
                check.aspect === 'render' &&
                check.layer === 'browser',
            ),
        ))
    )
      throw new Error('投票の両端末の登録または表示の検証が不足しています。');
    // 表示だけを確かめる case は、日程を変えないので参加者の立場でも開ける
    const isReadOnly =
      item.checks.length > 0 &&
      item.checks.every(({ aspect }) => aspect === 'render');
    for (const execution of item.executions.filter(
      ({ profile }) => profile === 'isolated',
    )) {
      const operator = execution.actorBindings.find(
        ({ role }) => role === 'operator',
      )?.actor;
      const observer = execution.actorBindings.find(
        ({ role }) => role === 'observer',
      )?.actor;
      const hasExpectedActors = hasExpectedIsolatedActors({
        fixture,
        caseId: item.caseId,
        operator,
        observer,
        variant: execution.variant,
        isReadOnly,
      });
      if (
        !hasExpectedActors ||
        execution.actorBindings.length !== (isNil(observer) ? 1 : 2) ||
        execution.runtime !== 'next-production'
      )
        throw new Error('isolatedの実actor条件が不正です。');
      for (const binding of item.testBindings) {
        const matches = registrations.filter(
          (registration) =>
            registration.caseId === item.caseId &&
            registration.binding === binding &&
            isDeepStrictEqual(registration.execution, execution),
        );
        const match = matches[0];
        const test = discovery.tests.find(
          ({ testId }) =>
            match?.testId === JSON.stringify(['isolated', testId]),
        );
        if (
          matches.length !== 1 ||
          isNil(match) ||
          isNil(test) ||
          match.repeatEach !== 1 ||
          test.repeatEachIndex !== 0 ||
          test.isSetup ||
          test.expectedStatus !== 'passed' ||
          control(test.annotations) ||
          isNil(operator)
        )
          throw new Error('isolatedの必須登録が欠落または実行不能です。');
        expected.push({
          test,
          caseId: item.caseId,
          variant: execution.variant,
          binding,
          fixture,
          operator,
          observer,
        });
      }
    }
  }
  if (
    expected.length !== discovery.tests.length ||
    new Set(expected.map(({ test }) => test.testId)).size !== expected.length
  )
    throw new Error('isolatedの列挙に未知・重複・planned登録があります。');
  for (const project of PROJECTS) {
    for (const variant of ['creator-only', 'keeper-only']) {
      if (
        expected.filter(
          (entry) =>
            entry.caseId === 'schedule-confirm-persist' &&
            entry.variant === variant &&
            entry.operator === variant &&
            entry.test.project === project &&
            entry.binding === 'main',
        ).length !== 1
      )
        throw new Error('日程確定の必要4条件が不足しています。');
    }
    for (const { caseId } of SCHEDULE_ROUND_TRIPS)
      if (
        expected.filter(
          (entry) =>
            entry.caseId === caseId &&
            entry.fixture === 'schedule' &&
            entry.test.project === project &&
            entry.binding === 'main',
        ).length !== 1
      )
        throw new Error(
          'スケジュールの提出と再調整の必要2条件が不足しています。',
        );
    if (
      expected.filter(
        (entry) =>
          entry.caseId === APPLICATION_CASE && entry.test.project === project,
      ).length !== 1
    )
      throw new Error('参加申請の必要2条件が不足しています。');
    if (
      expected.filter(
        (entry) =>
          entry.caseId === APPLICATION_SIGNED_OUT_CASE &&
          entry.test.project === project,
      ).length !== (project === APPLICATION_SIGNED_OUT_PROJECT ? 1 : 0)
    )
      throw new Error('ログインが切れた参加申請の必要条件が一致しません。');
    if (
      expected.filter(
        (entry) =>
          entry.caseId === FEEDBACK_VOTE_CASE &&
          entry.fixture === FEEDBACK_VOTE_FIXTURE &&
          entry.test.project === project &&
          entry.binding === 'main' &&
          entry.variant === 'voter' &&
          entry.operator === 'outsider',
      ).length !== 1
    )
      throw new Error('投票の必要2条件が不足しています。');
    // 流す構成では1件、流さない構成（PC だけ・スマホだけ）では0件を必須にする
    for (const [caseId, definition] of Object.entries(
      NOTIFICATION_INBOX_CASES,
    )) {
      const { variant } = definition;
      const projects: readonly string[] = definition.projects ?? PROJECTS;
      if (
        expected.filter(
          (entry) =>
            entry.caseId === caseId &&
            entry.fixture === NOTIFICATION_INBOX_FIXTURE &&
            entry.test.project === project &&
            entry.binding === 'main' &&
            entry.variant === variant &&
            entry.operator === 'applicant',
        ).length !== (projects.includes(project) ? 1 : 0)
      )
        throw new Error('通知の受け手のcaseの必要条件が不足しています。');
    }
    for (const caseId of Object.keys(FEEDBACK_ELEMENT_CASES))
      if (
        expected.filter(
          (entry) =>
            entry.caseId === caseId &&
            entry.fixture === FEEDBACK_ELEMENT_FIXTURE &&
            entry.test.project === project &&
            entry.binding === 'main',
        ).length !== 1
      )
        throw new Error('要素つきの投稿のcaseの必要条件が不足しています。');
    for (const caseId of Object.keys(SCENARIO_CREATE_CASES))
      if (
        expected.filter(
          (entry) =>
            entry.caseId === caseId &&
            entry.fixture === SCENARIO_CREATE_FIXTURE &&
            entry.test.project === project &&
            entry.binding === 'main',
        ).length !== 1
      )
        throw new Error('シナリオの登録のcaseの必要条件が不足しています。');
    for (const caseId of Object.keys(SESSION_DETAIL_CASES))
      if (
        expected.filter(
          (entry) =>
            entry.caseId === caseId &&
            entry.fixture === APPLICATION_FIXTURE &&
            entry.test.project === project &&
            entry.binding === 'main',
        ).length !== 1
      )
        throw new Error('セッション詳細のcaseの必要条件が不足しています。');
    for (const { caseId } of SESSION_JOURNEY_CASES)
      if (
        expected.filter(
          (entry) =>
            entry.caseId === caseId &&
            entry.test.project === project &&
            entry.binding === 'main',
        ).length !== 1
      )
        throw new Error('通しの流れのcaseの必要条件が不足しています。');
  }
  return expected;
};
export type { ScheduleExpectation };
