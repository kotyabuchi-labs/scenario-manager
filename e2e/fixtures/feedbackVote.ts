import { createClient } from '@supabase/supabase-js';
import { isNil } from 'ramda';
import { ulid } from 'ulid';

import { assertFixtureConnection } from '../../scripts/e2e/environmentCredentials';

import { isDeepStrictEqual } from 'node:util';

import type { FixtureConnection } from '../../scripts/e2e/environmentCredentials';
import type { Database } from '../../src/db/types';
import type { FeedbackVoteActors } from './actors';
import type { FixtureJournal } from './fixtureManifest';
import type { FixtureResource } from './fixtureSchema';

/** case所有の作者と投票者を照合し、未投票の投稿を作る。 */
export const createFeedbackVoteFixture = async (
  connection: FixtureConnection,
  journal: FixtureJournal,
  actors: FeedbackVoteActors,
) => {
  await assertFixtureConnection(connection);
  if (!isDeepStrictEqual(journal.owner.lease, connection.lease))
    throw new Error('投票fixtureのjournalが現在の所有環境と一致しません。');

  const author = actors['creator-only'].identity;
  const voter = actors.outsider.identity;
  const entries = journal.snapshot().resources;
  const ownsActor = ({ authUserId, appUserId }: typeof author) =>
    entries.some(
      ({ resource, status }) =>
        status === 'created' &&
        resource.kind === 'auth-user' &&
        resource.id === authUserId,
    ) &&
    entries.some(
      ({ resource, status }) =>
        status === 'created' &&
        resource.kind === 'users' &&
        resource.id === appUserId &&
        resource.authUserId === authUserId,
    );
  if (
    author.kind !== 'creator-only' ||
    voter.kind !== 'outsider' ||
    author.authUserId === voter.authUserId ||
    author.appUserId === voter.appUserId ||
    !ownsActor(author) ||
    !ownsActor(voter)
  )
    throw new Error('投票fixtureにはcase所有の別々の作者と投票者が必要です。');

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
  const feedbackId = ulid();
  const title = `E2E 投票 ${feedbackId}`;
  const feedback: FixtureResource = {
    kind: 'feedbacks',
    id: feedbackId,
    userId: author.appUserId,
  };
  await journal.reserve(feedback);
  const created = await admin
    .from('feedbacks')
    .insert({
      feedback_id: feedbackId,
      user_id: author.appUserId,
      title,
      description: '実ブラウザーで投票と取り消しを確認するための投稿です。',
      category: 'FEATURE',
      status: 'NEW',
      vote_count: 0,
      comment_count: 0,
    })
    .select('feedback_id, user_id, vote_count')
    .single();
  if (
    !isNil(created.error) ||
    created.data?.feedback_id !== feedbackId ||
    created.data.user_id !== author.appUserId ||
    created.data.vote_count !== 0
  )
    throw new Error('投票fixtureの投稿作成に失敗しました。');
  await journal.record(feedback);

  const vote = {
    kind: 'feedback_votes',
    feedbackId,
    userId: voter.appUserId,
  } satisfies FixtureResource;
  return { feedbackId, title, vote };
};
