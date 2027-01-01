import {
  AuthRetryableFetchError,
  AuthSessionMissingError,
} from '@supabase/supabase-js';
import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  checkRateLimitAction,
  createFeedbackAction,
  updateFeedbackAction,
} from '../actions';
import { feedbackContextSchema, feedbackFormSchema } from '../schema';

import {
  checkFeedbackRateLimit,
  createFeedback,
  getSavedFeedback,
  updateFeedback,
} from '@/app/(main)/feedback/adapter';
import { FeedbackCategories, Roles } from '@/db/enum';
import { userFacingError } from '@/lib/actionFailure';
import { getAppLogger } from '@/lib/logger';
import { putElementImage } from '@/lib/storage/feedbackElementImages';
import { deleteFeedbackImages } from '@/lib/storage/feedbackImages';
import { putScreenshot } from '@/lib/storage/feedbackScreenshots';
import { err, ok } from '@/types/result';

const { getUser, maybeSingle } = vi.hoisted(() => ({
  getUser: vi.fn(),
  maybeSingle: vi.fn(),
}));

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/app/(main)/feedback/adapter', () => ({
  checkFeedbackRateLimit: vi.fn(),
  createFeedback: vi.fn(),
  getSavedFeedback: vi.fn(),
  updateFeedback: vi.fn(),
}));
vi.mock('@/lib/storage/feedbackScreenshots', () => ({
  putScreenshot: vi.fn(),
}));
vi.mock('@/lib/storage/feedbackElementImages', () => ({
  putElementImage: vi.fn(),
}));
vi.mock('@/lib/storage/feedbackImages', () => ({
  deleteFeedbackImages: vi.fn(),
}));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser },
    rpc: () => ({ select: () => ({ maybeSingle }) }),
  }),
}));

const POST_FAILED = 'フィードバックを送れませんでした';

