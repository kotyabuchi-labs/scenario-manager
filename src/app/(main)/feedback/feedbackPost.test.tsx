import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { NextRequest } from 'next/server';
import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { feedbackViewerId } from './__mocks__/feedbackMocks';

import { arrayBufferOf } from '@/__tests__/helpers/arrayBufferOf';
import { blurDisabledElements } from '@/__tests__/helpers/blurDisabledElements';
import { closeLoginPrompt } from '@/__tests__/helpers/closeLoginPrompt';
import { expireSession } from '@/__tests__/helpers/feedbackDb';
import {
  card,
  cardTitles,
  createPost,
  detailPane,
  setupFeedback,
} from '@/__tests__/helpers/feedbackPages';
import { createForEachCase } from '@/__tests__/helpers/forEachCase';
import { submitFromField } from '@/__tests__/helpers/submitFromField';
import { GET as getScreenshotApi } from '@/app/api/feedback/screenshots/[...key]/route';
import { createFeedbackAction } from '@/components/blocks/FeedbackModal/actions';

import type { FeedbackPost } from '@/components/blocks/FeedbackModal/schema';

const { bucket } = vi.hoisted(() => ({
  bucket: new Map<string, { body: ArrayBuffer; httpMetadata: unknown }>(),
}));

vi.mock('@opennextjs/cloudflare', () => ({
  getCloudflareContext: () => ({
    env: {
      FEEDBACK_SCREENSHOTS: {
        put: async (
          key: string,
          body: ArrayBuffer,
          { httpMetadata }: { httpMetadata: unknown },
        ) => {
          bucket.set(key, { body, httpMetadata });
        },
        get: async (key: string) => bucket.get(key) ?? null,
        delete: async (key: string) => {
          bucket.delete(key);
        },
      },
    },
  }),
}));
// jsdom は画像を描けないので、縮小せずに選んだファイルのまま送る
vi.mock('@/lib/image', () => ({
  resizeImageKeepAspect: async (file: File) => file,
}));
vi.mock(
  '@/lib/supabase/server',
  async () => (await import('@/__tests__/helpers/feedbackDb')).supabaseServer,
);
vi.mock(
  '@/lib/supabase/client',
  async () => (await import('@/__tests__/helpers/feedbackDb')).supabaseBrowser,
);
vi.mock('next/link', async (importOriginal) =>
  (await import('@/__tests__/helpers/nextServerMocks')).createLinkMock(
    await importOriginal(),
  ),
);
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  ...(await import('@/__tests__/helpers/nextServerMocks')).navigationMock,
}));
vi.mock(
  'next/cache',
  async () => (await import('@/__tests__/helpers/nextServerMocks')).cacheMock,
);

// Ark UI の部品を jsdom で操作するため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 15_000 });

const PNG_BYTES = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_BYTES = [0xff, 0xd8, 0xff, 0xe0];
const WEBP_BYTES = [
  0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
];
const FIVE_MB = 5 * 1024 * 1024;

const createFile = (bytes: number[], type: string, name = '画面') =>
  new File([new Uint8Array(bytes)], name, { type });
const png = () => createFile(PNG_BYTES, 'image/png', '画面.png');

// jsdom に無い、選んだファイルの表示と読み取りに使う関数を補う
URL.createObjectURL = () => 'blob:screenshot';
URL.revokeObjectURL = () => undefined;
Blob.prototype.arrayBuffer = function (this: Blob) {
  return arrayBufferOf(this);
};

const setUp = () => {
  bucket.clear();
};
const tearDown = () => {
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
};
beforeEach(setUp);
afterEach(tearDown);
const forEachCase = createForEachCase({ setUp, tearDown });

const DIALOG = { name: 'フィードバックを送る' };
const getDialog = async () => {
  const element = await screen.findByRole('dialog', DIALOG);
  const dialog = within(element);
  return {
    dialog,
    title: () => dialog.getByRole('textbox', { name: /タイトル/ }),
    description: () => dialog.getByRole('textbox', { name: /詳細/ }),
    submit: () => dialog.getByRole('button', { name: /^送信/ }),
    fileInput: () => {
      const input =
        element.querySelector<HTMLInputElement>('input[type="file"]');
      if (isNil(input)) throw new Error('添付の欄がありません');
      return input;
    },
  };
};
const DEVICES = ['desktop', 'mobile'] as const;
/** 外枠のクイック操作（PC は右下、スマホは下のナビゲーションの横）を開く */
const openQuickActions = async (
  user: Awaited<ReturnType<typeof setupFeedback>>['user'],
  device: (typeof DEVICES)[number],
) => {
  const opener = screen
    .getAllByRole('button', { name: 'メニューを開く' })
    .find(
      (button) =>
        button.getAttribute('aria-controls') === `${device}-quick-actions`,
    );
  if (isNil(opener)) throw new Error(`クイック操作がありません: ${device}`);
  await user.click(opener);
  return within(screen.getByRole('region', { name: 'クイック操作' }));
};
type SetupOptions = NonNullable<Parameters<typeof setupFeedback>[0]>;

