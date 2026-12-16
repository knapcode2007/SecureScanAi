export type NavPage =
  | 'dashboard'
  | 'url-scanner'
  | 'email-scanner'
  | 'history'
  | 'about';

export type ScanType = 'URL' | 'EMAIL';
export type RiskTier = 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL' | 'UNKNOWN';
export type UrlClassification = 'SAFE' | 'SUSPICIOUS' | 'MALICIOUS' | 'UNKNOWN';
export type EmailClassification = 'SAFE' | 'SUSPICIOUS' | 'PHISHING';
export type EmailVerdict = 'Safe' | 'Suspicious' | 'Malicious';
export type ScanClassification = UrlClassification | EmailClassification;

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

export interface PhishingIndicator {
  category: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  evidence: string;
  description: string;
}

export interface EmailAnalysisResult {
  targetLabel: string;
  verdict?: EmailVerdict;
  classification: EmailClassification;
  riskTier: RiskTier;
  riskScore: number;
  securityScore: number;
  confidence: 'LOW' | 'MEDIUM' | 'HIGH';
  confidenceNote: string;
  phishingIndicators: PhishingIndicator[];
  suspiciousPhrases?: string[];
  explanation: string;
  recommendedActions: string[];
  analyzedAt: string;
  limitationsNotice: string;
  subjectPreview?: string;
  senderPreview?: string;
  contentLength?: number;
}

export interface PersistenceStatus {
  saved: boolean;
  configured: boolean;
  recordId?: string;
  createdAt?: string;
  warning?: string;
}

export interface ScanHistoryRecord {
  id: string;
  session_id: string;
  scan_type: ScanType;
  target: string;
  sender?: string | null;
  subject?: string | null;
  verdict?: string;
  classification: ScanClassification;
  risk_score: number;
  security_score?: number;
  result: UrlScanResult | EmailAnalysisResult;
  created_at: string;
}

export interface HistorySummary {
  totalScans: number;
  safeUrls: number;
  suspiciousUrls: number;
  maliciousUrls: number;
  unknownUrls: number;
  safeEmails: number;
  suspiciousEmails: number;
  phishingEmails: number;
  averageRiskScore: number;
}

export interface ToastItem {
  id: string;
  type: 'success' | 'warning' | 'error' | 'info';
  title: string;
  description?: string;
}
