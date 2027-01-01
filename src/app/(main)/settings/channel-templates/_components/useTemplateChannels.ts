'use client';

import { useState } from 'react';
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import { isNil } from 'ramda';

import { formatChannelName } from './channelLabels';

import { NEW_CHANNEL } from '@/lib/channelTemplates/presets';

import type {
  ChannelTemplate,
  TemplateChannel,
} from '@/lib/channelTemplates/schema';

/** チャンネルの並びの操作と、設定の欄に出しているチャンネル。 */
export const useTemplateChannels = () => {
  const { control, setValue } = useFormContext<ChannelTemplate>();
  const { fields, append, remove, move } = useFieldArray({
    control,
    name: 'channels',
  });
  const channels = useWatch({ control, name: 'channels' });
  const [selected, setSelected] = useState(0);
  // 取り消しや読み込みで並びが短くなったら、残っている最後のチャンネルを選ぶ
  const selectedIndex = Math.min(selected, channels.length - 1);
  const [announcement, setAnnouncement] = useState('');

  const selectChannel = (index: number) => setSelected(index);

  const addChannel = (kind: TemplateChannel['kind']) => {
    append(
      {
        ...NEW_CHANNEL,
        name: kind === 'voice' ? '新しいボイス' : '新しいチャンネル',
        kind,
      },
      { shouldFocus: false },
    );
    setSelected(channels.length);
  };

  const removeChannel = (index: number) => {
    if (channels.length === 1) return;
    remove(index);
    // 選んでいるものより前を消したら、同じチャンネルを選んだままにする
    setSelected(
      index < selectedIndex
        ? selectedIndex - 1
        : Math.min(selectedIndex, channels.length - 2),
    );
  };

  const moveChannel = (from: number, to: number) => {
    const channel = channels[from];
    if (isNil(channel) || from === to) return;
    if (to < 0 || to >= channels.length) return;
    move(from, to);
    setSelected(to);
    setAnnouncement(
      `「${formatChannelName(channel)}」を${channels.length}個中${to + 1}番目に動かしました`,
    );
  };

  const changeChannel = (patch: Partial<TemplateChannel>) => {
    const channel = channels[selectedIndex];
    if (isNil(channel)) return;
    setValue(
      `channels.${selectedIndex}`,
      { ...channel, ...patch },
      { shouldDirty: true },
    );
  };

  return {
    ids: fields.map(({ id }) => id),
    channels,
    selectedIndex,
    announcement,
    selectChannel,
    addChannel,
    removeChannel,
    moveChannel,
    changeChannel,
  };
};

export type TemplateChannels = ReturnType<typeof useTemplateChannels>;
