import { isNil } from 'ramda';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createFeedbackAction, updateFeedbackAction } from '../actions';
import { feedbackContextSchema, feedbackFormSchema } from '../schema';

import {
  checkFeedbackRateLimit,
  updateFeedback,
} from '@/app/(main)/feedback/adapter';
import { FeedbackCategories, Roles } from '@/db/enum';
import { userFacingError } from '@/lib/actionFailure';
import {
  deleteScreenshot,
  putScreenshot,
} from '@/lib/storage/feedbackScreenshots';
import { err, ok } from '@/types/result';

const { from, getUser, insert, maybeSingle } = vi.hoisted(() => ({
  from: vi.fn(),
  getUser: vi.fn(),
  insert: vi.fn(),
  maybeSingle: vi.fn(),
}));

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/app/(main)/feedback/adapter', () => ({
  checkFeedbackRateLimit: vi.fn(),
  updateFeedback: vi.fn(),
}));
vi.mock('@/lib/storage/feedbackScreenshots', () => ({
  deleteScreenshot: vi.fn(),
  putScreenshot: vi.fn(),
}));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser },
    from,
    rpc: () => ({ select: () => ({ maybeSingle }) }),
  }),
}));

const POST_FAILED = '送信に失敗しました。時間をおいてもう一度お試しください。';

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
    ).toEqual({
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
    ).toEqual({ pageUrl: null, browserInfo: null });
  });
});

