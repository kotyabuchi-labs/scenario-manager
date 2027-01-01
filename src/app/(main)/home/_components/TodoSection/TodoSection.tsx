import { useId } from 'react';
import { isNil } from 'ramda';

import * as homeStyles from '../../styles';
import * as styles from './styles';
import { TodoCard } from './TodoCard';

import { BrowsePanelHeader } from '@/components/blocks/BrowsePanel';
import { SectionLoadError } from '@/components/blocks/SectionLoadError';
import { Badge } from '@/components/elements/badge';

import type { HomeTodo } from '../../interface';

type TodoSectionProps = {
  todos: HomeTodo[] | null;
};

export const TodoSection = ({ todos }: TodoSectionProps) => {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className={homeStyles.mainSection}>
      <BrowsePanelHeader
        id={headingId}
        title="返事・提出待ち"
        titleAddon={
          isNil(todos) ? null : (
            <Badge size="sm" variant="muted">
              {todos.length}件
            </Badge>
          )
        }
      />

      {isNil(todos) ? (
        <SectionLoadError subject="返事や提出が必要な卓" />
      ) : todos.length === 0 ? (
        <p className={homeStyles.emptyStateText}>
          返事や提出が必要な卓はありません
        </p>
      ) : (
        <ul className={styles.grid}>
          {todos.map((todo) => (
            <TodoCard key={`${todo.kind}-${todo.gameSessionId}`} todo={todo} />
          ))}
        </ul>
      )}
    </section>
  );
};
