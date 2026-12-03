import { NextResponse, type NextRequest } from 'next/server';
import type { ZodType } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  AppError,
  type Database,
  createLogger,
  toAppError,
} from '@vinxa/shared';
import { randomUUID } from 'node:crypto';
import { createClient } from '@/lib/supabase/server';

const log = createLogger('api');

export interface ApiUser {
  id: string;
  email?: string;
}

export interface ApiContext<TBody = undefined, TQuery = undefined> {
  requestId: string;
  user: ApiUser | null;
  supabase: SupabaseClient<Database>;
  body: TBody;
  query: TQuery;
  params: Record<string, string>;
}

export type ApiHandler<TBody, TQuery> = (
  request: NextRequest,
  context: ApiContext<TBody, TQuery>,
) => Promise<Response> | Response;

export interface WithApiOptions<TBody, TQuery> {
  auth?: 'required' | 'optional' | 'none';
  body?: ZodType<TBody>;
  query?: ZodType<TQuery>;
}

async function parseBody<T>(request: NextRequest, schema: ZodType<T>): Promise<T> {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    throw new AppError('VALIDATION', 'Request body must be valid JSON');
  }

  const result = schema.safeParse(json);
  if (!result.success) {
    throw new AppError('VALIDATION', 'Invalid request body', {
      meta: { fields: result.error.issues.map((issue) => issue.path.join('.')).join(',') },
    });
  }
  return result.data;
}

function parseQuery<T>(request: NextRequest, schema: ZodType<T>): T {
  const raw: Record<string, string> = {};
  request.nextUrl.searchParams.forEach((value, key) => {
    raw[key] = value;
  });

  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new AppError('VALIDATION', 'Invalid query parameters', {
      meta: { fields: result.error.issues.map((issue) => issue.path.join('.')).join(',') },
    });
  }
  return result.data;
}

/**
 * Wrap a route handler with request id, auth, zod parsing, typed error JSON,
 * timing logs and a stable `x-request-id` header (docs/08 §1).
 */
export function withApi<TBody = undefined, TQuery = undefined>(
  options: WithApiOptions<TBody, TQuery>,
  handler: ApiHandler<TBody, TQuery>,
): (request: NextRequest) => Promise<Response> {
  return async function route(request: NextRequest): Promise<Response> {
    const requestId = randomUUID();
    const startedAt = Date.now();
    const authMode = options.auth ?? 'required';
    let status = 500;

    try {
      const supabase = await createClient();
      let user: ApiUser | null = null;

      if (authMode !== 'none') {
        const {
          data: { user: authUser },
        } = await supabase.auth.getUser();

        if (authUser) {
          user = {
            id: authUser.id,
            ...(authUser.email === undefined ? {} : { email: authUser.email }),
          };
        }

        if (!user && authMode === 'required') {
          throw new AppError('UNAUTHENTICATED', 'No authenticated session');
        }
      }

      const body = options.body === undefined ? (undefined as TBody) : await parseBody(request, options.body);
      const query =
        options.query === undefined ? (undefined as TQuery) : parseQuery(request, options.query);

      const meetingMatch = /\/api\/meetings\/([^/]+)/.exec(request.nextUrl.pathname);
      const params: Record<string, string> = meetingMatch?.[1] ? { id: meetingMatch[1] } : {};
      const response = await handler(request, { requestId, user, supabase, body, query, params });
      status = response.status;
      response.headers.set('x-request-id', requestId);
      return response;
    } catch (error) {
      const appError = toAppError(error);
      status = appError.status;
      log.error('api request failed', {
        requestId,
        code: appError.code,
        path: request.nextUrl.pathname,
        status,
      });

      return NextResponse.json(
        {
          error: {
            code: appError.code,
            message: appError.userMessage,
            retryable: appError.retryable,
            requestId,
          },
        },
        { status, headers: { 'x-request-id': requestId } },
      );
    } finally {
      log.info('api request', {
        requestId,
        method: request.method,
        path: request.nextUrl.pathname,
        status,
        durationMs: Date.now() - startedAt,
      });
    }
  };
}
