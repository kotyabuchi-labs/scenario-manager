import { describe, expect, it } from 'vitest';

import { PUSH_USER_AGENTS } from '../../../../.storybook/mocks/pushClient';
import { describePushEnvironment } from '../pushEnvironment';

import type { PushClient } from '../pushEnvironment';

const describeWith = (client: Partial<PushClient>) =>
  describePushEnvironment({
    userAgent: PUSH_USER_AGENTS.chrome,
    maxTouchPoints: 0,
    isStandalone: false,
    permission: 'default',
    ...client,
  });

describe('describePushEnvironment', () => {
  it.each([
    ['PC の Chrome', { userAgent: PUSH_USER_AGENTS.chrome }, 'browser'],
    ['Mac の Safari', { userAgent: PUSH_USER_AGENTS.macSafari }, 'browser'],
    ['Android', { userAgent: PUSH_USER_AGENTS.android }, 'device'],
    ['iPhone', { userAgent: PUSH_USER_AGENTS.iphone }, 'device'],
    [
      'Mac を名乗る iPad',
      { userAgent: PUSH_USER_AGENTS.macSafari, maxTouchPoints: 5 },
      'device',
    ],
  ] as const)('%s の切り替えの対象を見分ける', (_, client, target) => {
    expect(describeWith(client).target).toBe(target);
  });

  it.each([
    ['許可を決めていない', { permission: 'default' }, 'ready'],
    ['許可している', { permission: 'granted' }, 'ready'],
    ['ブロックしている', { permission: 'denied' }, 'blocked'],
    ['仕組みが無い', { permission: null }, 'unsupported'],
    [
      'iPhone でホーム画面に追加していない',
      { userAgent: PUSH_USER_AGENTS.iphone, permission: null },
      'not-added',
    ],
    [
      'iPhone のホーム画面から開いた',
      { userAgent: PUSH_USER_AGENTS.iphone, isStandalone: true },
      'ready',
    ],
    [
      '通知の仕組みが無い古い iPhone のホーム画面から開いた',
      {
        userAgent: PUSH_USER_AGENTS.iphone,
        isStandalone: true,
        permission: null,
      },
      'unsupported',
    ],
  ] as const)('%sときの使える度合いを見分ける', (_, client, availability) => {
    expect(describeWith(client).availability).toBe(availability);
  });

  it.each([
    ['PC の Chrome', { userAgent: PUSH_USER_AGENTS.chrome }, 'address-bar'],
    ['PC の Firefox', { userAgent: PUSH_USER_AGENTS.firefox }, 'address-bar'],
    ['Mac の Safari', { userAgent: PUSH_USER_AGENTS.macSafari }, 'safari'],
    [
      'Android のブラウザ',
      { userAgent: PUSH_USER_AGENTS.android },
      'android-browser',
    ],
    [
      'ホーム画面に追加した Android',
      { userAgent: PUSH_USER_AGENTS.android, isStandalone: true },
      'android-app',
    ],
    [
      'ホーム画面に追加した iPhone',
      { userAgent: PUSH_USER_AGENTS.iphone, isStandalone: true },
      'ios-app',
    ],
  ] as const)('%s で許可し直す場所を見分ける', (_, client, place) => {
    expect(describeWith(client).unblockPlace).toBe(place);
  });
});
