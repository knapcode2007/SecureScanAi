import {
  applyRateLimit,
  getClientIp,
  getHeaderValue,
  getQueryParam,
  parseJsonBody,
  sendError,
  validateSessionId,
  type ApiRequest,
  type ApiResponse,
} from './_lib/http.js';
import { deleteScanHistory } from './_lib/supabase.js';

export default async function handler(
  req: ApiRequest,
  res: ApiResponse,
): Promise<void> {
  if (req.method !== 'DELETE' && req.method !== 'POST') {
    res.setHeader('Allow', 'DELETE, POST');
    sendError(
      res,
      405,
      'METHOD_NOT_ALLOWED',
      'Only DELETE or POST requests are allowed.',
    );
    return;
  }

  const ip = getClientIp(req);
  const rate = applyRateLimit(`delete-history:${ip}`, 20, 60_000);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSeconds));
    sendError(
      res,
      429,
      'RATE_LIMITED',
      `Too many delete requests. Please retry in ${rate.retryAfterSeconds} seconds.`,
    );
    return;
  }

  const body = parseJsonBody(req);
  const sessionId =
    body.sessionId ??
    getQueryParam(req, 'sessionId') ??
    getHeaderValue(req, 'x-session-id');

  if (!validateSessionId(sessionId)) {
    sendError(
      res,
      400,
      'INVALID_SESSION',
      'A valid anonymous session identifier is required.',
    );
    return;
  }

  const rawId =
    typeof body.id === 'string' ? body.id : getQueryParam(req, 'id');
  let recordId: string | undefined;
  if (rawId && rawId.trim().length > 0) {
    const cleanId = rawId.trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cleanId)) {
      sendError(res, 400, 'INVALID_RECORD_ID', 'Invalid scan record UUID.');
      return;
    }
    recordId = cleanId;
  }

  const result = await deleteScanHistory(recordId);

  if (!result.configured) {
    sendError(
      res,
      503,
      'SUPABASE_NOT_CONFIGURED',
      'Supabase PostgreSQL is not configured yet.',
    );
    return;
  }

  if (result.error) {
    sendError(
      res,
      502,
      result.error,
      result.errorMessage ?? 'Failed to delete scan history from Supabase.',
    );
    return;
  }

  res.status(200).json({
    ok: true,
    deletedCount: result.deletedCount,
  });
}
