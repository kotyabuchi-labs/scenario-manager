/** フィードバックで選んだ要素の種類と、画面での呼び方 */
export const FeedbackElementKinds = {
  BUTTON: { value: 'BUTTON', label: 'ボタン' },
  LINK: { value: 'LINK', label: 'リンク' },
  INPUT: { value: 'INPUT', label: '入力欄' },
  HEADING: { value: 'HEADING', label: '見出し' },
  IMAGE: { value: 'IMAGE', label: '画像' },
  TEXT: { value: 'TEXT', label: '文章' },
  AREA: { value: 'AREA', label: 'まとまり' },
} as const;

const isFeedbackElementKind = (
  kind: string,
): kind is keyof typeof FeedbackElementKinds =>
  Object.hasOwn(FeedbackElementKinds, kind);

/** 要素の種類の呼び方。DB には一覧に無い値も入りうるので、知らない種類は値のまま返す。 */
export const getFeedbackElementKindLabel = (kind: string): string =>
  isFeedbackElementKind(kind) ? FeedbackElementKinds[kind].label : kind;

/** 要素の文言とセレクタの上限（文字数。DB の CHECK と同じ） */
export const FEEDBACK_ELEMENT_LABEL_MAX_LENGTH = 80;
export const FEEDBACK_ELEMENT_SELECTOR_MAX_LENGTH = 1000;
