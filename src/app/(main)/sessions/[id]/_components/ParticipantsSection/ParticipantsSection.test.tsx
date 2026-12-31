import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { assert, describe, expect, it, vi } from 'vitest';

import { createParticipant, createUser } from '../../../__mocks__/sessionMocks';
import { participants_sheetStatus } from '../../styles';
import { ParticipantsSection } from './ParticipantsSection';

import { SessionPhases } from '@/db/enum';

vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ refresh: vi.fn() }),
  usePathname: () => '/sessions/session-1',
  useSearchParams: () => new URLSearchParams(),
}));

const participants = [
  createParticipant({
    userId: 'gm',
    participantType: 'KEEPER',
    participantStatus: 'CONFIRMED',
    user: createUser({ userId: 'gm', userName: 'GM' }),
  }),
  createParticipant({
    userId: 'player',
    participantType: 'PLAYER',
    participantStatus: 'CONFIRMED',
    user: createUser({
      userId: 'player',
      userName: '未提出のPL',
      nickname: '未提出のPL',
    }),
  }),
  createParticipant({
    userId: 'spectator',
    participantType: 'SPECTATOR',
    participantStatus: 'CONFIRMED',
    user: createUser({ userId: 'spectator', userName: '観戦者A' }),
  }),
  createParticipant({
    userId: 'pending',
    participantType: 'PLAYER',
    participantStatus: 'PENDING',
    user: createUser({ userId: 'pending', userName: '申請者' }),
  }),
];

