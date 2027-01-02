import { PermissionFlagsBits } from 'discord-api-types/v10';
import { describe, expect, it } from 'vitest';

import {
  BOT_ALLOW,
  memberOverwrite,
  REQUIRED_BOT_PERMISSIONS,
  resolveGrants,
} from '../access';

const viewers = {
  keepers: ['gm'],
  players: ['pl1', 'pl2', 'pl3'],
  spectators: ['watcher'],
  slots: ['pl1', null, 'pl3'],
};
/** 見られる人とできることを、Discord の ID ごとにまとめる */
const accessOf = (channel: Parameters<typeof resolveGrants>[0]) =>
  Object.fromEntries(
    resolveGrants(channel, viewers).map((grant) => [
      grant.discord_user_id,
      grant.access,
    ]),
  );
type Rule = Parameters<typeof resolveGrants>[0];
const rule = (overrides: Partial<Rule>): Rule => ({
  player_access: 'hidden',
  spectator_access: 'hidden',
  target: 'all',
  slots: [],
  ...overrides,
});

/** 権限の名前の一覧 */
const namesOf = (bits: string) =>
  Object.entries(PermissionFlagsBits)
    .filter(([, bit]) => (BigInt(bits) & bit) !== BigInt(0))
    .map(([name]) => name)
    .sort();

describe('resolveGrants', () => {
  it('PL と観戦者に、それぞれに選んだ権限を付け、非表示の人には付けない', () => {
    const players = { pl1: 'write', pl2: 'write', pl3: 'write' };
    expect(accessOf(rule({ player_access: 'write' }))).toEqual({
      gm: 'write',
      ...players,
    });
    expect(
      accessOf(rule({ player_access: 'write', spectator_access: 'read' })),
    ).toEqual({ gm: 'write', ...players, watcher: 'read' });
    expect(accessOf(rule({ spectator_access: 'write' }))).toEqual({
      gm: 'write',
      watcher: 'write',
    });
    expect(accessOf(rule({}))).toEqual({ gm: 'write' });
  });

  it('番号で絞ったチャンネルは、選んだ番号の担当だけが見られ、担当のいない番号は無視する', () => {
    expect(
      accessOf(
        rule({ player_access: 'read', target: 'slots', slots: [2, 3, 8] }),
      ),
    ).toEqual({ gm: 'write', pl3: 'read' });
  });

  it('進行役がプレイヤーや観戦者を兼ねていても、付ける権限は1つにする', () => {
    expect(
      resolveGrants(rule({ player_access: 'read', spectator_access: 'read' }), {
        keepers: ['gm'],
        players: ['gm'],
        spectators: ['gm'],
        slots: [],
      }),
    ).toEqual([{ discord_user_id: 'gm', access: 'write' }]);
  });
});

describe('memberOverwrite', () => {
  it('投稿できる人には、テキストとボイスで使う権限を許可する', () => {
    const { allow, deny } = memberOverwrite('text', 'write');
    expect(namesOf(allow)).toEqual([
      'Connect',
      'ReadMessageHistory',
      'SendMessages',
      'Speak',
      'ViewChannel',
    ]);
    expect(deny).toBe('0');
  });

  it('テキストの閲覧だけは、投稿とスレッドの作成・投稿を拒否する', () => {
    const { allow, deny } = memberOverwrite('text', 'read');
    expect(namesOf(allow)).toEqual(['ReadMessageHistory', 'ViewChannel']);
    expect(namesOf(deny)).toEqual([
      'CreatePrivateThreads',
      'CreatePublicThreads',
      'SendMessages',
      'SendMessagesInThreads',
    ]);
  });

  it('ボイスの閲覧だけは、接続を許し、発言・動画・投稿を拒否する', () => {
    const { allow, deny } = memberOverwrite('voice', 'read');
    expect(namesOf(allow)).toEqual([
      'Connect',
      'ReadMessageHistory',
      'ViewChannel',
    ]);
    expect(namesOf(deny)).toEqual(['SendMessages', 'Speak', 'Stream']);
  });
});

describe('Bot の権限', () => {
  it('Bot 自身への上書きに、管理者しか付けられない「ロールの管理」を入れない', () => {
    expect(namesOf(BOT_ALLOW.toString())).toEqual([
      'Connect',
      'ManageChannels',
      'ReadMessageHistory',
      'SendMessages',
      'Speak',
      'ViewChannel',
    ]);
  });

  it('上書きで許可・拒否する権限は、どれも Bot に求める権限に入っている', () => {
    const required = REQUIRED_BOT_PERMISSIONS.reduce(
      (bits, { bit }) => bits | bit,
      BigInt(0),
    );
    const used = (['text', 'voice'] as const)
      .flatMap((kind) => [
        memberOverwrite(kind, 'read'),
        memberOverwrite(kind, 'write'),
      ])
      .reduce(
        (bits, { allow, deny }) => bits | BigInt(allow) | BigInt(deny),
        BOT_ALLOW,
      );
    expect(namesOf((used & ~required).toString())).toEqual([]);
  });
});
