import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  checkRateLimitAction,
  createFeedbackAction,
  updateFeedbackAction,
} from './actions';
import { FeedbackModal } from './FeedbackModal';

import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import { FeedbackCategories } from '@/db/enum';
import { resizeImageKeepAspect } from '@/lib/image';
import { err, ok } from '@/types/result';

vi.mock('./actions', () => ({
  checkRateLimitAction: vi.fn(),
  createFeedbackAction: vi.fn(),
  updateFeedbackAction: vi.fn(),
}));

vi.mock('@/lib/image', () => ({
  resizeImageKeepAspect: vi.fn(),
}));

const createObjectURL = vi.fn<(file: Blob) => string>();
const revokeObjectURL = vi.fn<(url: string) => void>();
const previewUrl = 'blob:feedback-screenshot';

const makeScreenshot = () =>
  new File(['画像の内容'], '一覧.png', { type: 'image/png' });

const getScreenshotInput = () => {
  const input = screen
    .getByRole('dialog', { name: 'フィードバックを送る' })
    .querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error('添付ファイルの入力欄が見つかりません');
  return input;
};

const renderDialog = async (onSuccess = vi.fn()) => {
  render(<FeedbackModal open onOpenChange={vi.fn()} onSuccess={onSuccess} />);
  return within(
    await screen.findByRole('dialog', { name: 'フィードバックを送る' }),
  );
};

