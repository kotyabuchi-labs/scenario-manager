import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { isNil, isNotNil } from 'ramda';

import { applySearchCompletion, getSearchCompletions } from '../../searchQuery';

import type { FormEvent, KeyboardEvent } from 'react';
import type {
  SearchCompletionItem,
  SearchQueryOptions,
} from '../../searchQuery';

type CompletionState = {
  text: string;
  caret: number;
  index: number | null;
};

type UseSearchCompletionOptions = SearchQueryOptions & {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
};

const isCaretNavigationKey = (event: KeyboardEvent<HTMLInputElement>) =>
  ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(
    event.key,
  ) ||
  ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a');

/** 候補の開閉と選択を管理し、補完後にネイティブ入力欄のカーソルを戻す。 */
export const useSearchCompletion = ({
  value,
  onChange,
  onSubmit,
  tags,
  systems,
}: UseSearchCompletionOptions) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingSelection = useRef<{ text: string; caret: number } | null>(null);
  const selectionBeforeNavigation = useRef<{
    start: number | null;
    end: number | null;
  } | null>(null);
  const isComposing = useRef(false);
  const [selection, setSelection] = useState<CompletionState | null>(null);
  // 左の条件やURLから値が書き戻されたときは、前回の補完位置を破棄する。
  if (isNotNil(selection) && selection.text !== value) setSelection(null);
  const caret =
    selection?.text === value && isNotNil(selection.index)
      ? selection.caret
      : null;
  const completion = useMemo(
    () =>
      isNil(caret)
        ? null
        : getSearchCompletions(value, caret, { tags, systems }),
    [caret, value, tags, systems],
  );
  const items = completion?.items;
  const selectedIndex = selection?.index ?? 0;
  const activeIndex = isNotNil(items?.[selectedIndex]) ? selectedIndex : 0;
  const activeItem = items?.[activeIndex];

  useLayoutEffect(() => {
    const pending = pendingSelection.current;
    if (isNil(pending)) return;
    pendingSelection.current = null;
    if (pending.text === value && selection?.caret === pending.caret) {
      inputRef.current?.setSelectionRange(pending.caret, pending.caret);
    }
  }, [selection, value]);

  const updateSelection = (input: HTMLInputElement, shouldReopen = false) => {
    if (isComposing.current) return;

    const text = input.value;
    const caret = input.selectionStart ?? text.length;
    const hasSelection = caret !== input.selectionEnd;
    setSelection((previous) => {
      if (hasSelection) return null;
      if (
        !shouldReopen &&
        previous?.text === text &&
        previous.caret === caret
      ) {
        return previous;
      }
      return { text, caret, index: 0 };
    });
  };

  const handleBlur = () => {
    pendingSelection.current = null;
    selectionBeforeNavigation.current = null;
    isComposing.current = false;
    setSelection(null);
  };

  const handleCompositionEnd = (input: HTMLInputElement) => {
    isComposing.current = false;
    updateSelection(input);
  };

  const handleChange = (input: HTMLInputElement) => {
    onChange(input.value);
    updateSelection(input);
  };

  /** 検索欄の文字を差し替え、カーソルを置き直す。補完のほか「検索の書き方」の例でも使う */
  const handleApply = (next: CompletionState) => {
    if (isComposing.current) return;
    pendingSelection.current = next;
    setSelection(next);
    onChange(next.text);
  };

  const handleComplete = (item: SearchCompletionItem) => {
    if (isNil(completion)) return;
    handleApply({
      ...applySearchCompletion(value, completion, item),
      index: completion.kind === 'key' ? 0 : null,
    });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || isComposing.current) return;

    if (isCaretNavigationKey(event)) {
      const { selectionStart, selectionEnd } = event.currentTarget;
      selectionBeforeNavigation.current = {
        start: selectionStart,
        end: selectionEnd,
      };
    }

    if (isNil(selection) || isNil(items) || isNil(activeItem)) return;

    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        event.preventDefault();
        const direction = event.key === 'ArrowDown' ? 1 : -1;
        setSelection({
          ...selection,
          index: (activeIndex + direction + items.length) % items.length,
        });
        break;
      }
      case 'Tab':
        if (event.shiftKey) break;
        event.preventDefault();
        handleComplete(activeItem);
        break;
      case 'Enter':
        // 次の場合は補完せず、Enter をそのまま検索に回す（候補は Tab で選べる）
        // - キーの候補（author: 等）: 自由な語として time や is を検索したいときに time: へ書き換わらないように
        // - 値を書き終えている（is:played 等）: played を含む unplayed などの長い候補に書き換わらないように
        if (completion?.kind === 'key' || completion?.isComplete === true)
          break;
        event.preventDefault();
        handleComplete(activeItem);
        break;
      case 'Escape':
        event.preventDefault();
        setSelection({ ...selection, index: null });
        break;
    }
  };

  const handleKeyUp = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || !isCaretNavigationKey(event)) return;
    const previous = selectionBeforeNavigation.current;
    selectionBeforeNavigation.current = null;
    if (isNil(previous)) return;
    const input = event.currentTarget;
    if (
      previous.start !== input.selectionStart ||
      previous.end !== input.selectionEnd
    ) {
      updateSelection(input);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isComposing.current) return;
    setSelection(null);
    onSubmit();
  };

  return {
    inputRef,
    completion,
    activeIndex,
    updateSelection,
    handleBlur,
    handleChange,
    handleCompositionStart: () => {
      isComposing.current = true;
    },
    handleCompositionEnd,
    handleKeyDown,
    handleKeyUp,
    handleComplete,
    handleApply,
    handleSubmit,
  };
};
