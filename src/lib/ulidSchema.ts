import { z } from 'zod';

import { isValidUlid } from './validateUlid';

export const ulidSchema = z.string().refine((value) => isValidUlid(value));
