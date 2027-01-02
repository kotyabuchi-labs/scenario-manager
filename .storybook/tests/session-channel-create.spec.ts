import { expect, test } from '@playwright/test';

const openStory = (name: string) =>
  `/iframe.html?id=${encodeURIComponent(
    `pages-sessions-詳細-components-channeltemplatesection--${name}`,
  )}&viewMode=story`;

test(
  '作ったチャンネルへのリンクにキーボードで届き、Discord を新しいタブで開く',
  {
    tag: [
      '@case:storybook-session-channel-open',
      '@variant:manager-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1920, height: 1080 });
    const link = page
      .getByRole('region', { name: 'Discordのチャンネル' })
      .getByRole('link', { name: /^Discordで開く\s*（新しいタブで開く）$/ });

    await page.goto(openStory('created'));
    await expect(link).toBeVisible({ timeout: 30_000 });
    await page.keyboard.press('Tab');
    await expect(link).toBeFocused();
    await expect(link).toHaveAttribute(
      'href',
      'https://discord.com/channels/900000000000000001/900000000000000002',
    );
    await expect(link).toHaveAttribute('target', '_blank');
  },
);
