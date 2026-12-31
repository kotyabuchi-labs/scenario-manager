'use client';

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from 'react';
import {
  CheckIcon,
  MagnifyingGlassIcon,
  XIcon,
} from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { SearchFailure } from '../../../_components/SearchFailure';
import { searchScenariosForSessionAction } from '../../actions';
import { SCENARIO_SEARCH_FAILED_MESSAGE } from '../../searchFailedMessages';
import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { Input } from '@/components/elements/input';
import { Modal, ModalDismissButton } from '@/components/elements/modal';
import { Select } from '@/components/elements/select';
import { formatPlayerCount, formatPlaytime } from '@/lib/formatters';
import { systemColorStyle } from '@/lib/systemColor';
import { systemTint } from '@/styles/systemColor';
import { err } from '@/types/result';

import type { ScenarioSummary, SystemSummary } from '../../interface';
import type { ParticipantType } from '../ParticipantsSection/MemberListItem';

type ScenarioSearchModalProps = {
  open: boolean;
  onOpenChange: (details: { open: boolean }) => void;
  onSelect: (scenario: ScenarioSummary) => void;
  systems: SystemSummary[];
  invitedMembers: Array<{
    userId: string;
    participantType: ParticipantType;
  }>;
};

const SMART_FILTERS = [
  { key: 'unplayedByPlayers', label: 'PLが未プレイ' },
  { key: 'canKeeper', label: 'GMが回せる' },
  { key: 'ownedByMembers', label: 'メンバーが保有' },
] as const;

const DEBOUNCE_MS = 500;
const SCENARIO_ID_REGEX = /[0-9A-HJKMNP-TV-Z]{26}/i;
const SCENARIO_URL_REGEX = /\/scenarios\/([0-9A-HJKMNP-TV-Z]{26})/i;

const extractScenarioId = (input: string): string | null => {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(SCENARIO_URL_REGEX);
  if (urlMatch?.[1]) return urlMatch[1];

  const idMatch = trimmed.match(SCENARIO_ID_REGEX);
  return idMatch?.[0] ?? null;
};

