import { expect } from '@playwright/test';

import {
  candidateTimeBlockLabel,
  toScheduleInput,
} from '../helpers/schedule-confirmation';
import { BasePage } from './base-page';

import type { Locator, Page } from '@playwright/test';
import type { AvailabilityTimeBlockInput } from '../../src/app/(main)/sessions/[id]/schedule/availability/interface';

/** 候補のシートが開くのを待つ1回あたりの時間。超えたらクリックが捨てられたとみて押し直す。 */
const DRAWER_OPEN_TIMEOUT_MS = 2_000;

/** datetime-local の値から日付だけを取り出す。 */
const toDay = (value: string) => value.slice(0, 'yyyy-MM-dd'.length);

/**
 * 日程確定ページのPage Object
 */
export class ScheduleConfirmPage extends BasePage {
  readonly pageTitle: Locator;
  readonly backLink: Locator;
  readonly calendarTitle: Locator;
  readonly emptyConfirmedMessage: Locator;
  readonly emptyRecommendationMessage: Locator;
  readonly actionBar: Locator;
  readonly confirmButton: Locator;
  private readonly candidatesToggle: Locator;
  private readonly candidatesDrawer: Locator;
  readonly editor: Locator;
  readonly startInput: Locator;
  readonly endInput: Locator;
  readonly addButton: Locator;
  readonly candidateRows: Locator;
  private readonly recommendationRows: Locator;
  readonly successMessage: Locator;
  private readonly selectionSummary: Locator;

  constructor(page: Page) {
    super(page);

    const panel = page.getByRole('region', {
      name: '日程を確定する',
      exact: true,
    });
    this.pageTitle = panel.getByRole('heading', {
      level: 1,
      name: '日程を確定する',
      exact: true,
    });
    this.backLink = panel.getByRole('link', {
      name: 'セッション詳細に戻る',
      exact: true,
    });
    this.calendarTitle = page.getByRole('heading', {
      level: 2,
      name: '日程確定カレンダー',
      exact: true,
    });
    this.emptyConfirmedMessage = page.getByText(
      '日程がまだ選択されていません。',
      { exact: true },
    );
    this.emptyRecommendationMessage = page.getByText(
      'スケジュールが不足しています',
    );
    this.actionBar = page.getByRole('region', {
      name: '選択内容と操作',
      exact: true,
    });
    this.confirmButton = this.actionBar.getByRole('button', {
      name: '日程を確定',
      exact: true,
    });
    this.successMessage = this.actionBar.getByText('確定日程を保存しました。', {
      exact: true,
    });
    this.selectionSummary = this.actionBar.getByText(/^選択中\s/);
    this.editor = page.getByRole('region', { name: '日程を追加', exact: true });
    this.startInput = this.editor.getByLabel('開始', { exact: true });
    this.endInput = this.editor.getByLabel('終了', { exact: true });
    this.addButton = this.editor.getByRole('button', {
      name: '追加',
      exact: true,
    });
    this.candidatesToggle = this.actionBar.getByRole('button', {
      name: /^おすすめ \(\d+\)$/,
    });
    this.candidatesDrawer = page.getByRole('dialog', {
      name: '候補と選択中の日程',
      exact: true,
    });
    this.candidateRows = page
      .getByRole('region', { name: '選択中の日程', exact: true })
      .getByRole('listitem');
    this.recommendationRows = page
      .getByRole('region', { name: 'おすすめ候補', exact: true })
      .getByRole('listitem');
  }

  /**
   * 今月を開いているカレンダーを、指定した日時の月（日本時間）まで送る。
   * 選択中の日程もおすすめも無いときは今月を開くので、来月の日は月を送らないと内容が出ない。
   */
  async advanceCalendarFromThisMonth(iso: string) {
    const monthIndex = (value: string) => {
      const local = toScheduleInput(value);
      return Number(local.slice(0, 4)) * 12 + Number(local.slice(5, 7));
    };
    await this.waitForReady();
    const steps = monthIndex(iso) - monthIndex(new Date().toISOString());
    for (let count = 0; count < steps; count += 1) {
      await this.page
        .getByRole('region', { name: '日程候補カレンダー', exact: true })
        .getByRole('button', { name: '次の月', exact: true })
        .click();
    }
  }

  /** 日程確定ページに遷移 */
  async goto(sessionId: string) {
    await this.navigate(`/sessions/${sessionId}/schedule/confirm`);
  }

  /** 各画面幅で共通の操作バーを表示し、その確定ボタンで保存する。 */
  async confirm(view?: 'desktop' | 'mobile') {
    if (view === 'mobile') await expect(this.candidatesToggle).toBeVisible();
    if (view === 'desktop') await expect(this.candidatesToggle).toBeHidden();
    await expect(
      this.page.getByRole('button', { name: '日程を確定', exact: true }),
    ).toHaveCount(1);
    await expect(this.confirmButton).toBeVisible();
    await expect(this.confirmButton).toBeEnabled();
    await this.confirmButton.click();
  }

