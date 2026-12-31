import { createClient } from '@supabase/supabase-js';
import { ulid } from 'ulid';

import { assertFixtureConnection } from '../../scripts/e2e/environmentCredentials';
import { createOwnedRows } from './ownedRow';

import { isDeepStrictEqual } from 'node:util';

import type { FixtureConnection } from '../../scripts/e2e/environmentCredentials';
import type { Database } from '../../src/db/types';
import type { FeedbackElementActors } from './actors';
import type { FixtureJournal } from './fixtureManifest';

/** 画面の要素を添えた投稿を1つ作る。画像の実体は置かず、画像があることだけを記録する。 */
export const createFeedbackElementFixture = async (
  connection: FixtureConnection,
  journal: FixtureJournal,
  actors: FeedbackElementActors,
) => {
  await assertFixtureConnection(connection);
  if (!isDeepStrictEqual(journal.owner.lease, connection.lease))
    throw new Error('要素つき投稿のjournalが現在の所有環境と一致しません。');
  const admin = createClient<Database>(
    connection.manifest.apiUrl,
    connection.serviceRoleKey,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  );
  const userId = actors['creator-only'].identity.appUserId;
  const feedbackId = ulid();
  const title = `E2E 要素つき ${feedbackId}`;
  await createOwnedRows(
    journal,
    [{ kind: 'feedbacks', id: feedbackId, userId }],
    () =>
      admin
        .from('feedbacks')
        .insert({
          feedback_id: feedbackId,
          user_id: userId,
          title,
          description:
            '選ばれた要素が、運営にだけ見えることを確かめる投稿です。',
          category: 'UI_UX',
        })
        .select('feedback_id, user_id')
        .single(),
    { feedback_id: feedbackId, user_id: userId },
    '要素つき投稿のfixtureの投稿作成に失敗しました。',
  );

  const element = {
    label: '参加を申請する',
    kind: 'BUTTON',
    selector: 'main > section:nth-of-type(3) > button',
    position_x: 120,
    position_y: 340,
    width: 160,
    height: 44,
  };
  await createOwnedRows(
    journal,
    [{ kind: 'feedback_elements', feedbackId }],
    () =>
      admin
        .from('feedback_elements')
        .insert({ feedback_id: feedbackId, has_image: true, ...element })
        .select('feedback_id')
        .single(),
    { feedback_id: feedbackId },
    '要素つき投稿のfixtureの要素作成に失敗しました。',
  );
  return { feedbackId, title, element };
};
