import type { RecruitmentCardSession } from '@/lib/recruitmentCard';

export const recruitmentSessionId = '01HSESSION0000000000000001';

export const recruitmentCardFixture = {
  sessionName: '月蝕の灯台守 新規PL募集',
  sessionDescription: '港町の失踪事件を調査します。',
  scenarioName: '月蝕の灯台守',
  systemName: 'クトゥルフ神話TRPG',
  systemColor: 'oklch(0.674 0.103 245)',
  organizerName: 'しおり',
  isKeeperUndecided: false,
  sessionPhase: 'RECRUITING',
  scheduleDate: '2026-12-13',
  maxPlayer: 4,
  remainingSeatCount: 2,
  minPlaytime: 180,
  maxPlaytime: 240,
  isBeginnerFriendly: false,
  visibility: 'PUBLIC',
} satisfies RecruitmentCardSession;
