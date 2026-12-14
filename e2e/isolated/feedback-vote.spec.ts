import { expect, feedbackVoteTest as test } from '../fixtures/test';
import { FeedbackDetailPage } from '../pages/feedback-detail-page';

test(
  '同じ投稿を再読み込みして投票と取り消しを確認できる',
  {
    tag: ['@case:feedback-vote-round-trip', '@variant:voter', '@binding:main'],
  },
  async ({ feedbackVoteFixture, fixtureJournal, asActor }) => {
    const { feedbackId, title, vote } = feedbackVoteFixture;
    const page = await (await asActor('outsider')).newPage();
    const detail = new FeedbackDetailPage(page);
    const expectVote = async (hasVoted: boolean, count: number) => {
      await expect(detail.heading).toHaveText(title);
      await expect(detail.voteButton).toHaveAttribute(
        'aria-pressed',
        String(hasVoted),
      );
      await expect(detail.voteCount).toHaveText(String(count));
    };
    const reloadPost = async () => {
      await page.reload();
      await expect(page).toHaveURL(
        (url) => url.pathname === `/feedback/${feedbackId}`,
      );
    };

    await detail.goto(feedbackId);
    await expectVote(false, 0);

    await test.step('投票して同じ投稿の再読み込みでも1票を確認する', async () => {
      // 操作途中で失敗しても、所有投稿のこの投票だけを後始末できるよう先に予約する。
      await fixtureJournal.reserve(vote);
      await detail.voteButton.click();
      await expectVote(true, 1);
      await expect(detail.voteButton).toHaveAttribute('aria-disabled', 'false');
      await reloadPost();
      await expectVote(true, 1);
      await fixtureJournal.record(vote);
    });

    await test.step('投票を取り消し、同じ投稿の再読み込みでも0票を確認する', async () => {
      await detail.voteButton.click();
      await expectVote(false, 0);
      await expect(detail.voteButton).toHaveAttribute('aria-disabled', 'false');
      await reloadPost();
      await expectVote(false, 0);
    });
  },
);
