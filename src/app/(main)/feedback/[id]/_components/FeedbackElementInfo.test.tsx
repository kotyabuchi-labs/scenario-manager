import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  mockFeedbackDetail,
  mockFeedbackElement,
} from '../../__mocks__/feedbackDetailMocks';
import { AdminSection } from './AdminSection';

import type { FeedbackElementDetail } from '../../interface';

vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('../../actions', () => ({ updateStatusAction: vi.fn() }));

const IMAGE_ALT = '選ばれた要素とその周りの見た目';
const IMAGE_MISSING = '見た目の画像を表示できません';

const renderElement = (element: Partial<FeedbackElementDetail> = {}) => {
  render(
    <AdminSection
      feedback={{
        ...mockFeedbackDetail,
        element: { ...mockFeedbackElement, ...element },
      }}
      onOptimisticSave={vi.fn()}
    />,
  );
  const admin = screen.getByRole('region', { name: '管理者設定' });
  return within(within(admin).getByRole('region', { name: '選ばれた要素' }));
};

const expectDetails = (info: ReturnType<typeof renderElement>) => {
  expect(info.getByText(mockFeedbackElement.label ?? '')).toBeVisible();
  expect(info.getByText('リンク')).toBeVisible();
  expect(info.getByText('左から 500 ・ 上から 188')).toBeVisible();
  expect(info.getByText('674 × 159')).toBeVisible();
  expect(info.getByText(mockFeedbackElement.selector)).toBeVisible();
};

describe('選ばれた要素', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('文言・種類・位置と大きさ・CSS セレクタと、選んだ時点の画像を表示する', () => {
    const info = renderElement();

    expectDetails(info);
    expect(info.getByRole('img', { name: IMAGE_ALT })).toHaveAttribute(
      'src',
      mockFeedbackElement.imageUrl,
    );
    expect(info.queryByText(IMAGE_MISSING)).not.toBeInTheDocument();
  });

  it(
    '画像と「拡大」から、その画像だけを新しいタブで開ける。画像が無ければ「拡大」を出さない',
    { meta: { criteria: ['feedback.element.admin.image-open'] } },
    () => {
      const info = renderElement();
      for (const name of [/^拡大/, `${IMAGE_ALT}（新しいタブで開く）`]) {
        const link = info.getByRole('link', { name });
        expect(link).toHaveAttribute('href', mockFeedbackElement.imageUrl);
        expect(link).toHaveAttribute('target', '_blank');
      }
      document.body.replaceChildren();

      const withoutImage = renderElement({ imageUrl: null });
      expect(withoutImage.queryByRole('link')).not.toBeInTheDocument();
      document.body.replaceChildren();

      const broken = renderElement();
      fireEvent.error(broken.getByRole('img', { name: IMAGE_ALT }));
      expect(broken.queryByRole('link')).not.toBeInTheDocument();
    },
  );

  it('要素の無い投稿では、欄を出さない', () => {
    render(
      <AdminSection
        feedback={{ ...mockFeedbackDetail, element: null }}
        onOptimisticSave={vi.fn()}
      />,
    );

    expect(
      screen.queryByRole('region', { name: '選ばれた要素' }),
    ).not.toBeInTheDocument();
  });

  it('文言の無い要素は、種類だけを表示する', () => {
    const info = renderElement({ label: null, kind: 'IMAGE' });

    expect(info.getByText('画像')).toBeVisible();
    expect(
      info.queryByText(mockFeedbackElement.label ?? ''),
    ).not.toBeInTheDocument();
  });

  it('一覧に無い種類は、保存された値のまま表示する', () => {
    expect(
      renderElement({ kind: 'toString' }).getByText('toString'),
    ).toBeVisible();
  });

  it(
    '画像が付いていないか読み込めないときは、代わりの文とほかの情報を表示する',
    { meta: { criteria: ['feedback.element.admin.image-missing'] } },
    () => {
      const withoutImage = renderElement({ imageUrl: null });
      expect(withoutImage.getByText(IMAGE_MISSING)).toBeVisible();
      expect(withoutImage.queryByRole('img')).not.toBeInTheDocument();
      expectDetails(withoutImage);
      document.body.replaceChildren();

      const broken = renderElement();
      fireEvent.error(broken.getByRole('img', { name: IMAGE_ALT }));
      expect(broken.getByText(IMAGE_MISSING)).toBeVisible();
      expect(broken.queryByRole('img')).not.toBeInTheDocument();
      expectDetails(broken);
    },
  );

  it(
    '見出しの横に、要素を選んで送った日時を表示する',
    { meta: { criteria: ['feedback.element.admin.snapshot-time'] } },
    () => {
      const time = renderElement().getByText('11/18 11:00');
      expect(time).toBeVisible();
      expect(time.parentElement).toHaveTextContent('11/18 11:00 時点');
    },
  );

  it(
    'コピーを押すと、セレクタがクリップボードに入り「コピーしました」と知らせる',
    { meta: { criteria: ['feedback.element.admin.copy-selector'] } },
    async () => {
      const user = userEvent.setup();
      const info = renderElement();

      await user.click(
        info.getByRole('button', { name: 'CSS セレクタをコピー' }),
      );

      expect(await info.findByText('コピーしました')).toHaveAttribute(
        'aria-live',
        'polite',
      );
      expect(await navigator.clipboard.readText()).toBe(
        mockFeedbackElement.selector,
      );
    },
  );

  it('続けてコピーすると、前の結果を消してから出し直す', async () => {
    const user = userEvent.setup();
    const info = renderElement();
    const copy = info.getByRole('button', { name: 'CSS セレクタをコピー' });
    await user.click(copy);
    const result = await info.findByText('コピーしました');

    const pending = Promise.withResolvers<void>();
    vi.spyOn(navigator.clipboard, 'writeText').mockReturnValue(pending.promise);
    await user.click(copy);
    expect(result).toBeEmptyDOMElement();

    pending.resolve();
    await waitFor(() => expect(result).toHaveTextContent('コピーしました'));
  });

  it('コピーできなかったときは、成功と言わずに知らせる', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(
      new DOMException('拒否', 'NotAllowedError'),
    );
    const info = renderElement();

    await user.click(
      info.getByRole('button', { name: 'CSS セレクタをコピー' }),
    );

    expect(await info.findByText('コピーできませんでした')).toBeVisible();
    expect(info.queryByText('コピーしました')).not.toBeInTheDocument();
  });
});
