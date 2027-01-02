import { test as base } from '@playwright/test';
import { isNil } from 'ramda';

import { readEnvironmentCredentials } from '../../scripts/e2e/environmentCredentials';
import { DESKTOP_DEVICE, MOBILE_DEVICE } from '../devices';
import { tokyoTime } from '../helpers/session-journey';
import { ISOLATED_BASE_URL } from '../isolatedRuntime';
import {
  createApplicationActors,
  createCaseActors,
  createFeedbackElementActors,
  createFeedbackVoteActors,
  createNotificationInboxActors,
  createScenarioCreateActors,
  createSessionJourneyActors,
} from './actors';
import { closeActorContexts } from './closeActorContexts';
import { createFeedbackElementFixture } from './feedbackElement';
import { createFeedbackVoteFixture } from './feedbackVote';
import { cleanupFixture } from './fixtureCleanup';
import { createFixtureJournal } from './fixtureManifest';
import { createNotificationInboxFixture } from './notificationInbox';
import { createScenarioCreateFixture } from './scenarioCreate';
import { createSessionApplicationFixture } from './sessionApplication';
import { createSessionJourneyFixture } from './sessionJourney';
import { createSessionFixture } from './sessions';

import type { BrowserContext } from '@playwright/test';
import type { FixtureConnection } from '../../scripts/e2e/environmentCredentials';
import type { CaseActors } from './actors';
import type { FixtureJournal } from './fixtureManifest';

type SharedFixtures = {
  fixtureConnection: FixtureConnection;
  fixtureJournal: FixtureJournal;
};
type ActorMap = Record<string, CaseActors[keyof CaseActors]>;
type ActorFixtures<Actors extends ActorMap> = {
  actors: Actors;
  asActor: (kind: keyof Actors) => Promise<BrowserContext>;
};

/** 新しいcaseごとに独立した認証・行を作り、成否と独立して後始末する。 */
const isolated = base.extend<SharedFixtures>({
  fixtureConnection: async ({ baseURL }, use) => {
    if (baseURL !== ISOLATED_BASE_URL)
      throw new Error('専用baseURLが一致しません。');
    const file = process.env.SCENARIO_E2E_CREDENTIALS;
    if (isNil(file)) throw new Error('専用runnerから実行してください。');
    await use(readEnvironmentCredentials(process.cwd(), file));
  },
  fixtureJournal: async ({ fixtureConnection }, use, testInfo) => {
    const journal = await createFixtureJournal(fixtureConnection, {
      project: testInfo.project.name,
      workerIndex: testInfo.workerIndex,
      caseId: testInfo.testId,
      retry: testInfo.retry,
    });
    const failures: unknown[] = [];
    try {
      await use(journal);
    } catch (error) {
      failures.push(error);
    }
    try {
      const result = await cleanupFixture(fixtureConnection, journal);
      await testInfo.attach('fixture-cleanup', {
        body: Buffer.from(JSON.stringify({ owner: journal.owner, result })),
        contentType: 'application/json',
      });
      if (result.status !== 'complete')
        failures.push(new Error('fixtureの後始末が完了していません。'));
    } catch (error) {
      failures.push(error);
    }
    if (failures.length > 0)
      throw new AggregateError(
        failures,
        'fixtureの実行または後始末に失敗しました。',
      );
  },
});

const withActors = <Actors extends ActorMap>(
  createActors: (
    connection: FixtureConnection,
    journal: FixtureJournal,
  ) => Promise<Actors>,
) =>
  isolated.extend<ActorFixtures<Actors>>({
    actors: async ({ fixtureConnection, fixtureJournal }, use, testInfo) => {
      const actors = await createActors(fixtureConnection, fixtureJournal);
      await testInfo.attach('fixture-actors', {
        body: Buffer.from(
          JSON.stringify({
            owner: fixtureJournal.owner,
            actors: Object.values(actors).map((actor) => actor.identity),
          }),
        ),
        contentType: 'application/json',
      });
      await use(actors);
    },
    asActor: async (
      { actors, browser, baseURL, timezoneId },
      use,
      testInfo,
    ) => {
      if (isNil(baseURL)) throw new Error('専用baseURLがありません。');
      const contexts: BrowserContext[] = [];
      // 同じ利用者の別のブラウザを開いても、使った actor の記録は1人1件にする（照合は人で数える）
      const recorded = new Set<keyof Actors>();
      try {
        await use(async (kind: keyof Actors) => {
          const actor: ActorMap[string] | undefined = actors[kind];
          if (!Object.hasOwn(actors, kind) || isNil(actor))
            throw new Error('case所有のactorがありません。');
          const device =
            testInfo.project.name === 'mobile-chrome'
              ? MOBILE_DEVICE
              : DESKTOP_DEVICE;
          const context = await browser.newContext({
            ...device,
            ...(isNil(timezoneId) ? {} : { timezoneId }),
            baseURL,
            storageState: actor.storageState(baseURL),
          });
          contexts.push(context);
          if (!recorded.has(kind)) {
            recorded.add(kind);
            await testInfo.attach('fixture-used-actor', {
              body: Buffer.from(JSON.stringify(actor.identity)),
              contentType: 'application/json',
            });
          }
          return context;
        });
      } finally {
        await closeActorContexts(contexts);
      }
    },
  });

