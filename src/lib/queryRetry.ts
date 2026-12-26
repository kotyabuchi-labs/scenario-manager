import { isNil } from 'ramda';

type RetryableQuery = {
  data: unknown;
  isError: boolean;
  isFetching: boolean;
  isPlaceholderData: boolean;
  errorUpdateCount: number;
};

/**
 * 取得の失敗の案内を出すかと、その再取得中かを返す。
 * 一度も取得できていないクエリは、再取得を始めると isError が false に戻るので、
 * 失敗した回数で見分けて、案内と「再取得中...」のボタンを出したままにする。
 */
export const getRetryState = ({
  data,
  isError,
  isFetching,
  isPlaceholderData,
  errorUpdateCount,
}: RetryableQuery) => {
  const isRetrying =
    isFetching &&
    errorUpdateCount > 0 &&
    (isError || isNil(data) || isPlaceholderData);
  return { hasError: isError || isRetrying, isRetrying };
};
