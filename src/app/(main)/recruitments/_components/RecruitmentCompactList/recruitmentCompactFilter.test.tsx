import { Dialog } from '@ark-ui/react/dialog';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { usePathname } from 'next/navigation';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RecruitmentBrowse } from '../RecruitmentBrowse';
import {
  DEFAULT_SEARCH_FORM_VALUES,
  type SearchFormValues,
} from '../RecruitmentFilters/schema';
import { RecruitmentFilterDialog } from './RecruitmentFilterDialog';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import {
  createPublicSession,
  createScenarioSystem,
} from '@/app/(main)/sessions/__mocks__/sessionMocks';
import { TwoPaneStateContext } from '@/components/blocks/TwoPaneLayout';

import type { UrlUpdateEvent } from 'nuqs/adapters/testing';

vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(usePathname).mockReturnValue(
    `/recruitments/${createPublicSession().gameSessionId}`,
  );
});

const systems = [
  createScenarioSystem({ systemId: 'coc', name: 'クトゥルフ神話TRPG' }),
  createScenarioSystem({ systemId: 'emo', name: 'エモクロアTRPG' }),
  // 選ぶだけで URL の長さの上限を超える
  createScenarioSystem({ systemId: 'x'.repeat(8000), name: '長い条件' }),
];

const allRecruitments = [
  createPublicSession({ sessionName: '星降る夜の約束' }),
  createPublicSession({
    gameSessionId: '01HSESSION0000000000000002',
    sessionName: '霧の港町',
  }),
];

/** 条件の無い検索は2件、条件のある検索は「霧の港町」だけを返す。 */
const fetchRecruitments: typeof fetch = async (input) => {
  const { searchParams } = new URL(String(input), 'http://localhost');
  const isNarrowed = ['q', 'systems', 'dateFrom'].some((key) =>
    searchParams.has(key),
  );
  const sessions = isNarrowed ? allRecruitments.slice(1) : allRecruitments;
  return Response.json({ sessions, totalCount: sessions.length });
};

const setup = async (searchParams = '') => {
  const user = userEvent.setup();
  const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
  const fetcher = vi.fn<typeof fetch>(fetchRecruitments);
  render(
    <TwoPaneStateContext.Provider
      value={{ isDetailOpen: true, isListVisible: true, openedInApp: false }}
    >
      <RecruitmentBrowse systems={systems} fetcher={fetcher} />
    </TwoPaneStateContext.Provider>,
    {
      wrapper: createQueryTestWrapper({
        queryClient: createTestQueryClient(),
        searchParams,
        onUrlUpdate,
      }),
    },
  );
  const list = within(screen.getByRole('navigation', { name: '募集' }));
  await list.findByRole('link', { name: /霧の港町/ });
  fetcher.mockClear();

  const openFilter = async () => {
    await user.click(list.getByRole('button', { name: /^絞り込み/ }));
    return within(await screen.findByRole('dialog', { name: '絞り込み' }));
  };
  const rowTitles = () =>
    list
      .getAllByRole('link', { name: /星降る夜の約束|霧の港町/ })
      .map(({ textContent }) =>
        textContent?.includes('霧の港町') ? '霧の港町' : '星降る夜の約束',
      );
  const lastUrl = () => onUrlUpdate.mock.lastCall?.[0].searchParams;
  return { user, onUrlUpdate, fetcher, openFilter, rowTitles, lastUrl };
};

type Filter = Awaited<
  ReturnType<Awaited<ReturnType<typeof setup>>['openFilter']>
>;
const keywordOf = (filter: Filter) =>
  filter.getByRole('searchbox', { name: 'キーワード' });
const phaseOf = (filter: Filter, name: RegExp) =>
  filter.getByRole('checkbox', { name });
const systemOf = (filter: Filter, name: string) =>
  filter.getByRole('button', { name });
const dateOf = (filter: Filter, name: RegExp) =>
  filter.getByRole('textbox', { name });
const applyOf = (filter: Filter) =>
  filter.getByRole('button', { name: 'この条件で表示' });
const expectFilterClosed = () =>
  waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: '絞り込み' }),
    ).not.toBeInTheDocument(),
  );

// Ark UI の絞り込みを jsdom で操作するため、並列実行の負荷で既定の 5 秒を超えることがある。
// describe の引数で指定すると、台帳の検査が中のテストの criteria を読めない。
vi.setConfig({ testTimeout: 15_000 });

