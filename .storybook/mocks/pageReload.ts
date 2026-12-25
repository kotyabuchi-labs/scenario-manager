import { spyOn } from 'storybook/test';

/** 残した入力を、ログインし直してページを読み直した画面で開いたことにする（src/lib/formDraft.ts）。 */
export const simulatePageReload = () => {
  spyOn(performance, 'timeOrigin', 'get').mockReturnValue(
    Number.POSITIVE_INFINITY,
  );
};
