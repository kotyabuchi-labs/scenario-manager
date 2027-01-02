import { isNil } from 'ramda';

import { getNotificationOptOuts } from './adapter';
import { countOwnChannelTemplates } from './channel-templates/adapter';
import { hasPushSubscription } from './pushAdapter';

import { Roles } from '@/db/enum';
import { formatDateJst } from '@/lib/formatters';
import { getOwnProfile } from '@/lib/ownProfile';
import { getLoginMethods } from '@/lib/supabase/signupAccount';
import { readPushSubscriptionId } from '@/lib/webPush/subscriptionCookie';
import { ok } from '@/types/result';

/** 使っているブラウザが、いまも本人の届け先か。 */
const checkPushRegistration = async () => {
  const subscriptionId = await readPushSubscriptionId();
  return isNil(subscriptionId)
    ? ok(false)
    : hasPushSubscription(subscriptionId);
};

/** アプリ設定に出す、通知の設定・テンプレートの数・アカウントの情報を取得する。 */
export const getSettingsViewModel = async () => {
  const profile = await getOwnProfile();
  // 取得の失敗の画面を出す
  if (profile.status === 'unavailable') throw profile.error;
  if (profile.status !== 'registered') return profile;

  const { user, authUser } = profile;
  const [push, optOuts, templateCount] = await Promise.all([
    checkPushRegistration(),
    getNotificationOptOuts(user.userId),
    countOwnChannelTemplates(user.userId),
  ]);
  // いまの設定が分からないまま、オンとして見せない
  if (!push.success) throw push.error;
  if (!optOuts.success) throw optOuts.error;

  return {
    status: 'registered',
    isPushRegistered: push.data,
    discordDmEnabled: user.discordDmEnabled,
    pushOptOuts: optOuts.data.push,
    discordDmOptOuts: optOuts.data.discordDm,
    // 入口に添える数なので、取得できなくても設定の画面は出す
    channelTemplateCount: templateCount.success ? templateCount.data : null,
    loginMethods: getLoginMethods(authUser),
    account: {
      roleLabel: Roles[user.role].label,
      registeredDate: formatDateJst(user.createdAt),
    },
  } as const;
};

type SettingsViewModel = Extract<
  Awaited<ReturnType<typeof getSettingsViewModel>>,
  { status: 'registered' }
>;

export type { SettingsViewModel };