/** 一覧のヘッダーから、送るダイアログを開く */
const openDialog = async (options: SetupOptions = {}) => {
  const page = await setupFeedback({
    url: '/feedback?sort=newest',
    withLayout: true,
    ...options,
  });
  await page.user.click(screen.getByRole('button', DIALOG));
  return { ...page, ...(await getDialog()) };
};
const THANKS = 'フィードバックを送信しました。ありがとうございます。';

it(
  '送るときにログインが切れていたら案内を開き、ログインし直すと入力の入ったダイアログが開いて送れる',
  {
    meta: {
      criteria: [
        'common.login-expired.prompt#feedback-post',
        'common.login-expired.restore#feedback-post',
        'common.login-expired.focus#feedback-post',
        'common.login-expired.discard#feedback-post',
        'common.login-expired.image-note#feedback-image',
      ],
    },
  },
  async () => {
    blurDisabledElements();
    window.localStorage.clear();
    const { user, reload, dialog, title, description, submit, fileInput } =
      await openDialog();
    const logInAgain = expireSession();
    await user.click(dialog.getByText('不具合'));
    await user.type(title(), '切れる前の声');
    await user.type(description(), '切れる前の本文');
    await user.upload(fileInput(), png());
    await waitFor(() => expect(submit()).toBeEnabled());
    await user.click(submit());

    const prompt = await screen.findByText(
      'ログインが切れたため、フィードバックを送れませんでした。入力した内容は残っています。ログインしてから、もう一度お試しください。',
    );
    expect(prompt).toBeVisible();
    expect(screen.queryByText(/ログインが必要です/)).toBeNull();
    await closeLoginPrompt(user);
    await waitFor(() => expect(prompt).not.toBeInTheDocument());
    expect(title()).toBeVisible();
    expect(title()).toHaveValue('切れる前の声');
    await waitFor(() => expect(submit()).toHaveFocus());

    logInAgain();
    await reload();
    const restored = await getDialog();
    expect(
      screen.getByText(
        'ログインの前に入力していた内容を戻しました。画像と要素は、もう一度付けてください',
      ),
    ).toBeInTheDocument();
    expect(
      restored.dialog.getByRole('radio', { name: '不具合' }),
    ).toBeChecked();
    expect(restored.title()).toHaveValue('切れる前の声');
    expect(restored.description()).toHaveValue('切れる前の本文');

    // もう一度切れても、同じ画面のままログインし直して送れれば、残した入力は消える
    const logInOnSamePage = expireSession();
    submitFromField(restored.title());
    await closeLoginPrompt(user);
    expect(window.localStorage.length).toBeGreaterThan(0);
    logInOnSamePage();
    await waitFor(() => expect(restored.submit()).toHaveFocus());
    await user.click(restored.submit());
    expect(await restored.dialog.findByText(THANKS)).toBeVisible();
    expect(window.localStorage).toHaveLength(0);
    await reload();
    expect(
      screen.queryByText(/^ログインの前に入力していた内容を戻しました/),
    ).toBeNull();
  },
);

it(
  '画像を付けず、画面の要素だけを選んでいたときも、もう一度付けるよう知らせる',
  { meta: { criteria: ['common.login-expired.image-note#feedback-element'] } },
  async () => {
    const { user, reload, dialog, title, description } = await openDialog();
    const logInAgain = expireSession();
    await user.type(title(), '切れる前の声');
    await user.type(description(), '切れる前の本文');
    await user.click(dialog.getByRole('button', { name: '画面の要素を選ぶ' }));
    await screen.findByRole('region', { name: '要素の選択' });
    // 位置の無い click は、当たった要素をそのまま選ぶ（jsdom は位置から要素を探せない）
    fireEvent.click(screen.getByRole('searchbox', { hidden: true }), {
      detail: 0,
    });
    const picked = await getDialog();
    await waitFor(() => expect(picked.submit()).toBeEnabled());
    await user.click(picked.submit());
    await screen.findByText(/^ログインが切れたため/);

    logInAgain();
    await reload();
    expect((await getDialog()).title()).toHaveValue('切れる前の声');
    expect(
      screen.getByText(
        'ログインの前に入力していた内容を戻しました。画像と要素は、もう一度付けてください',
      ),
    ).toBeInTheDocument();
  },
);

