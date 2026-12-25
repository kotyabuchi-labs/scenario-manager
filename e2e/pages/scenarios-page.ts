import { expect } from '@playwright/test';

import { sharedSeedFilterTagName } from '../fixtures/fixtureSchema';
import { sharedSeedContextFromEnvironment } from '../fixtures/sharedSeedContext';
import { BasePage } from './base-page';

import type { Locator, Page } from '@playwright/test';

/** シナリオ一覧の操作と、2ペイン時の一覧領域を表す。 */
export class ScenariosPage extends BasePage {
  readonly listPane: Locator;
  readonly detailPane: Locator;
  /** カード一覧のスクロール領域（PC の一覧単独表示。ScrollArea のスクロール要素） */
  readonly cardScrollArea: Locator;
  /** 常設の絞り込みパネルのスクロール領域（PC の一覧単独表示） */
  readonly filterScrollArea: Locator;
  /** 詳細を開いている間の、左ペインの行一覧のスクロール領域 */
  readonly compactScrollArea: Locator;
  readonly compactBackLink: Locator;
  /** 絞り込み（PC は常設パネル、狭い幅は「絞り込み」ボタンで開くシート） */
  readonly filters: Locator;
  /** 狭い幅で絞り込みシートを開くボタン（PC では非表示） */
  readonly filterButton: Locator;
  readonly searchInput: Locator;
  readonly clearFiltersButton: Locator;
  readonly scenarioCards: Locator;
  readonly emptyMessage: Locator;
  readonly resultCount: Locator;
  readonly sortTrigger: Locator;
  readonly loadMoreButton: Locator;

  constructor(page: Page) {
    super(page);

    this.listPane = page.getByRole('region', { name: 'シナリオ一覧' });
    this.detailPane = page.getByRole('region', { name: 'シナリオ詳細' });
    // ScrollArea のスクロール要素（続きの有無を data-can-scroll-* で持つ）
    const scrollViewport = '[data-can-scroll-down]';
    this.cardScrollArea = this.listPane.locator(scrollViewport).filter({
      has: page.getByRole('heading', { name: 'シナリオ', level: 1 }),
    });
    this.filterScrollArea = page
      .getByRole('region', { name: '絞り込み' })
      .locator(scrollViewport);
    this.compactScrollArea = this.listPane.locator(scrollViewport).filter({
      has: page.locator('a[aria-current="page"]'),
    });
    this.compactBackLink = this.listPane.getByRole('link', {
      name: '一覧に戻る',
      exact: true,
    });
    // 非表示の側はアクセシビリティツリーから外れるため、見えている方だけに解決する。
    this.filters = page
      .getByRole('region', { name: '絞り込み' })
      .or(page.getByRole('dialog', { name: '絞り込み' }));
    this.filterButton = this.listPane.getByRole('button', {
      name: /^絞り込み/,
    });
    this.searchInput = this.listPane.getByRole('combobox', {
      name: 'フリーワード検索',
    });
    this.clearFiltersButton = this.filters.getByRole('button', {
      name: 'フィルターをクリア',
    });
    // ULIDの先頭は01。/scenarios/newなどの導線を除外する。
    this.scenarioCards = this.listPane.locator('a[href^="/scenarios/01"]');
    this.emptyMessage = this.listPane.getByText(
      '条件に一致するシナリオが見つかりませんでした',
    );
    this.resultCount = this.listPane.getByText(/検索結果：\d+件/);
    this.sortTrigger = this.listPane.locator(
      '[data-scope="select"][data-part="trigger"][aria-label="並び替え"]',
    );
    this.loadMoreButton = this.listPane.getByRole('button', {
      name: 'もっと見る',
    });
  }

  async goto(query = '') {
    await this.navigate(`/scenarios${query}`);
  }

  /** 開いている画面から、メニューのリンクで一覧へ移る */
  async openFromMenu() {
    await this.page
      .getByRole('navigation')
      .getByRole('link', { name: 'シナリオ', exact: true })
      .filter({ visible: true })
      .click();
    await expect(this.page).toHaveURL(
      ({ pathname }) => pathname === '/scenarios',
    );
  }

