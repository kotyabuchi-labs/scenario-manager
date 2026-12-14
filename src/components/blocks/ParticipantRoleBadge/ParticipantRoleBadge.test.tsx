import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ParticipantRoleBadge } from './ParticipantRoleBadge';

import { pill } from '@/components/elements/Pill/styles';

describe('ParticipantRoleBadge', () => {
  it.each([
    ['host', '主催'],
    ['KEEPER', 'GM'],
    ['PLAYER', 'PL'],
    ['SPECTATOR', '観戦'],
  ] as const)('%sの短い表示名と役割用の配色・寸法を使う', (role, label) => {
    render(<ParticipantRoleBadge participant={role} />);

    const badge = screen.getByTestId('badge');
    expect(badge.textContent).toBe(label);
    expect(badge).toHaveClass(pill({ size: 'xs', tone: 'neutralSubtle' }), {
      exact: true,
    });
  });
});
