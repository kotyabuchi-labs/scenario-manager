/** テスト用の利用者（actor）に付けるユーザーID。利用者のページの URL にも使う。 */
export const fixtureUserName = (appUserId: string) =>
  `e2e_${appUserId.toLowerCase()}`;