export const ScenarioSearchModal = ({
  open,
  onOpenChange,
  onSelect,
  systems,
  invitedMembers,
}: ScenarioSearchModalProps) => {
  const [idOrUrl, setIdOrUrl] = useState('');
  const [query, setQuery] = useState('');
  const [systemId, setSystemId] = useState<string | null>(null);
  const [results, setResults] = useState<ScenarioSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [smartFilters, setSmartFilters] = useState({
    unplayedByPlayers: true,
    canKeeper: true,
    ownedByMembers: true,
  });
  const [failureMessage, setFailureMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const smartFilterLabelId = useId();
  const idInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wasOpenRef = useRef(false);
  // 待っている間に条件が変わったら、前の条件の結果や失敗を出さない
  const latestSearchRef = useRef(0);
  // 押したボタンは再描画で消えるので、描き直したあとに検索欄へフォーカスを戻す
  const focusTargetRef = useRef<'id' | 'name' | null>(null);
  const invitedMembersRef = useRef(invitedMembers);
  invitedMembersRef.current = invitedMembers;

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    const target = focusTargetRef.current;
    if (isNil(target)) return;
    focusTargetRef.current = null;
    (target === 'id' ? idInputRef : nameInputRef).current?.focus();
  });

  const doSearch = useCallback(
    (
      idInput: string,
      name: string,
      sysId: string | null,
      filters: {
        unplayedByPlayers: boolean;
        canKeeper: boolean;
        ownedByMembers: boolean;
      },
      immediate = false,
    ) => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }

      latestSearchRef.current += 1;
      const searchNumber = latestSearchRef.current;

      const execute = () => {
        setFailureMessage(null);
        startTransition(async () => {
          const scenarioId = extractScenarioId(idInput);
          if (idInput.trim().length > 0 && !scenarioId) {
            setResults([]);
            setSelectedId(null);
            return;
          }

          const params = {
            ...(scenarioId ? { scenarioId } : {}),
            ...(!scenarioId && name ? { scenarioName: name } : {}),
            ...(!scenarioId && sysId ? { systemId: sysId } : {}),
            smartFilters: filters,
            invitedMembers: invitedMembersRef.current,
          };
          let result: Awaited<
            ReturnType<typeof searchScenariosForSessionAction>
          >;
          try {
            result = await searchScenariosForSessionAction(params);
          } catch {
            result = err({ message: SCENARIO_SEARCH_FAILED_MESSAGE });
          }
          if (latestSearchRef.current !== searchNumber) return;

          // 前の条件の候補を残すと、今の条件に合うものと取り違える
          setResults(result.success ? result.data : []);
          setSelectedId(null);
          setFailureMessage(result.success ? null : result.error.message);
        });
      };

      if (immediate) {
        execute();
      } else {
        timerRef.current = setTimeout(execute, DEBOUNCE_MS);
      }
    },
    [],
  );

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      doSearch(idOrUrl, query, systemId, smartFilters, true);
    }
    wasOpenRef.current = open;
  }, [open, idOrUrl, query, systemId, smartFilters, doSearch]);

  const handleIdOrUrlChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setIdOrUrl(value);
    doSearch(value, query, systemId, smartFilters);
  };

  const handleQueryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setQuery(value);
    doSearch(idOrUrl, value, systemId, smartFilters);
  };

  const handleSystemChange = (details: { value: string[] }) => {
    const newSystemId = details.value[0] ?? null;
    setSystemId(newSystemId);
    doSearch(idOrUrl, query, newSystemId, smartFilters);
  };

  const handleSmartFilterToggle = (
    key: 'unplayedByPlayers' | 'canKeeper' | 'ownedByMembers',
  ) => {
    const nextFilters = { ...smartFilters, [key]: !smartFilters[key] };
    setSmartFilters(nextFilters);
    doSearch(idOrUrl, query, systemId, nextFilters);
  };

  const handleRetry = () => {
    focusTargetRef.current = isIdMode ? 'id' : 'name';
    doSearch(idOrUrl, query, systemId, smartFilters, true);
  };

  const handleConfirm = () => {
    const selected = results.find((s) => s.scenarioId === selectedId);
    if (selected) {
      onSelect(selected);
      handleClose();
    }
  };

  const handleClose = () => {
    onOpenChange({ open: false });
  };

  const handleExitComplete = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    latestSearchRef.current += 1;
    setFailureMessage(null);
    setIdOrUrl('');
    setQuery('');
    setSystemId(null);
    setResults([]);
    setSelectedId(null);
    setSmartFilters({
      unplayedByPlayers: true,
      canKeeper: true,
      ownedByMembers: true,
    });
  };

  const handleCandidateKeyDown = (
    event: React.KeyboardEvent,
    focusedIndex?: number,
  ) => {
    if (event.nativeEvent.isComposing || results.length === 0) return;

    if (event.key === 'Enter' && selectedId) {
      event.preventDefault();
      handleConfirm();
      return;
    }

    const isRadioFocused = !isNil(focusedIndex);
    const isForward =
      event.key === 'ArrowDown' ||
      (isRadioFocused && event.key === 'ArrowRight');
    const isBackward =
      event.key === 'ArrowUp' || (isRadioFocused && event.key === 'ArrowLeft');
    if (!isForward && !isBackward) return;

    event.preventDefault();
    const currentIndex =
      focusedIndex ?? results.findIndex((s) => s.scenarioId === selectedId);
    const nextIndex = currentIndex + (isForward ? 1 : -1);
    const wrappedIndex =
      nextIndex < 0 ? results.length - 1 : nextIndex % results.length;
    const next = results[wrappedIndex];
    if (isNil(next)) return;

    setSelectedId(next.scenarioId);
    const nextRadio =
      listRef.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[
        wrappedIndex
      ];
    if (isRadioFocused) nextRadio?.focus({ preventScroll: true });
    nextRadio?.scrollIntoView?.({ block: 'nearest' });
  };

  const systemItems = [
    { label: 'すべてのシステム', value: '' },
    ...systems.map((s) => ({ label: s.name, value: s.systemId })),
  ];
  const isIdMode = idOrUrl.trim().length > 0;
  const selectedName = results.find(
    (scenario) => scenario.scenarioId === selectedId,
  )?.name;

  const footer = (
    <>
      <ModalDismissButton onClick={handleClose}>キャンセル</ModalDismissButton>
      <Button
        type="button"
        status="primary"
        aria-disabled={!selectedId || undefined}
        onClick={handleConfirm}
      >
        選択
      </Button>
    </>
  );

  return (
    <Modal
      open={open}
      onOpenChange={(details) => {
        if (!details.open) handleClose();
      }}
      onExitComplete={handleExitComplete}
      title="シナリオを選ぶ"
      size="lg"
      footer={footer}
    >
      <search className={styles.modalBody}>
        <div className={styles.searchPanel}>
          <div className={styles.searchFields}>
            <div className={styles.searchField}>
              <label
                htmlFor="scenario-id-or-url-input"
                className={styles.searchLabel}
              >
                シナリオIDまたは詳細URL
              </label>
              <Input
                id="scenario-id-or-url-input"
                ref={idInputRef}
                type="search"
                size="md"
                className={styles.searchInput}
                value={idOrUrl}
                onChange={handleIdOrUrlChange}
                onKeyDown={handleCandidateKeyDown}
                placeholder="例: https://…/scenarios/01J…"
                aria-label="シナリオIDまたは詳細URLで検索"
                prefix={<MagnifyingGlassIcon size={16} aria-hidden="true" />}
                suffix={
                  idOrUrl.length > 0 ? (
                    <button
                      type="button"
                      className={styles.clearButton}
                      onClick={() => {
                        setIdOrUrl('');
                        doSearch('', query, systemId, smartFilters);
                        focusTargetRef.current = 'id';
                      }}
                      aria-label="入力を消す"
                      aria-controls="scenario-id-or-url-input"
                    >
                      <XIcon size={14} aria-hidden="true" />
                    </button>
                  ) : null
                }
              />
            </div>
            <div className={styles.searchField}>
              <label
                htmlFor="scenario-search-input"
                className={styles.searchLabel}
              >
                シナリオ名
              </label>
              <Input
                id="scenario-search-input"
                ref={nameInputRef}
                type="search"
                size="md"
                className={styles.searchInput}
                value={query}
                onChange={handleQueryChange}
                onKeyDown={handleCandidateKeyDown}
                placeholder="例: 夜明けのない図書館"
                aria-label="シナリオ名で検索"
                disabled={isIdMode}
                prefix={<MagnifyingGlassIcon size={16} aria-hidden="true" />}
                suffix={
                  query.length > 0 ? (
                    <button
                      type="button"
                      className={styles.clearButton}
                      disabled={isIdMode}
                      onClick={() => {
                        setQuery('');
                        doSearch(idOrUrl, '', systemId, smartFilters);
                        focusTargetRef.current = 'name';
                      }}
                      aria-label="入力を消す"
                      aria-controls="scenario-search-input"
                    >
                      <XIcon size={14} aria-hidden="true" />
                    </button>
                  ) : null
                }
              />
            </div>
          </div>

          <div className={styles.filterRow}>
            <div className={styles.systemSelect}>
              <Select
                items={systemItems}
                value={systemId ? [systemId] : []}
                onValueChange={handleSystemChange}
                placeholder="すべてのシステム"
                aria-label="システムで絞り込み"
                variant="form"
                size="sm"
                disabled={isIdMode}
              />
            </div>
            <span id={smartFilterLabelId} className={styles.filterLabel}>
              スマートフィルタ
            </span>
            {/* biome-ignore lint/a11y/useSemanticElements: ラベルを別の span で結び、横並びのチップとして描画するため group を使う。 */}
            <div
              role="group"
              aria-labelledby={smartFilterLabelId}
              className={styles.filterChips}
            >
              {SMART_FILTERS.map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  className={styles.filterChip}
                  aria-pressed={smartFilters[key]}
                  onClick={() => handleSmartFilterToggle(key)}
                >
                  {smartFilters[key] ? (
                    <CheckIcon size={12} aria-hidden="true" />
                  ) : null}
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {results.length > 0 && !isIdMode && query.trim() === '' ? (
          <h3 className={styles.scenarioList_heading}>新着シナリオ</h3>
        ) : null}
        {results.length > 0 ? (
          <div
            ref={listRef}
            role="radiogroup"
            aria-label="シナリオの候補"
            className={styles.scenarioList}
          >
            {results.map((scenario, index) => {
              const isSelected = selectedId === scenario.scenarioId;
              const metadata = [
                formatPlayerCount(scenario.minPlayer, scenario.maxPlayer),
                formatPlaytime(scenario.minPlaytime, scenario.maxPlaytime),
              ];
              if (scenario.author) metadata.push(`作者: ${scenario.author}`);

              return (
                // biome-ignore lint/a11y/useSemanticElements: 行全体をカードとして描画するため、button に radio の役割を与える。
                <button
                  key={scenario.scenarioId}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  tabIndex={isSelected || (!selectedId && index === 0) ? 0 : -1}
                  className={styles.scenarioList_item}
                  onClick={() => setSelectedId(scenario.scenarioId)}
                  onKeyDown={(event) => handleCandidateKeyDown(event, index)}
                  onDoubleClick={() => {
                    onSelect(scenario);
                    handleClose();
                  }}
                >
                  <span
                    aria-hidden="true"
                    className={`${styles.scenarioList_itemSwatch} ${systemTint}`}
                    // biome-ignore lint/plugin: システムの動的色を CSS 変数に渡す。
                    style={systemColorStyle(scenario.systemColor)}
                  />
                  <span className={styles.scenarioList_itemContent}>
                    <span className={styles.scenarioList_itemSystem}>
                      {scenario.systemName}
                    </span>
                    <strong className={styles.scenarioList_itemName}>
                      {scenario.name}
                    </strong>
                    <span className={styles.scenarioList_itemMeta}>
                      {metadata.join(' ・ ')}
                    </span>
                  </span>
                  {isSelected ? (
                    <CheckIcon
                      size={16}
                      weight="bold"
                      aria-hidden="true"
                      className={styles.scenarioList_itemCheck}
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : isPending ? (
          <output className={styles.scenarioList_empty} aria-live="polite">
            検索中...
          </output>
        ) : !isNil(failureMessage) ? (
          <SearchFailure message={failureMessage} onRetry={handleRetry} />
        ) : (
          <p className={styles.scenarioList_empty}>
            該当するシナリオが見つかりません
          </p>
        )}
        {/* 検索欄で ↑↓ を押して選んだときも、選んだシナリオを読み上げる */}
        <output className={styles.scenarioList_selection} aria-live="polite">
          {selectedName ? `${selectedName}を選んでいます` : ''}
        </output>
      </search>
    </Modal>
  );
};

export type { ScenarioSearchModalProps };
