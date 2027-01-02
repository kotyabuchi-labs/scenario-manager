import { Stack } from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { isNil } from 'ramda';

import * as styles from './styles';

import { browseDetailTitle } from '@/components/blocks/BrowsePanel';
import { getParticipantRoleLabel } from '@/components/blocks/ParticipantRoleBadge/labels';
import { SessionPhaseBadge } from '@/components/blocks/SessionPhaseBadge';
import { Avatar } from '@/components/elements/avatar';
import { Badge } from '@/components/elements/badge';
import { SessionPhases } from '@/db/enum';
import { formatCompactDateJst } from '@/lib/formatters';
import { systemColorStyle } from '@/lib/systemColor';

import type { RefObject } from 'react';
import type { EndedSessionView } from '../interface';

type EndedSessionHeaderProps = {
  view: Pick<
    EndedSessionView,
    | 'sessionName'
    | 'sessionPhase'
    | 'scenario'
    | 'viewerRole'
    | 'gm'
    | 'completedAt'
  >;
  titleRef?: RefObject<HTMLHeadingElement | null>;
};

/** 状態、閲覧者の役割、GM とシナリオへのリンクを見出しに添える。 */
export const EndedSessionHeader = ({
  view: { sessionName, sessionPhase, scenario, viewerRole, gm, completedAt },
  titleRef,
}: EndedSessionHeaderProps) => {
  const system = scenario?.system;
  const completedOn =
    sessionPhase === SessionPhases.COMPLETED.value && !isNil(completedAt)
      ? completedAt
      : null;

  return (
    <header className={styles.endedHeader_root}>
      <div className={styles.endedHeader_chips}>
        <SessionPhaseBadge phase={sessionPhase} />
        {!isNil(system) ? (
          <span
            className={styles.endedHeader_systemChip}
            // biome-ignore lint/plugin: DB 由来のシステム色を CSS 変数で注入する
            style={systemColorStyle(system.color)}
          >
            {system.name}
          </span>
        ) : null}
        {!isNil(viewerRole) ? (
          <Badge>
            {viewerRole === 'host'
              ? 'あなたが主催'
              : `あなたは${getParticipantRoleLabel(viewerRole)}`}
          </Badge>
        ) : null}
      </div>
      <h1 ref={titleRef} tabIndex={-1} className={browseDetailTitle}>
        {sessionName || scenario?.name || '無題のセッション'}
      </h1>
      <div className={styles.endedHeader_meta}>
        {isNil(gm.userName) ? (
          <span className={styles.endedHeader_person}>
            <Avatar
              initial={Array.from(gm.displayName)[0] ?? ''}
              aria-hidden="true"
              size="sm"
              tone="neutral"
            />
            <span>
              GM <strong>{gm.displayName}</strong>
            </span>
          </span>
        ) : (
          <Link
            href={`/users/@${gm.userName}`}
            className={styles.endedHeader_link}
          >
            <Avatar
              {...(gm.image ? { src: gm.image } : {})}
              initial={Array.from(gm.displayName)[0] ?? ''}
              aria-hidden="true"
              size="sm"
              tone="neutral"
            />
            <span>
              GM <strong>{gm.displayName}</strong>
            </span>
          </Link>
        )}
        {!isNil(scenario) ? (
          <Link
            href={`/scenarios/${scenario.scenarioId}`}
            className={styles.endedHeader_link}
          >
            <Stack size={16} aria-hidden="true" />
            <span>
              シナリオ <strong>{scenario.name}</strong>
            </span>
          </Link>
        ) : null}
        {!isNil(completedOn) ? (
          <time dateTime={completedOn}>
            {formatCompactDateJst(completedOn)}に完了
          </time>
        ) : null}
      </div>
    </header>
  );
};
