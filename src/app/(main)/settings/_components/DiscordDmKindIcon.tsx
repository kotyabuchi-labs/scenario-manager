import { CalendarBlank, CalendarCheck, Clock } from '@phosphor-icons/react/ssr';

import type { DiscordDmKind } from './schema';

type DiscordDmKindIconProps = { kind: DiscordDmKind };

/** Discord DM通知の種類のアイコン。大きさは親の文字の大きさに従う。 */
export const DiscordDmKindIcon = ({ kind }: DiscordDmKindIconProps) => {
  switch (kind) {
    case 'SESSION_DAY_BEFORE':
    case 'SCHEDULE_NOT_SUBMITTED':
      return <CalendarBlank />;
    case 'SESSION_HOUR_BEFORE':
      return <Clock />;
    case 'DATE_NOT_CONFIRMED':
      return <CalendarCheck />;
    default: {
      // 種類を足したら、ここが型エラーになってアイコンの書き忘れに気づける
      const unhandled: never = kind;
      return unhandled;
    }
  }
};
