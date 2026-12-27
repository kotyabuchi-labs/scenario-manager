// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { Provider } from 'jotai';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildScenarioDetailHref, SCENARIO_LIST_PATH } from '../../routePaths';
import { ScenarioShell } from '../ScenarioShell';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';

const SCENARIO_ID = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
const navigation = vi.hoisted(() => ({ pathname: '' }));

vi.mock('next/navigation', () => ({ usePathname: () => navigation.pathname }));

beforeEach(() => {
  navigation.pathname = SCENARIO_LIST_PATH;
  window.history.replaceState(null, '', SCENARIO_LIST_PATH);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('ScenarioShell', () => {
  it('シナリオ一覧の領域名を保ち、一覧ルートでは詳細を隠す', () => {
    render(<ScenarioShell list={<p>検索結果</p>} />, { wrapper: Provider });

    expect(
      screen.getByRole('region', { name: 'シナリオ一覧' }),
    ).toHaveTextContent('検索結果');
    expect(
      screen.queryByRole('region', { name: 'シナリオ詳細' }),
    ).not.toBeInTheDocument();
  });

  it('ID の形式が正しくない URL でもシナリオ詳細の領域に 404 を表示する', () => {
    navigation.pathname = '/scenarios/not-a-scenario-id';
    render(
      <ScenarioShell list={<p>検索結果</p>}>
        <h1>ページが見つかりません</h1>
      </ScenarioShell>,
      { wrapper: Provider },
    );

    expect(
      screen.getByRole('region', { name: 'シナリオ詳細' }),
    ).toHaveTextContent('ページが見つかりません');
  });

  it('詳細リンクの絞り込み条件と並び順で戻った一覧の位置とフォーカスを復元する', () => {
    vi.useFakeTimers({
      toFake: ['requestAnimationFrame', 'cancelAnimationFrame'],
    });
    const listHref = '/scenarios?systems=coc7&sort=oldest';
    const detailHref = buildScenarioDetailHref(SCENARIO_ID, listHref);
    const list = (
      <BrowsePanel layout="list">
        <a href={detailHref}>検索結果</a>
      </BrowsePanel>
    );
    const { rerender } = render(<ScenarioShell list={list} />, {
      wrapper: Provider,
    });
    const link = screen.getByRole('link', { name: '検索結果' });
    const viewport = link.closest('[data-can-scroll-down]');
    if (!(viewport instanceof HTMLElement)) {
      throw new Error('一覧の viewport がありません');
    }
    viewport.style.overflowY = 'auto';
    viewport.scrollTop = 120;
    fireEvent.click(link);

    navigation.pathname = `/scenarios/${SCENARIO_ID}`;
    window.history.replaceState(null, '', detailHref);
    rerender(
      <ScenarioShell list={list}>
        <h1>シナリオ詳細</h1>
      </ScenarioShell>,
    );

    viewport.scrollTop = 0;
    navigation.pathname = SCENARIO_LIST_PATH;
    window.history.replaceState(null, '', listHref);
    rerender(<ScenarioShell list={list} />);
    act(() => vi.advanceTimersToNextFrame());

    expect(viewport.scrollTop).toBe(120);
    expect(link).toHaveFocus();
  });

  it(
    'カードの領域ではなくページ全体がスクロールする狭い幅でも、戻った一覧の位置を復元する',
    {
      meta: {
        criteria: ['scenarios.browse.url.return-restores-position#page'],
      },
    },
    () => {
      vi.useFakeTimers({
        toFake: ['requestAnimationFrame', 'cancelAnimationFrame'],
      });
      const scrollY = vi.spyOn(window, 'scrollY', 'get').mockReturnValue(240);
      const scrollTo = vi
        .spyOn(window, 'scrollTo')
        .mockImplementation(() => {});
      const detailHref = buildScenarioDetailHref(
        SCENARIO_ID,
        SCENARIO_LIST_PATH,
      );
      const list = (
        <BrowsePanel layout="list">
          <a href={detailHref}>検索結果</a>
        </BrowsePanel>
      );
      const { rerender } = render(<ScenarioShell list={list} />, {
        wrapper: Provider,
      });
      const link = screen.getByRole('link', { name: '検索結果' });
      const viewport = link.closest('[data-can-scroll-down]');
      if (!(viewport instanceof HTMLElement)) {
        throw new Error('一覧の viewport がありません');
      }
      viewport.style.overflowY = 'visible';
      fireEvent.click(link);

      navigation.pathname = `/scenarios/${SCENARIO_ID}`;
      window.history.replaceState(null, '', detailHref);
      rerender(
        <ScenarioShell list={list}>
          <h1>シナリオ詳細</h1>
        </ScenarioShell>,
      );

      scrollY.mockReturnValue(0);
      navigation.pathname = SCENARIO_LIST_PATH;
      window.history.replaceState(null, '', SCENARIO_LIST_PATH);
      rerender(<ScenarioShell list={list} />);
      act(() => vi.advanceTimersToNextFrame());

      expect(scrollTo).toHaveBeenCalledExactlyOnceWith({
        top: 240,
        behavior: 'auto',
      });
    },
  );
});