  /**
   * 画面の準備（hydration）が終わるまで待つ。
   * 入力欄の既定値は hydration 後の effect で入るため、空でなくなったことを目印にする。
   */
  private async waitForReady() {
    await expect(this.startInput).not.toHaveValue('');
    await expect(this.endInput).not.toHaveValue('');
  }

  /** モバイルでは候補のシートを開いてから、選択した日程を読む。 */
  private async withCandidates(check: () => Promise<void>) {
    // 読み込み中はシートを開くボタンがまだ無く、PC の画面と取り違える
    await expect(this.actionBar).toBeVisible();
    if (!(await this.candidatesToggle.isVisible())) {
      await check();
      return;
    }
    // hydration の前に押したクリックは捨てられる。開いていなければ押し直す。
    // 入力欄の既定値は利用者が空にすることもあるため、準備完了の目印には使わない。
    await expect(async () => {
      if (
        (await this.candidatesToggle.getAttribute('aria-expanded')) !== 'true'
      )
        await this.candidatesToggle.click();
      await expect(this.candidatesDrawer).toBeVisible({
        timeout: DRAWER_OPEN_TIMEOUT_MS,
      });
    }).toPass();
    await check();
    await this.candidatesDrawer
      .getByRole('button', { name: '閉じる', exact: true })
      .click();
    await expect(this.candidatesDrawer).toBeHidden();
  }

  /** Asia/Tokyoの日時入力から、実際の追加ボタンで枠を追加する。 */
  async addTimeBlock(block: AvailabilityTimeBlockInput) {
    // 初期表示の空欄が選択日の既定値に置き換わってから編集する。
    await this.waitForReady();
    const summaryBefore = await this.selectionSummary.innerText();
    // 追加の前は、開始欄の日付が選択日と一致している。
    const selectedDay = toDay(await this.startInput.inputValue());
    const start = toScheduleInput(block.startAt);
    const end = toScheduleInput(block.endAt);
    await this.startInput.fill(start);
    await this.endInput.fill(end);
    await this.addButton.click();
    // 追加は非同期の検証のあとに反映される。
    await expect(this.selectionSummary).not.toHaveText(summaryBefore);
    // 選択日が変わると、合計の表示より少し遅れて入力欄が既定値（開始の3時間後など）に戻る。
    // 戻る前に次の枠を入力すると上書きされるため、2時間の枠の終了が残っている間は待つ。
    if (toDay(start) !== selectedDay)
      await expect(this.endInput).not.toHaveValue(end);
  }

  /** 提出されたスケジュールから出たおすすめの、いちばん上の候補を選ぶ。 */
  async selectFirstRecommendation() {
    // 画面が出る前は候補のシートがある画面幅かを見分けられず、hydration の前に押した候補は選ばれない。
    await expect(this.confirmButton).toBeVisible();
    await this.waitForReady();
    await this.withCandidates(() =>
      this.page
        .getByRole('button')
        .filter({ hasText: /必須参加者 \d+\/\d+/ })
        .filter({ visible: true })
        .first()
        .click(),
    );
  }

  /** 指定された位置の枠を削除し、候補数の更新を待つ。 */
  private async removeCandidate(index: number) {
    const count = await this.candidateRows.count();
    await this.candidateRows
      .nth(index)
      .getByRole('button', { name: /を削除$/ })
      .click();
    await expect(this.candidateRows).toHaveCount(count - 1);
  }

  /** 選択した日程から指定された枠を削除する。 */
  async removeTimeBlock(index: number) {
    await this.withCandidates(() => this.removeCandidate(index));
  }

  /** 対象一覧の末尾から削除し、既存候補をすべて除去する。 */
  async removeAllTimeBlocks() {
    await this.withCandidates(async () => {
      const count = await this.candidateRows.count();
      for (let index = count - 1; index >= 0; index -= 1) {
        await this.removeCandidate(index);
      }
    });
  }

  /** おすすめ候補が、渡した時間帯のものだけであることを確かめる。 */
  async expectRecommendations(blocks: readonly AvailabilityTimeBlockInput[]) {
    await this.withCandidates(async () => {
      await expect(this.recommendationRows).toHaveCount(blocks.length);
      for (const [index, block] of blocks.entries()) {
        await expect(
          this.recommendationRows
            .nth(index)
            .getByText(candidateTimeBlockLabel(block), { exact: true }),
        ).toBeVisible();
      }
    });
  }

  /** UI上の候補を全件比較し、余分な旧枠や欠落も検出する。 */
  async expectCandidates(blocks: readonly AvailabilityTimeBlockInput[]) {
    await expect(this.pageTitle).toBeVisible();
    await this.withCandidates(async () => {
      await expect(this.candidateRows).toHaveCount(blocks.length);
      for (const [index, block] of blocks.entries()) {
        await expect(
          this.candidateRows
            .nth(index)
            .getByText(candidateTimeBlockLabel(block), { exact: true }),
        ).toBeVisible();
      }
    });
  }
}
