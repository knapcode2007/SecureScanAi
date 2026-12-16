import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { EmailAnalysisResult, PhishingIndicator } from './gemini.js';
import type { RiskTier, UrlScanResult } from './virustotal.js';

export type ScanType = 'URL' | 'EMAIL';
export type ScanClassification =
  | 'SAFE'
  | 'SUSPICIOUS'
  | 'MALICIOUS'
  | 'PHISHING'
  | 'UNKNOWN';

export interface DbScanHistoryRow {
  id: string;
  scan_type: string;
  target: string | null;
  sender: string | null;
  subject: string | null;
  verdict: string | null;
  risk_score: number | null;
  security_score: number | null;
  detection_stats: Record<string, unknown> | null;
  indicators: unknown;
  explanation: string | null;
  created_at: string;
}

export interface ScanHistoryRow {
  id: string;
  session_id: string;
  scan_type: ScanType;
  target: string;
  sender: string | null;
  subject: string | null;
  verdict: string;
  classification: ScanClassification;
  risk_score: number;
  security_score: number;
  result: UrlScanResult | EmailAnalysisResult;
  created_at: string;
}

export interface SaveScanInput {
  scan_type: ScanType;
  target: string;
  sender?: string | null;
  subject?: string | null;
  verdict: string;
  risk_score: number;
  security_score: number;
  detection_stats: Record<string, unknown> | null;
  indicators: unknown;
  explanation: string;
  created_at?: string;
}

export interface PersistenceStatus {
  saved: boolean;
  configured: boolean;
  recordId?: string;
  createdAt?: string;
  warning?: string;
}

function isPlaceholder(value: string | undefined): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  return (
    trimmed.length === 0 ||
    trimmed.includes('MY_SUPABASE') ||
    trimmed.includes('your-project-id')
  );
}

export function isSupabaseConfigured(): boolean {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return (
    !isPlaceholder(url) &&
    !isPlaceholder(key) &&
    /^https:\/\/.+/.test(url!.trim())
  );
}

let cachedClient: SupabaseClient | null = null;
let cachedConfigKey = '';

export function getSupabaseAdminClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const url = process.env.SUPABASE_URL!.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!.trim();
  const configKey = `${url}::${serviceRoleKey.slice(0, 8)}`;

  if (!cachedClient || cachedConfigKey !== configKey) {
    cachedClient = createClient(url, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
    cachedConfigKey = configKey;
  }

  return cachedClient;
}

function formatSupabaseErrorMessage(
  error: { code?: string; message?: string },
  action: 'save' | 'load' | 'delete',
): string {
  if (error.code === '42501') {
    return `Supabase permission denied when trying to ${action} scan_history. Run "GRANT USAGE ON SCHEMA public TO service_role; GRANT ALL PRIVILEGES ON TABLE public.scan_history TO service_role;" in the Supabase SQL Editor.`;
  }
  if (error.code === '42P01') {
    return 'The scan_history table was not found in Supabase public schema.';
  }
  if (error.code === '42703') {
    return 'A column mismatch occurred while querying scan_history in Supabase.';
  }
  if (error.code === '23514') {
    return `A database check constraint rejected the row: ${error.message || '23514'}`;
  }
  return `Database error while trying to ${action} scan history (${error.code || 'UNKNOWN'}).`;
}

export function formatRiskLevelLabel(tier: RiskTier): string {
  switch (tier) {
    case 'LOW':
      return 'Low Risk';
    case 'MODERATE':
      return 'Moderate Risk';
    case 'HIGH':
      return 'High Risk';
    case 'CRITICAL':
      return 'Critical Risk';
    default:
      return 'Unknown Risk';
  }
}

export function parseClassificationFromVerdict(
  verdictRaw: string | null | undefined,
  scanType: ScanType,
  riskScore: number,
): ScanClassification {
  const upper = (verdictRaw ?? '').toUpperCase();
  if (upper.includes('PHISHING')) return 'PHISHING';
  if (upper.includes('MALICIOUS')) {
    return scanType === 'EMAIL' ? 'PHISHING' : 'MALICIOUS';
  }
  if (upper.includes('SUSPICIOUS')) return 'SUSPICIOUS';
  if (upper.includes('SAFE')) return 'SAFE';
  if (upper.includes('UNKNOWN')) return 'UNKNOWN';
  if (riskScore >= 65) return scanType === 'EMAIL' ? 'PHISHING' : 'MALICIOUS';
  if (riskScore >= 26) return 'SUSPICIOUS';
  return 'SAFE';
}