describe('ParticipantsSection', () => {
  it.each([
    ['manager', 'gm', 'キャラシ未提出'],
    ['participant', 'player', 'キャラシ未提出'],
    ['participant', 'spectator', 'キャラシなし'],
    ['guest', null, 'キャラシなし'],
  ] as const)('%s（%s）に見える参加者とキャラシ状態を表示する', (userRole, currentUserId, sheetStatus) => {
    render(
      <ParticipantsSection
        participants={participants}
        userRole={userRole}
        currentUserId={currentUserId}
        maxPlayer={4}
        fullSeatLabel={null}
        onEditCapacity={() => {}}
        remainingSeatCount={0}
        canAssignPlayerSlots={false}
        creatorUserId="gm"
        keeperUserId="gm"
        sessionId="session-1"
        sessionPhase={SessionPhases.RECRUITING.value}
      />,
    );

    const section = within(screen.getByRole('region', { name: '参加者' }));
    expect(
      section.getByRole('heading', { level: 2, name: '参加者' }),
    ).toBeVisible();
    expect(section.getByText('2 / 4人')).toBeVisible();
    const list = section.getByRole('list');
    expect(list.tagName).toBe('UL');
    const [keeper, player, spectator, ...vacancies] =
      within(list).getAllByRole('listitem');
    assert(keeper && player && spectator);
    expect(within(keeper).getByText('主催', { exact: true })).toBeVisible();
    expect(within(player).getByText('PL', { exact: true })).toBeVisible();
    expect(within(spectator).getByText('観戦', { exact: true })).toBeVisible();
    expect(
      within(keeper)
        .getAllByTestId('badge')
        .map((badge) => badge.textContent),
    ).toEqual(['主催', 'GM']);
    expect(keeper).toHaveTextContent('キャラシ不要');
    expect(within(player).getByText(sheetStatus)).toHaveClass(
      participants_sheetStatus({ missing: sheetStatus === 'キャラシ未提出' }),
    );
    expect(
      within(player).queryByRole('button', { name: '登録' }) !== null,
    ).toBe(currentUserId === 'player');
    expect(spectator).toHaveTextContent('キャラシ不要');
    expect(vacancies).toHaveLength(2);
    for (const vacancy of vacancies) {
      expect(vacancy).toHaveTextContent(/^空き席$/);
    }
    expect(section.queryByText('申請者')).not.toBeInTheDocument();
  });

  it('本人はカードの補足からキャラシを編集し、キャンセルできる', async () => {
    const user = userEvent.setup();
    render(
      <ParticipantsSection
        participants={participants}
        userRole="participant"
        currentUserId="player"
        maxPlayer={4}
        fullSeatLabel={null}
        onEditCapacity={() => {}}
        remainingSeatCount={0}
        canAssignPlayerSlots={false}
        creatorUserId="gm"
        keeperUserId="gm"
        sessionId="session-1"
        sessionPhase={SessionPhases.RECRUITING.value}
      />,
    );

    const playerCard = screen.getByText('未提出のPL').closest('li');
    assert(playerCard);
    const card = within(playerCard);
    await user.click(card.getByRole('button', { name: '登録' }));
    expect(card.getByPlaceholderText('https://...')).toBeVisible();
    await user.click(card.getByRole('button', { name: 'キャンセル' }));
    expect(card.getByText('キャラシ未提出')).toBeVisible();
    expect(card.queryByPlaceholderText('https://...')).not.toBeInTheDocument();
  });

  it('上限なしで、URLを閲覧できる主催者にキャラシのリンクを表示する', () => {
    const url = 'https://example.com/sheet';
    render(
      <ParticipantsSection
        participants={participants.map((participant) =>
          participant.userId === 'player'
            ? { ...participant, characterSheetUrl: url }
            : participant,
        )}
        userRole="manager"
        currentUserId="gm"
        maxPlayer={0}
        fullSeatLabel={null}
        onEditCapacity={() => {}}
        remainingSeatCount={0}
        canAssignPlayerSlots={false}
        creatorUserId="gm"
        keeperUserId="gm"
        sessionId="session-1"
        sessionPhase={SessionPhases.RECRUITING.value}
      />,
    );

    expect(screen.getByText('2人')).toBeVisible();
    expect(screen.queryByText(/空き/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'キャラシあり' })).toHaveAttribute(
      'href',
      url,
    );
  });
  it('ゲストはキャラシの提出有無を確認できる', () => {
    render(
      <ParticipantsSection
        participants={participants.map((participant) =>
          participant.userId === 'player'
            ? { ...participant, hasCharacterSheet: true }
            : participant,
        )}
        userRole="guest"
        currentUserId={null}
        maxPlayer={4}
        fullSeatLabel={null}
        onEditCapacity={() => {}}
        remainingSeatCount={0}
        canAssignPlayerSlots={false}
        creatorUserId="gm"
        keeperUserId="gm"
        sessionId="session-1"
        sessionPhase={SessionPhases.RECRUITING.value}
      />,
    );

    expect(screen.getByText('キャラシあり', { exact: true })).toBeVisible();
    expect(
      screen.queryByRole('link', { name: 'キャラシあり' }),
    ).not.toBeInTheDocument();
  });

  it('manager かつ RECRUITING のとき申請管理ボタンを表示する', () => {
    render(
      <ParticipantsSection
        participants={[]}
        userRole="manager"
        currentUserId={null}
        maxPlayer={4}
        fullSeatLabel={null}
        onEditCapacity={() => {}}
        remainingSeatCount={0}
        canAssignPlayerSlots={false}
        creatorUserId="creator-1"
        keeperUserId="gm"
        sessionId="session-1"
        sessionPhase={SessionPhases.RECRUITING.value}
      />,
    );

    expect(screen.getByRole('link', { name: '申請管理' })).toBeInTheDocument();
  });

  it('manager でも COMPLETED のとき申請管理ボタンを表示しない', () => {
    render(
      <ParticipantsSection
        participants={[]}
        userRole="manager"
        currentUserId={null}
        maxPlayer={4}
        fullSeatLabel={null}
        onEditCapacity={() => {}}
        remainingSeatCount={0}
        canAssignPlayerSlots={false}
        creatorUserId="creator-1"
        keeperUserId="gm"
        sessionId="session-1"
        sessionPhase={SessionPhases.COMPLETED.value}
      />,
    );

    expect(
      screen.queryByRole('link', { name: '申請管理' }),
    ).not.toBeInTheDocument();
  });
});
