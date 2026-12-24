'use client';

import { useId } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';

import { ScenarioCard } from '../../_components/ScenarioCard';
import { parseOptionalNumber } from './schema';

import { creationLayout } from '@/components/blocks/CreationLayout';

import type { ScenarioSystem, Tag } from '../../interface';
import type { ScenarioFormInput } from './schema';

type ScenarioListPreviewProps = {
  systems: readonly Pick<ScenarioSystem, 'systemId' | 'name' | 'color'>[];
  tags: readonly Pick<Tag, 'tagId' | 'name' | 'color'>[];
  previewUrl?: string | null;
};

export const ScenarioListPreview = ({
  systems,
  tags,
  previewUrl,
}: ScenarioListPreviewProps) => {
  const { control } = useFormContext<ScenarioFormInput>();
  const headingId = useId();
  const [
    name,
    systemId,
    minPlayer,
    maxPlayer,
    minPlaytime,
    maxPlaytime,
    tagIds,
    imageUrl,
  ] = useWatch({
    control,
    name: [
      'name',
      'scenarioSystemId',
      'minPlayer',
      'maxPlayer',
      'minPlaytime',
      'maxPlaytime',
      'tagIds',
      'scenarioImageUrl',
    ],
  });

  const system = systems.find((system) => system.systemId === systemId);
  const selectedTags = tags.filter((tag) => tagIds?.includes(tag.tagId));

  return (
    <aside
      className={creationLayout.creationPreview}
      data-user-value
      aria-labelledby={headingId}
    >
      <h2 id={headingId} className={creationLayout.creationPreviewTitle}>
        一覧での見え方
      </h2>
      <ScenarioCard
        titleLevel="h3"
        scenario={{
          isFavorite: false,
          name: name?.trim() ? name : 'シナリオ名',
          system: system ?? { name: 'ゲームシステム', color: '' },
          description: null,
          minPlayer: parseOptionalNumber(minPlayer) ?? null,
          maxPlayer: parseOptionalNumber(maxPlayer) ?? null,
          minPlaytime: parseOptionalNumber(minPlaytime) ?? null,
          maxPlaytime: parseOptionalNumber(maxPlaytime) ?? null,
          tags: selectedTags,
          scenarioImageUrl: previewUrl || imageUrl || null,
        }}
      />
      <p className={creationLayout.creationPreviewNote}>
        シナリオ一覧ではこのように表示されます。
      </p>
    </aside>
  );
};
