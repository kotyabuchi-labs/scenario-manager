import { css, cva } from '@/styled-system/css';

const dashedBorder = {
  borderWidth: 'soft',
  borderStyle: 'dashed',
  borderColor: 'border.default',
} as const;

const surface = {
  bg: 'bg.card',
  flexDirection: 'column',
  // 一覧の同じ行に高いカードがあると引き伸ばされるので、中身は上下中央に置く
  justifyContent: 'center',
  py: '3.5',
  px: '4',
} as const;

export const participantCard = cva({
  base: {
    display: 'flex',
    gap: '2.5',
    minW: '0',
    borderRadius: '2xl-plus',
    containerType: 'inline-size',
    containerName: 'participant-card',
  },
  variants: {
    variant: {
      member: surface,
      schedule: { ...surface, borderRadius: '3xl-minus' },
      // 参加をやめた人。参加している人より淡くする
      withdrawn: {
        ...surface,
        borderRadius: '3xl-minus',
        opacity: 'disabled',
      },
      vacant: {
        ...dashedBorder,
        alignItems: 'center',
        gap: '3',
        py: '3.5',
        px: '4',
        fontSize: 'sm',
        color: 'text.secondary',
      },
    },
  },
});

export const participantCard_header = cva({
  // 折り返すのは、狭いカードで幅いっぱいにする欄（assignment）だけ
  base: { display: 'flex', flexWrap: 'wrap', alignItems: 'center' },
  variants: {
    variant: {
      member: { gap: '3' },
      schedule: { gap: '2.5' },
      withdrawn: { gap: '2.5' },
    },
  },
  defaultVariants: { variant: 'member' },
});

export const participantCard_copy = css({
  display: 'grid',
  gap: '0.5',
  flex: '1',
  minW: '0',
  overflowWrap: 'anywhere',
});

export const participantCard_name = css({
  fontSize: 'md',
  fontWeight: 'semibold',
  color: 'text.title',
});

export const participantCard_detail = css({
  minW: '0',
  fontSize: 'xs',
  color: 'text.secondary',
});

export const participantCard_roles = css({
  display: 'flex',
  flexWrap: 'wrap',
  flexShrink: '0',
  justifyContent: 'end',
  gap: '1',
});

export const participantCard_vacantAvatar = css({
  ...dashedBorder,
  boxSize: '10',
  flexShrink: '0',
  borderRadius: 'full',
});
