export type UrlClassification = 'SAFE' | 'SUSPICIOUS' | 'MALICIOUS' | 'UNKNOWN';
export type RiskTier = 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL' | 'UNKNOWN';

export interface UrlDetectionStats {
  malicious: number;
  suspicious: number;
  harmless: number;
  undetected: number;
  timeout: number;
  totalEngines: number;
}

export interface UrlScanResult {
  url: string;
  normalizedUrl: string;
  vtUrlId: string;
  analysisId?: string;
  analysisStatus: 'completed' | 'queued' | 'in-progress' | 'unavailable';
  classification: UrlClassification;
  riskTier: RiskTier;
  securityScore: number | null;
  riskScore: number | null;
  stats: UrlDetectionStats;
  reputation: number | null;
  categories: string[];
  finalUrl?: string;
  title?: string;
  scannedAt: string;
  explanation: string;
  scoreBreakdown: string[];
  recommendedActions: string[];
  sourceNotice: string;
}

const PRIVATE_OR_LOCAL_IP_PATTERNS = [
  /^127\./,
  /^10\./,
  /^0\./,
  /^169\.254\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^::1$/i,
  /^fc00:/i,
  /^fd00:/i,
  /^fe80:/i,
];

export function normalizeAndValidateUrl(rawInput: string): {
  valid: boolean;
  normalizedUrl?: string;
  error?: string;
} {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { valid: false, error: 'Please enter a URL to scan.' };
  }
  if (trimmed.length > 2048) {
    return {
      valid: false,
      error: 'URL exceeds the maximum allowed length of 2,048 characters.',
    };
  }
  if (/\s/.test(trimmed)) {
    return { valid: false, error: 'URLs cannot contain whitespace.' };
  }

  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : trimmed.includes('://')
      ? trimmed
      : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      valid: false,
      error: 'Invalid URL format. Provide a valid http:// or https:// web address.',
    };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      valid: false,
      error: 'Only http:// and https:// URLs are supported for scanning.',
    };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    !hostname.includes('.')
  ) {
    return {
      valid: false,
      error:
        'Please enter a publicly routable domain name (local or internal hostnames cannot be scanned).',
    };
  }

  const cleanHost = hostname.replace(/^\[|\]$/g, '');
  if (PRIVATE_OR_LOCAL_IP_PATTERNS.some((pattern) => pattern.test(cleanHost))) {
    return {
      valid: false,
      error: 'Private, loopback, or link-local IP addresses cannot be scanned.',
    };
  }

  return {
    valid: true,
    normalizedUrl: parsed.toString(),
  };
}

