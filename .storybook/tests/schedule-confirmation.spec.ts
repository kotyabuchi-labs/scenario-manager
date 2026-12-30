import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, timezoneId: 'UTC' });

test(
  '確定日程の保存失敗を通知し、旧枠と追加候補を保持して再試行できる',
  {
    tag: ['@case:schedule-save-error', '@variant:save-error', '@binding:main'],
  },
  async ({ page }) => {
    // このStoryのcallbackは常にResult失敗を返す。DBや認可の証拠にはしない。
    const storyId = 'pages-sessions-日程の確定--confirm-save-error';
    await page.goto(
      `/iframe.html?id=${encodeURIComponent(storyId)}&viewMode=story`,
    );
    const editor = page.getByRole('region', {
      name: '日程を追加',
      exact: true,
    });
    await expect(editor).toBeVisible();
    const actions = page.getByRole('region', {
      name: '選択内容と操作',
      exact: true,
    });
    const recommendations = actions.getByRole('button', {
      name: /^おすすめ \(\d+\)$/,
    });
    const drawer = page.getByRole('dialog', { name: '候補と選択中の日程' });
    const selectedBlocks = drawer
      .getByRole('region', { name: '選択中の日程', exact: true })
      .getByRole('listitem');
    const expectSelectedBlocks = async (blocks: RegExp[]) => {
      await recommendations.click();
      await expect(drawer).toBeVisible();
      await expect(selectedBlocks).toHaveText(blocks);
      await drawer.getByRole('button', { name: '閉じる', exact: true }).click();
      await expect(drawer).toBeHidden();
    };

    const oldBlock = /3\/1 .*12:00〜15:00/;
    await expectSelectedBlocks([oldBlock]);

    // Story と同じく、過ぎない日付（来年）を使う。
    const year = new Date().getFullYear() + 1;
    for (const block of [
      { start: `${year}-03-02T12:00`, end: `${year}-03-02T14:00` },
      { start: `${year}-03-03T18:00`, end: `${year}-03-03T20:00` },
    ]) {
      await editor.getByLabel('開始', { exact: true }).fill(block.start);
      await editor.getByLabel('終了', { exact: true }).fill(block.end);
      await editor.getByRole('button', { name: '追加', exact: true }).click();
    }
    const expectedBlocks = [
      oldBlock,
      /3\/2 .*12:00〜14:00/,
      /3\/3 .*18:00〜20:00/,
    ];
    await expectSelectedBlocks(expectedBlocks);
    const confirm = actions.getByRole('button', {
      name: '日程を確定',
      exact: true,
    });

    for (const attempt of [1, 2]) {
      await expect(confirm).toBeEnabled();
      await confirm.click();
      await expect(actions.getByRole('alert')).toHaveText(
        `日程を確定できませんでした。日程を保存できませんでした（${attempt}回目）`,
      );
      await expectSelectedBlocks(expectedBlocks);
      await expect(
        actions.getByRole('button', { name: '確定中...', exact: true }),
      ).toHaveCount(0);
      await expect(confirm).toBeEnabled();
      await expect(editor.getByLabel('開始', { exact: true })).toBeEnabled();
      await expect(editor.getByLabel('終了', { exact: true })).toBeEnabled();
      await expect(
        editor.getByRole('button', { name: '追加', exact: true }),
      ).toBeEnabled();
      await expect(
        actions.getByText('確定日程を保存しました。', { exact: true }),
      ).toHaveCount(0);
    }
  },
);
