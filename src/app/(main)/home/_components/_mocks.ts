import type { ScenarioCardData } from '../../scenarios/interface';
import type {
  ActivityItem,
  CalendarSessionDate,
  HomeTodo,
  UpcomingSession,
} from '../interface';

// ── UpcomingSession モック ─────────────────────

export const mockTodos: HomeTodo[] = [
  {
    kind: 'application',
    gameSessionId: 'todo-applications',
    sessionName: '夜明けのない図書館 タイマン',
    pendingCount: 2,
    isHost: true,
    isKeeper: true,
  },
  {
    kind: 'availability',
    gameSessionId: 'todo-availability',
    sessionName: '星喰みの庭',
  },
  {
    kind: 'availability',
    gameSessionId: 'session-1',
    sessionName: '深淵の迷宮 初心者歓迎卓',
  },
];

export const mockUpcomingSessions: UpcomingSession[] = [
  {
    gameSessionId: 'session-1',
    sessionName: '深淵の迷宮 初心者歓迎卓',
    sessionPhase: 'RECRUITING',
    systemName: 'クトゥルフ神話TRPG',
    systemColor: 'oklch(0.674 0.103 245)',
    isHost: false,
    role: 'PLAYER',
    schedule: {
      date: '2026-03-15',
      startTime: '13:00',
      endTime: '18:00',
      endDate: null,
    },
  },
  {
    gameSessionId: 'session-2',
    sessionName: '星降る夜の物語',
    sessionPhase: 'PREPARATION',
    systemName: 'エモクロアTRPG',
    systemColor: 'oklch(0.674 0.103 153)',
    isHost: true,
    role: 'KEEPER',
    schedule: {
      date: '2026-03-22',
      startTime: '20:00',
      endTime: '00:30',
      endDate: '2026-03-23',
    },
  },
  {
    gameSessionId: 'session-3',
    sessionName: '黒き森の秘密',
    sessionPhase: 'IN_PROGRESS',
    systemName: 'クトゥルフ神話TRPG',
    systemColor: 'oklch(0.674 0.103 245)',
    isHost: false,
    role: 'SPECTATOR',
    schedule: {
      date: '2026-03-29',
      startTime: '20:00',
      endTime: null,
      endDate: null,
    },
  },
  {
    gameSessionId: 'session-4',
    sessionName: '雪月花殺人事件',
    sessionPhase: 'PREPARATION',
    systemName: 'マーダーミステリー',
    systemColor: 'oklch(0.674 0.103 20)',
    isHost: false,
    role: 'PLAYER',
    schedule: {
      date: '2026-03-30',
      startTime: null,
      endTime: null,
      endDate: null,
    },
  },
];

// ── ActivityItem モック ────────────────────────

const now = new Date();

