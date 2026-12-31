'use client';

import { useRef } from 'react';
import { useQueryStates } from 'nuqs';

import { filterByCategory } from '../../filterByCategory';
import { searchParamsParsers } from '../../searchParams';
import { notificationsGrid, notificationsShell } from '../../styles';
import { NotificationCategories } from '../NotificationCategories';
import { NotificationCategoryChecks } from '../NotificationCategoryChecks';
import { NotificationList } from '../NotificationList';
import { NotificationsEmpty } from '../NotificationsEmpty';
import { NotificationViewFilter } from '../NotificationViewFilter';
import * as styles from './styles';
import { useLeavingRows } from './useLeavingRows';
import { useNotificationRead } from './useNotificationRead';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { MarkAllReadButton } from '@/components/blocks/MarkAllReadButton';

import type { NotificationItem } from '../../interface';

type NotificationsContentProps = {
  notifications: NotificationItem[];
  /** 時刻とまとまりの基準。サーバーで読んだ時点の「今」。 */
  now: Date;
};

/**
 * 通知の画面の本体。左に種類ごとの件数、右に日ごとの一覧を出す。左の列を並べない幅では、種類を一覧の上のチェックボックスで選ぶ。
 * 種類と「未読だけ / すべて」は URL に持ち（list.filter-in-url）、読み込んだ通知をこの場で絞り込む。
 */
export const NotificationsContent = ({
  notifications,
  now,
}: NotificationsContentProps) => {
  const [{ category, view }, setParams] = useQueryStates(searchParamsParsers, {
    history: 'push',
    shallow: true,
    scroll: false,
  });

  const titleRef = useRef<HTMLHeadingElement>(null);
  const {
    notifications: current,
    markOneRead,
    markAllRead,
  } = useNotificationRead(notifications);

  const inCategory = filterByCategory(current, category);
  const unread = inCategory.filter(({ is_read }) => !is_read);
  // 種類を1つも選んでいないときは unread が空なので、押しても何も既読にならない
  const markReadCategory = category === 'none' ? 'all' : category;
  const filterKey = `${category}-${view}`;
  const { rows, leavingIds } = useLeavingRows(
    view === 'unread' ? unread : inCategory,
    filterKey,
  );

  const handleShowAll = () => {
    setParams({ view: 'all' });
    // 押したボタンは一覧に置き換わって消えるので、見出しへフォーカスを移す
    titleRef.current?.focus();
  };

  const handleSelectAllCategories = () => {
    setParams({ category: 'all' });
    titleRef.current?.focus();
  };

  return (
    <div className={notificationsShell}>
      <div className={notificationsGrid}>
        <NotificationCategories
          notifications={current}
          selected={category}
          onSelect={(next) => setParams({ category: next })}
        />
        <BrowsePanel layout="list" aria-labelledby="notifications-title">
          <div className={styles.main_body}>
            <div className={styles.main_header}>
              <div className={styles.main_heading}>
                <h1
                  id="notifications-title"
                  ref={titleRef}
                  tabIndex={-1}
                  className={styles.main_title}
                >
                  通知
                </h1>
                {/* 絞り込みを変えたときに件数の変化を読み上げる */}
                <p className={styles.main_unread} aria-live="polite">
                  未読 {unread.length}件
                </p>
              </div>
              <MarkAllReadButton
                hasUnread={unread.length > 0}
                onClick={() => markAllRead(markReadCategory, unread)}
              />
              <NotificationViewFilter
                value={view}
                onChange={(next) => setParams({ view: next })}
              />
            </div>
            <NotificationCategoryChecks
              notifications={current}
              selected={category}
              onSelect={(next) => setParams({ category: next })}
            />
            {rows.length > 0 ? (
              // 絞り込みを変えたら、「もっと見る」で広げた件数を最初に戻す
              <NotificationList
                key={filterKey}
                notifications={rows}
                leavingIds={leavingIds}
                now={now}
                onOpen={markOneRead}
              />
            ) : (
              <NotificationsEmpty
                view={view}
                isCategorySelected={category !== 'none'}
                onShowAll={handleShowAll}
                onSelectAllCategories={handleSelectAllCategories}
              />
            )}
            {/* 空の表示の下に離れて出ないよう、一覧があるときだけ添える */}
            {rows.length > 0 && (
              <p className={styles.main_note}>通知は届いてから半年で消えます</p>
            )}
          </div>
        </BrowsePanel>
      </div>
    </div>
  );
};

export type { NotificationsContentProps };
