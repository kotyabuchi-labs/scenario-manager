import { PermissionFlagsBits } from 'discord-api-types/v10';
import { describe, expect, it } from 'vitest';

import { memberOverwrite, resolveGrants } from '../access';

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
const channel = { read_only: false, slot: null, slots: [] };

/** 権限の名前の一覧 */
const namesOf = (bits: string) =>
  Object.entries(PermissionFlagsBits)
    .filter(([, bit]) => (BigInt(bits) & bit) !== BigInt(0))
    .map(([name]) => name)
    .sort();

describe('resolveGrants', () => {
  it('全員のチャンネルは、進行役・PL・観戦者が投稿できる', () => {
    expect(accessOf({ ...channel, audience: 'members' })).toEqual({
      gm: 'write',
      pl1: 'write',
      pl2: 'write',
      pl3: 'write',
      watcher: 'write',
    });
  });

  it('PL全員のチャンネルには、観戦者を入れない', () => {
    expect(accessOf({ ...channel, audience: 'players' })).toEqual({
      gm: 'write',
      pl1: 'write',
      pl2: 'write',
      pl3: 'write',
    });
  });

  it('番号のチャンネルは、その番号の担当だけが見られる', () => {
    const access = (slot: number) =>
      accessOf({ ...channel, audience: 'per_player', slot });
    expect(access(1)).toEqual({ gm: 'write', pl1: 'write' });
    expect(access(2)).toEqual({ gm: 'write' });
  });

  it('特定のPCのチャンネルは、選んだ番号の担当だけが見られ、担当のいない番号は無視する', () => {
    expect(
      accessOf({ ...channel, audience: 'slots', slots: [2, 3, 8] }),
    ).toEqual({ gm: 'write', pl3: 'write' });
  });

  it('進行役がプレイヤーを兼ねていても、付ける権限は1つにする', () => {
    expect(
      resolveGrants(
        { ...channel, audience: 'per_player', slot: 1, read_only: true },
        { keepers: ['gm'], players: [], spectators: [], slots: ['gm'] },
      ),
    ).toEqual([{ discord_user_id: 'gm', access: 'write' }]);
  });

  it('閲覧だけのチャンネルでも、進行役は投稿できる', () => {
    expect(
      accessOf({ ...channel, audience: 'slots', slots: [1], read_only: true }),
    ).toEqual({ gm: 'write', pl1: 'read' });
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
