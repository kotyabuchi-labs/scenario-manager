import { expect, it } from 'vitest';

import { canEditScenario } from '../canEditScenario';

it('登録者と運営だけが編集でき、登録者が無いシナリオは運営だけが編集できる', () => {
  const owner = { userId: 'owner', role: 'MEMBER' } as const;
  const other = { userId: 'other', role: 'MEMBER' } as const;
  const moderator = { userId: 'moderator', role: 'MODERATOR' } as const;

  expect(canEditScenario(owner, 'owner')).toBe(true);
  expect(canEditScenario(moderator, 'owner')).toBe(true);
  expect(canEditScenario(other, 'owner')).toBe(false);
  expect(canEditScenario(null, 'owner')).toBe(false);

  expect(canEditScenario(moderator, null)).toBe(true);
  expect(canEditScenario(owner, null)).toBe(false);
  expect(canEditScenario(null, null)).toBe(false);
});
