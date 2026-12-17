import { expect, test } from '@playwright/test';

import type { Locator, Page } from '@playwright/test';

/**
 * マウス・タップで開閉した後に戻ったフォーカスにはリングを出さず、
 * キーボードで移ったフォーカスと、クリックで入った文字入力欄にはリングを出す（Issue #41）。
 */
const openStory = async (page: Page, id: string) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
};

// トランジションの途中の値を読まないようにする。
const disableTransitions = (page: Page) =>
  page.addStyleTag({
    content: '*, *::before, *::after { transition: none !important; }',
  });

const html = (page: Page) => page.locator('html');

// 何もない所をクリックしてフォーカスを外し、Tabで対象まで進む
const tabTo = async (page: Page, target: Locator) => {
  await page.mouse.click(5, 5);
  for (let step = 0; step < 5; step += 1) {
    await page.keyboard.press('Tab');
    if (
      await target.evaluate((element) => element === document.activeElement)
    ) {
      return;
    }
  }
  await expect(target).toBeFocused();
};

test(
  'マウスで開閉した後のトリガーにはリングを出さず、キーボードと文字入力欄には出す',
  {
    tag: [
      '@case:storybook-pointer-focus-ring',
      '@variant:pointer-and-keyboard',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await test.step('メニューをクリックで開いて選ぶと、戻ったフォーカスにリングを出さない', async () => {
      await openStory(page, 'elements-menu--basic');
      const trigger = page.getByRole('button', { name: 'メニューを開く' });
      await expect(trigger).toBeVisible({ timeout: 30_000 });
      await disableTransitions(page);

      await trigger.click();
      await page.getByRole('menuitem', { name: '編集' }).click();
      await expect(page.getByRole('menu')).toBeHidden();
      await expect(trigger).toBeFocused();
      await expect(html(page)).toHaveAttribute('data-modality', 'pointer');
      await expect(trigger).toHaveCSS('outline-style', 'none');
    });

    await test.step('メニューのトリガーへTabで移ると、リングを出す', async () => {
      const trigger = page.getByRole('button', { name: 'メニューを開く' });
      await tabTo(page, trigger);
      await expect(html(page)).toHaveAttribute('data-modality', 'keyboard');
      await expect(trigger).toHaveCSS('outline-style', 'solid');
    });

    await test.step('セレクトをクリックで開いて選ぶと、戻ったフォーカスにリングを出さない', async () => {
      await openStory(page, 'elements-select--default');
      const trigger = page.getByRole('combobox').first();
      await expect(trigger).toBeVisible({ timeout: 30_000 });
      await disableTransitions(page);

      await trigger.click();
      await page.getByRole('option', { name: 'インセイン' }).click();
      await expect(page.getByRole('listbox')).toBeHidden();
      await expect(trigger).toBeFocused();
      await expect(html(page)).toHaveAttribute('data-modality', 'pointer');
      await expect(trigger).toHaveCSS('outline-style', 'none');
    });

    await test.step('セレクトのトリガーへTabで移ると、リングを出す', async () => {
      const trigger = page.getByRole('combobox').first();
      await tabTo(page, trigger);
      await expect(html(page)).toHaveAttribute('data-modality', 'keyboard');
      await expect(trigger).toHaveCSS('outline-style', 'solid');
    });

    await test.step('クリックで入った文字入力欄には、入力位置を示すリングを出す', async () => {
      await openStory(page, 'elements-input--focus-styles');
      const input = page.getByPlaceholder('アイコン付き / field', {
        exact: true,
      });
      await expect(input).toBeVisible({ timeout: 30_000 });
      await disableTransitions(page);

      await input.click();
      await expect(input).toBeFocused();
      await expect(html(page)).toHaveAttribute('data-modality', 'pointer');
      await expect(input.locator('..')).toHaveCSS('outline-style', 'solid');
    });
  },
);
