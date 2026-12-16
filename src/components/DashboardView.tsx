import { useState } from 'react';
import {
  ArrowRight,
  Globe,
  MailWarning,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type {
  HistorySummary,
  NavPage,
  ScanHistoryRecord,
} from '../types/scanner';
import {
  ClassificationBadge,
  deriveRiskTierFromRecord,
  formatTimestamp,
  getRiskTheme,
} from './RiskVisuals';

interface DashboardViewProps {
  summary: HistorySummary;
  records: ScanHistoryRecord[];
  isLoading: boolean;
  supabaseConfigured: boolean;
  onNavigate: (page: NavPage) => void;
  onQuickUrlScan: (url: string) => void;
  onInspectRecord: (record: ScanHistoryRecord) => void;
  onRefreshHistory: () => void;
}

export function DashboardView({
  summary,
  records,
  isLoading,
  supabaseConfigured,
  onNavigate,
  onQuickUrlScan,
  onInspectRecord,
  onRefreshHistory,
}: DashboardViewProps) {
  const [quickUrl, setQuickUrl] = useState('');

  // Compute real 4-tier risk distribution from session history
  const distribution = records.reduce(
    (acc, rec) => {
      const tier = deriveRiskTierFromRecord(rec.classification, rec.risk_score);
      if (tier === 'LOW') acc.low += 1;
      else if (tier === 'MODERATE') acc.moderate += 1;
      else if (tier === 'HIGH') acc.high += 1;
      else if (tier === 'CRITICAL') acc.critical += 1;
      return acc;
    },
    { low: 0, moderate: 0, high: 0, critical: 0 },
  );

  const totalClassified =
    distribution.low +
    distribution.moderate +
    distribution.high +
    distribution.critical;

  const recentRecords = records.slice(0, 6);

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickUrl.trim()) return;
    onQuickUrlScan(quickUrl.trim());
    setQuickUrl('');
  };

  return (
    <div className="space-y-8">
      {/* KPI Metrics Row */}
      <section aria-label="Security scan summary">
        <div className="grid grid-cols-2 divide-y divide-slate-800/80 rounded-xl border border-slate-800/90 bg-[#0B1220] sm:grid-cols-3 lg:grid-cols-5 lg:divide-x lg:divide-y-0">
          <div className="p-5">
            <div className="text-xs font-medium text-slate-400">
              Total Scans Performed
            </div>
            <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-50">
              {isLoading ? '—' : summary.totalScans}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Current browser session
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs font-medium text-slate-400">Safe URLs</div>
            <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-emerald-400">
              {isLoading ? '—' : summary.safeUrls}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Zero vendor detections
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs font-medium text-slate-400">
              Suspicious URLs
            </div>
            <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-yellow-400">
              {isLoading ? '—' : summary.suspiciousUrls}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Caution recommended
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs font-medium text-slate-400">
              Malicious URLs
            </div>
            <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-red-400">
              {isLoading ? '—' : summary.maliciousUrls}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Threat intel flagged
            </div>
          </div>

          <div className="col-span-2 p-5 sm:col-span-1">
            <div className="text-xs font-medium text-slate-400">
              Phishing Emails Detected
            </div>
            <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-orange-400">
              {isLoading ? '—' : summary.phishingEmails}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              High-risk AI flags
            </div>
          </div>
        </div>
      </section>

      {/* Primary Two-Option Scanning Launcher */}
      <section aria-label="Quick scanning tools">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Scan a URL */}
          <div className="flex flex-col justify-between rounded-xl border border-slate-800/90 bg-[#0B1220] p-6">
            <div>
              <div className="flex items-center gap-2.5">
                <Globe className="h-5 w-5 text-cyan-400" aria-hidden="true" />
                <h2 className="text-lg font-semibold text-slate-100">
                  Scan a URL
                </h2>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                Inspect any public web address against VirusTotal&apos;s multi-engine threat intelligence to detect phishing pages, malware hosts, and suspicious domains.
              </p>
            </div>

            <form
              onSubmit={handleQuickSubmit}
              className="mt-5 flex flex-col gap-3 sm:flex-row"
            >
              <input
                type="text"
                value={quickUrl}
                onChange={(e) => setQuickUrl(e.target.value)}
                placeholder="https://example.com/login"
                aria-label="Enter URL for quick scan"
                className="min-w-0 flex-1 rounded-lg border border-slate-700/80 bg-[#060B14] px-3.5 py-2.5 font-mono text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500"
              />
              <button
                type="submit"
                disabled={!quickUrl.trim()}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Scan URL</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          </div>

          {/* Analyze an Email */}
          <div className="flex flex-col justify-between rounded-xl border border-slate-800/90 bg-[#0B1220] p-6">
            <div>
              <div className="flex items-center gap-2.5">
                <MailWarning
                  className="h-5 w-5 text-emerald-400"
                  aria-hidden="true"
                />
                <h2 className="text-lg font-semibold text-slate-100">
                  Analyze an Email
                </h2>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                Paste suspicious email content to evaluate urgency tactics, credential requests, impersonation attempts, and social engineering signals with Google Gemini.
              </p>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-4">
              <span className="text-xs text-slate-400">
                Returns risk score, indicators, and safety steps
              </span>
              <button
                type="button"
                onClick={() => onNavigate('email-scanner')}
                className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-sm font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/20 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Open Email Analyzer</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Risk Distribution + Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Risk Distribution */}
        <section
          aria-label="Session risk distribution"
          className="rounded-xl border border-slate-800/90 bg-[#0B1220] p-6 lg:col-span-4"
        >
          <h2 className="text-base font-semibold text-slate-100">
            Risk Distribution
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Breakdown across all completed URL and email scans in this session.
          </p>

          <div className="mt-6 space-y-4">
            {[
              {
                label: 'Low Risk (Safe)',
                count: distribution.low,
                barClass: 'bg-emerald-500',
                textClass: 'text-emerald-400',
              },
              {
                label: 'Moderate Risk',
                count: distribution.moderate,
                barClass: 'bg-yellow-400',
                textClass: 'text-yellow-400',
              },
              {
                label: 'High Risk',
                count: distribution.high,
                barClass: 'bg-orange-500',
                textClass: 'text-orange-400',
              },
              {
                label: 'Critical Risk',
                count: distribution.critical,
                barClass: 'bg-red-500',
                textClass: 'text-red-400',
              },
            ].map((item) => {
              const pct =
                totalClassified > 0
                  ? Math.round((item.count / totalClassified) * 100)
                  : 0;
              return (
                <div key={item.label}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">{item.label}</span>
                    <span className={`font-mono tabular-nums ${item.textClass}`}>
                      {item.count} ({pct}%)
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${item.barClass}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 border-t border-slate-800/80 pt-4 text-xs text-slate-400">
            Average risk score:{' '}
            <span className="font-mono font-semibold text-slate-200 tabular-nums">
              {summary.totalScans > 0 ? `${summary.averageRiskScore} / 100` : '—'}
            </span>
          </div>
        </section>

        {/* Recent Scan Activity */}
        <section
          aria-label="Recent scan activity"
          className="rounded-xl border border-slate-800/90 bg-[#0B1220] lg:col-span-8"
        >
          <div className="flex items-center justify-between gap-4 border-b border-slate-800/80 px-6 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Recent Scan Activity
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Click any scan to inspect the full report.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onRefreshHistory}
                aria-label="Refresh recent scans"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Refresh</span>
              </button>
              {records.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('history')}
                  className="text-xs font-medium text-cyan-400 hover:text-cyan-300 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  View all
                </button>
              )}
            </div>
          </div>

          {!supabaseConfigured && !isLoading ? (
            <div className="p-6 text-sm text-slate-300">
              <p className="font-medium text-slate-100">
                Supabase scan history is not connected yet
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                You can still run URL and email scans immediately. Add <code className="text-cyan-300">SUPABASE_URL</code> and <code className="text-cyan-300">SUPABASE_SERVICE_ROLE_KEY</code> and run the SQL migration to save and view persistent history here.
              </p>
            </div>
          ) : isLoading ? (
            <div className="divide-y divide-slate-800/70 px-6 py-2">
              {[0, 1, 2, 3].map((row) => (
                <div
                  key={row}
                  className="flex h-12 items-center justify-between gap-4"
                >
                  <div className="h-3.5 w-1/2 animate-pulse rounded bg-slate-800" />
                  <div className="h-3.5 w-20 animate-pulse rounded bg-slate-800" />
                </div>
              ))}
            </div>
          ) : recentRecords.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
              <ShieldCheck
                className="h-9 w-9 text-slate-600"
                aria-hidden="true"
              />
              <h3 className="mt-3 text-sm font-semibold text-slate-200">
                No scans recorded yet
              </h3>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-400">
                Scan a suspicious URL with VirusTotal or paste an email into the Gemini Phishing Detector to build your session threat log.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('url-scanner')}
                  className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Scan First URL
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('email-scanner')}
                  className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Analyze First Email
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/70">
              {recentRecords.map((rec) => {
                const tier = deriveRiskTierFromRecord(
                  rec.classification,
                  rec.risk_score,
                );
                const theme = getRiskTheme(tier);
                return (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => onInspectRecord(rec)}
                    className="flex w-full items-center justify-between gap-4 px-6 py-3.5 text-left transition-colors hover:bg-slate-800/40 cursor-pointer"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      {rec.scan_type === 'URL' ? (
                        <Globe
                          className="h-4 w-4 shrink-0 text-cyan-400"
                          aria-hidden="true"
                        />
                      ) : (
                        <MailWarning
                          className="h-4 w-4 shrink-0 text-emerald-400"
                          aria-hidden="true"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-mono text-sm text-slate-100">
                          {rec.scan_type === 'EMAIL' && rec.subject
                            ? rec.subject
                            : rec.target}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                          <span
                            className={
                              rec.scan_type === 'URL'
                                ? 'text-cyan-300'
                                : 'text-emerald-300'
                            }
                          >
                            {rec.scan_type === 'URL' ? 'URL Scan' : 'Email Analysis'}
                          </span>
                          {rec.scan_type === 'EMAIL' && rec.sender && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate font-mono">
                                {rec.sender}
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatTimestamp(rec.created_at)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-5 shrink-0">
                      <div className="hidden text-right sm:block">
                        <div className="text-[11px] text-slate-500">Risk</div>
                        <div
                          className={`font-mono text-xs font-semibold tabular-nums ${theme.textClass}`}
                        >
                          {rec.risk_score}/100
                        </div>
                      </div>
                      <ClassificationBadge
                        classification={rec.classification}
                        tier={tier}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
