import type { ParityScreen } from '../types';

export const screens: ParityScreen[] = ['about', 'terms', 'privacy'].flatMap(
  (name) =>
    (['guest', 'member'] as const).map((viewer) => ({
      name: `${name}-${viewer}`,
      path: `/${name}`,
      viewer,
    })),
);
