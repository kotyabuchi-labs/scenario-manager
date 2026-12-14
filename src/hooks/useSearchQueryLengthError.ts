import { useCallback, useEffect, useRef, useState } from 'react';
import { isNil } from 'ramda';

type QueryLengthFailure = {
  query: string;
  id: number;
};

/** 確定済みのクエリに紐づけてエラーを保持し、失敗ごとに識別子を変える。 */
export const useSearchQueryLengthError = (committedQuery: string) => {
  const [failure, setFailure] = useState<QueryLengthFailure | null>(null);
  const nextId = useRef(0);

  useEffect(() => {
    setFailure((current) =>
      current?.query === committedQuery ? current : null,
    );
  }, [committedQuery]);

  const clearQueryLengthError = useCallback(() => setFailure(null), []);

  const reportQueryLengthResult = useCallback(
    (isValid: boolean, query = committedQuery) => {
      if (isValid) {
        clearQueryLengthError();
        return;
      }
      nextId.current += 1;
      setFailure({ query, id: nextId.current });
    },
    [clearQueryLengthError, committedQuery],
  );

  return {
    queryLengthErrorId:
      !isNil(failure) && failure.query === committedQuery ? failure.id : null,
    reportQueryLengthResult,
    clearQueryLengthError,
  };
};
