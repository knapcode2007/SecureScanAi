import {
  analyzeEmailWithGemini,
  GeminiAnalysisError,
} from './_lib/gemini.js';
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
import { formatRiskLevelLabel, saveScanRecord } from './_lib/supabase.js';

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
  const rate = applyRateLimit(`analyze-email:${ip}`, 15, 60_000);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSeconds));
    sendError(
      res,
      429,
      'RATE_LIMITED',
      `Too many email analysis requests. Please retry in ${rate.retryAfterSeconds} seconds.`,
    );
    return;
  }

  const body = parseJsonBody(req);
  const emailContent =
    typeof body.emailContent === 'string' ? body.emailContent : '';
  const subject = typeof body.subject === 'string' ? body.subject : undefined;
  const sender = typeof body.sender === 'string' ? body.sender : undefined;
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
    const analysis = await analyzeEmailWithGemini({
      emailContent,
      subject,
      sender,
    });

    const riskLevel = formatRiskLevelLabel(analysis.riskTier);
    const verdictLabel = analysis.verdict ?? analysis.classification;

    const persistence = await saveScanRecord({
      scan_type: 'EMAIL',
      target: analysis.targetLabel,
      sender: sender?.trim().slice(0, 300) || null,
      subject: subject?.trim().slice(0, 300) || null,
      verdict: `${verdictLabel} · ${riskLevel}`,
      risk_score: analysis.riskScore,
      security_score: analysis.securityScore,
      detection_stats: {
        content_length: emailContent.trim().length,
        risk_tier: analysis.riskTier,
        verdict: verdictLabel,
      },
      indicators: {
        phishing_indicators: analysis.phishingIndicators,
        suspicious_phrases: analysis.suspiciousPhrases ?? [],
        recommended_actions: analysis.recommendedActions,
        confidence: analysis.confidence,
        confidence_note: analysis.confidenceNote,
        limitations_notice: analysis.limitationsNotice,
      },
      explanation: analysis.explanation,
      created_at: analysis.analyzedAt,
    });

    res.status(200).json({
      ok: true,
      analysis,
      persistence,
    });
  } catch (err) {
    if (err instanceof GeminiAnalysisError) {
      sendError(res, err.status, err.code, err.message);
      return;
    }
    sendError(
      res,
      500,
      'INTERNAL_ERROR',
      'An unexpected error occurred while analyzing the email.',
    );
  }
}
