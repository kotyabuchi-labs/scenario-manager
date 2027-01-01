import { isNil } from 'ramda';
import { ulid } from 'ulid';

import { imageFile } from './imageFile';
import { createIntegrationAdminClient } from './integrationFixture';
import { withIntegrationRequest } from './integrationRequest';

import { randomUUID } from 'node:crypto';
import { createFeedbackAction } from '@/components/blocks/FeedbackModal/actions';

import type { NotificationActors } from '../../../e2e/fixtures/actors';
import type { NotificationIntegrationFixture } from './integrationFixture';

/** その利用者が投稿したフィードバックを読む。運営だけが読む列も確かめるので、列の権限を通さない。 */
export const readOwnPosts = async ({
  identity,
}: NotificationActors['creator-only']) => {
  const { data, error } = await createIntegrationAdminClient()
    .from('feedbacks')
    .select('*')
    .eq('user_id', identity.appUserId);
  if (!isNil(error) || isNil(data)) throw new Error('投稿の観測に失敗しました');
  return data;
};

/** 投稿に付いた要素を、運営のJWTで読む。要素を読めるのは運営だけ。 */
export const readElementsAsModerator = async (
  { moderator }: NotificationActors,
  feedbackIds: readonly string[],
) => {
  const { data, error } = await moderator.client
    .from('feedback_elements')
    .select('*')
    .in('feedback_id', [...feedbackIds]);
  if (!isNil(error) || isNil(data))
    throw new Error('運営のJWTによる要素の観測に失敗しました');
  return data;
};

/** 直前の投稿とほぼ同じ内容の投稿は受け付けられないので、続けて送るときに使う、毎回違う題名と詳細。 */
export const uniquePostText = () => ({
  title: randomUUID(),
  description: `${randomUUID()}${randomUUID()}`,
});

/** 投稿者（creator-only）として、スクリーンショットと画像つきの要素を付けて投稿する。 */
export const sendPostWithImages = async (
  { actors, journal }: NotificationIntegrationFixture,
  elementImage = imageFile('image/webp'),
) => {
  const formData = new FormData();
  formData.set('category', 'BUG');
  for (const [name, value] of Object.entries(uniquePostText()))
    formData.set(name, value);
  formData.set('screenshot', imageFile('image/png'));
  const feedbackId = ulid();
  const author = actors['creator-only'];
  const result = await withIntegrationRequest(author, journal.ownerTag, () =>
    createFeedbackAction(
      formData,
      {
        label: '申請する',
        kind: 'BUTTON',
        selector: 'main > button',
        positionX: 120,
        positionY: 340,
        width: 160,
        height: 44,
        image: elementImage,
      },
      feedbackId,
    ),
  );
  if (!result.success) throw new Error(result.error.message);
  const post = (await readOwnPosts(author)).find(
    ({ feedback_id }) => feedback_id === feedbackId,
  );
  if (isNil(post?.screenshot_url))
    throw new Error('画像つきの投稿が保存されていません');
  return {
    feedbackId,
    screenshotKey: post.screenshot_url,
    imageKeys: [`feedback-elements/${feedbackId}`, post.screenshot_url],
  };
};