function parseRiskTierFromRow(
  verdictRaw: string | null | undefined,
  classification: ScanClassification,
  riskScore: number,
): RiskTier {
  const upper = (verdictRaw ?? '').toUpperCase();
  if (upper.includes('CRITICAL')) return 'CRITICAL';
  if (upper.includes('HIGH')) return 'HIGH';
  if (upper.includes('MODERATE')) return 'MODERATE';
  if (upper.includes('LOW')) return 'LOW';
  if (classification === 'UNKNOWN') return 'UNKNOWN';
  if (classification === 'MALICIOUS' || classification === 'PHISHING') {
    return riskScore >= 71 ? 'CRITICAL' : 'HIGH';
  }
  if (classification === 'SUSPICIOUS') {
    return riskScore >= 36 ? 'HIGH' : 'MODERATE';
  }
  return 'LOW';
}

function mapDbRowToScanHistoryRow(row: DbScanHistoryRow): ScanHistoryRow {
  const scanType: ScanType =
    String(row.scan_type).toUpperCase() === 'EMAIL' ? 'EMAIL' : 'URL';
  const riskScore =
    typeof row.risk_score === 'number' && Number.isFinite(row.risk_score)
      ? Math.max(0, Math.min(100, Math.round(row.risk_score)))
      : typeof row.security_score === 'number' && Number.isFinite(row.security_score)
        ? Math.max(0, Math.min(100, 100 - Math.round(row.security_score)))
        : 0;
  const securityScore =
    typeof row.security_score === 'number' && Number.isFinite(row.security_score)
      ? Math.max(0, Math.min(100, Math.round(row.security_score)))
      : 100 - riskScore;

  const classification = parseClassificationFromVerdict(
    row.verdict,
    scanType,
    riskScore,
  );
  const riskTier = parseRiskTierFromRow(row.verdict, classification, riskScore);
  const target =
    row.target?.trim() ||
    row.subject?.trim() ||
    (scanType === 'EMAIL' ? 'Email Analysis' : 'Unknown URL');
  const verdictText = row.verdict?.trim() || classification;
  const explanation =
    row.explanation?.trim() || 'Scan completed and stored in Supabase.';

  const statsObj =
    row.detection_stats && typeof row.detection_stats === 'object'
      ? row.detection_stats
      : {};

  if (scanType === 'URL') {
    const malicious = Number(statsObj.malicious ?? 0) || 0;
    const suspicious = Number(statsObj.suspicious ?? 0) || 0;
    const harmless = Number(statsObj.harmless ?? 0) || 0;
    const undetected = Number(statsObj.undetected ?? 0) || 0;
    const timeout = Number(statsObj.timeout ?? 0) || 0;
    const totalEngines =
      Number(statsObj.totalEngines ?? 0) ||
      malicious + suspicious + harmless + undetected;

    const indObj =
      row.indicators && typeof row.indicators === 'object' && !Array.isArray(row.indicators)
        ? (row.indicators as Record<string, unknown>)
        : {};

    const scoreBreakdown = Array.isArray(indObj.scoreBreakdown)
      ? indObj.scoreBreakdown.map((item) => String(item))
      : [`Security score: ${securityScore}/100 (${totalEngines} engines reporting).`];

    const recommendedActions = Array.isArray(indObj.recommendedActions)
      ? indObj.recommendedActions.map((item) => String(item))
      : [
          'Verify domain spelling and HTTPS status before entering sensitive information.',
        ];

    const vtUrlId =
      typeof statsObj.vtUrlId === 'string' && statsObj.vtUrlId
        ? statsObj.vtUrlId
        : Buffer.from(target).toString('base64url');

    const urlResult: UrlScanResult = {
      url: target,
      normalizedUrl: target,
      vtUrlId,
      analysisStatus:
        classification === 'UNKNOWN' ? 'unavailable' : 'completed',
      classification:
        classification === 'PHISHING' ? 'MALICIOUS' : classification,
      riskTier,
      securityScore: classification === 'UNKNOWN' ? null : securityScore,
      riskScore: classification === 'UNKNOWN' ? null : riskScore,
      stats: {
        malicious,
        suspicious,
        harmless,
        undetected,
        timeout,
        totalEngines,
      },
      reputation:
        typeof statsObj.reputation === 'number' ? statsObj.reputation : null,
      categories: Array.isArray(statsObj.categories)
        ? statsObj.categories.map((c) => String(c))
        : [],
      finalUrl:
        typeof statsObj.finalUrl === 'string' ? statsObj.finalUrl : undefined,
      title: row.subject ?? (typeof statsObj.title === 'string' ? statsObj.title : undefined),
      scannedAt: row.created_at,
      explanation,
      scoreBreakdown,
      recommendedActions,
      sourceNotice:
        typeof statsObj.sourceNotice === 'string'
          ? statsObj.sourceNotice
          : 'Results reflect VirusTotal multi-engine threat intelligence at scan time.',
    };

    return {
      id: row.id,
      session_id: 'shared',
      scan_type: 'URL',
      target,
      sender: row.sender,
      subject: row.subject,
      verdict: verdictText,
      classification: urlResult.classification,
      risk_score: riskScore,
      security_score: securityScore,
      result: urlResult,
      created_at: row.created_at,
    };
  }

  // EMAIL reconstruction
  const indRaw = row.indicators;
  let phishingIndicators: PhishingIndicator[] = [];
  let suspiciousPhrases: string[] = [];
  let recommendedActions: string[] = [];
  let confidence: 'LOW' | 'MEDIUM' | 'HIGH' = 'MEDIUM';
  let confidenceNote =
    'Confidence reflects clarity of linguistic and structural signals in the email text.';

  if (Array.isArray(indRaw)) {
    phishingIndicators = indRaw.map((item) => {
      if (typeof item === 'string') {
        return {
          category: 'Phishing Signal',
          severity: riskScore >= 65 ? 'HIGH' : riskScore >= 26 ? 'MEDIUM' : 'LOW',
          evidence: '',
          description: item,
        };
      }
      const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const sev = String(obj.severity ?? 'MEDIUM').toUpperCase();
      return {
        category: String(obj.category ?? 'Phishing Signal'),
        severity: sev === 'LOW' || sev === 'MEDIUM' || sev === 'HIGH' ? sev : 'MEDIUM',
        evidence: String(obj.evidence ?? ''),
        description: String(obj.description ?? ''),
      };
    });
  } else if (indRaw && typeof indRaw === 'object') {
    const indObj = indRaw as Record<string, unknown>;
    if (Array.isArray(indObj.phishing_indicators)) {
      phishingIndicators = indObj.phishing_indicators.map((item) => {
        const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const sev = String(obj.severity ?? 'MEDIUM').toUpperCase();
        return {
          category: String(obj.category ?? 'Phishing Signal'),
          severity: sev === 'LOW' || sev === 'MEDIUM' || sev === 'HIGH' ? sev : 'MEDIUM',
          evidence: String(obj.evidence ?? ''),
          description: String(obj.description ?? ''),
        };
      });
    }
    if (Array.isArray(indObj.suspicious_phrases)) {
      suspiciousPhrases = indObj.suspicious_phrases.map((p) => String(p));
    }
    if (Array.isArray(indObj.recommended_actions)) {
      recommendedActions = indObj.recommended_actions.map((a) => String(a));
    }
    const conf = String(indObj.confidence ?? 'MEDIUM').toUpperCase();
    if (conf === 'LOW' || conf === 'MEDIUM' || conf === 'HIGH') {
      confidence = conf;
    }
    if (typeof indObj.confidence_note === 'string' && indObj.confidence_note) {
      confidenceNote = indObj.confidence_note;
    }
  }

  if (recommendedActions.length === 0) {
    recommendedActions = [
      'Verify the sender through an independent, trusted channel before acting.',
    ];
  }

  const emailClass =
    classification === 'MALICIOUS'
      ? 'PHISHING'
      : classification === 'UNKNOWN'
        ? 'SUSPICIOUS'
        : classification;

  const verdictLabel: 'Safe' | 'Suspicious' | 'Malicious' =
    emailClass === 'PHISHING'
      ? 'Malicious'
      : emailClass === 'SUSPICIOUS'
        ? 'Suspicious'
        : 'Safe';

  const emailResult: EmailAnalysisResult = {
    targetLabel: target,
    verdict: verdictLabel,
    classification: emailClass,
    riskTier,
    riskScore,
    securityScore,
    confidence,
    confidenceNote,
    phishingIndicators,
    suspiciousPhrases,
    explanation,
    recommendedActions,
    analyzedAt: row.created_at,
    limitationsNotice:
      'AI-based content analysis inspects text patterns only. It does not verify email authentication headers (SPF, DKIM, DMARC) or query external URL threat feeds unless you scan extracted links in the URL Scanner.',
    subjectPreview: row.subject ?? undefined,
    senderPreview: row.sender ?? undefined,
    contentLength:
      typeof statsObj.content_length === 'number'
        ? statsObj.content_length
        : undefined,
  };

  return {
    id: row.id,
    session_id: 'shared',
    scan_type: 'EMAIL',
    target,
    sender: row.sender,
    subject: row.subject,
    verdict: verdictText,
    classification: emailClass,
    risk_score: riskScore,
    security_score: securityScore,
    result: emailResult,
    created_at: row.created_at,
  };
}

