import { z } from 'zod';

import { runLocalCommand } from '../../scripts/e2e/environmentCommands';
import { assertFixtureConnection } from '../../scripts/e2e/environmentCredentials';
import { findDatabaseContainer } from '../../scripts/e2e/environmentOwnership';

import type { FixtureConnection } from '../../scripts/e2e/environmentCredentials';

/**
 * 利用者に、Discord を連携した認証の記録を足す。番号はアプリの利用者の行と同じものにする。
 * Auth の管理 API は外部のログイン方法を足せないので、専用 DB へ直接書く。記録は Auth ユーザーを消すと一緒に消える。
 */
export const linkFixtureDiscord = async (
  connection: FixtureConnection,
  authUserId: string,
) => {
  await assertFixtureConnection(connection);
  const { id } = findDatabaseContainer(connection.manifest);
  // SQL に埋め込むので、形を確かめてから使う
  const owner = z.uuid().parse(authUserId);
  const output = await runLocalCommand(
    'docker',
    [
      'exec',
      id,
      'psql',
      '-X',
      '-q',
      '-A',
      '-t',
      '-U',
      'postgres',
      '-d',
      'postgres',
      '-v',
      'ON_ERROR_STOP=1',
      '-c',
      `INSERT INTO auth.identities
         (user_id, provider, provider_id, identity_data, last_sign_in_at, created_at, updated_at)
       SELECT auth_user_id, 'discord', discord_account_id,
         jsonb_build_object('sub', discord_account_id, 'full_name', user_name,
           'custom_claims', jsonb_build_object('global_name', nickname)),
         now(), now(), now()
       FROM public.users WHERE auth_user_id = '${owner}'
       RETURNING user_id`,
    ],
    { cwd: process.cwd(), env: process.env },
  );
  if (output.trim() !== owner)
    throw new Error('fixtureのDiscordの連携の記録を作れませんでした。');
};
