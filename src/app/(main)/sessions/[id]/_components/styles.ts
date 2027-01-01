import { css, cva, cx } from '@/styled-system/css';
import { systemText, systemTint } from '@/styles/systemColor';

// 参加申請
export const participationForm = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '4.5',
});

export const participationSummary = css({
  display: 'flex',
  alignItems: 'center',
  gap: '3.5',
  p: '2.5',
  bg: 'bg.sunken',
  borderRadius: '2xl-plus',
});

const participationSummary_swatchBase = css({
  w: '14',
  h: '14',
  flexShrink: '0',
  borderRadius: 'xl-plus',
  borderStyle: 'solid',
  borderWidth: 'thin',
  borderColor: 'bg.card',
});

export const participationSummary_swatch = cx(
  participationSummary_swatchBase,
  systemTint,
);

export const participationSummary_info = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '0.5',
  minW: '0',
  overflowWrap: 'anywhere',
});

export const participationSummary_system = css({
  fontSize: 'xs',
  color: 'text.secondary',
});

export const participationSummary_title = css({
  fontSize: 'md',
  fontWeight: 'bold',
  color: 'text.title',
});

export const participationSummary_schedule = css({
  fontSize: 'sm',
  color: 'text.body',
});

export const participantTypeCards = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
});

export const participantTypeCard = css({
  display: 'flex',
  alignItems: 'center',
  gap: '3',
  px: '4',
  py: '3',
  bg: 'bg.card',
  borderStyle: 'solid',
  borderWidth: 'hairline',
  borderColor: 'border.subtle',
  borderRadius: '2xl',
  cursor: 'pointer',
  _hover: { bg: 'bg.sunken' },
  _focusVisibleWithin: { outline: 'focusRing', outlineOffset: '0.5' },
  '&:has(input:checked)': {
    bg: 'bg.sunken',
    borderColor: 'border.strong',
  },
});

export const participantTypeCard_radio = css({
  appearance: 'none',
  w: '5',
  h: '5',
  flexShrink: '0',
  borderRadius: 'full',
  borderStyle: 'solid',
  borderWidth: 'thin',
  borderColor: 'border.default',
  bg: 'bg.card',
  _checked: {
    borderWidth: 'thick',
    borderColor: 'border.strong',
  },
});

// 参加者を追加するダイアログ: 検索で見つかった利用者
export const memberCandidates = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1.5',
});

export const memberCandidates_label = css({
  fontSize: 'sm',
  color: 'text.secondary',
});

export const memberCandidate = css({
  position: 'relative',
  display: 'flex',
  alignItems: 'center',
  gap: '3',
  px: '3.5',
  py: '2.5',
  borderRadius: '2xl',
  borderStyle: 'solid',
  borderWidth: 'hairline',
  borderColor: 'transparent',
  bg: 'bg.subtle',
  cursor: 'pointer',
  _hover: { bg: 'bg.muted' },
  _focusVisibleWithin: { outline: 'focusRing', outlineOffset: '0.5' },
  '&:has(input:checked)': {
    bg: 'bg.cardHover',
    borderColor: 'primary.text',
  },
  '&:has(input:disabled)': {
    bg: 'bg.subtle',
    opacity: 'disabled',
    cursor: 'not-allowed',
  },
});

export const memberSearch_spinner = css({
  color: 'text.secondary',
  animation: 'spin',
});

export const memberCandidate_input = css({ srOnly: true });

export const memberCandidate_names = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '0.5',
  flex: '1',
  minW: '0',
  overflowWrap: 'anywhere',
});

export const memberCandidate_nickname = css({
  fontSize: 'md',
  fontWeight: 'semibold',
  color: 'text.title',
});

export const memberCandidate_userName = css({
  fontSize: 'xs',
  color: 'text.secondary',
});

export const memberCandidate_check = css({
  flexShrink: '0',
  color: 'primary.text',
});

export const participantTypeCard_content = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '0.5',
});

export const participantTypeCard_title = css({
  fontSize: 'md',
  fontWeight: 'semibold',
  color: 'text.title',
});

export const participantTypeCard_description = css({
  fontSize: 'sm',
  color: 'text.body',
});

