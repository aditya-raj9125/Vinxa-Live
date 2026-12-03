import { z } from 'zod';
import { LIMITS } from '../constants';

/** Body accepted by POST /api/client-errors (docs/07 §2). */
export const ClientErrorInputSchema = z.object({
  area: z.string().min(1).max(60),
  code: z.string().max(60).optional(),
  message: z.string().min(1).max(LIMITS.clientErrorMessageMax),
  meta: z
    .record(z.union([z.string(), z.number(), z.boolean(), z.null()]))
    .optional(),
});

export type ClientErrorInput = z.infer<typeof ClientErrorInputSchema>;