describe('送るダイアログの入口', () => {
  it(
    'どの画面でも、クイック操作の「フィードバック」から開く',
    // 5つの画面を PC とスマホで描画するので、ほかの test より長くかかる
    {
      meta: { criteria: ['feedback.post.entry-quick-action'] },
      timeout: 30_000,
    },
    async () => {
      const cases = [
        '/home',
        '/scenarios',
        '/sessions',
        '/users/me',
        '/feedback',
      ].flatMap((url) => DEVICES.map((device) => ({ url, device })));
      await forEachCase(cases, async ({ url, device }) => {
        const { user } = await setupFeedback({ url, withLayout: true });

        const quickActions = await openQuickActions(user, device);
        await user.click(
          quickActions.getByRole('button', { name: 'フィードバック' }),
        );

        expect((await getDialog()).title()).toBeVisible();
      });
    },
  );

  it(
    '一覧と詳細では、ヘッダーの「フィードバックを送る」から開く',
    { meta: { criteria: ['feedback.post.entry-header'] } },
    async () => {
      const post = createPost(1, '声');
      await forEachCase(
        ['/feedback', `/feedback/${post.feedbackId}`],
        async (url) => {
          const { dialog } = await openDialog({ url, posts: [post] });
          expect(
            dialog.getByRole('button', { name: '送信する' }),
          ).toBeVisible();
        },
      );
    },
  );

  it(
    '未ログインの人には、どちらの入口も出さない',
    { meta: { criteria: ['feedback.access.guest-post-entry-hidden'] } },
    async () => {
      await forEachCase(DEVICES, async (device) => {
        const { user } = await setupFeedback({
          viewer: null,
          withLayout: true,
        });
        expect(
          screen.queryByRole('button', { ...DIALOG, hidden: true }),
        ).not.toBeInTheDocument();
        // ログインの案内のダイアログを閉じてから、下のメニューを開く
        await user.keyboard('{Escape}');
        await waitFor(() =>
          expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
        );

        const quickActions = await openQuickActions(user, device);

        expect(
          quickActions.getByRole('button', { name: 'シェア' }),
        ).toBeVisible();
        expect(
          quickActions.queryByRole('button', { name: 'フィードバック' }),
        ).not.toBeInTheDocument();
      });
    },
  );

  it(
    '自動で送る情報を伝え、「みんなのフィードバックを見る」で一覧に移れる',
    {
      meta: {
        criteria: [
          'feedback.post.disclosure-surroundings',
          'feedback.post.see-list-link',
        ],
      },
    },
    async () => {
      const { user, follow } = await setupFeedback({
        url: '/home',
        withLayout: true,
        posts: [createPost(1, 'みんなの声')],
      });
      const quickActions = await openQuickActions(user, 'desktop');
      await user.click(
        quickActions.getByRole('button', { name: 'フィードバック' }),
      );
      const { dialog } = await getDialog();
      expect(
        dialog.getByText('ページのURL・ブラウザ・選んだ要素と周りの画面'),
      ).toBeVisible();

      await follow(
        dialog.getByRole('link', { name: 'みんなのフィードバックを見る' }),
      );

      await waitFor(() => expect(cardTitles()).toEqual(['みんなの声']));
    },
  );
});

