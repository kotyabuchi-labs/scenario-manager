import { useId } from 'react';
import { isNil } from 'ramda';

import { SECTION_LOAD_ERROR } from '../../messages';
import * as homeStyles from '../../styles';
import * as styles from './styles';
import { TodoCard } from './TodoCard';

import { BrowsePanelHeader } from '@/components/blocks/BrowsePanel';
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
        title="あなたの番"
        titleAddon={
          <>
            {isNil(todos) ? null : (
              <Badge size="sm" variant="muted">
                {todos.length}件
              </Badge>
            )}
            <span className={styles.description}>
              返事や提出を待たれている卓
            </span>
          </>
        }
      />

      {isNil(todos) ? (
        <p className={homeStyles.emptyStateText}>{SECTION_LOAD_ERROR}</p>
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