export function computeUrlSecurityScore(stats: UrlDetectionStats): {
  classification: UrlClassification;
  riskTier: RiskTier;
  securityScore: number | null;
  riskScore: number | null;
  explanation: string;
  scoreBreakdown: string[];
  recommendedActions: string[];
} {
  if (stats.totalEngines <= 0) {
    return {
      classification: 'UNKNOWN',
      riskTier: 'UNKNOWN',
      securityScore: null,
      riskScore: null,
      explanation:
        'VirusTotal did not return completed security engine reports for this URL yet.',
      scoreBreakdown: ['0 security engines reported completed results.'],
      recommendedActions: [
        'Wait a few seconds and click Refresh Analysis Status to fetch the completed report.',
        'Avoid opening or entering credentials on the link until threat intelligence results are available.',
      ],
    };
  }

  const maliciousPenalty =
    stats.malicious > 0
      ? Math.min(
          95,
          30 +
            (stats.malicious - 1) * 18 +
            Math.round((stats.malicious / stats.totalEngines) * 100),
        )
      : 0;

  const suspiciousPenalty =
    stats.suspicious > 0
      ? Math.min(
          45,
          10 +
            (stats.suspicious - 1) * 8 +
            Math.round((stats.suspicious / stats.totalEngines) * 60),
        )
      : 0;

  const securityScore = Math.max(
    0,
    Math.min(100, 100 - maliciousPenalty - suspiciousPenalty),
  );
  const riskScore = 100 - securityScore;

  let classification: UrlClassification = 'SAFE';
  if (
    stats.malicious >= 2 ||
    (stats.malicious === 1 && stats.suspicious >= 2) ||
    securityScore < 50
  ) {
    classification = 'MALICIOUS';
  } else if (stats.malicious === 1 || stats.suspicious >= 1) {
    classification = 'SUSPICIOUS';
  }

  let riskTier: RiskTier = 'LOW';
  if (classification === 'MALICIOUS') {
    riskTier = securityScore < 30 ? 'CRITICAL' : 'HIGH';
  } else if (classification === 'SUSPICIOUS') {
    riskTier = securityScore < 65 ? 'HIGH' : 'MODERATE';
  }

  const scoreBreakdown: string[] = [
    `Base baseline score: 100 / 100 across ${stats.totalEngines} reporting engines.`,
  ];
  if (stats.malicious > 0) {
    scoreBreakdown.push(
      `Malicious penalty (-${maliciousPenalty} pts): ${stats.malicious} engine(s) flagged this URL as malicious.`,
    );
  }
  if (stats.suspicious > 0) {
    scoreBreakdown.push(
      `Suspicious penalty (-${suspiciousPenalty} pts): ${stats.suspicious} engine(s) flagged this URL as suspicious.`,
    );
  }
  if (stats.malicious === 0 && stats.suspicious === 0) {
    scoreBreakdown.push(
      `Zero malicious or suspicious detections (${stats.harmless} harmless, ${stats.undetected} undetected).`,
    );
  }

  let explanation = '';
  let recommendedActions: string[] = [];

  if (classification === 'MALICIOUS') {
    explanation = `${stats.malicious} security vendor(s) flagged this URL as malicious${
      stats.suspicious > 0 ? ` and ${stats.suspicious} flagged it as suspicious` : ''
    } out of ${stats.totalEngines} reporting engines. Visiting this destination carries a high probability of phishing, malware delivery, or credential theft.`;
    recommendedActions = [
      'Do not open this URL, download files from it, or submit any login or payment details.',
      'If you already visited this link, close the tab immediately and change any passwords entered there.',
      'Run an endpoint malware scan if any file was downloaded and report the URL to your security team.',
    ];
  } else if (classification === 'SUSPICIOUS') {
    explanation = `${stats.suspicious} suspicious and ${stats.malicious} malicious flag(s) were reported across ${stats.totalEngines} engines. While not universally blacklisted, caution is strongly advised.`;
    recommendedActions = [
      'Verify the domain spelling carefully and confirm the source independently before proceeding.',
      'Do not sign in with sensitive accounts or grant OAuth/API permissions on this site.',
      'Use a sandboxed browser or wait for additional vendor consensus if investigation is required.',
    ];
  } else {
    explanation = `No malicious or suspicious detections were found across ${stats.totalEngines} reporting VirusTotal engines (${stats.harmless} harmless, ${stats.undetected} undetected).`;
    recommendedActions = [
      'Even with a 100/100 VirusTotal score, always verify HTTPS certificates and domain spelling before entering credentials.',
      'Brand-new phishing domains may not yet appear in threat intelligence feeds (false negatives are possible).',
    ];
  }

  return {
    classification,
    riskTier,
    securityScore,
    riskScore,
    explanation,
    scoreBreakdown,
    recommendedActions,
  };
}

function isVirusTotalConfigured(): boolean {
  const key = process.env.VIRUSTOTAL_API_KEY;
  return Boolean(
    key &&
      key.trim().length > 0 &&
      !key.includes('MY_VIRUSTOTAL_API_KEY'),
  );
}

