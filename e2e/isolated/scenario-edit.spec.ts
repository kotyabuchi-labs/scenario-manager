import { expect, scenarioCreateTest as test } from '../fixtures/test';
import { ScenarioDetailPage } from '../pages/scenario-detail-page';
import { ScenarioEditPage } from '../pages/scenario-edit-page';
import { ScenarioNewPage } from '../pages/scenario-new-page';
import { ScenariosPage } from '../pages/scenarios-page';

const DETAIL_URL = /\/scenarios\/[0-9A-HJKMNP-TV-Z]{26}$/;

test(
  '登録したシナリオを詳細の「編集」から直すと、詳細を開き直しても、一覧を開いても、直した内容が出る',
  {
    tag: ['@case:scenario-edit-persists', '@variant:creator', '@binding:main'],
  },
  async ({ scenarioCreateFixture: { tagName }, asActor }) => {
    const page = await (await asActor('creator-only')).newPage();
    const registration = new ScenarioNewPage(page);
    const detail = new ScenarioDetailPage(page);
    const list = new ScenariosPage(page);
    const edit = new ScenarioEditPage(page);
    const oldName = `深海より還る声 ${tagName}`;
    const newName = `深海に沈む声 ${tagName}`;

    await registration.goto();
    await registration.fillRequired({
      name: oldName,
      system: 'E2EテストシステムB',
      handout: '秘匿',
    });
    await registration.textbox('作者名').fill('潮見');
    await registration.number('最小プレイ人数').fill('3');
    await registration.submitButton.click();
    await expect(page).toHaveURL(DETAIL_URL);
    const detailPath = new URL(page.url()).pathname;

    await test.step('一覧から詳細を開き、「編集」を押すと、今の内容が入った編集の画面に移る', async () => {
      // 直す前の名前の一覧を読み込んでおき、保存で読み直されることを確かめる
      await list.openFromMenu();
      await list.scenarioCards.filter({ hasText: oldName }).click();
      await expect(detail.title).toHaveText(oldName);
      await detail.editLink.click();
      await expect(page).toHaveURL(`${detailPath}/edit`);
      await expect(edit.textbox('シナリオ名')).toHaveValue(oldName);
      await expect(edit.textbox('作者名')).toHaveValue('潮見');
      await expect(edit.number('最小プレイ人数')).toHaveValue('3');
    });

    await test.step('直して保存すると、直した内容の詳細に移る', async () => {
      await edit.textbox('シナリオ名').fill(newName);
      await edit.textbox('作者名').fill('');
      await edit.textbox('シナリオ概要').fill('沈んだ町の鐘が鳴る。');
      await edit.form.getByRole('button', { name: tagName }).click();
      await edit.number('最小プレイ人数').fill('2');
      await edit.number('最大プレイ人数').fill('4');
      await edit.submitButton.click();
      await expect(page).toHaveURL((url) => url.pathname === detailPath);
      await expect(detail.title).toHaveText(newName);
    });

    await test.step('画面の中の移動で一覧を開くと、直した名前で出る', async () => {
      await list.openFromMenu();
      await expect(
        list.scenarioCards.filter({ hasText: newName }),
      ).toBeVisible();
      await expect(list.scenarioCards.filter({ hasText: oldName })).toHaveCount(
        0,
      );
    });

    await test.step('詳細を開き直しても、直した内容が出る', async () => {
      await detail.goto(detailPath.split('/').at(-1) ?? '');
      await expect(detail.title).toHaveText(newName);
      await expect(detail.value('作者')).toHaveCount(0);
      await expect(detail.value('プレイ人数')).toHaveText('2〜4人');
      await expect(detail.value('ハンドアウト')).toHaveText('秘匿HO');
      await expect(
        detail.article.getByText('沈んだ町の鐘が鳴る。'),
      ).toBeVisible();
      await expect(
        detail.article.getByText(tagName, { exact: true }),
      ).toBeVisible();
    });
  },
);
