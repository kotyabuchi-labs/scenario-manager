import { BasePage } from './base-page';

import type { Locator, Page } from '@playwright/test';

/** シナリオ詳細の共通表示。2ペインと単独ページの両方で使用する。 */
export class ScenarioDetailPage extends BasePage {
  readonly pane: Locator;
  readonly title: Locator;
  /** 旧モバイル登録が参照する、刷新前の詳細操作。 */
  readonly closeControl: Locator;
  readonly backControl: Locator;
  readonly article: Locator;
  /** 見出しの上の画像。画像の無いシナリオには無い */
  readonly coverImage: Locator;
  readonly playerCount: Locator;
  readonly playTime: Locator;
  readonly overviewHeading: Locator;
  readonly basicInfoHeading: Locator;
  readonly sessionHeading: Locator;
  readonly nextSessionHeading: Locator;
  readonly videoHeading: Locator;
  readonly reviewHeading: Locator;
  readonly createSessionLink: Locator;
  /** 登録者と運営にだけ出る */
  readonly editLink: Locator;
  readonly favoriteToggle: Locator;
  readonly playedToggle: Locator;
  readonly playedCount: Locator;
  readonly toc: Locator;
  /** 詳細ペインのスクロール領域（2ペイン時。ScrollArea のスクロール要素） */
  readonly scrollArea: Locator;
  readonly tocTrigger: Locator;

  constructor(page: Page) {
    super(page);

    this.pane = page
      .getByRole('region', { name: 'シナリオ詳細', exact: true })
      .filter({ visible: true });
    this.scrollArea = this.pane.locator('[data-can-scroll-down]').first();
    this.title = this.pane.getByRole('heading', { level: 1 });
    this.closeControl = this.pane
      .getByRole('button', { name: '閉じる' })
      .or(this.pane.getByRole('link', { name: '閉じる' }));
    this.backControl = this.pane
      .getByRole('button', { name: 'シナリオ一覧に戻る' })
      .or(this.pane.getByRole('link', { name: 'シナリオ一覧に戻る' }));
    this.article = this.pane.getByRole('article');
    // 飾りの画像（alt が空）なので role では取れない。
    this.coverImage = this.article.locator('header img');
    this.playerCount = this.value('プレイ人数');
    this.playTime = this.value('想定時間');
    this.overviewHeading = this.article.getByRole('heading', {
      name: '概要',
      exact: true,
    });
    this.basicInfoHeading = this.article.getByRole('heading', {
      name: '基本情報',
      exact: true,
    });
    this.sessionHeading = this.pane.getByRole('heading', {
      name: '関連セッション',
      exact: true,
    });
    this.nextSessionHeading = this.pane.getByRole('heading', {
      name: '次回の開催',
      exact: true,
    });
    this.videoHeading = this.pane.getByRole('heading', {
      name: 'プレイ動画',
      exact: true,
    });
    this.reviewHeading = this.pane.getByRole('heading', { name: /レビュー/ });
    this.createSessionLink = this.article.getByRole('link', {
      name: 'このシナリオで募集する',
      exact: true,
    });
    this.editLink = this.article.getByRole('link', {
      name: '編集',
      exact: true,
    });
    this.favoriteToggle = this.article.getByRole('button', {
      name: 'お気に入り',
      exact: true,
    });
    this.playedCount = this.value('プレイ済み');
    this.playedToggle = this.article.getByRole('button', {
      name: 'プレイ済み',
      exact: true,
    });
    // 狭い画面の目次はポータルに描画される。
    this.toc = page
      .getByRole('navigation', { name: '目次', exact: true })
      .filter({ visible: true });
    this.tocTrigger = this.pane.getByRole('button', {
      name: '目次',
      exact: true,
    });
  }

  /** 見出しの下に並ぶ数値と基本情報のうち、label の値 */
  value(label: string) {
    return this.article
      .getByRole('term')
      .filter({ hasText: new RegExp(`^${label}$`) })
      .locator('..')
      .getByRole('definition');
  }

  async goto(scenarioId: string, query = '') {
    await this.navigate(`/scenarios/${scenarioId}${query}`);
  }
}
