import { expect, feedbackElementTest as test } from '../fixtures/test';
import { FeedbackDetailPage } from '../pages/feedback-detail-page';

/**
 * 要素がページのデータに含まれていれば必ず見つかる文字列。
 * `<`・`>`・`&` は HTML の中で書き換わるので、含まない部分だけを使う。
 */
const ELEMENT_TRACES = [
  '参加を申請する',
  'section:nth-of-type(3)',
  '/api/feedback/elements/',
];

test(
  '運営が要素つきの投稿を開くと、選ばれた要素の情報が表示される',
  {
    tag: [
      '@case:feedback-element-moderator',
      '@variant:element-moderator',
      '@binding:main',
    ],
  },
  async ({ feedbackElementFixture, asActor }) => {
    const { feedbackId, title, element } = feedbackElementFixture;
    const page = await (await asActor('moderator')).newPage();
    const detail = new FeedbackDetailPage(page);

    await detail.goto(feedbackId);
    await expect(detail.heading).toHaveText(title);
    for (const text of [
      element.label,
      'ボタン',
      '左から 120 ・ 上から 340',
      '160 × 44',
      element.selector,
    ])
      await expect(
        detail.elementInfo.getByText(text, { exact: true }),
      ).toBeVisible();
    // 下の「渡されない」の確認が、見つかるはずの文字列で行われていること
    const html = await page.content();
    for (const trace of ELEMENT_TRACES) expect(html).toContain(trace);
  },
);

test(
  '投稿者とほかの利用者が要素つきの投稿を開いても、選んだ要素の情報は渡されない',
  {
    tag: [
      '@case:feedback-element-hidden',
      '@variant:element-hidden',
      '@binding:main',
    ],
  },
  async ({ feedbackElementFixture, asActor }) => {
    const { feedbackId, title } = feedbackElementFixture;

    for (const actor of ['creator-only', 'outsider'] as const)
      await test.step(`${actor} が開く`, async () => {
        const page = await (await asActor(actor)).newPage();
        const detail = new FeedbackDetailPage(page);

        await detail.goto(feedbackId);
        await expect(detail.heading).toHaveText(title);
        await expect(detail.elementInfo).toHaveCount(0);
        // 画面に出さないだけでなく、ページのデータにも混ざっていないこと
        const html = await page.content();
        for (const trace of ELEMENT_TRACES) expect(html).not.toContain(trace);
      });
  },
);