export const mockActivities: ActivityItem[] = [
  {
    id: 'act-1',
    type: 'participant_joined',
    description: 'はなこさんが「深淵の迷宮 初心者歓迎卓」に参加しました',
    actorName: 'はなこ',
    targetName: '深淵の迷宮 初心者歓迎卓',
    timestamp: new Date(now.getTime() - 30 * 60 * 1000).toISOString(),
  },
  {
    id: 'act-2',
    type: 'scenario_updated',
    description: 'あなたの「黒き森の秘密」が更新されました',
    actorName: '',
    targetName: '黒き森の秘密',
    timestamp: new Date(now.getTime() - 3 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'act-3',
    type: 'session_completed',
    description: '「忘却の館」が完了しました。感想を書きませんか',
    actorName: '',
    targetName: '忘却の館',
    timestamp: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'act-4',
    type: 'review_created',
    description: 'あなたの「忘却の館」に新しいレビューが付きました',
    actorName: '',
    targetName: '忘却の館',
    timestamp: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'act-5',
    type: 'participant_joined',
    description: 'さくらさんが「星降る夜の物語」に参加を申請しました',
    actorName: 'さくら',
    targetName: '星降る夜の物語',
    timestamp: new Date(now.getTime() - 4 * 24 * 60 * 60 * 1000).toISOString(),
  },
];

// ── NewScenario モック ────────────────────────

const baseScenario = {
  description: null,
  isFavorite: false,
  maxPlayer: 5,
  maxPlaytime: 240,
  minPlayer: 3,
  minPlaytime: 120,
  scenarioImageUrl: null,
};

const baseTag = {
  color: null,
};

const baseSystem = {
  color: 'oklch(0.674 0.103 245)',
};

export const mockNewScenarios: ScenarioCardData[] = [
  {
    ...baseScenario,
    scenarioId: 'scenario-new-1',
    isFavorite: true,
    scenarioImageUrl: '/storybook/scenario-umibe.jpg',
    name: '蒼い回廊の果てに',
    description:
      '目を覚ますと、そこは見知らぬ青い回廊だった。記憶を辿りながら脱出を目指す。',
    minPlayer: 3,
    maxPlayer: 4,
    minPlaytime: 180,
    maxPlaytime: 240,
    system: {
      ...baseSystem,
      name: 'クトゥルフ神話TRPG',
    },
    scenarioTags: [
      { tag: { ...baseTag, tagId: 'tag-1', name: 'ホラー' } },
      { tag: { ...baseTag, tagId: 'tag-2', name: '探索' } },
    ],
  },
  {
    ...baseScenario,
    scenarioId: 'scenario-new-2',
    name: '約束の花が咲く頃に',
    description:
      '花祭りの夜、幼馴染の失踪事件を追う。感情が交差するシティシナリオ。',
    minPlayer: 2,
    maxPlayer: 4,
    minPlaytime: 120,
    maxPlaytime: 180,
    system: {
      ...baseSystem,
      name: 'エモクロアTRPG',
    },
    scenarioTags: [
      { tag: { ...baseTag, tagId: 'tag-3', name: 'シティ' } },
      { tag: { ...baseTag, tagId: 'tag-4', name: '感情' } },
    ],
  },
  {
    ...baseScenario,
    scenarioId: 'scenario-new-3',
    scenarioImageUrl: '/storybook/scenario-umibe.jpg',
    name: '最果ての灯台にて',
    description: '嵐の夜、灯台守から届いた一通の手紙。その謎を解き明かせ。',
    minPlayer: 2,
    maxPlayer: 3,
    minPlaytime: 90,
    maxPlaytime: 120,
    system: {
      ...baseSystem,
      name: 'クトゥルフ神話TRPG',
    },
    scenarioTags: [
      { tag: { ...baseTag, tagId: 'tag-5', name: 'クローズド' } },
      { tag: { ...baseTag, tagId: 'tag-1', name: 'ホラー' } },
      { tag: { ...baseTag, tagId: 'tag-6', name: '短時間' } },
    ],
  },
  {
    ...baseScenario,
    scenarioId: 'scenario-new-4',
    name: '影送りの社',
    description: '山奥の社に集まった忍びが、消えた巻物の行方を追う。',
    system: {
      ...baseSystem,
      name: 'シノビガミ',
    },
    scenarioTags: [],
  },
];

// ── CalendarSessionDate モック ─────────────────

export const mockHomeDate = '2026-03-08';
export const mockNextSession = {
  gameSessionId: 'session-1',
  sessionName: '深淵の迷宮 初心者歓迎卓',
  daysUntil: 7,
  dateTime: '2026-03-15T13:00+09:00',
  dateLabel: '3月15日（日） 13:00〜',
};
const calendarMonth = mockHomeDate.slice(0, 7);

export const mockCalendarDates: CalendarSessionDate[] = [
  {
    scheduleDate: `${calendarMonth}-05`,
    sessionId: 'session-cal-1',
    sessionName: '水曜定例卓',
  },
  {
    scheduleDate: `${calendarMonth}-12`,
    sessionId: 'session-cal-2',
    sessionName: '週末卓',
  },
  {
    scheduleDate: `${calendarMonth}-15`,
    sessionId: 'session-1',
    sessionName: '深淵の迷宮 初心者歓迎卓',
  },
  {
    scheduleDate: `${calendarMonth}-22`,
    sessionId: 'session-2',
    sessionName: '星降る夜の物語',
  },
  {
    scheduleDate: `${calendarMonth}-29`,
    sessionId: 'session-3',
    sessionName: '黒き森の秘密',
  },
  {
    scheduleDate: `${calendarMonth}-30`,
    sessionId: 'session-4',
    sessionName: '雪月花殺人事件',
  },
];