  /** 観測開始後に発生した検索 API リクエストの件数を取得する。 */
  trackSearchRequestCount() {
    let count = 0;
    this.page.on('request', (request) => {
      if (new URL(request.url()).pathname === '/api/scenarios/search') {
        count += 1;
      }
    });
    return () => count;
  }

  /** キーワードは Enter で確定する */
  async search(keyword: string) {
    await this.searchInput.fill(keyword);
    if ((await this.searchInput.getAttribute('aria-expanded')) === 'true') {
      await this.searchInput.press('Escape');
    }
    await this.searchInput.press('Enter');
  }

  /** 絞り込みを操作できる状態にする（狭い幅ではシートを開く） */
  async openFilters() {
    // 一覧は Suspense の境界で後から表示される。domcontentloaded の直後はまだ隠れていることがあり、
    // その時点の isVisible() で判断するとボタンを押さずに進んでしまうため、どちらかが見えるまで待つ。
    await this.filterButton.or(this.filters).waitFor({ state: 'visible' });
    if (await this.filterButton.isVisible()) {
      await this.filterButton.click();
    }
    await this.filters.waitFor({ state: 'visible' });
  }

  /** 狭い幅で開いた絞り込みシートだけを閉じる。 */
  async closeFilters() {
    const closeButton = this.filters.getByRole('button', {
      name: /^\d+件を表示$/,
    });
    if (await closeButton.isVisible()) {
      await closeButton.click();
      // 閉じるアニメーションの間はシートが残るため、閉じ終わるまで待つ。
      await this.page
        .getByRole('dialog', { name: '絞り込み' })
        .waitFor({ state: 'hidden' });
    }
  }

  /** 絞り込みの項目を、見出しと選択肢の並びで取得する（パネルとシートの見比べ用）。 */
  async getFilterItems() {
    const groups = this.filters
      .getByRole('radiogroup')
      .or(this.filters.getByRole('group'));
    // 分類は件数と一緒に後から出るため、そろってから読む。
    await this.filters
      .getByRole('radio', { name: /^すべて \d+件$/ })
      .waitFor({ state: 'visible' });
    return Promise.all(
      (await groups.all()).map((group) => group.ariaSnapshot()),
    );
  }

  /** アプリの外枠を除いた一覧の領域が、指定した幅になるように画面の幅を変える。 */
  async resizeListArea(width: number) {
    const viewport = this.page.viewportSize();
    if (!viewport) throw new Error('画面の大きさが決まっていません。');
    const current = await this.listPane.evaluate((pane) => {
      let element = pane.parentElement;
      while (
        element &&
        getComputedStyle(element).containerType !== 'inline-size'
      )
        element = element.parentElement;
      if (!element) throw new Error('一覧の領域が見つかりません。');
      return Number.parseFloat(getComputedStyle(element).width);
    });
    await this.page.setViewportSize({
      width: viewport.width - current + width,
      height: viewport.height,
    });
  }

  /** この実行が作成した絞り込みタグだけを指す。 */
  getOwnedTagFilter() {
    const ownerTag = sharedSeedContextFromEnvironment()?.context.ownerTag;
    if (!ownerTag) throw new Error('絞り込みタグの所有設定がありません。');

    const name = sharedSeedFilterTagName(ownerTag);
    const group = this.filters.getByRole('group', {
      name: 'タグ',
      exact: true,
    });
    return {
      name,
      checkbox: group.getByRole('checkbox', {
        name: new RegExp(`^${name}（(?:指定なし|含む|除外)）$`, 'u'),
      }),
      expandButton: group.getByRole('button', { name: /^他\d+件を表示$/ }),
    };
  }

  async clickScenarioCard(index = 0) {
    await this.scenarioCards.nth(index).click();
  }

  /** 一覧に並んでいるシナリオの ID を、上から順に取得する。 */
  async getScenarioIds() {
    return this.scenarioCards.evaluateAll((links) =>
      links.map((link) => link.getAttribute('data-scenario-id')),
    );
  }

  async getCardCount(): Promise<number> {
    return this.scenarioCards.count();
  }

  async selectSort(label: string) {
    await this.sortTrigger.click();
    await this.page
      .locator('[data-scope="select"][data-part="item"]')
      .filter({ hasText: label })
      .click();
  }
}
