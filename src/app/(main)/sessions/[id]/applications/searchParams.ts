import {
  type inferParserType,
  parseAsString,
  parseAsStringLiteral,
} from 'nuqs/server';

export const APPLICATION_STATUSES = ['all', 'pending', 'confirmed'] as const;
const APPLICATION_SORT_ORDERS = ['newest', 'oldest', 'name'] as const;

export const searchParamsParsers = {
  status: parseAsStringLiteral(APPLICATION_STATUSES).withDefault('pending'),
  sort: parseAsStringLiteral(APPLICATION_SORT_ORDERS).withDefault('newest'),
  q: parseAsString.withDefault(''),
};

type ApplicationSearchParams = inferParserType<typeof searchParamsParsers>;

export type { ApplicationSearchParams };
