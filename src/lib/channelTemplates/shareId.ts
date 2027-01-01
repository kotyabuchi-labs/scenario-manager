/** 共有したテンプレートを開く URL の、ID を入れる場所 */
export const SHARE_ID_PARAM = 'share';

// DB が作る ID と同じ形。見分けにくい I・L・O・U は使わない
const SHARE_ID = /^[0-9A-HJKMNP-TV-Z]{12}$/;
const GROUPS = /.{4}(?=.)/g;

const readSharedLink = (input: string): string | null => {
  if (!URL.canParse(input)) return null;
  return new URL(input).searchParams.get(SHARE_ID_PARAM);
};

/** 入力された ID か共有リンクから、DB に保存した形の ID を取り出す。ID の形でなければ null を返す */
export const parseShareId = (input: string): string | null => {
  const text = input.trim();
  const id = (readSharedLink(text) ?? text)
    .trim()
    .replaceAll('-', '')
    .toUpperCase();
  return SHARE_ID.test(id) ? id : null;
};

/** 読み取りやすいように、4文字ごとに「-」で区切る */
export const formatShareId = (shareId: string): string =>
  shareId.replace(GROUPS, '$&-');
