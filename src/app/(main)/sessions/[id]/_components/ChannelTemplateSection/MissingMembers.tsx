import { useId } from 'react';
import { isEmpty } from 'ramda';

import * as styles from './styles';

import type { MissingMemberNames } from '../../../interface';

type MissingMembersProps = MissingMemberNames & { guildName: string };

const firstLetter = (name: string) => Array.from(name)[0] ?? '';

/** 選んだサーバーのチャンネルに、まだ入れない人。理由ごとに分けて並べる */
export const MissingMembers = ({
  guildName,
  notInGuild,
  notLinked,
}: MissingMembersProps) => {
  const id = useId();
  const groups = [
    { reason: 'guild', label: `${guildName}に未参加`, names: notInGuild },
    { reason: 'discord', label: 'Discord未連携', names: notLinked },
  ].filter(({ names }) => !isEmpty(names));

  return (
    <div className={styles.missing}>
      {groups.map(({ reason, label, names }) => (
        <div key={reason} className={styles.missing_group}>
          <p id={`${id}-${reason}`} className={styles.missing_label}>
            {reason === 'guild' && (
              <span
                aria-hidden="true"
                className={styles.initial({ shape: 'square' })}
              >
                {firstLetter(guildName)}
              </span>
            )}
            <span className={styles.missing_labelText}>{label}</span>
          </p>
          <ul aria-labelledby={`${id}-${reason}`} className={styles.personList}>
            {names.map((name, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: 同じ名前の人がいることがあり、並びは変わらない
              <li key={index} className={styles.personList_person}>
                <span
                  aria-hidden="true"
                  className={styles.initial({ shape: 'circle' })}
                >
                  {firstLetter(name)}
                </span>
                <span className={styles.personList_name}>{name}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <p className={styles.missing_note}>
        あとから参加・連携した人も、自動で入れるようになります。
      </p>
    </div>
  );
};
