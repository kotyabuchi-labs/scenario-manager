import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { TimelineSection } from './TimelineSection';

describe('TimelineSection', () => {
  it(
    '出来事が無いときは、まだ記録が無いことを表示する',
    { meta: { criteria: ['sessions.detail.timeline.empty-named'] } },
    () => {
      render(<TimelineSection events={[]} />);

      expect(screen.getByText('まだ記録はありません')).toBeVisible();
    },
  );
});
