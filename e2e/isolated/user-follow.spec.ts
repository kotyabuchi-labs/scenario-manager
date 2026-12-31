import { fixtureUserName } from '../fixtures/fixtureUserName';
import { expect, applicationTest as test } from '../fixtures/test';
import { SessionDetailPage } from '../pages/session-detail-page';
import { SessionsPage } from '../pages/sessions-page';
import { UserPage } from '../pages/user-page';

test(
  '主催者をフォローすると、フォロワーのみの募集を見つけられ、フォロワーから外されると見られなくなる',
  {
    tag: [
      '@case:session-detail-follow-persist',
      '@variant:detail',
      '@binding:main',
    ],
  },
  async ({ applicationFixture, asActor }) => {
    const { sessionId, creatorId, outsiderId } = applicationFixture;
    const organizerPage = await (await asActor('creator-only')).newPage();
    const followerPage = await (await asActor('outsider')).newPage();
    const detail = new SessionDetailPage(organizerPage);
    const organizer = new UserPage(organizerPage);
    const follower = new UserPage(followerPage);
    const recruitments = new SessionsPage(followerPage);
    const sessionName = `フォロワーのみの卓 ${sessionId}`;
    const card = recruitments.recruitmentCards.filter({
      hasText: sessionName,
    });

    await test.step('主催者が、募集をフォロワーのみにする', async () => {
      await detail.goto(sessionId);
      await detail.editButton.click();
      const form = detail.basicInfoSection;
      await form
        .getByRole('textbox', { name: /セッション名/ })
        .fill(sessionName);
      await form
        .getByRole('textbox', { name: /募集文/ })
        .fill('いつもの面子で遊びます。');
      await form.getByText('フォロワーのみ', { exact: true }).click();
      await detail.saveSection(form);
    });

    await test.step('フォローは、再読み込みしても残り、自分の一覧に並ぶ', async () => {
      await follower.goto(fixtureUserName(creatorId));
      await expect(follower.followButton).toHaveText('フォローする');
      await follower.followButton.click();
      await expect(follower.followButton).toHaveText('フォロー中');
      await expect(follower.followButton).toHaveAttribute(
        'aria-disabled',
        'false',
      );
      await followerPage.reload();
      await expect(follower.followButton).toHaveText('フォロー中');

      await follower.goto(fixtureUserName(outsiderId));
      const following = await follower.openPeople('フォロー中');
      await expect(following).toHaveAccessibleName('フォロー中 1人');
      await expect(
        following.getByRole('link', { name: 'E2E creator-only', exact: true }),
      ).toBeVisible();
    });

    await test.step('「フォロー中の主催者」に絞ると、フォロワーのみの募集が並ぶ', async () => {
      await recruitments.goto();
      await recruitments.search(sessionName);
      await expect(recruitments.resultCount).toHaveText('0件');
      await recruitments.filterByFollowing();
      await expect(card).toBeVisible();
      await expect(
        card.getByText('フォロワーのみ', { exact: true }),
      ).toBeVisible();
    });

    await test.step('主催者がフォロワーから外すと、再読み込みしても戻らず、募集も見られなくなる', async () => {
      await organizer.goto(fixtureUserName(creatorId));
      const followers = await organizer.openPeople('フォロワー');
      await expect(followers).toHaveAccessibleName('フォロワー 1人');
      await organizer.removeFollower('E2E outsider');
      await expect(
        followers.getByText('まだフォロワーはいません', { exact: true }),
      ).toBeVisible();
      await organizerPage.reload();
      await expect(
        (await organizer.openPeople('フォロワー')).getByText(
          'まだフォロワーはいません',
          { exact: true },
        ),
      ).toBeVisible();

      await followerPage.reload();
      await expect(recruitments.resultCount).toHaveText('0件');
      await follower.goto(fixtureUserName(creatorId));
      await expect(follower.followButton).toHaveText('フォローする');
    });
  },
);
