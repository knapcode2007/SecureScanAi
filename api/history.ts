import {
  applyRateLimit,
  getClientIp,
  getHeaderValue,
  getQueryParam,
  sendError,
  validateSessionId,
  type ApiRequest,
  type ApiResponse,
} from './_lib/http.js';
import {
  getScanHistory,
  type ScanClassification,
  type ScanHistoryRow,
} from './_lib/supabase.js';

function summarizeHistory(records: ScanHistoryRow[]) {
  let safeUrls = 0;
  let suspiciousUrls = 0;
  let maliciousUrls = 0;
  let unknownUrls = 0;
  let safeEmails = 0;
  let suspiciousEmails = 0;
  let phishingEmails = 0;
  let scoreSum = 0;

  for (const row of records) {
    scoreSum += row.risk_score;
    if (row.scan_type === 'URL') {
      if (row.classification === 'SAFE') safeUrls += 1;
      else if (row.classification === 'SUSPICIOUS') suspiciousUrls += 1;
      else if (row.classification === 'MALICIOUS') maliciousUrls += 1;
      else unknownUrls += 1;
    } else if (row.scan_type === 'EMAIL') {
      if (row.classification === 'SAFE') safeEmails += 1;
      else if (row.classification === 'SUSPICIOUS') suspiciousEmails += 1;
      else if (row.classification === 'PHISHING') phishingEmails += 1;
    }
  }

  return {
    totalScans: records.length,
    safeUrls,
    suspiciousUrls,
    maliciousUrls,
    unknownUrls,
    safeEmails,
    suspiciousEmails,
    phishingEmails,
    averageRiskScore:
      records.length > 0 ? Math.round(scoreSum / records.length) : 0,
  };
}

export default async function handler(
  req: ApiRequest,
  res: ApiResponse,
): Promise<void> {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Only GET requests are allowed.');
    return;
  }

  const ip = getClientIp(req);
  const rate = applyRateLimit(`history:${ip}`, 60, 60_000);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSeconds));
    sendError(
      res,
      429,
      'RATE_LIMITED',
      `Too many history requests. Please retry in ${rate.retryAfterSeconds} seconds.`,
    );
    return;
  }

  const sessionId =
    getQueryParam(req, 'sessionId') ?? getHeaderValue(req, 'x-session-id');

  if (!validateSessionId(sessionId)) {
    sendError(
      res,
      400,
      'INVALID_SESSION',
      'A valid anonymous session identifier is required.',
    );
    return;
  }

  const rawType = (getQueryParam(req, 'type') ?? 'ALL').toUpperCase();
  const scanType =
    rawType === 'URL' || rawType === 'EMAIL' ? rawType : 'ALL';

  const rawClass = (
    getQueryParam(req, 'classification') ?? 'ALL'
  ).toUpperCase();
  const allowedClasses: Array<'ALL' | ScanClassification> = [
    'ALL',
    'SAFE',
    'SUSPICIOUS',
    'MALICIOUS',
    'PHISHING',
    'UNKNOWN',
  ];
  const classification = allowedClasses.includes(
    rawClass as 'ALL' | ScanClassification,
  )
    ? (rawClass as 'ALL' | ScanClassification)
    : 'ALL';

  const search = getQueryParam(req, 'search') ?? '';

  const fullResult = await getScanHistory({ limit: 200 });

  if (!fullResult.configured) {
    res.status(200).json({
      ok: true,
      configured: false,
      records: [],
      summary: summarizeHistory([]),
      warning:
        'Supabase PostgreSQL is not configured yet. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to enable persistent scan history.',
    });
    return;
  }

  if (fullResult.error) {
    sendError(
      res,
      502,
      fullResult.error,
      fullResult.errorMessage ??
        'Could not load scan history from Supabase. Verify your database table permissions and credentials.',
    );
    return;
  }

  const summary = summarizeHistory(fullResult.records);

  const normalizedSearch = search.trim().toLowerCase();
  const filtered = fullResult.records.filter((row) => {
    if (scanType !== 'ALL' && row.scan_type !== scanType) return false;
    if (classification !== 'ALL' && row.classification !== classification) {
      return false;
    }
    if (normalizedSearch) {
      const haystacks = [row.target, row.subject ?? '', row.sender ?? '']
        .join(' ')
        .toLowerCase();
      if (!haystacks.includes(normalizedSearch)) return false;
    }
    return true;
  });

  res.status(200).json({
    ok: true,
    configured: true,
    records: filtered,
    summary,
  });
}