function extractStats(rawStats: Record<string, unknown> | undefined): UrlDetectionStats {
  const malicious = Number(rawStats?.malicious ?? 0) || 0;
  const suspicious = Number(rawStats?.suspicious ?? 0) || 0;
  const harmless = Number(rawStats?.harmless ?? 0) || 0;
  const undetected = Number(rawStats?.undetected ?? 0) || 0;
  const timeout = Number(rawStats?.timeout ?? 0) || 0;
  return {
    malicious,
    suspicious,
    harmless,
    undetected,
    timeout,
    totalEngines: malicious + suspicious + harmless + undetected,
  };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class VirusTotalError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function fetchVtJson(url: string, init: RequestInit): Promise<{ status: number; body: Record<string, unknown> }> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
    });
    const text = await response.text();
    let body: Record<string, unknown> = {};
    if (text) {
      try {
        body = JSON.parse(text) as Record<string, unknown>;
      } catch {
        body = {};
      }
    }
    return { status: response.status, body };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new VirusTotalError(
        504,
        'VIRUSTOTAL_TIMEOUT',
        'VirusTotal request timed out. Please try again in a moment.',
      );
    }
    throw new VirusTotalError(
      502,
      'VIRUSTOTAL_NETWORK_ERROR',
      'Unable to reach VirusTotal API. Check network connectivity and try again.',
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

function mapVtErrorStatus(status: number): never {
  if (status === 401 || status === 403) {
    throw new VirusTotalError(
      503,
      'VIRUSTOTAL_AUTH_ERROR',
      'VirusTotal API authentication failed. Verify VIRUSTOTAL_API_KEY in your environment variables.',
    );
  }
  if (status === 429) {
    throw new VirusTotalError(
      429,
      'VIRUSTOTAL_RATE_LIMIT',
      'VirusTotal API rate limit reached (free tier allows 4 requests/minute). Please wait 30–60 seconds and try again.',
    );
  }
  throw new VirusTotalError(
    502,
    'VIRUSTOTAL_UPSTREAM_ERROR',
    `VirusTotal returned an unexpected status (${status}).`,
  );
}

export async function scanUrlWithVirusTotal(
  rawUrl: string,
  existingAnalysisId?: string,
): Promise<UrlScanResult> {
  const validation = normalizeAndValidateUrl(rawUrl);
  if (!validation.valid || !validation.normalizedUrl) {
    throw new VirusTotalError(
      400,
      'INVALID_URL',
      validation.error || 'Invalid URL provided.',
    );
  }

  if (!isVirusTotalConfigured()) {
    throw new VirusTotalError(
      503,
      'VIRUSTOTAL_NOT_CONFIGURED',
      'VIRUSTOTAL_API_KEY is not configured on the server. Add it to your environment secrets to scan URLs.',
    );
  }

  const apiKey = process.env.VIRUSTOTAL_API_KEY!.trim();
  const normalizedUrl = validation.normalizedUrl;
  const vtUrlId = Buffer.from(normalizedUrl).toString('base64url');
  const headers = {
    'x-apikey': apiKey,
    Accept: 'application/json',
  };

  const sourceNotice =
    'Results reflect VirusTotal multi-engine threat intelligence at scan time. A 100/100 score indicates zero vendor detections so far, not an absolute guarantee of safety.';

  // If checking an existing pending analysis
  if (existingAnalysisId) {
    const polled = await pollAnalysis(existingAnalysisId, headers, normalizedUrl, vtUrlId, sourceNotice);
    return polled;
  }

  // Step 1: Check existing URL reputation in VirusTotal
  const lookup = await fetchVtJson(
    `https://www.virustotal.com/api/v3/urls/${vtUrlId}`,
    { method: 'GET', headers },
  );

  if (lookup.status === 200) {
    const data = lookup.body.data as Record<string, unknown> | undefined;
    const attributes = data?.attributes as Record<string, unknown> | undefined;
    const rawStats = attributes?.last_analysis_stats as
      | Record<string, unknown>
      | undefined;
    const stats = extractStats(rawStats);

    if (stats.totalEngines > 0) {
      const scored = computeUrlSecurityScore(stats);
      const lastDateSec = Number(attributes?.last_analysis_date ?? 0);
      const categoriesObj = attributes?.categories as Record<string, string> | undefined;
      const categories = categoriesObj
        ? Array.from(new Set(Object.values(categoriesObj))).slice(0, 6)
        : [];

      return {
        url: rawUrl.trim(),
        normalizedUrl,
        vtUrlId,
        analysisStatus: 'completed',
        classification: scored.classification,
        riskTier: scored.riskTier,
        securityScore: scored.securityScore,
        riskScore: scored.riskScore,
        stats,
        reputation:
          typeof attributes?.reputation === 'number'
            ? attributes.reputation
            : null,
        categories,
        finalUrl:
          typeof attributes?.last_final_url === 'string'
            ? attributes.last_final_url
            : undefined,
        title:
          typeof attributes?.title === 'string' ? attributes.title : undefined,
        scannedAt:
          lastDateSec > 0
            ? new Date(lastDateSec * 1000).toISOString()
            : new Date().toISOString(),
        explanation: scored.explanation,
        scoreBreakdown: scored.scoreBreakdown,
        recommendedActions: scored.recommendedActions,
        sourceNotice,
      };
    }
  } else if (lookup.status !== 404) {
    mapVtErrorStatus(lookup.status);
  }

  // Step 2: Submit URL for fresh analysis when not found or no stats exist
  const submit = await fetchVtJson('https://www.virustotal.com/api/v3/urls', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ url: normalizedUrl }).toString(),
  });

  if (submit.status !== 200 && submit.status !== 201) {
    mapVtErrorStatus(submit.status);
  }

  const submitData = submit.body.data as Record<string, unknown> | undefined;
  const analysisId = typeof submitData?.id === 'string' ? submitData.id : '';

  if (!analysisId) {
    throw new VirusTotalError(
      502,
      'VIRUSTOTAL_INVALID_RESPONSE',
      'VirusTotal accepted the URL but did not return an analysis identifier.',
    );
  }

  // Step 3: Poll analysis report with bounded backoff (safe for serverless timeout)
  return pollAnalysis(analysisId, headers, normalizedUrl, vtUrlId, sourceNotice, rawUrl.trim());
}

