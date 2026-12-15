'use client';

import { useRef } from 'react';
import { Checks } from '@phosphor-icons/react/ssr';
import { useQueryStates } from 'nuqs';

import { filterByCategory } from '../../filterByCategory';
import { searchParamsParsers } from '../../searchParams';
import { notificationsGrid, notificationsShell } from '../../styles';
import { NotificationCategories } from '../NotificationCategories';
import { NotificationList } from '../NotificationList';
import { NotificationsEmpty } from '../NotificationsEmpty';
import { NotificationViewFilter } from '../NotificationViewFilter';
import * as styles from './styles';
import { useNotificationRead } from './useNotificationRead';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { Button } from '@/components/elements/button/button';

import type { NotificationItem } from '../../interface';

type NotificationsContentProps = {
  notifications: NotificationItem[];
  /** 時刻とまとまりの基準。サーバーで読んだ時点の「今」。 */
  now: Date;
};

/**
 * 通知の画面の本体。左に種類ごとの件数、右に日ごとの一覧を出す。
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
  const shown = view === 'unread' ? unread : inCategory;

  const handleShowAll = () => {
    setParams({ view: 'all' });
    // 押したボタンは一覧に置き換わって消えるので、見出しへフォーカスを移す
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
              <NotificationViewFilter
                value={view}
                onChange={(next) => setParams({ view: next })}
              />
              <Button
                type="button"
                variant="ghost"
                status="secondary"
                size="sm"
                // disabled にすると押した直後にフォーカスが外れるので、aria-disabled で押せない状態を伝える。
                // 未読が無いときに押されても、既読にするものが無いので何もしない
                aria-disabled={unread.length === 0}
                onClick={() => markAllRead(category, unread)}
              >
                <Checks size={16} aria-hidden="true" />
                すべて既読にする
              </Button>
            </div>
            {shown.length > 0 ? (
              // 絞り込みを変えたら、「もっと見る」で広げた件数を最初に戻す
              <NotificationList
                key={`${category}-${view}`}
                notifications={shown}
                now={now}
                onOpen={markOneRead}
              />
            ) : (
              <NotificationsEmpty view={view} onShowAll={handleShowAll} />
            )}
          </div>
        </BrowsePanel>
      </div>
    </div>
  );
};

export type { NotificationsContentProps };
