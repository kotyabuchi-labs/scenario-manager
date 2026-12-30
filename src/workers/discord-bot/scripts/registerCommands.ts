/**
 * スラッシュコマンドを Discord にグローバル登録する CLI スクリプト
 *
 * 使い方:
 *   DISCORD_APPLICATION_ID=... DISCORD_BOT_TOKEN=... pnpm bot:register
 */
import { isNil } from 'ramda';

import { COMMAND_DEFINITIONS } from '../commands/definitions';

const DISCORD_API_BASE = 'https://discord.com/api/v10';

const applicationId = process.env.DISCORD_APPLICATION_ID;
const botToken = process.env.DISCORD_BOT_TOKEN;

if (isNil(applicationId) || isNil(botToken)) {
  // CLI スクリプトのため標準エラー出力へ直接書く
  console.error(
    'DISCORD_APPLICATION_ID と DISCORD_BOT_TOKEN を設定してください',
  );
  process.exit(1);
}

const response = await fetch(
  `${DISCORD_API_BASE}/applications/${applicationId}/commands`,
  {
    method: 'PUT',
    headers: {
      Authorization: `Bot ${botToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(COMMAND_DEFINITIONS),
  },
);

if (!response.ok) {
  console.error(
    `コマンドを登録できませんでした: ${response.status} ${await response.text()}`,
  );
  process.exit(1);
}
console.info(`${COMMAND_DEFINITIONS.length} 件のコマンドを登録しました`);