export async function saveScanRecord(
  input: SaveScanInput,
): Promise<PersistenceStatus> {
  const client = getSupabaseAdminClient();
  if (!client) {
    return {
      saved: false,
      configured: false,
      warning:
        'Supabase credentials are not configured yet. Scan completed, but history was not persisted to PostgreSQL.',
    };
  }

  const basePayload = {
    target: input.target,
    sender: input.sender ?? null,
    subject: input.subject ?? null,
    verdict: input.verdict,
    risk_score: Math.max(0, Math.min(100, Math.round(input.risk_score))),
    security_score: Math.max(
      0,
      Math.min(100, Math.round(input.security_score)),
    ),
    detection_stats: input.detection_stats,
    indicators: input.indicators,
    explanation: input.explanation,
    ...(input.created_at ? { created_at: input.created_at } : {}),
  };

  try {
    let { data, error } = await client
      .from('scan_history')
      .insert({
        ...basePayload,
        scan_type: input.scan_type.toLowerCase(),
      })
      .select('id, created_at')
      .single();

    // If table check constraint expects uppercase scan_type, retry with uppercase
    if (
      error?.code === '23514' &&
      error.message?.includes('scan_type')
    ) {
      ({ data, error } = await client
        .from('scan_history')
        .insert({
          ...basePayload,
          scan_type: input.scan_type.toUpperCase(),
        })
        .select('id, created_at')
        .single());
    }

    if (error || !data) {
      return {
        saved: false,
        configured: true,
        warning: error
          ? formatSupabaseErrorMessage(error, 'save')
          : 'Unable to persist scan in Supabase scan_history.',
      };
    }

    return {
      saved: true,
      configured: true,
      recordId: data.id as string,
      createdAt: data.created_at as string,
    };
  } catch {
    return {
      saved: false,
      configured: true,
      warning: 'Database connection failed while saving scan history.',
    };
  }
}