describe('createFeedbackAction', () => {
  const screenshotKey =
    'feedback-screenshots/1700000000000-4c752f05-76c8-418b-9d10-6508fd5d9dec.png';
  const screenshot = new File(['画像'], 'screenshot.png', {
    type: 'image/png',
  });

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
    from.mockImplementation((table: string) => {
      if (table === 'feedbacks') return { insert };
      throw new Error(`想定外のテーブル: ${table}`);
    });
    insert.mockResolvedValue({ error: null });
    vi.mocked(checkFeedbackRateLimit).mockResolvedValue(
      ok({ isLimited: false, remaining: 10 }),
    );
    vi.mocked(putScreenshot).mockResolvedValue(ok(screenshotKey));
    vi.mocked(deleteScreenshot).mockResolvedValue(ok(undefined));
  });

  it('有効な入力でフィードバックが作成される', async () => {
    const formData = createFormData();
    formData.set('pageUrl', 'https://example.com/scenarios');
    formData.set('browserInfo', 'テストブラウザー');

    const result = await createFeedbackAction(formData);

    expect(result).toMatchObject({
      success: true,
      data: { feedbackId: expect.any(String) },
    });
    expect(insert).toHaveBeenCalledWith({
      feedback_id: result.success ? result.data.feedbackId : undefined,
      user_id: 'feedback-user',
      category: 'BUG',
      title: '表示の不具合',
      description: '画面を開くと一覧が表示されません。',
      page_url: 'https://example.com/scenarios',
      browser_info: 'テストブラウザー',
      screenshot_url: null,
    });
  });

  it('未認証ユーザーでエラーを返す', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });
    const formData = createFormData(screenshot);
    formData.delete('title');

    await expect(createFeedbackAction(formData)).resolves.toEqual(
      err({ message: 'ログインが必要です' }),
    );
    expect(from).not.toHaveBeenCalled();
    expect(putScreenshot).not.toHaveBeenCalled();
  });

  it('DBにユーザーが存在しない場合エラーを返す', async () => {
    maybeSingle.mockResolvedValueOnce({ data: null });

    await expect(
      createFeedbackAction(createFormData(screenshot)),
    ).resolves.toEqual(err({ message: 'ユーザーが見つかりません' }));
    expect(checkFeedbackRateLimit).not.toHaveBeenCalled();
    expect(putScreenshot).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it('画像を保存してから、そのキーをフィードバックに記録する', async () => {
    const result = await createFeedbackAction(createFormData(screenshot));

    expect(result.success).toBe(true);
    expect(putScreenshot).toHaveBeenCalledWith(screenshot);
    expect(putScreenshot).toHaveBeenCalledBefore(insert);
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ screenshot_url: screenshotKey }),
    );
    expect(deleteScreenshot).not.toHaveBeenCalled();
  });

  it('画像の保存に失敗した場合はフィードバックを作成しない', async () => {
    vi.mocked(putScreenshot).mockResolvedValueOnce(
      err(new Error('R2 unavailable')),
    );

    await expect(
      createFeedbackAction(createFormData(screenshot)),
    ).resolves.toEqual(
      err({ message: 'スクリーンショットを保存できませんでした' }),
    );
    expect(insert).not.toHaveBeenCalled();
    expect(deleteScreenshot).not.toHaveBeenCalled();
  });

  it('insertがエラーを返した場合は保存した画像を削除する', async () => {
    insert.mockResolvedValueOnce({ error: { message: 'insert failed' } });

    await expect(
      createFeedbackAction(createFormData(screenshot)),
    ).resolves.toEqual(err({ message: POST_FAILED }));
    expect(deleteScreenshot).toHaveBeenCalledWith(screenshotKey);
    expect(insert).toHaveBeenCalledBefore(vi.mocked(deleteScreenshot));
  });

  it('insertで例外が発生した場合も保存した画像を削除する', async () => {
    insert.mockRejectedValueOnce(new Error('DB unavailable'));

    await expect(
      createFeedbackAction(createFormData(screenshot)),
    ).resolves.toEqual(err({ message: POST_FAILED }));
    expect(deleteScreenshot).toHaveBeenCalledWith(screenshotKey);
    expect(insert).toHaveBeenCalledBefore(vi.mocked(deleteScreenshot));
  });

  it('投稿上限に達している場合は画像を保存しない', async () => {
    vi.mocked(checkFeedbackRateLimit).mockResolvedValueOnce(
      ok({ isLimited: true, remaining: 0 }),
    );

    await expect(
      createFeedbackAction(createFormData(screenshot)),
    ).resolves.toEqual(
      err({
        message:
          '1日のフィードバック投稿上限（10件）に達しました。明日またお試しください。',
      }),
    );
    expect(putScreenshot).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it.each([
    { label: '指定なし', attachment: undefined },
    {
      label: '空のファイル',
      attachment: new File([], 'empty.png', { type: 'image/png' }),
    },
    { label: '文字列', attachment: screenshotKey },
  ])('添付が$labelの場合はR2を操作しない', async ({ attachment }) => {
    const result = await createFeedbackAction(createFormData(attachment));

    expect(result.success).toBe(true);
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        screenshot_url: null,
      }),
    );
    expect(putScreenshot).not.toHaveBeenCalled();
    expect(deleteScreenshot).not.toHaveBeenCalled();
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
      updateFeedbackAction(feedbackId, {
        ...input,
        screenshot: new File(['画像'], 'screenshot.png', { type: 'image/png' }),
      }),
    ).resolves.toEqual(ok(undefined));

    expect(updateFeedback).toHaveBeenCalledWith(
      feedbackId,
      'feedback-user',
      input,
    );
    expect(putScreenshot).not.toHaveBeenCalled();
    expect(deleteScreenshot).not.toHaveBeenCalled();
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
        message: '更新に失敗しました。時間をおいてもう一度お試しください。',
      },
    ];
    for (const { error, message } of cases) {
      vi.mocked(updateFeedback).mockResolvedValueOnce(err(error));

      await expect(
        updateFeedbackAction('01ARZ3NDEKTSV4RRFFQ69G5FAV', {
          category: FeedbackCategories.BUG.value,
          title: '題名',
          description: '本文',
        }),
      ).resolves.toEqual(err({ message }));
    }
  });

  it.skip('未認証ユーザーでエラーを返す', () => {});
  it.skip('他ユーザーのフィードバックは更新できない', () => {});
  it.skip('ステータスがNEW/TRIAGED以外は更新できない', () => {});
});
