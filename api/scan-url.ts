import {
  applyRateLimit,
  getClientIp,
  getHeaderValue,
  parseJsonBody,
  sendError,
  validateSessionId,
  type ApiRequest,
  type ApiResponse,
} from './_lib/http.js';
import {
  formatRiskLevelLabel,
  saveScanRecord,
  type PersistenceStatus,
} from './_lib/supabase.js';
import {
  scanUrlWithVirusTotal,
  VirusTotalError,
} from './_lib/virustotal.js';

export default async function handler(
  req: ApiRequest,
  res: ApiResponse,
): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Only POST requests are allowed.');
    return;
  }

  const ip = getClientIp(req);
  const rate = applyRateLimit(`scan-url:${ip}`, 15, 60_000);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSeconds));
    sendError(
      res,
      429,
      'RATE_LIMITED',
      `Too many URL scan requests. Please retry in ${rate.retryAfterSeconds} seconds.`,
    );
    return;
  }

  const body = parseJsonBody(req);
  const rawUrl = typeof body.url === 'string' ? body.url : '';
  const analysisId =
    typeof body.analysisId === 'string' && body.analysisId.trim().length > 0
      ? body.analysisId.trim().slice(0, 180)
      : undefined;
  const sessionId = body.sessionId ?? getHeaderValue(req, 'x-session-id');

  if (!validateSessionId(sessionId)) {
    sendError(
      res,
      400,
      'INVALID_SESSION',
      'A valid anonymous session identifier is required.',
    );
    return;
  }

  try {
    const scanResult = await scanUrlWithVirusTotal(rawUrl, analysisId);

    // Only persist completed scans with valid scores (never persist pending/unknown as final)
    let persistence: PersistenceStatus;

    if (
      scanResult.analysisStatus === 'completed' &&
      scanResult.riskScore !== null &&
      scanResult.securityScore !== null
    ) {
      const riskLevel = formatRiskLevelLabel(scanResult.riskTier);
      persistence = await saveScanRecord({
        scan_type: 'URL',
        target: scanResult.normalizedUrl,
        sender: null,
        subject: scanResult.title ?? null,
        verdict: `${scanResult.classification} · ${riskLevel}`,
        risk_score: scanResult.riskScore,
        security_score: scanResult.securityScore,
        detection_stats: {
          ...scanResult.stats,
          riskTier: scanResult.riskTier,
          vtUrlId: scanResult.vtUrlId,
          categories: scanResult.categories,
          reputation: scanResult.reputation,
          finalUrl: scanResult.finalUrl ?? null,
          title: scanResult.title ?? null,
          sourceNotice: scanResult.sourceNotice,
        },
        indicators: {
          scoreBreakdown: scanResult.scoreBreakdown,
          recommendedActions: scanResult.recommendedActions,
        },
        explanation: scanResult.explanation,
        created_at: scanResult.scannedAt,
      });
    } else {
      persistence = {
        saved: false,
        configured: true,
        warning:
          'Analysis is still pending in VirusTotal and has not been saved to history yet.',
      };
    }

    res.status(200).json({
      ok: true,
      scan: scanResult,
      persistence,
    });
  } catch (err) {
    if (err instanceof VirusTotalError) {
      sendError(res, err.status, err.code, err.message);
      return;
    }
    sendError(
      res,
      500,
      'INTERNAL_ERROR',
      'An unexpected error occurred while scanning the URL.',
    );
  }
}
