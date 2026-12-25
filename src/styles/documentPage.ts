import { css } from '@/styled-system/css';

/** 読むだけのページ（サービスについて・プライバシーポリシー・利用規約）で共通の骨組み */
export const document_panel = css({
  flex: '1',
  px: { base: '4', md: '6', lg: '8' },
  py: { base: '8', lg: '12' },
  lg: {
    bg: 'bg.panel',
    borderRadius: '3xl-plus',
    borderWidth: 'hairline',
    borderStyle: 'solid',
    borderColor: 'border.panel',
  },
});

export const document_header = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '3.5',
});

export const document_title = css({
  fontSize: { base: '2xl', md: '3xl' },
  fontWeight: 'bold',
  color: 'text.title',
});

export const document_intro = css({
  fontSize: { base: 'md', md: 'lg' },
  lineHeight: 'relaxed',
});

export const document_section = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '3.5',
  scrollMarginTop: '6',
});

export const document_sectionTitle = css({
  fontSize: 'xl',
  fontWeight: 'semibold',
  color: 'text.title',
});
