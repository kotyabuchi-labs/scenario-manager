import { expect, test } from '@playwright/test';

const groups = [
  {
    id: 'forms',
    label: '入力画面',
    stories: [
      {
        label: 'プロフィール設定を読み込み中',
        story: 'pages-profile-設定-components-profileloading',
        desktop: 'default',
      },
      {
        label: 'アプリ設定を読み込み中',
        story: 'pages-settings-アプリ設定-components-settingsloading',
        desktop: 'default',
      },
      {
        label: 'チャンネル構成を読み込み中',
        story:
          'pages-settings-チャンネル構成-components-channeltemplatesloading',
        desktop: 'default',
      },
      {
        label: 'シナリオ登録を読み込み中',
        story: 'pages-scenarios-作成-components-scenarionewloading',
        desktop: 'default',
      },
      {
        label: 'シナリオ編集を読み込み中',
        story: 'pages-scenarios-編集-components-scenarioeditloading',
        desktop: 'default',
      },
      {
        label: 'セッション作成を読み込み中',
        story: 'pages-sessions-作成-components-newsessionloading',
        desktop: 'desktop',
      },
      {
        label: '読み込み中',
        story: 'pages-sessions-共通-components-sessionsloading',
        desktop: 'default',
      },
    ],
  },
  {
    id: 'detail',
    label: '詳細画面',
    stories: [
      {
        label: 'シナリオの詳細を読み込み中',
        story: 'pages-scenarios-詳細-components-scenariodetailskeleton',
        desktop: 'default',
      },
      {
        label: 'セッション詳細を読み込み中',
        story: 'pages-sessions-詳細-components-sessiondetailloading',
        desktop: 'default',
      },
      {
        label: 'セッションを読み込み中',
        story:
          'pages-sessions-履歴の詳細-components-endedsessiondetailskeleton',
        desktop: 'default',
      },
      {
        label: '募集の詳細を読み込み中',
        story: 'pages-recruitments-詳細-components-recruitmentdetailskeleton',
        desktop: 'default',
      },
      {
        label: 'フィードバックの詳細を読み込み中',
        story: 'pages-feedback-詳細-components-feedbackdetailskeleton',
        desktop: 'default',
      },
      {
        label: '公開プロフィールを読み込み中',
        story: 'pages-users-詳細-components-userprofileloading',
        desktop: 'default',
      },
    ],
  },
  {
    id: 'schedule',
    label: '日程画面',
    stories: [
      {
        label: 'スケジュールの提出を読み込み中',
        story:
          'pages-sessions-スケジュールの提出-components-submitavailabilityloading',
        desktop: 'desktop',
      },
      {
        label: '日程の確定を読み込み中',
        story: 'pages-sessions-日程の確定-components-scheduleconfirmloading',
        desktop: 'desktop',
      },
    ],
  },
] as const;

const devices = [
  { variant: 'desktop', viewport: { width: 1920, height: 1080 } },
  { variant: 'mobile', viewport: { width: 390, height: 844 } },
] as const;

for (const group of groups) {
  for (const { variant, viewport } of devices) {
    test(
      `${group.label}の読み込み案内を${viewport.width}pxで表示する`,
      {
        tag: [
          `@case:storybook-route-loading-${group.id}`,
          `@variant:${variant}`,
          '@binding:main',
        ],
      },
      async ({ page }) => {
        await page.setViewportSize(viewport);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        for (const { story, label, desktop } of group.stories) {
          await test.step(label, async () => {
            const id = `${story}--${variant === 'mobile' ? 'mobile' : desktop}`;
            await page.goto(
              `/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`,
            );
            await expect(page.locator('.sb-errordisplay')).toBeHidden();

            const status = page.getByRole('status', {
              name: label,
              exact: true,
            });
            await expect(status).toBeVisible();
            const placeholder = status.locator(
              ':scope > [inert][aria-hidden="true"]',
            );
            await expect(placeholder).toBeVisible();
            await expect(
              placeholder.locator(':scope > *').first(),
            ).toBeVisible();
          });
        }
      },
    );
  }
}
