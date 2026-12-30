'use client';

import { useSyncExternalStore } from 'react';
import { RadioGroup } from '@ark-ui/react/radio-group';
import { Check } from '@phosphor-icons/react/ssr';

import * as styles from './styles';
import { getServerTone, getTone, setTone, subscribeTone } from './toneStore';

import { TONES, type ToneName } from '@/styles/tokens/tone';

const toneNames = Object.keys(TONES) as ToneName[];

type TonePickerProps = {
  /** 欄の名前が入った要素の ID */
  labelId: string;
};

/**
 * 画面全体の配色を、その配色で塗った見本から選ぶ。
 *
 * 選んだ配色はその場で画面に当ててブラウザに保存し、次に開いたときも同じ配色で表示する。
 */
export const TonePicker = ({ labelId }: TonePickerProps) => {
  const tone = useSyncExternalStore(subscribeTone, getTone, getServerTone);

  return (
    <RadioGroup.Root
      value={tone}
      onValueChange={({ value }) => {
        const next = toneNames.find((name) => name === value);
        if (next) setTone(next);
      }}
      aria-labelledby={labelId}
      className={styles.root}
    >
      {toneNames.map((name) => (
        <RadioGroup.Item key={name} value={name} className={styles.option}>
          {/* 基本の色（mist・accent）は、テーマを付けた要素の中でその配色の値になる */}
          <span
            className={styles.sample}
            data-panda-theme={name}
            aria-hidden="true"
          >
            <span className={styles.sample_card}>
              <span className={styles.sample_title} />
              <span className={styles.sample_text} />
              <span className={styles.sample_button} />
            </span>
          </span>
          <span className={styles.option_name}>
            <RadioGroup.ItemControl className={styles.option_mark}>
              <Check size={12} weight="bold" aria-hidden="true" />
            </RadioGroup.ItemControl>
            <RadioGroup.ItemText>{TONES[name].label}</RadioGroup.ItemText>
          </span>
          <RadioGroup.ItemHiddenInput />
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
};