describe('feedbackFormSchema', () => {
  describe('有効な入力', () => {
    it('すべてのフィールドが正しい場合にパースが成功する', () => {
      const result = feedbackFormSchema.safeParse({
        category: FeedbackCategories.BUG.value,
        title: 'テストタイトル',
        description: 'テスト内容です',
      });
      expect(result.success).toBe(true);
    });

    it.each(
      Object.values(FeedbackCategories),
    )('カテゴリ "$label" ($value) が有効', (category) => {
      const result = feedbackFormSchema.safeParse({
        category: category.value,
        title: '有効なタイトル',
        description: '有効な内容',
      });
      expect(result.success).toBe(true);
    });
  });

  describe('カテゴリのバリデーション', () => {
    it('無効なカテゴリでバリデーションエラーを返す', () => {
      const result = feedbackFormSchema.safeParse({
        category: 'INVALID_CATEGORY',
        title: 'テスト',
        description: 'テスト',
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(
          'カテゴリを選択してください',
        );
      }
    });

    it('空文字列のカテゴリでバリデーションエラーを返す', () => {
      const result = feedbackFormSchema.safeParse({
        category: '',
        title: 'テスト',
        description: 'テスト',
      });
      expect(result.success).toBe(false);
    });
  });

  describe('タイトルのバリデーション', () => {
    it('空のタイトルでバリデーションエラーを返す', () => {
      const result = feedbackFormSchema.safeParse({
        category: FeedbackCategories.BUG.value,
        title: '',
        description: 'テスト内容',
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(
          'タイトルを入力してください',
        );
      }
    });

    it('100文字のタイトルは有効', () => {
      const result = feedbackFormSchema.safeParse({
        category: FeedbackCategories.BUG.value,
        title: 'あ'.repeat(100),
        description: 'テスト内容',
      });
      expect(result.success).toBe(true);
    });

    it('101文字のタイトルでバリデーションエラーを返す', () => {
      const result = feedbackFormSchema.safeParse({
        category: FeedbackCategories.BUG.value,
        title: 'あ'.repeat(101),
        description: 'テスト内容',
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(
          'タイトルは100文字以内で入力してください',
        );
      }
    });
  });

  describe('説明のバリデーション', () => {
    it('空の説明でバリデーションエラーを返す', () => {
      const result = feedbackFormSchema.safeParse({
        category: FeedbackCategories.FEATURE.value,
        title: 'テストタイトル',
        description: '',
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe('詳細を入力してください');
      }
    });

    it('2000文字の説明は有効', () => {
      const result = feedbackFormSchema.safeParse({
        category: FeedbackCategories.FEATURE.value,
        title: 'テスト',
        description: 'あ'.repeat(2000),
      });
      expect(result.success).toBe(true);
    });

    it('2001文字の説明でバリデーションエラーを返す', () => {
      const result = feedbackFormSchema.safeParse({
        category: FeedbackCategories.FEATURE.value,
        title: 'テスト',
        description: 'あ'.repeat(2001),
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(
          '詳細は2000文字以内で入力してください',
        );
      }
    });
  });

  describe('追加フィールド', () => {
    it('スキーマ外のフィールドはパース結果に含まれない', () => {
      const result = feedbackFormSchema.safeParse({
        category: FeedbackCategories.BUG.value,
        title: 'テスト',
        description: 'テスト内容',
        pageUrl: 'https://example.com',
        browserInfo: 'Chrome 120',
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data).not.toHaveProperty('pageUrl');
        expect(result.data).not.toHaveProperty('browserInfo');
      }
    });
  });
});

describe('feedbackContextSchema', () => {
  it('上限までの文字列はそのまま残す', () => {
    expect(
      feedbackContextSchema.parse({
        pageUrl: `https://example.com/${'a'.repeat(2028)}`,
        browserInfo: 'b'.repeat(512),
      }),
    ).toMatchObject({
      pageUrl: `https://example.com/${'a'.repeat(2028)}`,
      browserInfo: 'b'.repeat(512),
    });
  });

  it('上限を超えた分は送信を拒まずに切り詰める', () => {
    const parsed = feedbackContextSchema.parse({
      pageUrl: 'u'.repeat(5000),
      browserInfo: 'b'.repeat(1000),
    });
    expect(parsed.pageUrl).toHaveLength(2048);
    expect(parsed.browserInfo).toHaveLength(512);
  });

  it('未送信やファイルは null にする', () => {
    expect(
      feedbackContextSchema.parse({
        pageUrl: null,
        browserInfo: new File(['x'], 'x.txt'),
      }),
    ).toEqual({ pageUrl: null, browserInfo: null, appVersion: null });
  });
});

describe('createFeedbackAction', () => {
  const screenshotKey =
    'feedback-screenshots/1700000000000-4c752f05-76c8-418b-9d10-6508fd5d9dec.png';
  const screenshot = new File(['画像'], 'screenshot.png', {
    type: 'image/png',
  });

  /** 保存済みの、本人の投稿 */
  const SAVED = { user_id: 'feedback-user', screenshot_url: screenshotKey };

  const elementImageKey = 'feedback-elements/01ARZ3NDEKTSV4RRFFQ69G5FAV';
  const elementImage = new File(['見た目'], 'element.webp', {
    type: 'image/webp',
  });
  const element = {
    label: '申請する',
    kind: 'BUTTON' as const,
    selector: 'main > button',
    positionX: 120,
    positionY: 340,
    width: 160,
    height: 44,
    image: null,
  };

  const createFormData = (attachment?: File | string) => {
    const formData = new FormData();
    formData.set('category', FeedbackCategories.BUG.value);
    formData.set('title', '表示の不具合');
    formData.set('description', '画面を開くと一覧が表示されません。');
    if (!isNil(attachment)) {
      formData.set('screenshot', attachment);
    }
    return formData;
  };

  beforeEach(() => {
    vi.resetAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'auth-user' } } });
    maybeSingle.mockResolvedValue({
      data: { user_id: 'feedback-user', role: Roles.MEMBER.value },
    });
    vi.mocked(createFeedback).mockResolvedValue(ok(undefined));
    vi.mocked(getSavedFeedback).mockResolvedValue(ok(null));
    vi.mocked(checkFeedbackRateLimit).mockResolvedValue(
      ok({ isLimited: false, remaining: 10 }),
    );
    vi.mocked(putScreenshot).mockResolvedValue(ok(screenshotKey));
    vi.mocked(putElementImage).mockResolvedValue(ok(elementImageKey));
    vi.mocked(deleteFeedbackImages).mockResolvedValue(ok(undefined));
  });

  it('有効な入力でフィードバックが作成される', async () => {
    const formData = createFormData();
    formData.set('pageUrl', 'https://example.com/scenarios');
    formData.set('browserInfo', 'テストブラウザー');

    const feedbackId = ulid();
    const result = await createFeedbackAction(formData, null, feedbackId);

    expect(result).toEqual(ok(undefined));
    expect(createFeedback).toHaveBeenCalledWith({
      p_feedback_id: feedbackId,
      p_category: 'BUG',
      p_title: '表示の不具合',
      p_description: '画面を開くと一覧が表示されません。',
      p_page_url: 'https://example.com/scenarios',
      p_browser_info: 'テストブラウザー',
    });
  });

  it('未認証ユーザーでエラーを返す', async () => {
    getUser.mockResolvedValueOnce({
      data: { user: null },
      error: new AuthSessionMissingError(),
    });
    const formData = createFormData(screenshot);
    formData.delete('title');

    await expect(createFeedbackAction(formData, null, ulid())).resolves.toEqual(
      err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
    );
    expect(createFeedback).not.toHaveBeenCalled();
    expect(putScreenshot).not.toHaveBeenCalled();
  });

  it('DBにユーザーが存在しない場合エラーを返す', async () => {
    maybeSingle.mockResolvedValueOnce({ data: null });

    await expect(
      createFeedbackAction(createFormData(screenshot), null, ulid()),
    ).resolves.toEqual(
      err({
        reason: 'unregistered',
        message:
          'はじめにプロフィールの登録をお願いします。終わったら、もう一度お試しください',
      }),
    );
    expect(checkFeedbackRateLimit).not.toHaveBeenCalled();
    expect(putScreenshot).not.toHaveBeenCalled();
    expect(createFeedback).not.toHaveBeenCalled();
  });

  it('画像を保存してから、そのキーをフィードバックに記録する', async () => {
    const result = await createFeedbackAction(
      createFormData(screenshot),
      null,
      ulid(),
    );

    expect(result.success).toBe(true);
    expect(putScreenshot).toHaveBeenCalledWith(screenshot);
    expect(putScreenshot).toHaveBeenCalledBefore(vi.mocked(createFeedback));
    expect(createFeedback).toHaveBeenCalledWith(
      expect.objectContaining({ p_screenshot_url: screenshotKey }),
    );
    expect(deleteFeedbackImages).not.toHaveBeenCalled();
  });

  it('画像の保存に失敗した場合はフィードバックを作成しない', async () => {
    vi.mocked(putScreenshot).mockResolvedValueOnce(
      err(new Error('R2 unavailable')),
    );

    await expect(
      createFeedbackAction(createFormData(screenshot), null, ulid()),
    ).resolves.toEqual(
      err({ message: 'スクリーンショットを保存できませんでした' }),
    );
    expect(createFeedback).not.toHaveBeenCalled();
    expect(deleteFeedbackImages).not.toHaveBeenCalled();
  });

  it(
    '保存がエラーを返した場合は、決まった文言だけを返して原因をログに残し、保存した画像を削除する',
    { meta: { commonEvidence: ['feedback-create-rpc-failure'] } },
    async () => {
      const logError = vi.spyOn(getAppLogger(['app', 'feedback']), 'error');
      const cause = new Error('create failed');
      vi.mocked(createFeedback).mockResolvedValueOnce(err(cause));

      await expect(
        createFeedbackAction(createFormData(screenshot), null, ulid()),
      ).resolves.toEqual(err({ message: POST_FAILED }));
      expect(logError).toHaveBeenCalledExactlyOnceWith(
        expect.anything(),
        vi.mocked(createFeedback).mock.calls[0]?.[0].p_feedback_id,
        cause,
      );
      expect(deleteFeedbackImages).toHaveBeenCalledWith([screenshotKey]);
      expect(createFeedback).toHaveBeenCalledBefore(
        vi.mocked(deleteFeedbackImages),
      );
    },
  );

  it('応答が途切れても投稿が保存されていれば、画像を残して成功を返す', async () => {
    vi.mocked(createFeedback).mockResolvedValueOnce(
      err(new Error('fetch failed')),
    );
    vi.mocked(getSavedFeedback)
      .mockResolvedValueOnce(ok(null))
      .mockResolvedValueOnce(ok(SAVED));

    await expect(
      createFeedbackAction(createFormData(screenshot), null, ulid()),
    ).resolves.toMatchObject({ success: true });
    expect(deleteFeedbackImages).not.toHaveBeenCalled();
  });

  it('先に届いた同じ投稿が保存されていたら、あとから置いたスクリーンショットだけを消して成功を返す', async () => {
    vi.mocked(createFeedback).mockResolvedValueOnce(
      err(new Error('duplicate key')),
    );
    vi.mocked(getSavedFeedback)
      .mockResolvedValueOnce(ok(null))
      .mockResolvedValueOnce(
        ok({ ...SAVED, screenshot_url: '先に置いた画像' }),
      );

    expect(
      await createFeedbackAction(
        createFormData(screenshot),
        { ...element, image: elementImage },
        ulid(),
      ),
    ).toEqual(ok(undefined));
    expect(deleteFeedbackImages).toHaveBeenCalledExactlyOnceWith([
      screenshotKey,
    ]);
  });

  it('途切れた1回目で保存できていれば、上限や画像の処理に進まずに成功を返す', async () => {
    vi.mocked(getSavedFeedback).mockResolvedValueOnce(ok(SAVED));

    expect(
      await createFeedbackAction(createFormData(screenshot), null, ulid()),
    ).toEqual(ok(undefined));
    expect(checkFeedbackRateLimit).not.toHaveBeenCalled();
    expect(putScreenshot).not.toHaveBeenCalled();
    expect(createFeedback).not.toHaveBeenCalled();
  });

  it('ほかの利用者の投稿と ID が重なっていたら、その投稿の画像に触れず、振り直せるように知らせる', async () => {
    vi.mocked(getSavedFeedback).mockResolvedValueOnce(
      ok({ ...SAVED, user_id: 'other-user' }),
    );

    expect(
      await createFeedbackAction(
        createFormData(),
        { ...element, image: elementImage },
        ulid(),
      ),
    ).toEqual(err({ message: POST_FAILED, isIdTaken: true }));
    expect(putElementImage).not.toHaveBeenCalled();
    expect(deleteFeedbackImages).not.toHaveBeenCalled();
  });

  it('投稿の有無を確かめられなければ、画像を置かずに失敗を返す', async () => {
    vi.mocked(getSavedFeedback).mockResolvedValueOnce(
      err(new Error('fetch failed')),
    );

    expect(
      await createFeedbackAction(createFormData(screenshot), null, ulid()),
    ).toEqual(err({ message: POST_FAILED }));
    expect(putScreenshot).not.toHaveBeenCalled();
  });

  it('保存できたか確かめられないときは、保存済みかもしれない投稿の画像を消さない', async () => {
    vi.mocked(createFeedback).mockResolvedValueOnce(
      err(new Error('fetch failed')),
    );
    vi.mocked(getSavedFeedback)
      .mockResolvedValueOnce(ok(null))
      .mockResolvedValueOnce(err(new Error('fetch failed')));

    await expect(
      createFeedbackAction(createFormData(screenshot), null, ulid()),
    ).resolves.toEqual(err({ message: POST_FAILED }));
    expect(deleteFeedbackImages).not.toHaveBeenCalled();
  });

  it('要素と、その画像を保存する', async () => {
    const feedbackId = ulid();
    const result = await createFeedbackAction(
      createFormData(),
      {
        ...element,
        image: elementImage,
      },
      feedbackId,
    );

    expect(result.success).toBe(true);
    expect(putElementImage).toHaveBeenCalledWith(feedbackId, elementImage);
    expect(createFeedback).toHaveBeenCalledWith(
      expect.objectContaining({
        p_element: {
          label: '申請する',
          kind: 'BUTTON',
          selector: 'main > button',
          position_x: 120,
          position_y: 340,
          width: 160,
          height: 44,
          has_image: true,
        },
      }),
    );
  });

  it('画像の無い要素も保存する', async () => {
    const result = await createFeedbackAction(
      createFormData(),
      {
        ...element,
        label: null,
      },
      ulid(),
    );

    expect(result.success).toBe(true);
    expect(putElementImage).not.toHaveBeenCalled();
    expect(createFeedback).toHaveBeenCalledWith(
      expect.objectContaining({
        p_element: expect.objectContaining({ label: null, has_image: false }),
      }),
    );
  });

  it('要素の画像を保存できなければ、先に置いたスクリーンショットを消して投稿しない', async () => {
    vi.mocked(putElementImage).mockResolvedValueOnce(
      err(new Error('R2 unavailable')),
    );
    await expect(
      createFeedbackAction(
        createFormData(screenshot),
        {
          ...element,
          image: elementImage,
        },
        ulid(),
      ),
    ).resolves.toEqual(
      err({ message: '選んだ要素の画像を保存できませんでした' }),
    );
    expect(createFeedback).not.toHaveBeenCalled();
    expect(deleteFeedbackImages).toHaveBeenCalledWith([screenshotKey]);
  });

  it.each([
    ['文言が空', { label: '' }],
    ['知らない種類', { kind: 'UNKNOWN' as 'BUTTON' }],
    ['セレクタが空', { selector: '' }],
    ['位置が整数でない', { positionX: 1.5 }],
    ['大きさが負', { width: -1 }],
  ])('要素の情報が正しくない（%s）なら、投稿ごと受け付けない', async (_, override) => {
    await expect(
      createFeedbackAction(
        createFormData(screenshot),
        {
          ...element,
          ...override,
        },
        ulid(),
      ),
    ).resolves.toEqual(err({ message: '選んだ要素の情報を送れません' }));
    expect(putScreenshot).not.toHaveBeenCalled();
    expect(createFeedback).not.toHaveBeenCalled();
  });

  it('投稿上限に達している場合は画像を保存しない', async () => {
    vi.mocked(checkFeedbackRateLimit).mockResolvedValueOnce(
      ok({ isLimited: true, remaining: 0 }),
    );

    await expect(
      createFeedbackAction(createFormData(screenshot), null, ulid()),
    ).resolves.toEqual(
      err({
        message:
          'フィードバックを送れるのは1日10件までです。明日また送れます。',
      }),
    );
    expect(putScreenshot).not.toHaveBeenCalled();
    expect(createFeedback).not.toHaveBeenCalled();
  });

  it.each([
    { label: '指定なし', attachment: undefined },
    {
      label: '空のファイル',
      attachment: new File([], 'empty.png', { type: 'image/png' }),
    },
    { label: '文字列', attachment: screenshotKey },
  ])('添付が$labelの場合はR2を操作しない', async ({ attachment }) => {
    const result = await createFeedbackAction(
      createFormData(attachment),
      null,
      ulid(),
    );

    expect(result.success).toBe(true);
    expect(createFeedback).toHaveBeenCalledWith(
      expect.not.objectContaining({ p_screenshot_url: expect.anything() }),
    );
    expect(putScreenshot).not.toHaveBeenCalled();
    expect(deleteFeedbackImages).not.toHaveBeenCalled();
  });
});

describe('updateFeedbackAction（統合テスト）', () => {
  it('本文の項目だけを検証してフィードバックを更新する', async () => {
    vi.resetAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'auth-user' } } });
    maybeSingle.mockResolvedValue({ data: { user_id: 'feedback-user' } });
    vi.mocked(updateFeedback).mockResolvedValue(ok(undefined));
    const feedbackId = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
    const input = {
      category: FeedbackCategories.FEATURE.value,
      title: '更新したタイトル',
      description: '更新した詳細です。',
    };

    await expect(
      updateFeedbackAction(
        feedbackId,
        {
          ...input,
          screenshot: new File(['画像'], 'screenshot.png', {
            type: 'image/png',
          }),
        },
        false,
      ),
    ).resolves.toEqual(ok(undefined));

    expect(updateFeedback).toHaveBeenCalledWith(
      feedbackId,
      'feedback-user',
      input,
      false,
    );
    expect(putScreenshot).not.toHaveBeenCalled();
    expect(deleteFeedbackImages).not.toHaveBeenCalled();
  });

  it('利用者が対処できる理由はそのまま、それ以外は固定の文言で返す', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'auth-user' } } });
    maybeSingle.mockResolvedValue({ data: { user_id: 'feedback-user' } });
    const cases = [
      {
        error: userFacingError(
          '受付中または検討中のフィードバックのみ編集できます',
        ),
        message: '受付中または検討中のフィードバックのみ編集できます',
      },
      {
        error: new Error('connection refused'),
        message: 'フィードバックを更新できませんでした',
      },
    ];
    for (const { error, message } of cases) {
      vi.mocked(updateFeedback).mockResolvedValueOnce(err(error));

      await expect(
        updateFeedbackAction(
          '01ARZ3NDEKTSV4RRFFQ69G5FAV',
          {
            category: FeedbackCategories.BUG.value,
            title: '題名',
            description: '本文',
          },
          false,
        ),
      ).resolves.toEqual(err({ message }));
    }
  });
});

