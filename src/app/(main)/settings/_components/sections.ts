/** アプリ設定の区分。左の目次と、本体の見出しの両方で使う。 */
export const SETTINGS_SECTIONS = {
  tone: { id: 'tone', label: '配色' },
  push: { id: 'push', label: 'プッシュ通知' },
  discordDm: { id: 'discord-dm', label: 'Discord DM通知' },
  channelTemplates: { id: 'channel-templates', label: 'チャンネル構成' },
  account: { id: 'account', label: 'アカウント' },
} as const;
