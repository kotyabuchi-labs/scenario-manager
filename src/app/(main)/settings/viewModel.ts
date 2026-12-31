import { getDiscordDmOptOuts } from './adapter';
import { countOwnChannelTemplates } from './channel-templates/adapter';

import { Roles } from '@/db/enum';
import { formatDateJst } from '@/lib/formatters';
import { getOwnProfile } from '@/lib/ownProfile';

/** アプリ設定に出す、通知の設定・テンプレートの数・アカウントの情報を取得する。 */
export const getSettingsViewModel = async () => {
  const profile = await getOwnProfile();
  if (profile.status !== 'registered') return profile;

  const { user, authUser } = profile;
  const [optOuts, templateCount] = await Promise.all([
    getDiscordDmOptOuts(user.userId),
    countOwnChannelTemplates(user.userId),
  ]);
  // いまの設定が分からないまま、オンとして見せない
  if (!optOuts.success) throw optOuts.error;
  const metadata = authUser.user_metadata;
  const discordNames: unknown[] = [
    metadata.custom_claims?.global_name,
    metadata.full_name,
    metadata.name,
  ];
  const discordName = discordNames.find(
    (name): name is string => typeof name === 'string' && name.trim() !== '',
  );

  return {
    status: 'registered',
    discordDmEnabled: user.discordDmEnabled,
    discordDmOptOuts: optOuts.data,
    // 入口に添える数なので、取得できなくても設定の画面は出す
    channelTemplateCount: templateCount.success ? templateCount.data : null,
    account: {
      discordName: discordName ?? null,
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
