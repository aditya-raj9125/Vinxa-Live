/** Serializable result returned by server actions to client components. */
export type ActionResult =
  | { ok: true }
  | { ok: false; message: string; retryable: boolean };
