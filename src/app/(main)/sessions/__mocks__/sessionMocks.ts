import { isNil } from 'ramda';

import type {
  CalendarSession,
  HistorySession,
  MySessionWithRole,
  ParticipantWithUser,
  PublicSession,
  ScenarioSystem,
  UpcomingSession,
  User,
} from '../interface';

// --- ヘルパー ---

const createUser = (overrides?: Partial<User>): User => ({
  userId: '01HUSER0000000000000000001',
  userName: 'テストユーザー',
  nickname: 'テストユーザー',
  authUserId: '00000000-0000-4000-8000-000000000001',
  discordAccountId: '100000000',
  discordDmEnabled: false,
  discordDmAnsweredAt: null,
  image: null,
  bio: null,
  favoriteScenarios: null,
  role: 'MEMBER',
  lastloginAt: null,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  ...overrides,
});

// --- 公開ファクトリ ---

const createPublicSession = (
  overrides?: Partial<PublicSession>,
): PublicSession => ({
  gameSessionId: '01HSESSION0000000000000001',
  sessionName: '深淵の呼び声 - 第1回セッション',
  sessionDescription: '静かな港町で起きた失踪事件を追うセッションです。',
  isBeginnerFriendly: false,
  sessionPhase: 'RECRUITING',
  scenarioId: '01HSCENARIO000000000000001',
  scenarioName: '深淵の呼び声',
  systemName: 'クトゥルフ神話TRPG',
  systemColor: 'oklch(0.674 0.103 245)',
  scheduleDate: null,
  schedulePhase: 'ADJUSTING',
  creatorName: 'しおり',
  isKeeperUndecided: false,
  participantCount: 2,
  maxPlayer: 4,
  remainingSeatCount: 2,
  minPlaytime: 180,
  maxPlaytime: 240,
  createdAt: '2026-02-01T10:00:00Z',
  ...overrides,
});

const createScenarioSystem = (
  overrides?: Partial<ScenarioSystem>,
): ScenarioSystem => ({
  systemId: '01HSYSTEM00000000000000001',
  name: 'クトゥルフ神話TRPG',
  color: 'oklch(0.674 0.103 245)',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  ...overrides,
});

const createParticipant = (
  overrides?: Partial<ParticipantWithUser>,
): ParticipantWithUser => ({
  sessionId: '01HSESSION0000000000000001',
  userId: '01HKEEPER00000000000000001',
  participantType: 'KEEPER',
  participantStatus: 'CONFIRMED',
  applicationMessage: null,
  appliedAt: '2026-02-01T10:00:00Z',
  approvedAt: '2026-02-01T10:00:00Z',
  characterSheetUrl: null,
  withdrawalReason: null,
  createdAt: '2026-02-01T10:00:00Z',
  updatedAt: '2026-02-01T10:00:00Z',
  user: createUser(),
  ...overrides,
});

const createMySession = (
  overrides?: Partial<HistorySession>,
): HistorySession => ({
  gameSessionId: '01HSESSION0000000000000001',
  sessionName: '深淵の呼び声 - 第1回セッション',
  sessionPhase: 'RECRUITING',
  scenarioId: '01HSCENARIO000000000000001',
  maxParticipantCount: 5,
  createdAt: '2026-02-01T10:00:00Z',
  scenario: {
    name: '深淵の呼び声',
    minPlaytime: 180,
    maxPlaytime: 240,
    system: { name: 'クトゥルフ神話TRPG', color: 'oklch(0.674 0.103 245)' },
  },
  scheduleDate: null,
  schedulePhase: 'ADJUSTING',
  scheduleTimeBlocks: [],
  confirmedCount: 1,
  myRole: 'KEEPER',
  isHost: false,
  isOrganizer: false,
  myParticipantStatus: 'CONFIRMED',
  participants: [],
  durationMinutes: null,
  ...overrides,
});

const createUpcomingSession = (
  overrides?: Partial<UpcomingSession>,
): UpcomingSession => ({
  ...createMySession(),
  pendingApplicationCount: 0,
  hasAvailabilitySubmission: true,
  actionLabel: '詳細を見る',
  ...overrides,
});

const toCalendarSession = ({
  gameSessionId,
  sessionName,
  sessionPhase,
  schedulePhase,
  scheduleDate,
  scenario,
  scheduleTimeBlocks,
  myRole,
  isOrganizer,
  isHost,
}: MySessionWithRole): CalendarSession => ({
  gameSessionId,
  sessionName,
  sessionPhase,
  schedulePhase,
  scheduleDate,
  scenario: isNil(scenario)
    ? null
    : {
        name: scenario.name,
        system: isNil(scenario.system) ? null : { name: scenario.system.name },
      },
  scheduleTimeBlocks,
  myRole,
  isOrganizer,
  isHost,
});

export {
  createUser,
  createPublicSession,
  createMySession,
  createUpcomingSession,
  createScenarioSystem,
  createParticipant,
  toCalendarSession,
};
