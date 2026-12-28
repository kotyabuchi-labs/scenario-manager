import { afterEach, describe, expect, it, vi } from 'vitest';

import { filledSessionValues } from '../__mocks__/sessionFormMocks';
import { scenarioFixture } from '../_components/ScenarioSelectSection/fixtures';
import { toRecruitmentPreview } from '../recruitmentPreview';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('toRecruitmentPreview', () => {
  it('作成者がGMのときはGM決定済みの募集カードの値を作る', () => {
    const session = toRecruitmentPreview(
      {
        ...filledSessionValues,
        scheduleCandidates: [
          { from: '2026-12-13T20:00' },
          { from: '2026-12-05T16:00:00Z' },
        ],
        invitedMembers: [
          { userId: 'creator', participantType: 'PLAYER' },
          { userId: 'player', participantType: 'PLAYER' },
          { userId: 'spectator', participantType: 'SPECTATOR' },
        ],
      },
      scenarioFixture,
      'あおい',
      'creator',
    );

    expect(session).toEqual({
      sessionName: filledSessionValues.sessionName,
      sessionDescription: filledSessionValues.sessionDescription,
      scenarioName: scenarioFixture.name,
      systemName: scenarioFixture.systemName,
      systemColor: scenarioFixture.systemColor,
      organizerName: 'あおい',
      isKeeperUndecided: false,
      scheduleDate: '2026-12-06',
      sessionPhase: 'RECRUITING',
      minPlaytime: 240,
      maxPlaytime: 300,
      maxPlayer: 3,
      remainingSeatCount: 1,
      isBeginnerFriendly: true,
      visibility: filledSessionValues.visibility,
    });
  });

  it('招待した人がGMのときはGMが決まっている', () => {
    const session = toRecruitmentPreview(
      {
        ...filledSessionValues,
        creatorParticipantType: 'PLAYER',
        invitedMembers: [
          { userId: 'keeper', participantType: 'KEEPER' },
          { userId: 'second', participantType: 'KEEPER' },
        ],
      },
      scenarioFixture,
      'あおい',
      'creator',
      [
        { user_id: 'second', user_name: 'b', nickname: 'なつき', image: null },
        { user_id: 'keeper', user_name: 'a', nickname: 'はるか', image: null },
      ],
    );

    expect(session).toMatchObject({
      isKeeperUndecided: false,
      organizerName: 'はるか',
    });
  });

  it('作成者も招待した人もGMでなければGM未定として扱う', () => {
    const session = toRecruitmentPreview(
      {
        ...filledSessionValues,
        creatorParticipantType: 'PLAYER',
        invitedMembers: [
          { userId: 'creator', participantType: 'KEEPER' },
          { userId: 'player', participantType: 'PLAYER' },
        ],
      },
      scenarioFixture,
      'あおい',
      'creator',
    );

    expect(session).toMatchObject({
      isKeeperUndecided: true,
      organizerName: 'あおい',
    });
  });

  it('日程未定・シナリオ未選択・追加募集0人を扱う', () => {
    const session = toRecruitmentPreview(
      {
        sessionName: '',
        sessionDescription: '',
        scheduleType: 'later',
        scheduledAt: '2026-12-06T20:00',
        scheduleCandidates: [{ from: '2026-12-13T20:00' }],
        recruitedPlayerCount: 0,
        creatorParticipantType: 'SPECTATOR',
      },
      null,
      '',
    );

    expect(session).toMatchObject({
      sessionName: 'セッション名未入力',
      sessionDescription: '',
      scenarioName: '',
      systemName: '',
      systemColor: null,
      organizerName: '',
      isKeeperUndecided: true,
      scheduleDate: null,
      minPlaytime: null,
      maxPlaytime: null,
      maxPlayer: null,
      remainingSeatCount: null,
      isBeginnerFriendly: false,
    });
  });

  // UTC の端末で時差の無い値をそのまま読むと、夜の開始が翌日の日付になる。
  it.each([
    'UTC',
    'Asia/Tokyo',
  ])('入力した開始日を、端末のタイムゾーン（%s）によらず日本時間の日付で出す', (timeZone) => {
    vi.stubEnv('TZ', timeZone);
    const previewDate = (
      schedule: Pick<
        Parameters<typeof toRecruitmentPreview>[0],
        'scheduledAt' | 'scheduleCandidates'
      >,
    ) =>
      toRecruitmentPreview(
        { ...filledSessionValues, scheduleType: 'specify', ...schedule },
        null,
        'あおい',
      ).scheduleDate;

    expect(
      previewDate({
        scheduleCandidates: [
          { from: '2026-12-' },
          { from: '2026-12-20T13:00' },
          { from: '2026-12-13T20:00' },
        ],
      }),
    ).toBe('2026-12-13');
    expect(
      previewDate({ scheduledAt: '2026-12-06T20:00', scheduleCandidates: [] }),
    ).toBe('2026-12-06');
  });

  it('開始時刻の入力途中は日程未定として表示し、空き枠は0人のままにする', () => {
    const session = toRecruitmentPreview(
      {
        sessionName: '深海卓',
        sessionDescription: '',
        scheduleType: 'specify',
        scheduleCandidates: [{ from: '2026-12-' }],
        recruitedPlayerCount: 0,
      },
      null,
      'あおい',
    );

    expect(session).toMatchObject({
      scheduleDate: null,
      maxPlayer: 1,
      remainingSeatCount: 0,
    });
  });
});
