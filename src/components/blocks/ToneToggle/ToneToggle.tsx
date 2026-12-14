'use client';

import { useSyncExternalStore } from 'react';
import { Palette } from '@phosphor-icons/react/ssr';

import * as styles from './styles';
import { getServerTone, getTone, setTone, subscribeTone } from './toneStore';

import { Select } from '@/components/elements/select';
import { TONES, type ToneName } from '@/styles/tokens/tone';

const items = (Object.keys(TONES) as ToneName[]).map((name) => ({
  value: name,
  label: TONES[name].label,
}));

const isToneName = (value: string | undefined): value is ToneName =>
  value !== undefined && Object.hasOwn(TONES, value);

/**
 * ToneToggle - 画面全体の配色を切り替える
 *
 * 選んだ配色はブラウザに保存し、次に開いたときも同じ配色で表示する。
 */
export const ToneToggle = () => {
  const tone = useSyncExternalStore(subscribeTone, getTone, getServerTone);

  return (
    <div className={styles.root}>
      <Palette size={18} aria-hidden="true" className={styles.icon} />
      <div className={styles.select}>
        <Select
          items={items}
          value={[tone]}
          variant="subtle"
          size="sm"
          aria-label="配色"
          onValueChange={({ value: [next] }) => {
            if (!isToneName(next)) return;
            setTone(next);
          }}
        />
      </div>
    </div>
  );
};