export const charCount = cva({
  base: {
    display: 'flex',
    justifyContent: 'flex-end',
    fontSize: 'xs',
    color: 'text.secondary',
    mt: '1',
  },
  variants: {
    warning: {
      true: {
        color: 'error.default',
      },
    },
  },
});

// ========================================
// ダイアログ共通
// ========================================

export const dialog_form = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '5',
});

export const dialog_field = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
});

/** 同じ人に見える欄を、見える相手の札の下にまとめる */
export const dialog_recap = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '3.5',
  minW: '0',
  border: 'none',
  padding: '0',
  margin: '0',
  '& > legend': { mb: '3.5' },
});

/** 欄の名前と、書いた内容が誰に届くかの札を並べる */
export const dialog_labelRow = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '2',
});

export const dialog_label = css({
  fontSize: 'sm',
  fontWeight: 'medium',
  color: 'text.secondary',
});

/** 補足の1行。何についての補足かをアイコンで示す */
export const dialog_noteLine = css({
  display: 'flex',
  alignItems: 'center',
  gap: '1.5',
});

/** 満席の札と、参加上限の編集へ移るボタン */
export const dialog_seatFull = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '2',
});

/** 選択肢のすぐ下に置く、別の設定へ移るボタン */
export const dialog_inlineAction = css({ alignSelf: 'flex-start' });

/** 送信ボタンのすぐ上に置く補足 */
export const dialog_note = css({
  fontSize: 'sm',
  lineHeight: 'relaxed',
  color: 'text.secondary',
});

// 再調整ダイアログ: 取り消す日程と、実際に遊んだ日の選択
export const reschedule_playedDate = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '2',
});

export const reschedule_playedLabel = cva({
  variants: {
    cancelled: {
      true: { textDecoration: 'line-through', color: 'text.secondary' },
      false: {},
    },
  },
});

export const reschedule_dates = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
});

export const reschedule_date = css({
  display: 'flex',
  alignItems: 'center',
  gap: '3',
  px: '4',
  py: '3.5',
  borderRadius: '2xl',
  bg: 'bg.subtle',
  fontWeight: 'semibold',
  color: 'text.title',
});

export const reschedule_dateIcon = css({
  flexShrink: '0',
  color: 'text.secondary',
});

export const reschedule_played = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
  m: '0',
  p: '0',
  border: 'none',
  '& > legend': { mb: '2' },
});

// 警告ボックス（辞退ダイアログ用、極薄赤背景）
export const dialog_requiredBadge = css({
  fontSize: 'xs',
  color: 'error.text',
  fontWeight: 'medium',
  ml: '2',
});

// ========================================
// 完了ダイアログ: シナリオ情報カード
// ========================================

export const dialog_scenarioCard = css({
  display: 'flex',
  alignItems: 'center',
  gap: '3.5',
  p: '2.5',
  bg: 'bg.sunken',
  borderRadius: '2xl-plus',
});

const dialog_scenarioCard_thumbnailBase = css({
  w: '14',
  h: '14',
  borderRadius: 'xl-plus',
  flexShrink: '0',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
});

export const dialog_scenarioCard_thumbnail = cx(
  dialog_scenarioCard_thumbnailBase,
  systemTint,
  systemText,
);

export const dialog_scenarioCard_info = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '0.5',
  minW: '0',
  overflowWrap: 'anywhere',
});

export const dialog_scenarioCard_system = css({
  fontSize: 'xs',
  color: 'text.secondary',
});

export const dialog_scenarioCard_title = css({
  fontSize: 'md',
  fontWeight: 'bold',
  color: 'text.title',
});

export const dialog_scenarioCard_date = css({
  display: 'flex',
  alignItems: 'center',
  gap: '1.5',
  fontSize: 'sm',
  color: 'text.secondary',
});

// ========================================
// 完了ダイアログ: サクセス画面
// ========================================

export const dialog_success_container = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  textAlign: 'center',
  pt: '2',
  px: '1',
  gap: '3',
});

export const dialog_success_iconCircle = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  w: '16',
  h: '16',
  borderRadius: 'full',
  bg: 'primary.subtle',
  color: 'text.success',
});

export const dialog_success_title = css({
  fontSize: 'lg',
  fontWeight: 'semibold',
  color: 'text.title',
});

export const dialog_success_actions = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
  w: 'full',
});