describe('フィードバックを送る', () => {
  it(
    '送るとお礼を出し、一覧の新着順の先頭に「新規」で並ぶ',
    {
      meta: {
        criteria: ['feedback.post.sent', 'feedback.post.appears-in-list'],
      },
    },
    async () => {
      const { user, dialog, title, description, submit, reload } =
        await openDialog({
          posts: [createPost(1, '前の声', { voteCount: 9 })],
        });

      await user.click(dialog.getByText('不具合'));
      await user.type(title(), '送った声');
      await user.type(description(), '送った本文');
      await user.click(submit());

      expect(await dialog.findByText(THANKS)).toBeVisible();
      await reload();
      await waitFor(() => expect(cardTitles()).toEqual(['送った声', '前の声']));
      expect(card('送った声').getByText('新規')).toBeVisible();
      expect(card('送った声').getByText('不具合')).toBeVisible();
      expect(card('送った声').getByText('送った本文')).toBeVisible();
    },
  );

  it(
    '応答を待つ間に、もう一度押しても Enter を押しても、1件しか作らない',
    { meta: { criteria: ['feedback.post.no-double-submit'] } },
    async () => {
      const { promise, resolve } = Promise.withResolvers<undefined>();
      const { user, dialog, title, description, submit, reload } =
        await openDialog({
          respond: (request) =>
            request.method === 'POST' &&
            new URL(request.url).pathname.endsWith('/rpc/create_feedback')
              ? promise
              : undefined,
        });
      await user.type(title(), '1件だけの声');
      await user.type(description(), '本文');

      const button = submit();
      await user.click(button);
      await user.click(button);
      // 欄で Enter を押したときと同じ、フォームの送信。user-event は、フォームの外にある送信ボタンを見つけられない
      const form = title().closest('form');
      if (isNil(form)) throw new Error('フォームがありません');
      act(() => form.requestSubmit());
      await act(async () => resolve(undefined));

      expect(await dialog.findByText(THANKS)).toBeVisible();
      await reload();
      await waitFor(() => expect(cardTitles()).toEqual(['1件だけの声']));
    },
  );

  it(
    '題名か詳細が空や空白だけだと、その欄に理由を出して最初の誤りの欄に移り、送らない',
    { meta: { criteria: ['feedback.validation.post-required'] } },
    async () => {
      const TITLE_REQUIRED = 'タイトルを入力してください';
      const DESCRIPTION_REQUIRED = '詳細を入力してください';
      const cases = [
        { messages: [TITLE_REQUIRED, DESCRIPTION_REQUIRED] },
        {
          titleText: '   ',
          descriptionText: '本文',
          messages: [TITLE_REQUIRED],
        },
        {
          titleText: '題名',
          descriptionText: ' {Enter} ',
          messages: [DESCRIPTION_REQUIRED],
        },
      ];
      await forEachCase(
        cases,
        async ({ titleText, descriptionText, messages }) => {
          const { user, dialog, title, description, submit, reload } =
            await openDialog();
          if (!isNil(titleText)) await user.type(title(), titleText);
          if (!isNil(descriptionText)) {
            await user.type(description(), descriptionText);
          }

          await user.click(submit());

          await dialog.findByText(messages[0] ?? '');
          expect(
            [TITLE_REQUIRED, DESCRIPTION_REQUIRED].filter(
              (message) => !isNil(dialog.queryByText(message)),
            ),
          ).toEqual(messages);
          expect(
            messages[0] === TITLE_REQUIRED ? title() : description(),
          ).toHaveFocus();
          await reload();
          await screen.findByText('0件', { selector: '[aria-live="polite"]' });
        },
      );
    },
  );

  it(
    '送れなかったときは、入力を残して知らせ、もう一度送れる',
    { meta: { criteria: ['feedback.error.post-failed-short'] } },
    async () => {
      let isDown = true;
      const { user, dialog, title, description, submit, reload } =
        await openDialog({
          respond: ({ method }) =>
            isDown && method === 'POST'
              ? Response.json({ message: 'down' }, { status: 500 })
              : undefined,
        });
      await user.type(title(), '送り直す声');
      await user.type(description(), '残る本文');

      await user.click(submit());

      expect(await dialog.findByRole('alert')).toHaveTextContent(
        /^フィードバックを送れませんでした$/,
      );
      expect(title()).toHaveValue('送り直す声');
      expect(description()).toHaveValue('残る本文');

      isDown = false;
      // 送信中の表示が終わるのを待つ
      await user.click(await dialog.findByRole('button', { name: '送信する' }));
      expect(await dialog.findByText(THANKS)).toBeVisible();
      await reload();
      await waitFor(() => expect(cardTitles()).toEqual(['送り直す声']));
    },
  );

  it(
    '直前の投稿とほぼ同じ内容で断られたときは、入力を残して、直前の投稿を新しいタブで開けるようにする',
    { meta: { criteria: ['feedback.error.duplicate-post'] } },
    async () => {
      const previousId = ulid();
      const { user, dialog, title, description, submit } = await openDialog({
        respond: ({ method }) =>
          method === 'POST'
            ? Response.json(
                {
                  code: 'PT409',
                  message: '重複',
                  details: JSON.stringify({
                    feedbackId: previousId,
                    title: '前に送った声',
                  }),
                  hint: null,
                },
                { status: 409 },
              )
            : undefined,
      });
      await user.type(title(), '同じ声');
      await user.type(description(), '同じ本文');

      await user.click(submit());

      const alert = await dialog.findByRole('alert');
      expect(alert).toHaveTextContent(
        /^直前の投稿とほぼ同じ内容です。前に送った声 （新しいタブで開く）$/,
      );
      const previousPost = within(alert).getByRole('link');
      expect(previousPost).toHaveAttribute('href', `/feedback/${previousId}`);
      expect(previousPost).toHaveAttribute('target', '_blank');
      expect(title()).toHaveValue('同じ声');
      expect(description()).toHaveValue('同じ本文');
    },
  );

  it(
    '1日の上限に達していると、フォームの代わりにその旨と一覧へのリンクを出す',
    { meta: { criteria: ['feedback.error.post-limit-open-until'] } },
    async () => {
      const today = new Date().toISOString();
      const { dialog } = await openDialog({
        posts: Array.from({ length: 10 }, (_, index) =>
          createPost(index + 1, `今日の声${index + 1}`, {
            userId: feedbackViewerId,
            createdAt: today,
          }),
        ),
      });

      expect(
        await dialog.findByText('フィードバックを送れるのは1日10件までです。'),
      ).toBeVisible();
      expect(dialog.getByText('明日また送れます。')).toBeVisible();
      expect(
        dialog.getByRole('link', { name: 'みんなのフィードバックを見る' }),
      ).toHaveAttribute('href', '/feedback');
      expect(dialog.queryByRole('textbox')).not.toBeInTheDocument();
    },
  );
});