/** 日程ケースに既存のactorとセッションを提供する。 */
export const test = withActors(createCaseActors).extend<{
  sessionFixture: Awaited<ReturnType<typeof createSessionFixture>>;
}>({
  sessionFixture: async (
    { fixtureConnection, fixtureJournal, actors },
    use,
  ) => {
    await use(
      await createSessionFixture(fixtureConnection, fixtureJournal, actors, {
        // 実行時刻から決めると、夜に流したときだけ終了が翌日になり、画面の日時の書き方が変わる
        startAt: tokyoTime(Date.now(), 7, 14),
      }),
    );
  },
});

const HALF_HOUR_MS = 30 * 60_000;
const ENDED_SESSION_AGE_MS = 14 * 24 * 60 * 60_000;

/** 日程ケースのactorで、2週間前に開催して終わったセッションも用意する。 */
export const endedSessionTest = test.extend<{
  endedSessionFixture: Awaited<ReturnType<typeof createSessionFixture>>;
}>({
  endedSessionFixture: async (
    { fixtureConnection, fixtureJournal, actors },
    use,
  ) => {
    const startAt = new Date(
      Math.floor((Date.now() - ENDED_SESSION_AGE_MS) / HALF_HOUR_MS) *
        HALF_HOUR_MS,
    ).toISOString();
    await use(
      await createSessionFixture(fixtureConnection, fixtureJournal, actors, {
        phase: 'COMPLETED',
        startAt,
      }),
    );
  },
});

/** 申請行がない募集セッションを、申請者と主催者の独立contextで検証する。 */
export const applicationTest = withActors(createApplicationActors).extend<{
  applicationFixture: Awaited<
    ReturnType<typeof createSessionApplicationFixture>
  >;
}>({
  applicationFixture: async (
    { fixtureConnection, fixtureJournal, actors },
    use,
  ) => {
    await use(
      await createSessionApplicationFixture(
        fixtureConnection,
        fixtureJournal,
        actors,
      ),
    );
  },
});

/** 他のケースと共有しない投稿・投票者を既存の隔離runnerに渡す。 */
export const feedbackVoteTest = withActors(createFeedbackVoteActors).extend<{
  feedbackVoteFixture: Awaited<ReturnType<typeof createFeedbackVoteFixture>>;
}>({
  feedbackVoteFixture: async (
    { fixtureConnection, fixtureJournal, actors },
    use,
  ) => {
    await use(
      await createFeedbackVoteFixture(
        fixtureConnection,
        fixtureJournal,
        actors,
      ),
    );
  },
});

/** 画面の要素を添えた投稿を、投稿者・ほかの利用者・運営の独立contextで開く。 */
export const feedbackElementTest = withActors(
  createFeedbackElementActors,
).extend<{
  feedbackElementFixture: Awaited<
    ReturnType<typeof createFeedbackElementFixture>
  >;
}>({
  feedbackElementFixture: async (
    { fixtureConnection, fixtureJournal, actors },
    use,
  ) => {
    await use(
      await createFeedbackElementFixture(
        fixtureConnection,
        fixtureJournal,
        actors,
      ),
    );
  },
});

type NotificationInbox = Awaited<
  ReturnType<typeof createNotificationInboxFixture>
>;

/** 通知の受け手とキーパーを渡す。通知の並べ方は case ごとに違うので、test の中で1回だけ呼んで作る。 */
export const notificationInboxTest = withActors(
  createNotificationInboxActors,
).extend<{
  seedNotificationInbox: (
    input?: Parameters<typeof createNotificationInboxFixture>[3],
  ) => Promise<NotificationInbox>;
}>({
  seedNotificationInbox: async (
    { fixtureConnection, fixtureJournal, actors },
    use,
  ) => {
    let seeded = false;
    await use(async (input) => {
      if (seeded) throw new Error('通知の受け手のfixtureは1回だけ作れます。');
      seeded = true;
      return createNotificationInboxFixture(
        fixtureConnection,
        fixtureJournal,
        actors,
        input,
      );
    });
  },
});

type ScenarioCreate = Awaited<ReturnType<typeof createScenarioCreateFixture>>;

/** 登録する利用者と選べるタグを渡し、画面から登録したシナリオも後始末する。 */
export const scenarioCreateTest = withActors(
  createScenarioCreateActors,
).extend<{
  scenarioCreateFixture: Pick<ScenarioCreate, 'tagName' | 'findCreated'>;
}>({
  scenarioCreateFixture: async (
    { fixtureConnection, fixtureJournal, actors },
    use,
  ) => {
    const { ownCreated, ...fixture } = await createScenarioCreateFixture(
      fixtureConnection,
      fixtureJournal,
      actors,
    );
    try {
      await use(fixture);
    } finally {
      await ownCreated();
    }
  },
});

type SessionJourney = Awaited<ReturnType<typeof createSessionJourneyFixture>>;

/** 募集から完了までを、GMとプレイヤーの独立contextで通す。セッションは画面から作り、成否によらず後始末する。 */
export const sessionJourneyTest = withActors(
  createSessionJourneyActors,
).extend<{
  sessionJourneyFixture: Omit<SessionJourney, 'ownCreated'>;
}>({
  sessionJourneyFixture: async (
    { fixtureConnection, fixtureJournal, actors },
    use,
  ) => {
    const { ownCreated, ...fixture } = await createSessionJourneyFixture(
      fixtureConnection,
      fixtureJournal,
      actors,
    );
    try {
      await use(fixture);
    } finally {
      await ownCreated();
    }
  },
});

export { expect } from '@playwright/test';
