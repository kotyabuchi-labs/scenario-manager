import { expect, test } from '@playwright/test';

/**
 * Input のフォーカス表示と、アイコンからのフォーカス移動。
 * 旧onPanelの内側の影とクリック時にリングを消す仕様は、
 * fieldでも外側リングを残す方針（6476c123、258f7731）へ移行した。
 */
test.beforeEach(async ({ page }) => {
  await page.goto(
    '/iframe.html?id=elements-input--focus-styles&viewMode=story',
  );
  await expect(
    page.getByPlaceholder('アイコン付き / field', { exact: true }),
  ).toBeVisible({
    timeout: 30_000,
  });
  // トランジションの途中の値を読まないようにする。
  await page.addStyleTag({
    content: '*, *::before, *::after { transition: none !important; }',
  });
});

test(
  'field の地・リングとアイコンによるフォーカスを確認する',
  {
    tag: [
      '@case:storybook-input-field-focus',
      '@variant:field-focus',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const previous = page.getByPlaceholder('field', { exact: true });
    const input = page.getByPlaceholder('アイコン付き / field', {
      exact: true,
    });
    const wrapper = input.locator('..');

    const focusPrevious = async () => {
      await previous.click();
      await expect(previous).toBeFocused();
      await expect(input).not.toBeFocused();
    };
    const expectRing = async () => {
      await expect(wrapper).toHaveCSS('outline-style', 'solid');
      await expect(wrapper).toHaveCSS('outline-width', '2px');
    };

    await test.step('field はクリックで地を明るくし、内側の影を付けずに 2px のリングを出す', async () => {
      await focusPrevious();
      const colors = await wrapper.evaluate((element) => {
        // ブラウザーと同じ表記に正規化したトークンの値で比較する。
        const sample = document.createElement('span');
        element.appendChild(sample);
        try {
          sample.style.backgroundColor = 'var(--colors-bg-field)';
          const resting = getComputedStyle(sample).backgroundColor;
          sample.style.backgroundColor = 'var(--colors-bg-card-hover)';
          return { resting, focused: getComputedStyle(sample).backgroundColor };
        } finally {
          sample.remove();
        }
      });
      expect(colors.resting).not.toBe(colors.focused);
      await expect(wrapper).toHaveCSS('background-color', colors.resting);

      await input.click();
      await expect(input).toBeFocused();
      await expect(wrapper).toHaveCSS('background-color', colors.focused);
      await expectRing();
      await expect(wrapper).toHaveCSS('box-shadow', 'none');
    });

    await test.step('field は Tab で移動して入ったときは 2px のリングを出す', async () => {
      await focusPrevious();
      await page.keyboard.press('Tab');
      await expect(input).toBeFocused();
      await expectRing();
    });

    await test.step('field は Tab の後にクリックで入り直しても 2px のリングを出す', async () => {
      await focusPrevious();
      await page.keyboard.press('Tab');
      await expect(input).toBeFocused();
      await expectRing();

      await focusPrevious();
      await input.click();
      await expect(input).toBeFocused();
      await expectRing();
    });

    await test.step('prefix のアイコンをクリックしても入力欄にフォーカスする', async () => {
      await focusPrevious();
      await wrapper.locator('svg').click();
      await expect(input).toBeFocused();
    });
  },
);

test(
  'ring はクリックでフォーカスすると 2px のリングを出す',
  {
    tag: [
      '@case:storybook-input-ring-click',
      '@variant:ring-click',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await test.step('ring はクリックでフォーカスすると 2px のリングを出す', async () => {
      const input = page.getByPlaceholder('アイコン付き / ring', {
        exact: true,
      });
      await expect(input).not.toBeFocused();
      await input.click();
      await expect(input).toBeFocused();

      const wrapper = input.locator('..');
      await expect(wrapper).toHaveCSS('outline-style', 'solid');
      await expect(wrapper).toHaveCSS('outline-width', '2px');
    });
  },
);
