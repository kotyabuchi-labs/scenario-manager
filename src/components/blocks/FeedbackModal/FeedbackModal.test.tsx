import { useState } from 'react';
import {
  act,
  cleanup,
  fireEvent,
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
import { captureElementImage } from './elementPicker/captureElementImage';
import { FeedbackModal } from './FeedbackModal';

import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import { handleNavigation } from '@/__tests__/helpers/nextServerMocks';
import { FeedbackCategories } from '@/db/enum';
import { FeedbackElementKinds } from '@/lib/feedbackElement';
import { resizeImageKeepAspect } from '@/lib/image';
import { err, ok } from '@/types/result';

vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('./actions', () => ({
  checkRateLimitAction: vi.fn(),
  createFeedbackAction: vi.fn(),
  updateFeedbackAction: vi.fn(),
}));

vi.mock('./elementPicker/captureElementImage', () => ({
  captureElementImage: vi.fn(),
}));

vi.mock('next/link', async (importOriginal) =>
  (await import('@/__tests__/helpers/nextServerMocks')).createLinkMock(
    await importOriginal(),
  ),
);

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

const getSendDialog = async () =>
  within(await screen.findByRole('dialog', { name: 'フィードバックを送る' }));

/** 画面のボタンと一緒に描き、開閉の状態を持たせる */
const PickablePage = () => {
  const [open, setOpen] = useState(true);
  return (
    <>
      <button type="button">参加を申し込む</button>
      <button type="button" onClick={() => setOpen(true)}>
        もう一度開く
      </button>
      <FeedbackModal
        open={open}
        onOpenChange={(details) => setOpen(details.open)}
      />
    </>
  );
};

/** 「画面の要素を選ぶ」から、画面のボタンを選んでダイアログに戻る */
const pickElement = async (user: ReturnType<typeof userEvent.setup>) => {
  const dialog = await getSendDialog();
  await user.click(dialog.getByRole('button', { name: '画面の要素を選ぶ' }));
  await screen.findByRole('region', { name: '要素の選択' });
  const target = screen.getByRole('button', {
    name: '参加を申し込む',
    hidden: true,
  });
  // 位置の無い click は、当たった要素をそのまま選ぶ（jsdom は位置から要素を探せない）
  fireEvent.click(target, { detail: 0 });
  return getSendDialog();
};

const fillText = async (
  user: ReturnType<typeof userEvent.setup>,
  dialog: Awaited<ReturnType<typeof getSendDialog>>,
) => {
  await user.type(
    dialog.getByRole('textbox', { name: /^タイトル/ }),
    '残り席を目立たせたい',
  );
  await user.type(
    dialog.getByRole('textbox', { name: /^詳細/ }),
    '空きを見落とします。',
  );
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
      '全体に公開タイトル・詳細・スクリーンショット',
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

    expect(
      dialog.getByRole('link', { name: 'みんなのフィードバックを見る' }),
    ).toHaveAttribute('href', '/feedback');
    const [, staffOnly] = within(
      dialog.getByRole('list', { name: '送る内容の公開範囲' }),
    ).getAllByRole('listitem');
    expect(staffOnly).toHaveTextContent(
      '運営だけに公開ページのURL・ブラウザ・選んだ要素',
    );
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
    expect(dialog.queryByText(/に公開$/)).toBeNull();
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
        'フィードバックを送信しました。ありがとうございます。',
      ),
    );
    expect(dialog.getByRole('link', { name: '投稿を見る' })).toHaveAttribute(
      'href',
      '/feedback/test-feedback',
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

  it('送信後の「投稿を見る」を押すと、ダイアログを閉じて投稿の詳細へ移る', async () => {
    const follow = vi.fn<(href: string) => void>();
    handleNavigation({ push: vi.fn(), follow, revalidatePath: vi.fn() });
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    render(<FeedbackModal open onOpenChange={onOpenChange} />);
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(
      dialog.getByRole('textbox', { name: /^タイトル/ }),
      '一覧で表示が崩れる',
    );
    await user.type(
      dialog.getByRole('textbox', { name: /^詳細/ }),
      '検索条件を変えると表示が崩れます。',
    );
    await user.click(dialog.getByRole('button', { name: '送信する' }));

    await user.click(await dialog.findByRole('link', { name: '投稿を見る' }));

    expect(follow).toHaveBeenCalledWith('/feedback/test-feedback');
    expect(onOpenChange).toHaveBeenLastCalledWith({ open: false });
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

  it(
    'サーバーと通信できずに送れなかったときも、入力を残して知らせる',
    { meta: { criteria: ['feedback.error.post-failed-named'] } },
    async () => {
      vi.mocked(createFeedbackAction).mockRejectedValueOnce(
        new TypeError('Failed to fetch'),
      );
      const user = userEvent.setup();
      const dialog = await renderDialog();
      const title = dialog.getByRole('textbox', { name: /^タイトル/ });
      await user.type(title, '届かない声');
      await user.type(dialog.getByRole('textbox', { name: /^詳細/ }), '本文');

      await user.click(dialog.getByRole('button', { name: '送信する' }));

      expect(await dialog.findByRole('alert')).toHaveTextContent(
        /^フィードバックを送信できませんでした。時間をおいてもう一度お試しください。$/,
      );
      expect(title).toHaveValue('届かない声');
      expect(
        await dialog.findByRole('button', { name: '送信する' }),
      ).toBeEnabled();
    },
  );

  it(
    'サーバーと通信できずに編集を保存できなかったときも、入力を残して知らせる',
    { meta: { criteria: ['feedback.error.edit-failed-named'] } },
    async () => {
      vi.mocked(updateFeedbackAction).mockRejectedValueOnce(
        new TypeError('Failed to fetch'),
      );
      const user = userEvent.setup();
      render(
        <FeedbackModal
          open
          onOpenChange={vi.fn()}
          editTarget={{
            feedbackId: 'feedback-id',
            category: FeedbackCategories.BUG.value,
            title: '元の題名',
            description: '元の本文',
          }}
        />,
      );
      const dialog = within(
        await screen.findByRole('dialog', { name: 'フィードバックを編集' }),
      );
      const title = dialog.getByRole('textbox', { name: /^タイトル/ });
      await user.type(title, 'を直す');

      await user.click(dialog.getByRole('button', { name: '更新する' }));

      expect(await dialog.findByRole('alert')).toHaveTextContent(
        /^フィードバックを更新できませんでした。時間をおいてもう一度お試しください。$/,
      );
      expect(title).toHaveValue('元の題名を直す');
      expect(
        await dialog.findByRole('button', { name: '更新する' }),
      ).toBeEnabled();
    },
  );

  it('送信失敗時に入力を保持して再送信できる', async () => {
    vi.mocked(createFeedbackAction).mockResolvedValueOnce(
      err({ message: 'もう一度お試しください' }),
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
        'フィードバックを送信しました。ありがとうございます。',
      ),
    ).toBeVisible();
    expect(createFeedbackAction).toHaveBeenCalledTimes(2);
  });

  describe('選んだ要素', () => {
    const image = new File(['見た目'], 'element', { type: 'image/webp' });
    const elementPreviewUrl = 'blob:feedback-element';

    beforeEach(() => {
      vi.mocked(captureElementImage).mockResolvedValue(image);
      createObjectURL.mockImplementation((file) =>
        file === image ? elementPreviewUrl : previewUrl,
      );
    });

    it('見た目の画像と文言・種類を表示し、その画像を付けて送る', async () => {
      const user = userEvent.setup();
      render(<PickablePage />);
      const dialog = await pickElement(user);
      const selected = within(
        dialog.getByRole('region', { name: '選んだ要素' }),
      );

      expect(
        await selected.findByRole('img', { name: '選んだ要素の見た目' }),
      ).toHaveAttribute('src', elementPreviewUrl);
      expect(selected.getByText('参加を申し込む')).toBeVisible();
      expect(selected.getByText('ボタン')).toBeVisible();

      await fillText(user, dialog);
      await user.click(dialog.getByRole('button', { name: '送信する' }));
      await waitFor(() => expect(createFeedbackAction).toHaveBeenCalledOnce());
      const [, element] = vi.mocked(createFeedbackAction).mock.lastCall ?? [];
      expect(element).toMatchObject({
        label: '参加を申し込む',
        kind: FeedbackElementKinds.BUTTON.value,
      });
      expect(element?.image).toBe(image);
    });

    it(
      '画像を作っている間は準備中と出て送れず、できたら送れる',
      { meta: { criteria: ['feedback.element.selected.preparing'] } },
      async () => {
        const capture = Promise.withResolvers<File | null>();
        vi.mocked(captureElementImage).mockReturnValue(capture.promise);
        const user = userEvent.setup();
        render(<PickablePage />);
        const dialog = await pickElement(user);

        expect(dialog.getByText('見た目を準備しています')).toBeVisible();
        const submit = dialog.getByRole('button', { name: '送信する' });
        expect(submit).toBeDisabled();
        expect(submit).toHaveAccessibleDescription('見た目を準備しています');
        await fillText(user, dialog);
        // ボタンを通らない送信も止める
        const form = submit.closest('[role="dialog"]')?.querySelector('form');
        if (!(form instanceof HTMLFormElement))
          throw new Error('form がありません');
        await act(async () => fireEvent.submit(form));
        expect(createFeedbackAction).not.toHaveBeenCalled();

        capture.resolve(image);
        await waitFor(() => expect(submit).toBeEnabled());
        expect(dialog.queryByText('見た目を準備しています')).toBeNull();
        expect(submit).not.toHaveAccessibleDescription();

        await user.click(submit);
        await waitFor(() =>
          expect(createFeedbackAction).toHaveBeenCalledOnce(),
        );
      },
    );

    it('画像を作っている間に外したら、あとからできた画像で要素を戻さない', async () => {
      const capture = Promise.withResolvers<File | null>();
      vi.mocked(captureElementImage).mockReturnValue(capture.promise);
      const user = userEvent.setup();
      render(<PickablePage />);
      const dialog = await pickElement(user);
      await user.click(
        dialog.getByRole('button', { name: '選んだ要素を外す' }),
      );
      expect(dialog.getByRole('button', { name: '送信する' })).toBeEnabled();

      await act(async () => capture.resolve(image));
      expect(dialog.queryByRole('region', { name: '選んだ要素' })).toBeNull();
      expect(
        dialog.getByRole('button', { name: '画面の要素を選ぶ' }),
      ).toBeVisible();
    });

    it('選び直したら、前に選んだ要素の画像を使わない', async () => {
      const first = Promise.withResolvers<File | null>();
      vi.mocked(captureElementImage).mockReturnValueOnce(first.promise);
      const user = userEvent.setup();
      render(<PickablePage />);
      const dialog = await pickElement(user);
      await user.click(
        dialog.getByRole('button', { name: '選んだ要素を外す' }),
      );
      const again = await pickElement(user);
      await again.findByRole('img', { name: '選んだ要素の見た目' });

      await act(async () => first.resolve(null));
      expect(
        again.getByRole('img', { name: '選んだ要素の見た目' }),
      ).toBeVisible();
    });

    it(
      '画像を作れなかったときは、そのことと文言・種類を表示し、画像の無い要素の情報を付けて送れる',
      { meta: { criteria: ['feedback.element.error.preview-failed'] } },
      async () => {
        vi.mocked(captureElementImage).mockResolvedValue(null);
        const user = userEvent.setup();
        render(<PickablePage />);
        const dialog = await pickElement(user);
        const selected = within(
          dialog.getByRole('region', { name: '選んだ要素' }),
        );

        const status = selected.getByRole('status');
        expect(
          await selected.findByText('見た目を表示できませんでした'),
        ).toBeVisible();
        // 準備中から出している場所の中身だけが変わるので、読み上げられる
        expect(selected.getByRole('status')).toBe(status);
        expect(status).toHaveTextContent('見た目を表示できませんでした');
        expect(selected.queryByRole('img')).toBeNull();
        expect(selected.getByText('参加を申し込む')).toBeVisible();
        expect(selected.getByText('ボタン')).toBeVisible();

        await fillText(user, dialog);
        await user.click(dialog.getByRole('button', { name: '送信する' }));
        await waitFor(() =>
          expect(createFeedbackAction).toHaveBeenCalledOnce(),
        );
        const [, element] = vi.mocked(createFeedbackAction).mock.lastCall ?? [];
        expect(element).toMatchObject({
          label: '参加を申し込む',
          kind: FeedbackElementKinds.BUTTON.value,
          image: null,
        });
      },
    );

    it(
      '「選んだ要素を外す」を押すと入口に戻り、そのまま送ると要素が付かない',
      { meta: { criteria: ['feedback.element.selected.remove'] } },
      async () => {
        const user = userEvent.setup();
        render(<PickablePage />);
        const dialog = await pickElement(user);
        await dialog.findByRole('img', { name: '選んだ要素の見た目' });
        await user.click(
          dialog.getByRole('button', { name: '選んだ要素を外す' }),
        );

        expect(dialog.queryByRole('region', { name: '選んだ要素' })).toBeNull();
        expect(
          dialog.getByRole('button', { name: '画面の要素を選ぶ' }),
        ).toBeVisible();

        await fillText(user, dialog);
        await user.click(dialog.getByRole('button', { name: '送信する' }));
        await waitFor(() =>
          expect(createFeedbackAction).toHaveBeenCalledOnce(),
        );
        expect(vi.mocked(createFeedbackAction).mock.lastCall?.[1]).toBeNull();
      },
    );

    it(
      '要素を選んだあとに閉じて開き直すと、要素は選ばれていない',
      { meta: { criteria: ['feedback.element.selected.reset-on-close'] } },
      async () => {
        const user = userEvent.setup();
        render(<PickablePage />);
        const dialog = await pickElement(user);
        await dialog.findByRole('img', { name: '選んだ要素の見た目' });
        await user.click(dialog.getByRole('button', { name: 'キャンセル' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

        await user.click(screen.getByRole('button', { name: 'もう一度開く' }));
        const reopened = await getSendDialog();
        expect(
          reopened.getByRole('button', { name: '画面の要素を選ぶ' }),
        ).toBeVisible();
        expect(
          reopened.queryByRole('region', { name: '選んだ要素' }),
        ).toBeNull();
      },
    );

    it('画像を作っている間に閉じたら、開き直しても要素は選ばれていない', async () => {
      const capture = Promise.withResolvers<File | null>();
      vi.mocked(captureElementImage).mockReturnValue(capture.promise);
      const user = userEvent.setup();
      render(<PickablePage />);
      const dialog = await pickElement(user);
      await user.click(dialog.getByRole('button', { name: 'キャンセル' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      await act(async () => capture.resolve(image));

      await user.click(screen.getByRole('button', { name: 'もう一度開く' }));
      const reopened = await getSendDialog();
      expect(reopened.queryByRole('region', { name: '選んだ要素' })).toBeNull();
      expect(reopened.getByRole('button', { name: '送信する' })).toBeEnabled();
    });

    it(
      '保存に失敗しても選んだ要素は残り、もう一度送れる',
      { meta: { criteria: ['feedback.element.error.keeps-selection'] } },
      async () => {
        vi.mocked(createFeedbackAction).mockResolvedValueOnce(
          err({ message: 'もう一度お試しください' }),
        );
        const user = userEvent.setup();
        render(<PickablePage />);
        const dialog = await pickElement(user);
        await dialog.findByRole('img', { name: '選んだ要素の見た目' });
        await fillText(user, dialog);
        await user.click(dialog.getByRole('button', { name: '送信する' }));

        expect(await dialog.findByRole('alert')).toHaveTextContent(
          'もう一度お試しください',
        );
        const selected = within(
          dialog.getByRole('region', { name: '選んだ要素' }),
        );
        expect(
          selected.getByRole('img', { name: '選んだ要素の見た目' }),
        ).toBeVisible();
        expect(selected.getByText('参加を申し込む')).toBeVisible();

        await user.click(
          await dialog.findByRole('button', { name: '送信する' }),
        );
        await waitFor(() =>
          expect(createFeedbackAction).toHaveBeenCalledTimes(2),
        );
        const [, element] = vi.mocked(createFeedbackAction).mock.lastCall ?? [];
        expect(element).toMatchObject({ label: '参加を申し込む' });
        expect(element?.image).toBe(image);
      },
    );
  });
});
