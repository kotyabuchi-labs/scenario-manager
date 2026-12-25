'use client';

import { useId } from 'react';
import { Controller, useFieldArray, useFormContext } from 'react-hook-form';
import { isNil } from 'ramda';

import { MemberListItem } from './MemberListItem';
import { MemberSearchInput } from './MemberSearchInput';
import * as styles from './styles';

import { creationLayout } from '@/components/blocks/CreationLayout';
import { FormField } from '@/components/elements/form-field';
import {
  RadioGroup,
  type RadioGroupItem,
} from '@/components/elements/radio-group';
import { ParticipantTypes } from '@/db/enum';

import type { UserSummary } from '../../../memberSearch/actions';
import type { SessionFormInput } from '../../schema';

type ParticipantsSectionProps = {
  id?: string;
  /** 招待した人の表示の情報。入力の値は ID だけなので別に受け取る */
  memberUsers: UserSummary[];
  onMemberAdd: (user: UserSummary) => void;
};

const creatorRoleDescriptions = {
  KEEPER: 'GMとして回す',
  PLAYER: 'PLとして遊ぶ',
  SPECTATOR: '見るだけ',
} satisfies Record<keyof typeof ParticipantTypes, string>;

const creatorRoleItems: RadioGroupItem[] = Object.values(ParticipantTypes).map(
  ({ label, value }) => ({
    label,
    value,
    description: creatorRoleDescriptions[value],
  }),
);

export const ParticipantsSection = ({
  id,
  memberUsers,
  onMemberAdd,
}: ParticipantsSectionProps) => {
  const headingId = useId();
  const { control } = useFormContext<SessionFormInput>();
  const { fields, append, remove } = useFieldArray({
    control,
    name: 'invitedMembers',
  });

  const handleMemberSelect = (user: UserSummary) => {
    if (fields.some((f) => f.userId === user.user_id)) return;
    append({ userId: user.user_id, participantType: 'PLAYER' });
    onMemberAdd(user);
  };

  return (
    <section
      id={id}
      tabIndex={-1}
      aria-labelledby={headingId}
      className={creationLayout.creationSection}
    >
      <h2 id={headingId} className={creationLayout.creationSectionHeading}>
        参加者
      </h2>

      <FormField label="あなたの参加種別">
        <Controller
          name="creatorParticipantType"
          control={control}
          render={({ field }) => (
            <RadioGroup
              items={creatorRoleItems}
              name={field.name}
              value={field.value ?? ParticipantTypes.KEEPER.value}
              onValueChange={({ value }) => field.onChange(value)}
              aria-label="あなたの参加種別"
              variant="card"
              orientation="horizontal"
            />
          )}
        />
      </FormField>

      <MemberSearchInput
        onSelect={handleMemberSelect}
        excludeUserIds={fields.map((f) => f.userId)}
      />

      {fields.length > 0 ? (
        <ul className={styles.membersList}>
          {fields.map((field, index) => {
            const user = memberUsers.find(
              ({ user_id }) => user_id === field.userId,
            );
            if (isNil(user)) return null;
            return (
              <Controller
                key={field.id}
                name={`invitedMembers.${index}.participantType`}
                control={control}
                render={({ field: { value, onChange } }) => (
                  <MemberListItem
                    user={user}
                    role={value ?? field.participantType}
                    onRoleChange={onChange}
                    onRemove={() => remove(index)}
                  />
                )}
              />
            );
          })}
        </ul>
      ) : (
        <p className={styles.membersEmpty}>
          メンバーを招待するとここに表示されます
        </p>
      )}
    </section>
  );
};
