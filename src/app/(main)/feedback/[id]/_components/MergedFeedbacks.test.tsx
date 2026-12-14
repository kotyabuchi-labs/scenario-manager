import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockFeedbackDetail } from '../../__mocks__/feedbackDetailMocks';
import { MergedFeedbacks } from './MergedFeedbacks';

const listQuery = '?category=FEATURE&sort=newest';

describe('統合された投稿', () => {
  it('統合された投稿が0件なら表示しない', () => {
    const { container } = render(
      <MergedFeedbacks
        feedback={{ ...mockFeedbackDetail, mergedFeedbacks: [] }}
        listQuery={listQuery}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it('統合された投稿のタイトルを検索条件付きのリンクで並べる', () => {
    render(
      <MergedFeedbacks feedback={mockFeedbackDetail} listQuery={listQuery} />,
    );

    const section = screen.getByRole('region', { name: '統合された投稿' });
    const links = within(section).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual(
      mockFeedbackDetail.mergedFeedbacks.map(({ title }) => title),
    );
    for (const { feedbackId, title } of mockFeedbackDetail.mergedFeedbacks) {
      expect(
        within(section).getByRole('link', { name: title }),
      ).toHaveAttribute('href', `/feedback/${feedbackId}${listQuery}`);
    }
  });
});
