const USER_FACING_ERROR = 'UserFacingError';

/** 文言を利用者にそのまま見せてよい失敗を作る。DB や例外の文言を持つ Error とは名前で区別する。 */
export const userFacingError = (message: string): Error => {
  const error = new Error(message);
  error.name = USER_FACING_ERROR;
  return error;
};

/** 文言を利用者にそのまま見せてよい失敗か */
export const isUserFacingError = (error: unknown): error is Error =>
  error instanceof Error && error.name === USER_FACING_ERROR;

/**
 * Server Action が返す失敗。
 * Error を返すと本番では文言が画面に届かないので、素のオブジェクトだけを受け付ける。
 */
type ActionFailure = { message: string; name?: never };

/** 利用者向けの文言ならそのまま返し、それ以外は内部の事情を含みうるので fallback に替える。 */
export const toActionFailure = (
  error: unknown,
  fallback: string,
): ActionFailure => ({
  message: isUserFacingError(error) ? error.message : fallback,
});

export type { ActionFailure };