describe('募集詳細の左の一覧の絞り込み', () => {
  it(
    '条件を変えても、適用するまで一覧の結果と URL は変わらない',
    { meta: { criteria: ['recruitments.compact.filter.draft'] } },
    async () => {
      const { user, onUrlUpdate, fetcher, openFilter, rowTitles } =
        await setup();
      const filter = await openFilter();
      expect(filter.getByRole('button', { name: '2件を表示' })).toBeVisible();

      await user.click(phaseOf(filter, /準備中/));
      expect(phaseOf(filter, /準備中/)).not.toBeChecked();
      await user.click(systemOf(filter, 'エモクロアTRPG'));
      expect(systemOf(filter, 'エモクロアTRPG')).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await user.type(dateOf(filter, /開催日の開始/), '2026/12/20');
      await user.tab();
      expect(dateOf(filter, /開催日の開始/)).toHaveValue('2026/12/20');
      await user.type(keywordOf(filter), '霧');

      expect(applyOf(filter)).toBeVisible();
      expect(rowTitles()).toEqual(['星降る夜の約束', '霧の港町']);
      expect(onUrlUpdate).not.toHaveBeenCalled();
      expect(fetcher).not.toHaveBeenCalled();
    },
  );

  it(
    '条件を変えて「この条件で表示」を押すと、まとめて反映して閉じる',
    { meta: { criteria: ['recruitments.compact.filter.apply'] } },
    async () => {
      const { user, onUrlUpdate, openFilter, rowTitles, lastUrl } =
        await setup();
      const filter = await openFilter();
      await user.click(phaseOf(filter, /準備中/));
      await user.click(systemOf(filter, 'エモクロアTRPG'));
      await user.type(dateOf(filter, /開催日の開始/), '2026/12/20');
      await user.type(keywordOf(filter), '霧');
      await user.click(applyOf(filter));

      await expectFilterClosed();
      await waitFor(() => expect(rowTitles()).toEqual(['霧の港町']));
      await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(1));
      expect(Object.fromEntries(lastUrl() ?? [])).toEqual({
        phases: 'RECRUITING',
        systems: 'emo',
        dateFrom: '2026-12-20',
        q: '霧',
      });
    },
  );

  it(
    'キーワード欄で Enter を押すと、変えた条件をまとめて反映して閉じる',
    { meta: { criteria: ['recruitments.compact.filter.enter-applies'] } },
    async () => {
      const { user, onUrlUpdate, openFilter, rowTitles, lastUrl } =
        await setup();
      const filter = await openFilter();
      await user.click(systemOf(filter, 'エモクロアTRPG'));
      await user.type(keywordOf(filter), '霧{Enter}');

      await expectFilterClosed();
      await waitFor(() => expect(rowTitles()).toEqual(['霧の港町']));
      await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(1));
      expect(Object.fromEntries(lastUrl() ?? [])).toEqual({
        systems: 'emo',
        q: '霧',
      });
    },
  );

  it(
    '「この条件で表示」を押さずに閉じると、開き直したときに元の条件へ戻っている',
    { meta: { criteria: ['recruitments.compact.filter.close-discards'] } },
    async () => {
      const { user, onUrlUpdate, fetcher, openFilter, rowTitles } =
        await setup('?q=霧');
      const closeWays = [
        () => user.keyboard('{Escape}'),
        (filter: Filter) =>
          user.click(filter.getByRole('button', { name: '絞り込みを閉じる' })),
      ];
      let filter = await openFilter();
      await user.type(dateOf(filter, /開催日の開始/), '2026/12/20');
      for (const close of closeWays) {
        await user.click(phaseOf(filter, /準備中/));
        await user.click(systemOf(filter, 'エモクロアTRPG'));
        fireEvent.change(keywordOf(filter), { target: { value: '港町' } });
        expect(applyOf(filter)).toBeVisible();
        await close(filter);
        await expectFilterClosed();
        expect(rowTitles()).toEqual(['霧の港町']);

        filter = await openFilter();
        expect(phaseOf(filter, /準備中/)).toBeChecked();
        expect(systemOf(filter, 'エモクロアTRPG')).toHaveAttribute(
          'aria-pressed',
          'false',
        );
        expect(dateOf(filter, /開催日の開始/)).toHaveValue('');
        expect(keywordOf(filter)).toHaveValue('霧');
      }
      expect(onUrlUpdate).not.toHaveBeenCalled();
      expect(fetcher).not.toHaveBeenCalled();
    },
  );

  it(
    '「リセット」を押すと、ダイアログの条件だけを既定に戻す',
    { meta: { criteria: ['recruitments.compact.filter.reset'] } },
    async () => {
      const { user, onUrlUpdate, fetcher, openFilter, rowTitles, lastUrl } =
        await setup(
          '?q=霧&systems=emo&phases=PREPARATION&dateFrom=2026-12-01&dateTo=2026-12-20',
        );
      const filter = await openFilter();
      await user.click(filter.getByRole('button', { name: 'リセット' }));

      expect(keywordOf(filter)).toHaveValue('');
      expect(phaseOf(filter, /募集中/)).toBeChecked();
      expect(phaseOf(filter, /準備中/)).toBeChecked();
      expect(systemOf(filter, 'エモクロアTRPG')).toHaveAttribute(
        'aria-pressed',
        'false',
      );
      expect(dateOf(filter, /開催日の開始/)).toHaveValue('');
      expect(dateOf(filter, /開催日の終了/)).toHaveValue('');
      expect(rowTitles()).toEqual(['霧の港町']);
      expect(onUrlUpdate).not.toHaveBeenCalled();
      expect(fetcher).not.toHaveBeenCalled();

      await user.click(applyOf(filter));
      await expectFilterClosed();
      await waitFor(() =>
        expect(rowTitles()).toEqual(['星降る夜の約束', '霧の港町']),
      );
      expect(Object.fromEntries(lastUrl() ?? [])).toEqual({});
    },
  );

  it(
    '開催日の範囲が正しくないまま適用すると、欄にエラーを出して閉じない',
    { meta: { criteria: ['recruitments.compact.validation.date-range'] } },
    async () => {
      const { user, onUrlUpdate, fetcher, openFilter, rowTitles } =
        await setup();
      const filter = await openFilter();
      const dates = () => within(filter.getByRole('group', { name: '開催日' }));
      const expectRejected = async () => {
        await user.tab();
        await user.click(applyOf(filter));
        expect(await dates().findByRole('alert')).toHaveTextContent(
          '開催日の範囲が正しくありません',
        );
        expect(screen.getByRole('dialog', { name: '絞り込み' })).toBeVisible();
        expect(rowTitles()).toEqual(['星降る夜の約束', '霧の港町']);
        expect(onUrlUpdate).not.toHaveBeenCalled();
        expect(fetcher).not.toHaveBeenCalled();
      };

      await user.type(dateOf(filter, /開催日の終了/), '2026/12/10');
      await expectRejected();

      // 直すとエラーが消え、また範囲を外すと出る
      await user.type(dateOf(filter, /開催日の開始/), '2026/12/01');
      await user.tab();
      await waitFor(() =>
        expect(dates().queryByRole('alert')).not.toBeInTheDocument(),
      );
      await user.clear(dateOf(filter, /開催日の開始/));
      await user.type(dateOf(filter, /開催日の開始/), '2026/12/20');
      await expectRejected();
    },
  );

  it(
    'URL が長すぎる条件で適用すると、理由を出して閉じず、変えた条件を残す',
    { meta: { criteria: ['recruitments.compact.validation.query-too-long'] } },
    async () => {
      const { user, onUrlUpdate, fetcher, openFilter, rowTitles } =
        await setup();
      const filter = await openFilter();
      await user.type(keywordOf(filter), '港町');
      await user.click(systemOf(filter, '長い条件'));
      await user.click(applyOf(filter));

      expect(await filter.findByRole('alert')).toHaveTextContent(
        '検索条件が多すぎます。条件をいくつか外してから、もう一度お試しください。',
      );
      expect(screen.getByRole('dialog', { name: '絞り込み' })).toBeVisible();
      expect(keywordOf(filter)).toHaveValue('港町');
      expect(systemOf(filter, '長い条件')).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      expect(rowTitles()).toEqual(['星降る夜の約束', '霧の港町']);
      expect(onUrlUpdate).not.toHaveBeenCalled();
      expect(fetcher).not.toHaveBeenCalled();

      // 適用しなかった条件のエラーは、閉じたあとの一覧に残さない
      await user.keyboard('{Escape}');
      await expectFilterClosed();
      expect(screen.queryByText(/検索条件が多すぎます/)).toBeNull();
    },
  );

  it(
    '201文字以上のキーワードで適用すると、欄にエラーを出して閉じず、変えた条件を残す',
    {
      meta: { criteria: ['recruitments.compact.validation.keyword-too-long'] },
    },
    async () => {
      const { user, onUrlUpdate, fetcher, openFilter, rowTitles, lastUrl } =
        await setup();
      const filter = await openFilter();
      const keyword = keywordOf(filter);
      fireEvent.change(keyword, { target: { value: 'あ'.repeat(201) } });
      await user.click(systemOf(filter, 'エモクロアTRPG'));
      const applyWays = [
        () => user.click(applyOf(filter)),
        () => user.type(keyword, '{Enter}'),
      ];
      for (const apply of applyWays) {
        await apply();
        await waitFor(() =>
          expect(keyword).toHaveAccessibleDescription(
            'キーワードは200文字以内で入力してください',
          ),
        );
        expect(keyword).toBeInvalid();
        expect(keyword).toHaveValue('あ'.repeat(201));
        expect(systemOf(filter, 'エモクロアTRPG')).toHaveAttribute(
          'aria-pressed',
          'true',
        );
        expect(screen.getByRole('dialog', { name: '絞り込み' })).toBeVisible();
        expect(rowTitles()).toEqual(['星降る夜の約束', '霧の港町']);
        expect(onUrlUpdate).not.toHaveBeenCalled();
        expect(fetcher).not.toHaveBeenCalled();
      }

      // 200文字に直すとエラーが消え、反映できる
      fireEvent.change(keyword, { target: { value: 'あ'.repeat(200) } });
      await waitFor(() => expect(keyword).toBeValid());
      await user.click(applyOf(filter));
      await expectFilterClosed();
      await waitFor(() => expect(lastUrl()?.get('q')).toBe('あ'.repeat(200)));
    },
  );

  it(
    'ダイアログの外を押しても閉じず、変えた条件を残す',
    { meta: { criteria: ['recruitments.compact.filter.outside-keeps'] } },
    async () => {
      const { user, openFilter } = await setup();
      const filter = await openFilter();
      await user.click(systemOf(filter, 'エモクロアTRPG'));

      // 閉じる処理は押した少しあとに走るので、右の詳細に入力し終えてから確かめる
      render(<textarea aria-label="右の詳細の入力欄" />);
      const outside = screen.getByRole('textbox', { name: '右の詳細の入力欄' });
      await user.type(outside, '参加したいです');
      expect(outside).toHaveValue('参加したいです');

      expect(screen.getByRole('dialog', { name: '絞り込み' })).toBeVisible();
      expect(systemOf(filter, 'エモクロアTRPG')).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    },
  );

  it('キーボードでフォーカスを外へ移しても閉じず、変えた条件を残す', async () => {
    const { user, openFilter } = await setup();
    const filter = await openFilter();
    await user.click(systemOf(filter, 'エモクロアTRPG'));

    filter.getByRole('button', { name: '絞り込みを閉じる' }).focus();
    await user.tab({ shift: true });

    const dialog = screen.getByRole('dialog', { name: '絞り込み' });
    expect(dialog.contains(document.activeElement)).toBe(false);
    expect(dialog).toBeVisible();
    expect(systemOf(filter, 'エモクロアTRPG')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('条件を変えずに適用すると、履歴を増やさずに閉じる', async () => {
    const { user, onUrlUpdate, openFilter } = await setup('?q=霧');
    const filter = await openFilter();
    await user.click(filter.getByRole('button', { name: '1件を表示' }));

    await expectFilterClosed();
    expect(onUrlUpdate).not.toHaveBeenCalled();
  });

  it('開いている間に適用中の条件が変わったら、その条件に合わせ直す', async () => {
    const user = userEvent.setup();
    const renderDialog = (values: SearchFormValues) => (
      <Dialog.Root open modal={false}>
        <RecruitmentFilterDialog
          systems={systems}
          isLoggedIn={false}
          values={values}
          totalCount={2}
          queryLengthAlert={null}
          onApply={vi.fn()}
          onClose={vi.fn()}
        />
      </Dialog.Root>
    );
    const { rerender } = render(renderDialog(DEFAULT_SEARCH_FORM_VALUES));
    const filter = within(screen.getByRole('dialog', { name: '絞り込み' }));
    fireEvent.change(keywordOf(filter), { target: { value: '港町' } });
    await user.type(dateOf(filter, /開催日の開始/), '2026/12/20');
    // 確定していない文字も残さない
    await user.type(dateOf(filter, /開催日の終了/), '2026');

    rerender(
      renderDialog({
        ...DEFAULT_SEARCH_FORM_VALUES,
        q: '霧',
        systems: ['emo'],
      }),
    );

    expect(keywordOf(filter)).toHaveValue('霧');
    expect(systemOf(filter, 'エモクロアTRPG')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(dateOf(filter, /開催日の開始/)).toHaveValue('');
    expect(dateOf(filter, /開催日の終了/)).toHaveValue('');
  });
});