async function pollAnalysis(
  analysisId: string,
  headers: Record<string, string>,
  normalizedUrl: string,
  vtUrlId: string,
  sourceNotice: string,
  originalUrl?: string,
): Promise<UrlScanResult> {
  const delays = [1200, 1800, 2200, 2500];
  let lastStatus: 'queued' | 'in-progress' = 'queued';

  for (const delay of delays) {
    await sleep(delay);
    const analysisRes = await fetchVtJson(
      `https://www.virustotal.com/api/v3/analyses/${encodeURIComponent(analysisId)}`,
      { method: 'GET', headers },
    );

    if (analysisRes.status !== 200) {
      mapVtErrorStatus(analysisRes.status);
    }

    const data = analysisRes.body.data as Record<string, unknown> | undefined;
    const attributes = data?.attributes as Record<string, unknown> | undefined;
    const status = String(attributes?.status ?? 'queued');

    if (status === 'completed') {
      const stats = extractStats(
        attributes?.stats as Record<string, unknown> | undefined,
      );
      const scored = computeUrlSecurityScore(stats);
      const dateSec = Number(attributes?.date ?? 0);

      return {
        url: originalUrl || normalizedUrl,
        normalizedUrl,
        vtUrlId,
        analysisId,
        analysisStatus: 'completed',
        classification: scored.classification,
        riskTier: scored.riskTier,
        securityScore: scored.securityScore,
        riskScore: scored.riskScore,
        stats,
        reputation: null,
        categories: [],
        scannedAt:
          dateSec > 0
            ? new Date(dateSec * 1000).toISOString()
            : new Date().toISOString(),
        explanation: scored.explanation,
        scoreBreakdown: scored.scoreBreakdown,
        recommendedActions: scored.recommendedActions,
        sourceNotice,
      };
    }

    lastStatus = status === 'in-progress' ? 'in-progress' : 'queued';
  }

  return {
    url: originalUrl || normalizedUrl,
    normalizedUrl,
    vtUrlId,
    analysisId,
    analysisStatus: lastStatus,
    classification: 'UNKNOWN',
    riskTier: 'UNKNOWN',
    securityScore: null,
    riskScore: null,
    stats: {
      malicious: 0,
      suspicious: 0,
      harmless: 0,
      undetected: 0,
      timeout: 0,
      totalEngines: 0,
    },
    reputation: null,
    categories: [],
    scannedAt: new Date().toISOString(),
    explanation:
      'VirusTotal is still scanning this URL across security engines. No engines have reported completed verdicts yet, so the URL cannot be classified as safe.',
    scoreBreakdown: [
      `Analysis status: ${lastStatus}. Results are not yet finalized by VirusTotal.`,
    ],
    recommendedActions: [
      'Click "Check Analysis Status" in a few seconds to retrieve the completed report.',
      'Do not trust or open the URL while threat intelligence analysis is still pending.',
    ],
    sourceNotice,
  };
}
