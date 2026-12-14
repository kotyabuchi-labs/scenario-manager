import { isNil } from 'ramda';

import * as styles from './styles';

import { SEARCH_QUERY_TOO_LONG_MESSAGE } from '@/lib/searchQueryLength';

type SearchQueryLengthAlertProps = {
  failureId: number | null;
};

export const SearchQueryLengthAlert = ({
  failureId,
}: SearchQueryLengthAlertProps) => {
  if (isNil(failureId)) return null;

  return (
    <p key={failureId} role="alert" className={styles.alert}>
      {SEARCH_QUERY_TOO_LONG_MESSAGE}
    </p>
  );
};
