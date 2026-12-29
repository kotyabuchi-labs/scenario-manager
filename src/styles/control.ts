/** Button と入力欄で共有する高さと角丸の段。 */
export const controlSizes = {
  xs: { h: 'control.xs', borderRadius: 'control.xs' },
  sm: { h: 'control.sm', borderRadius: 'control.sm' },
  md: { h: 'control.md', borderRadius: 'control.md' },
  lg: { h: 'control.lg', borderRadius: 'control.lg' },
} as const;

/** フォームの入力欄を、操作ボタンとは別にそろえる段。 */
export const fieldSizes = {
  ...controlSizes,
  form: { h: 'formField', borderRadius: 'control.md' },
} as const;

export const segmentSizes = {
  xs: { borderRadius: 'segment.xs' },
  sm: { borderRadius: 'segment.sm' },
  md: { borderRadius: 'segment.md' },
  lg: { borderRadius: 'segment.lg' },
} as const;

export const fieldBorder = {
  borderWidth: 'hairline',
  borderStyle: 'solid',
  borderColor: 'transparent',
} as const;

// 入力欄の文字。iPhone の Safari は 16px 未満の欄にフォーカスすると画面を拡大するので、タッチ操作の端末だけ 16px にする
export const fieldFontSize = {
  fontSize: 'sm',
  '@media (pointer: coarse)': { fontSize: 'md' },
} as const;

// 半透明の地で欄の形を示す。操作できない欄は、これに opacity.disabled を掛けて薄くする
export const fieldSurface = { ...fieldBorder, bg: 'bg.field' } as const;

// 線は変えずにリングだけで示す（濃い線とリングを重ねると 2色の 3px の帯になり太く見える）
export const fieldFocus = {
  bg: 'bg.cardHover',
  outline: 'focusRing',
} as const;

// エラーの欄。ネイティブの :invalid は含めない（required の空欄が入力前から赤くなるため）。
// 操作できない欄はエラーを示さない。:not で詳細度を1段上げ、variants のホバーの地より優先させる
const invalidSelector =
  '&:is([data-invalid], [aria-invalid=true]):not([data-disabled], :disabled)';
// 外枠と入力欄が分かれた部品は、中の入力欄がエラーでも外枠を赤くする
const groupInvalidSelector =
  '&:is([data-invalid], [aria-invalid=true], :has([data-invalid], [aria-invalid=true])):not([data-disabled])';

// 赤い地と赤いリングで示す。フォーカス中は地を白に戻し、リングは赤のまま残す（地の変化でフォーカスを示す）
const invalidLook = { bg: 'bg.error', outline: 'errorRing' } as const;
const invalidFocusLook = { bg: 'bg.cardHover', outline: 'errorRing' } as const;

export const fieldInvalid = {
  [invalidSelector]: {
    ...invalidLook,
    _focusVisible: invalidFocusLook,
  },
} as const;

// ボタン型のトリガー（セレクトなど）。マウスで選んだ後に戻ってきたフォーカスでは地を変えない
export const triggerInvalid = {
  [invalidSelector]: {
    ...invalidLook,
    _focusVisible: invalidFocusLook,
  },
} as const;

// 外枠の中にボタン（カレンダーを開くボタンなど）を含む部品がある。
// focusVisibleWithin は中のテキスト入力欄なら操作の種類によらず一致し、ボタンはキーボード操作のときだけ一致する
export const fieldGroupInvalid = {
  [groupInvalidSelector]: {
    ...invalidLook,
    _focusVisibleWithin: invalidFocusLook,
  },
} as const;

// エラーの見た目は variants に置く（recipe の base は variants より下の層に出るので、base に置くとフォーカスのリングに負ける）
export const fieldFocusStyles = {
  ring: fieldInvalid,
  field: { _focusVisible: fieldFocus, ...fieldInvalid },
} as const;

export const fieldGroupFocusStyles = {
  ring: fieldGroupInvalid,
  field: {
    _focusVisibleWithin: fieldFocus,
    ...fieldGroupInvalid,
  },
} as const;