export interface HistoryQueryFilters {
  scanType?: 'ALL' | 'URL' | 'EMAIL';
  classification?: 'ALL' | ScanClassification;
  search?: string;
  limit?: number;
}

export async function getScanHistory(
  filters: HistoryQueryFilters = {},
): Promise<{
  configured: boolean;
  records: ScanHistoryRow[];
  error?: string;
  errorMessage?: string;
}> {
  const client = getSupabaseAdminClient();
  if (!client) {
    return {
      configured: false,
      records: [],
      error: 'SUPABASE_NOT_CONFIGURED',
    };
  }

  try {
    let query = client
      .from('scan_history')
      .select(
        'id, scan_type, target, sender, subject, verdict, risk_score, security_score, detection_stats, indicators, explanation, created_at',
      )
      .order('created_at', { ascending: false })
      .limit(Math.min(Math.max(filters.limit ?? 100, 1), 200));

    if (filters.scanType && filters.scanType !== 'ALL') {
      query = query.eq('scan_type', filters.scanType);
    }

    const { data, error } = await query;

    if (error) {
      return {
        configured: true,
        records: [],
        error: 'DATABASE_QUERY_FAILED',
        errorMessage: formatSupabaseErrorMessage(error, 'load'),
      };
    }

    const rows = ((data ?? []) as DbScanHistoryRow[]).map(
      mapDbRowToScanHistoryRow,
    );

    return {
      configured: true,
      records: rows,
    };
  } catch {
    return {
      configured: true,
      records: [],
      error: 'DATABASE_UNAVAILABLE',
      errorMessage: 'Unable to reach Supabase PostgreSQL right now.',
    };
  }
}

export async function deleteScanHistory(recordId?: string): Promise<{
  configured: boolean;
  deletedCount: number;
  error?: string;
  errorMessage?: string;
}> {
  const client = getSupabaseAdminClient();
  if (!client) {
    return {
      configured: false,
      deletedCount: 0,
      error: 'SUPABASE_NOT_CONFIGURED',
    };
  }

  try {
    let query = client.from('scan_history').delete();

    if (recordId) {
      query = query.eq('id', recordId);
    } else {
      query = query.not('id', 'is', null);
    }

    const { data, error } = await query.select('id');

    if (error) {
      return {
        configured: true,
        deletedCount: 0,
        error: 'DATABASE_DELETE_FAILED',
        errorMessage: formatSupabaseErrorMessage(error, 'delete'),
      };
    }

    return {
      configured: true,
      deletedCount: Array.isArray(data) ? data.length : 0,
    };
  } catch {
    return {
      configured: true,
      deletedCount: 0,
      error: 'DATABASE_UNAVAILABLE',
      errorMessage: 'Unable to reach Supabase PostgreSQL right now.',
    };
  }
}