describe('障害で利用者を確認できないとき', () => {
  const down = new AuthRetryableFetchError('down', 503);
  const lookupError = { data: null, error: new Error('connection refused') };

  beforeEach(() => {
    vi.resetAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'auth-user' } } });
    maybeSingle.mockResolvedValue({
      data: { user_id: 'feedback-user', role: Roles.MEMBER.value },
    });
  });

  it.each([
    [
      '認証サーバーの障害',
      () => getUser.mockResolvedValue({ data: { user: null }, error: down }),
    ],
    ['利用者の取得の失敗', () => maybeSingle.mockResolvedValue(lookupError)],
  ])('%sでは、ログインを求めず、失敗の文言を返して何も保存しない', async (_, breakDown) => {
    breakDown();
    const formData = new FormData();
    formData.set('category', FeedbackCategories.BUG.value);
    formData.set('title', '題名');
    formData.set('description', '本文');

    expect(await createFeedbackAction(formData, null, ulid())).toEqual(
      err({ reason: 'unavailable', message: POST_FAILED }),
    );
    expect(
      await updateFeedbackAction(
        '01ARZ3NDEKTSV4RRFFQ69G5FAV',
        {
          category: FeedbackCategories.BUG.value,
          title: '題名',
          description: '本文',
        },
        false,
      ),
    ).toEqual(
      err({
        reason: 'unavailable',
        message: 'フィードバックを更新できませんでした',
      }),
    );
    expect(await checkRateLimitAction()).toEqual(
      err(new Error('利用者を確認できませんでした')),
    );
    expect(createFeedback).not.toHaveBeenCalled();
    expect(updateFeedback).not.toHaveBeenCalled();
    expect(checkFeedbackRateLimit).not.toHaveBeenCalled();
  });
});