describe('FeedbackModal', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    createObjectURL.mockReturnValue(previewUrl);
    vi.stubGlobal(
      'URL',
      class extends URL {
        static override createObjectURL = createObjectURL;
        static override revokeObjectURL = revokeObjectURL;
      },
    );
    vi.mocked(resizeImageKeepAspect).mockImplementation(async (file) => file);
    mockVisibleClientRects();

    vi.mocked(checkRateLimitAction).mockResolvedValue(
      ok({ isLimited: false, remaining: 10 }),
    );
    vi.mocked(createFeedbackAction).mockResolvedValue(
      ok({ feedbackId: 'test-feedback' }),
    );
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('4つの種類を表示し、クリックと矢印キーで単一選択できる', async () => {
    const user = userEvent.setup();
    const dialog = await renderDialog();
    const categories = within(dialog.getByRole('radiogroup', { name: '種類' }));

    expect(categories.getAllByRole('radio')).toHaveLength(4);
    expect(categories.getByRole('radio', { name: '機能要望' })).toBeChecked();

    await user.click(categories.getByText('その他', { exact: true }));
    expect(categories.getByRole('radio', { name: 'その他' })).toBeChecked();

    await user.keyboard('{ArrowLeft}');
    const uiCategory = categories.getByRole('radio', { name: '画面・操作性' });
    expect(uiCategory).toBeChecked();
    expect(uiCategory).toHaveFocus();
    expect(categories.getByRole('radio', { name: 'その他' })).not.toBeChecked();
  });

  it.each([
    {
      label: '不具合',
      title: '例: 募集一覧でシステムを2つ選ぶと、1件も出なくなる',
      description:
        '例: スマホで募集一覧を開き、システムで「クトゥルフ神話TRPG」と「エモクロアTRPG」を選ぶと、何も出なくなりました。',
    },
    {
      label: '機能要望',
      title: '例: スマホで募集を絞り込みたい',
      description:
        '例: 外出先で、遊べるシステムと曜日に合う募集だけを探したいです。',
    },
    {
      label: '画面・操作性',
      title: '例: 日程を確定するボタンが見つけにくい',
      description:
        '例: 候補を選んだあと、どこを押せば確定できるのか迷いました。',
    },
    {
      label: 'その他',
      title: '例: 友だちに紹介するページがほしい',
      description: '例: 気になったこと・思いついたことを自由に書いてください。',
    },
  ])('$label を選ぶとタイトルと詳細に対応する例文を表示する', async ({
    label,
    title,
    description,
  }) => {
    const user = userEvent.setup();
    const dialog = await renderDialog();

    await user.click(dialog.getByText(label, { exact: true }));

    expect(dialog.getByRole('textbox', { name: /^タイトル/ })).toHaveAttribute(
      'placeholder',
      title,
    );
    expect(dialog.getByRole('textbox', { name: /^詳細/ })).toHaveAttribute(
      'placeholder',
      description,
    );
  });

  it('必須欄が空のときにエラーを表示する', async () => {
    const user = userEvent.setup();
    const dialog = await renderDialog();

    await user.click(dialog.getByRole('button', { name: '送信する' }));

    expect(await dialog.findByText('タイトルを入力してください')).toBeVisible();
    expect(await dialog.findByText('詳細を入力してください')).toBeVisible();
    expect(dialog.getByRole('textbox', { name: /^タイトル/ })).toBeInvalid();
    expect(dialog.getByRole('textbox', { name: /^詳細/ })).toBeInvalid();
    expect(createFeedbackAction).not.toHaveBeenCalled();
  });

  it('公開の注記を表示し、どの種類でも添付操作を表示する', async () => {
    const user = userEvent.setup();
    const dialog = await renderDialog();
    const categories = within(dialog.getByRole('radiogroup', { name: '種類' }));

    expect(
      dialog.getByRole('textbox', { name: /^詳細/ }),
    ).toHaveAccessibleDescription(
      '送ると「みんなのフィードバック」に公開され、ほかの人も投票やコメントができます',
    );

    for (const label of ['不具合', '画面・操作性', '機能要望', 'その他']) {
      await user.click(categories.getByText(label, { exact: true }));
      expect(
        dialog.getByRole('button', { name: 'スクリーンショットを添付' }),
      ).toBeVisible();
    }
  });

  it('画像を選ぶとプレビューが表示され、外した画像をもう一度選べる', async () => {
    const user = userEvent.setup();
    const dialog = await renderDialog();
    await user.click(dialog.getByText('不具合', { exact: true }));

    const screenshot = makeScreenshot();
    await user.upload(getScreenshotInput(), screenshot);

    const image = await dialog.findByRole('img', {
      name: '添付するスクリーンショット',
    });
    expect(image).toHaveAttribute('src', previewUrl);
    expect(dialog.getByText('一覧.png')).toBeVisible();
    expect(
      dialog.queryByRole('button', { name: 'スクリーンショットを添付' }),
    ).not.toBeInTheDocument();
    // 添付ボタンが消えても、フォーカスは「外す」に移って失われない
    const removeButton = dialog.getByRole('button', {
      name: 'スクリーンショットを外す',
    });
    await waitFor(() => expect(removeButton).toHaveFocus());

    await user.click(removeButton);
    expect(image).not.toBeInTheDocument();
    expect(revokeObjectURL).toHaveBeenCalledWith(previewUrl);
    const attachButton = dialog.getByRole('button', {
      name: 'スクリーンショットを添付',
    });
    expect(attachButton).toBeEnabled();
    await waitFor(() => expect(attachButton).toHaveFocus());

    await user.upload(getScreenshotInput(), screenshot);
    expect(await dialog.findByRole('img')).toBeVisible();
    expect(resizeImageKeepAspect).toHaveBeenCalledTimes(2);
  });

  it(
    '画像の「スクリーンショットを外す」を押してから送ると、画像の無い投稿になる',
    { meta: { criteria: ['feedback.screenshot.remove'] } },
    async () => {
      const user = userEvent.setup();
      const dialog = await renderDialog();
      await user.upload(getScreenshotInput(), makeScreenshot());
      const attached = within(
        await dialog.findByRole('region', {
          name: '添付したスクリーンショット',
        }),
      );
      await user.click(
        attached.getByRole('button', { name: 'スクリーンショットを外す' }),
      );
      await user.type(
        dialog.getByRole('textbox', { name: /^タイトル/ }),
        '検索条件を保存したい',
      );
      await user.type(
        dialog.getByRole('textbox', { name: /^詳細/ }),
        'よく使う条件を残したいです。',
      );
      await user.click(dialog.getByRole('button', { name: '送信する' }));

      await waitFor(() => expect(createFeedbackAction).toHaveBeenCalledOnce());
      const formData = vi.mocked(createFeedbackAction).mock.calls[0]?.[0];
      expect(formData?.get('title')).toBe('検索条件を保存したい');
      expect(formData?.has('screenshot')).toBe(false);
    },
  );

  it(
    'どの種類を選んでも「画面の要素を選ぶ」が表示される',
    { meta: { criteria: ['feedback.element.pick.entry'] } },
    async () => {
      const user = userEvent.setup();
      const dialog = await renderDialog();
      const categories = within(
        dialog.getByRole('radiogroup', { name: '種類' }),
      );

      for (const label of ['不具合', '画面・操作性', '機能要望', 'その他']) {
        await user.click(categories.getByText(label, { exact: true }));
        expect(categories.getByRole('radio', { name: label })).toBeChecked();
        expect(
          dialog.getByRole('button', { name: '画面の要素を選ぶ' }),
        ).toBeVisible();
      }
    },
  );

  it(
    '編集のダイアログには「画面の要素を選ぶ」が表示されない',
    { meta: { criteria: ['feedback.element.pick.not-in-edit'] } },
    async () => {
      render(
        <FeedbackModal
          open
          onOpenChange={vi.fn()}
          editTarget={{
            feedbackId: 'test-feedback',
            category: FeedbackCategories.BUG.value,
            title: '表示が崩れる',
            description: '一覧の表示が崩れます。',
          }}
        />,
      );
      const dialog = within(
        await screen.findByRole('dialog', { name: 'フィードバックを編集' }),
      );
      expect(dialog.getByRole('textbox', { name: /^タイトル/ })).toBeVisible();
      expect(
        dialog.queryByRole('button', { name: '画面の要素を選ぶ' }),
      ).not.toBeInTheDocument();
    },
  );

  it('種類を切り替えても添付した画像は残る', async () => {
    const user = userEvent.setup();
    const dialog = await renderDialog();
    await user.click(dialog.getByText('不具合', { exact: true }));
    await user.upload(getScreenshotInput(), makeScreenshot());
    const image = await dialog.findByRole('img');

    await user.click(dialog.getByText('機能要望', { exact: true }));

    expect(image).toBeVisible();
    expect(dialog.getByText('一覧.png')).toBeVisible();
    expect(revokeObjectURL).not.toHaveBeenCalled();
  });

  it('画像の縮小に失敗したときは元の画像をプレビューし、アンマウントで解放する', async () => {
    vi.mocked(resizeImageKeepAspect).mockRejectedValueOnce(
      new Error('縮小できませんでした'),
    );
    const user = userEvent.setup();
    const { unmount } = render(<FeedbackModal open onOpenChange={vi.fn()} />);
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByText('不具合', { exact: true }));
    const screenshot = makeScreenshot();
    await user.upload(getScreenshotInput(), screenshot);

    expect(await dialog.findByRole('img')).toBeVisible();
    expect(createObjectURL).toHaveBeenCalledWith(screenshot);
    expect(dialog.getByText('一覧.png')).toBeVisible();

    unmount();
    expect(revokeObjectURL).toHaveBeenCalledWith(previewUrl);
  });

  it('送信フォームからみんなのフィードバックを見られる', async () => {
    const dialog = await renderDialog();

    expect(dialog.getByText('似た声がないか覗いてみませんか？')).toBeVisible();
    expect(
      dialog.getByRole('link', { name: 'みんなのフィードバックを見る' }),
    ).toHaveAttribute('href', '/feedback');
    expect(
      dialog.getByText('現在のページURLやブラウザの情報が自動で送信されます'),
    ).toBeVisible();
  });

  it('投稿上限に達したときは案内を表示し、見出しの閉じるボタンにフォーカスする', async () => {
    const rateLimit =
      Promise.withResolvers<Awaited<ReturnType<typeof checkRateLimitAction>>>();
    vi.mocked(checkRateLimitAction).mockReturnValue(rateLimit.promise);
    const dialog = await renderDialog();
    const title = dialog.getByRole('textbox', { name: /^タイトル/ });
    await waitFor(() => expect(title).toHaveFocus());

    rateLimit.resolve(ok({ isLimited: true, remaining: 0 }));

    // 上限の案内に切り替わると、添付欄（読み上げ用の status を持つ）は消える
    await waitFor(() =>
      expect(dialog.getByRole('status')).toHaveTextContent(
        '1日のフィードバック投稿上限（10件）に達しました。',
      ),
    );
    const status = dialog.getByRole('status');
    expect(status).toHaveTextContent('明日またお試しください。');
    expect(
      within(status).getByRole('link', {
        name: 'みんなのフィードバックを見る',
      }),
    ).toHaveAttribute('href', '/feedback');
    const close = dialog.getByRole('button', { name: '閉じる' });
    expect(dialog.getAllByRole('button')).toEqual([close]);
    await waitFor(() => expect(close).toHaveFocus());
  });

  it('編集フォームでは投稿用の案内と注記を表示せず、更新後は閉じるボタンにフォーカスする', async () => {
    vi.mocked(updateFeedbackAction).mockResolvedValue(ok(undefined));
    const user = userEvent.setup();
    const editTarget = {
      feedbackId: 'test-feedback',
      category: FeedbackCategories.BUG.value,
      title: '検索条件を変更すると表示が崩れる',
      description: '検索条件を選び直すと一覧の表示が崩れます。',
    };
    const onOpenChange = vi.fn();
    render(
      <FeedbackModal
        open
        onOpenChange={onOpenChange}
        editTarget={editTarget}
      />,
    );
    const dialog = within(
      await screen.findByRole('dialog', { name: 'フィードバックを編集' }),
    );
    expect(dialog.getByRole('textbox', { name: /^タイトル/ })).toHaveValue(
      editTarget.title,
    );
    expect(dialog.getByRole('textbox', { name: /^詳細/ })).toHaveValue(
      editTarget.description,
    );
    expect(dialog.queryByText(/似た声|公開され|自動で送信されます/)).toBeNull();
    expect(dialog.queryByRole('link')).toBeNull();
    expect(
      dialog.queryByRole('button', { name: 'スクリーンショットを添付' }),
    ).not.toBeInTheDocument();
    expect(checkRateLimitAction).not.toHaveBeenCalled();

    await user.click(dialog.getByRole('button', { name: '更新する' }));

    await waitFor(() =>
      expect(dialog.getByRole('status')).toHaveTextContent(
        'フィードバックを更新しました。',
      ),
    );
    await waitFor(() =>
      expect(dialog.getByRole('button', { name: '閉じる' })).toHaveFocus(),
    );
    expect(onOpenChange).not.toHaveBeenCalled();
    await waitFor(
      () => expect(onOpenChange).toHaveBeenCalledWith({ open: false }),
      { timeout: 3000 },
    );
  });

  it('選んだ種類で送信し、完了メッセージを表示して送信後の処理を呼ぶ', async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();
    const dialog = await renderDialog(onSuccess);

    await user.click(dialog.getByText('不具合', { exact: true }));
    await user.type(
      dialog.getByRole('textbox', { name: /^タイトル/ }),
      '一覧で表示が崩れる',
    );
    await user.type(
      dialog.getByRole('textbox', { name: /^詳細/ }),
      '検索条件を変えると表示が崩れます。',
    );
    await user.click(dialog.getByRole('button', { name: '送信する' }));

    const completion = dialog.getByRole('status');
    await waitFor(() =>
      expect(completion).toHaveTextContent(
        'ご意見・ご要望をお送りいただきありがとうございます。',
      ),
    );
    expect(completion).toHaveTextContent(
      '対応の状況は、投稿の詳細ページで確認できます。',
    );
    expect(completion).not.toHaveTextContent('通知');
    expect(onSuccess).toHaveBeenCalledTimes(1);
    const [formData] = vi.mocked(createFeedbackAction).mock.lastCall ?? [];
    expect(formData).toBeInstanceOf(FormData);
    expect(formData?.get('category')).toBe(FeedbackCategories.BUG.value);
    expect(formData?.get('title')).toBe('一覧で表示が崩れる');
    expect(formData?.get('description')).toBe(
      '検索条件を変えると表示が崩れます。',
    );
    expect(formData?.get('pageUrl')).toBe(window.location.href);
    expect(formData?.get('browserInfo')).toBe(
      `${navigator.userAgent} | ${window.innerWidth}x${window.innerHeight}`,
    );
    expect(formData?.has('screenshot')).toBe(false);
  });

  it('縮小後の画像を FormData に入れて送信する', async () => {
    const resized = new File(['縮小後'], '一覧.webp', { type: 'image/webp' });
    vi.mocked(resizeImageKeepAspect).mockResolvedValueOnce(resized);
    const user = userEvent.setup();
    const dialog = await renderDialog();

    await user.click(dialog.getByText('画面・操作性', { exact: true }));
    const screenshot = makeScreenshot();
    await user.upload(getScreenshotInput(), screenshot);
    expect(await dialog.findByText('一覧.webp')).toBeVisible();

    await user.type(
      dialog.getByRole('textbox', { name: /^タイトル/ }),
      '一覧で表示が崩れる',
    );
    await user.type(
      dialog.getByRole('textbox', { name: /^詳細/ }),
      '検索条件を変えると表示が崩れます。',
    );
    await user.click(dialog.getByRole('button', { name: '送信する' }));

    await waitFor(() => expect(createFeedbackAction).toHaveBeenCalledTimes(1));
    const [formData] = vi.mocked(createFeedbackAction).mock.lastCall ?? [];
    expect(resizeImageKeepAspect).toHaveBeenCalledWith(screenshot);
    expect(formData).toBeInstanceOf(FormData);
    expect(formData?.get('screenshot')).toBe(resized);
    expect(dialog.queryByRole('img')).not.toBeInTheDocument();
  });

  it('送信失敗時に入力を保持して再送信できる', async () => {
    vi.mocked(createFeedbackAction).mockResolvedValueOnce(
      err(new Error('もう一度お試しください')),
    );
    const user = userEvent.setup();
    const dialog = await renderDialog();
    const title = dialog.getByRole('textbox', { name: /^タイトル/ });
    const description = dialog.getByRole('textbox', { name: /^詳細/ });

    await user.type(title, '検索条件を保存したい');
    await user.type(description, '同じ条件をもう一度使いたいです。');
    await user.click(dialog.getByRole('button', { name: '送信する' }));

    expect(await dialog.findByRole('alert')).toHaveTextContent(
      'もう一度お試しください',
    );
    expect(title).toHaveValue('検索条件を保存したい');
    expect(description).toHaveValue('同じ条件をもう一度使いたいです。');

    const retry = await dialog.findByRole('button', { name: '送信する' });
    await user.click(retry);
    expect(
      await dialog.findByText(
        'ご意見・ご要望をお送りいただきありがとうございます。',
      ),
    ).toBeVisible();
    expect(createFeedbackAction).toHaveBeenCalledTimes(2);
  });
});