describe('スクリーンショットの添付', () => {
  const REMOVE = { name: 'スクリーンショットを外す' };
  /** 添付してから送り、その投稿の詳細を開く */
  const sendAndOpen = async ({
    user,
    dialog,
    title,
    description,
    submit,
    reload,
    follow,
  }: Awaited<ReturnType<typeof openDialog>>) => {
    await user.type(title(), '画像の声');
    await user.type(description(), '本文');
    await user.click(submit());
    await dialog.findByText(THANKS);
    await reload();
    await waitFor(() => expect(cardTitles()).toEqual(['画像の声']));
    await follow(card('画像の声').getByRole('link'));
  };
  const screenshot = () =>
    detailPane().queryByAltText('添付されたスクリーンショット');

  it(
    '選んだ画像を送ると、その投稿の詳細に同じ画像が出る',
    { meta: { criteria: ['feedback.screenshot.attach'] } },
    async () => {
      const page = await openDialog();
      await page.user.upload(page.fileInput(), png());
      await page.dialog.findByRole('button', REMOVE);
      await sendAndOpen(page);

      const src = screenshot()?.getAttribute('src') ?? '';
      const key = src.replace('/api/feedback/screenshots/', '').split('/');
      const response = await getScreenshotApi(
        new NextRequest(new URL(src, 'http://localhost')),
        { params: Promise.resolve({ key }) },
      );
      expect(response.headers.get('content-type')).toBe('image/png');
      expect([...new Uint8Array(await response.arrayBuffer())]).toEqual(
        PNG_BYTES,
      );
    },
  );

  it(
    '「外す」を押してから送ると、画像の無い投稿になる',
    { meta: { criteria: ['feedback.screenshot.remove'] } },
    async () => {
      const page = await openDialog();
      await page.user.upload(page.fileInput(), png());
      await page.user.click(await page.dialog.findByRole('button', REMOVE));
      await sendAndOpen(page);

      expect(
        detailPane().getByRole('heading', { level: 1, name: '画像の声' }),
      ).toBeVisible();
      expect(screenshot()).not.toBeInTheDocument();
    },
  );

  it(
    'どの種類でも添付の欄を出す',
    { meta: { criteria: ['feedback.screenshot.any-category'] } },
    async () => {
      const { user, dialog } = await openDialog();
      for (const name of ['不具合', '機能要望', '画面・操作性', 'その他']) {
        await user.click(dialog.getByText(name));
        expect(dialog.getByRole('radio', { name })).toBeChecked();
        expect(
          dialog.getByRole('button', { name: 'スクリーンショットを添付' }),
        ).toBeVisible();
      }
    },
  );

  it(
    '画像でないファイルや、ほかの形式の画像を選ぶと、理由を出して添付しない',
    { meta: { criteria: ['feedback.validation.screenshot-type-message'] } },
    async () => {
      const files = [
        createFile([1], 'image/gif', '動く画面.gif'),
        createFile([1], 'application/pdf', '資料.pdf'),
      ];
      await forEachCase(files, async (file) => {
        const { user, dialog, fileInput } = await openDialog();
        // 選択画面で「すべてのファイル」に変えると、対象外の形式も選べる
        fileInput().removeAttribute('accept');

        await user.upload(fileInput(), file);

        expect(
          await dialog.findByText('PNG・JPEG・WebP 形式の画像を選んでください'),
        ).toBeVisible();
        expect(dialog.queryByRole('button', REMOVE)).not.toBeInTheDocument();
        expect(dialog.queryByText(file.name)).not.toBeInTheDocument();
      });
    },
  );
});

