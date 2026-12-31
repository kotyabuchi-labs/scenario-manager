'use client';

import { DiceFive } from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { isNil } from 'ramda';

import { isUpcomingSession } from '../relatedSessions';
import { SectionLoadError } from './SectionLoadError';
import { SessionRow } from './SessionRow';
import * as styles from './styles';

import { useAuthPrompt } from '@/components/blocks/AuthPrompt';
import { Button } from '@/components/elements/button/button';
import { underlineLabelOnDark } from '@/styles/interaction';

import type { SessionWithKeeper } from '../interface';

type SessionSectionProps = {
  headingId: string;
  scenarioId: string;
  /** 読み込めなかったときは null */
  sessions: SessionWithKeeper[] | null;
  isLoggedIn?: boolean;
  now: Date;
};

/** 関連セッションと、セッションがない場合の作成導線を表示する。 */
export const SessionSection = ({
  headingId,
  scenarioId,
  sessions,
  isLoggedIn = false,
  now,
}: SessionSectionProps) => {
  const openAuthPrompt = useAuthPrompt();

  if (isNil(sessions))
    return <SectionLoadError headingId={headingId} title="関連セッション" />;

  return (
    <div className={styles.section}>
      <h2 id={headingId} tabIndex={-1} className={styles.section_title}>
        関連セッション
      </h2>

      {sessions.length === 0 ? (
        <div className={styles.section_empty}>
          <p className={styles.section_emptyText}>
            <DiceFive size={14} aria-hidden="true" />
            関連セッションはまだありません
          </p>
          <Button asChild size="sm">
            <Link
              href={`/sessions/new?scenarioId=${scenarioId}` as '/sessions/new'}
              className="group"
              onClick={(event) => {
                if (isLoggedIn) return;
                event.preventDefault();
                openAuthPrompt({
                  message: 'セッションを作成するにはログインが必要です。',
                  returnTo: `/sessions/new?scenarioId=${scenarioId}`,
                });
              }}
            >
              <span className={underlineLabelOnDark}>セッションを作成する</span>
            </Link>
          </Button>
        </div>
      ) : (
        <ul className={styles.relatedList}>
          {sessions.map((session) => (
            <li key={session.gameSessionId}>
              <SessionRow
                session={session}
                isUpcoming={isUpcomingSession(session, now)}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
