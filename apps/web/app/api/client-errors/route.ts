import { AppError, ClientErrorInputSchema, LIMITS, toAppError } from '@vinxa/shared';
import type { ClientErrorInsert } from '@vinxa/shared';
import { withApi } from '@/lib/api/withApi';
import { checkRateLimit } from '@/lib/api/rateLimit';

export const runtime = 'nodejs';

/**
 * Client error intake (Sentry-lite). Auth required, rate limited, size capped.
 * Never accepts transcript content by contract; `message` is capped at 500 chars.
 */
export const POST = withApi(
  { auth: 'required', body: ClientErrorInputSchema },
  async (_request, context) => {
    const user = context.user;
    if (!user) throw new AppError('UNAUTHENTICATED', 'No authenticated session');

    const limit = checkRateLimit(`client-errors:${user.id}`, 30, 60_000);
    if (!limit.ok) {
      throw new AppError('RATE_LIMITED', 'Too many client error reports', { status: 429 });
    }

    if (JSON.stringify(context.body).length > LIMITS.clientErrorMetaMaxBytes) {
      throw new AppError('VALIDATION', 'Client error payload too large');
    }

    const insert: ClientErrorInsert = {
      user_id: user.id,
      area: context.body.area,
      message: context.body.message,
      ...(context.body.code === undefined ? {} : { code: context.body.code }),
      ...(context.body.meta === undefined ? {} : { meta: context.body.meta }),
    };

    const { error } = await context.supabase.from('client_errors').insert(insert);
    if (error) throw toAppError(error, 'DB_ERROR');

    return new Response(null, { status: 204 });
  },
);