describe('サーバーでの検証', () => {
  /** 画面を通さずに送り、受け付けられたかと、一覧にある投稿の数を返す */
  const send = async (fields: Partial<FeedbackPost>) => {
    const { reload } = await setupFeedback();
    const post = {
      category: 'BUG',
      title: '題名',
      description: '詳細',
      pageUrl: window.location.href,
      browserInfo: navigator.userAgent,
      ...fields,
    };
    let isAccepted: boolean | undefined;
    await act(async () => {
      isAccepted = (await createFeedbackAction(post, ulid())).success;
    });
    await reload();
    await screen.findByText(isAccepted ? '1件' : '0件', {
      selector: '[aria-live="polite"]',
    });
    return { isAccepted, postCount: cardTitles().length };
  };
  const accepted = { isAccepted: true, postCount: 1 };
  const rejected = { isAccepted: false, postCount: 0 };

  it(
    '空白だけの題名と詳細は受け付けない',
    { meta: { criteria: ['feedback.validation.post-required'] } },
    async () => {
      await forEachCase(
        [{ title: ' \n' }, { description: '　\n ' }],
        async (fields) => {
          expect(await send(fields)).toEqual(rejected);
        },
      );
    },
  );

  it(
    '題名は100文字まで受け付ける',
    { meta: { criteria: ['feedback.validation.title-max'] } },
    async () => {
      await forEachCase(
        [
          { length: 100, expected: accepted },
          { length: 101, expected: rejected },
        ],
        async ({ length, expected }) => {
          expect(await send({ title: 'あ'.repeat(length) })).toEqual(expected);
        },
      );
    },
  );

  it(
    '詳細は2000文字まで受け付ける',
    { meta: { criteria: ['feedback.validation.description-max'] } },
    async () => {
      await forEachCase(
        [
          { length: 2000, expected: accepted },
          { length: 2001, expected: rejected },
        ],
        async ({ length, expected }) => {
          expect(await send({ description: 'あ'.repeat(length) })).toEqual(
            expected,
          );
        },
      );
    },
  );

  it(
    '画像は PNG・JPEG・WebP の5MB以下だけを受け付ける',
    { meta: { criteria: ['feedback.validation.screenshot-type'] } },
    async () => {
      const sized = (size: number) => {
        const bytes = new Uint8Array(size);
        bytes.set(PNG_BYTES);
        return new File([bytes], '大きい画面.png', { type: 'image/png' });
      };
      const cases = [
        { name: 'PNG', file: png(), expected: accepted },
        {
          name: 'JPEG',
          file: createFile(JPEG_BYTES, 'image/jpeg'),
          expected: accepted,
        },
        {
          name: 'WebP',
          file: createFile(WEBP_BYTES, 'image/webp'),
          expected: accepted,
        },
        { name: '5MB', file: sized(FIVE_MB), expected: accepted },
        { name: '5MBを超える', file: sized(FIVE_MB + 1), expected: rejected },
        { name: 'GIF', file: createFile([1], 'image/gif'), expected: rejected },
        {
          name: '中身が画像でない',
          file: createFile([1], 'image/png'),
          expected: rejected,
        },
      ];
      await forEachCase(cases, async ({ file, expected }) => {
        expect(await send({ screenshot: file })).toEqual(expected);
      });
    },
  );
});
