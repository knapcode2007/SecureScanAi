import {
  CheckCircle2,
  ExternalLink,
  Info,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import type { UrlScanResult } from '../types/scanner';
import {
  ClassificationBadge,
  formatTimestamp,
  getRiskTheme,
  ScoreGauge,
} from './RiskVisuals';

interface UrlScanReportProps {
  scan: UrlScanResult;
  onRefreshPending?: () => void;
  isRefreshing?: boolean;
}

export function UrlScanReport({
  scan,
  onRefreshPending,
  isRefreshing = false,
}: UrlScanReportProps) {
  const theme = getRiskTheme(scan.riskTier);
  const { stats } = scan;
  const total = Math.max(1, stats.totalEngines);
  const maliciousPct = (stats.malicious / total) * 100;
  const suspiciousPct = (stats.suspicious / total) * 100;
  const harmlessPct = (stats.harmless / total) * 100;
  const undetectedPct = (stats.undetected / total) * 100;

  const isPending =
    scan.analysisStatus === 'queued' || scan.analysisStatus === 'in-progress';

  return (
    <div className="rounded-xl border border-slate-800/90 bg-[#0B1220]">
      {/* Report Header */}
      <div className="flex flex-col gap-4 border-b border-slate-800/80 p-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
            <span>VirusTotal Threat Intelligence</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {formatTimestamp(scan.scannedAt)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">Status: {scan.analysisStatus}</span>
          </div>

          <h3 className="mt-2 break-all font-mono text-base font-medium text-slate-100 sm:text-lg">
            {scan.normalizedUrl}
          </h3>

          {scan.title && (
            <p className="mt-1 text-xs text-slate-400">
              Page title: <span className="text-slate-300">{scan.title}</span>
            </p>
          )}

          {scan.categories.length > 0 && (
            <p className="mt-1 text-xs text-slate-400">
              Categories: {scan.categories.join(' · ')}
            </p>
          )}
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <ClassificationBadge
            classification={scan.classification}
            tier={scan.riskTier}
          />
          {isPending && onRefreshPending && (
            <button
              type="button"
              onClick={onRefreshPending}
              disabled={isRefreshing}
              className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2 text-xs font-medium text-cyan-300 transition-colors hover:bg-cyan-500/20 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>
                {isRefreshing ? 'Checking...' : 'Check Analysis Status'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Unified Score & Engine Breakdown */}
      <div className="grid grid-cols-1 divide-y divide-slate-800/80 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        <div className="p-6 lg:col-span-5">
          <ScoreGauge
            score={scan.securityScore}
            label="Security Score (100 = cleanest)"
            sublabel={
              scan.securityScore === null
                ? 'Awaiting completed VirusTotal vendor verdicts.'
                : `Risk score: ${scan.riskScore ?? 0}/100 · ${stats.totalEngines} engines reporting`
            }
            tier={scan.riskTier}
          />

          <div className="mt-6 border-t border-slate-800/80 pt-5">
            <h4 className="text-xs font-semibold text-slate-300">
              Score Explanation
            </h4>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              {scan.explanation}
            </p>
          </div>
        </div>

        <div className="p-6 lg:col-span-7">
          <div className="flex items-center justify-between gap-4">
            <h4 className="text-sm font-semibold text-slate-100">
              Security Engine Detections
            </h4>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {stats.totalEngines} total reporting
            </span>
          </div>

          {/* Stacked Detection Bar */}
          <div
            className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-800"
            role="img"
            aria-label={`Detection distribution: ${stats.malicious} malicious, ${stats.suspicious} suspicious, ${stats.harmless} harmless, ${stats.undetected} undetected`}
          >
            {stats.totalEngines > 0 && (
              <>
                {maliciousPct > 0 && (
                  <div
                    className="bg-red-500 transition-all duration-300"
                    style={{ width: `${maliciousPct}%` }}
                  />
                )}
                {suspiciousPct > 0 && (
                  <div
                    className="bg-yellow-400 transition-all duration-300"
                    style={{ width: `${suspiciousPct}%` }}
                  />
                )}
                {harmlessPct > 0 && (
                  <div
                    className="bg-emerald-500 transition-all duration-300"
                    style={{ width: `${harmlessPct}%` }}
                  />
                )}
                {undetectedPct > 0 && (
                  <div
                    className="bg-slate-600 transition-all duration-300"
                    style={{ width: `${undetectedPct}%` }}
                  />
                )}
              </>
            )}
          </div>

          {/* Numeric Engine Grid */}
          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-5">
            <div className="border-t border-slate-800/80 pt-3">
              <div className="text-xs text-slate-400">Malicious</div>
              <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-red-400">
                {stats.malicious}
              </div>
            </div>
            <div className="border-t border-slate-800/80 pt-3">
              <div className="text-xs text-slate-400">Suspicious</div>
              <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-yellow-400">
                {stats.suspicious}
              </div>
            </div>
            <div className="border-t border-slate-800/80 pt-3">
              <div className="text-xs text-slate-400">Harmless</div>
              <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-emerald-400">
                {stats.harmless}
              </div>
            </div>
            <div className="border-t border-slate-800/80 pt-3">
              <div className="text-xs text-slate-400">Undetected</div>
              <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-300">
                {stats.undetected}
              </div>
            </div>
            <div className="border-t border-slate-800/80 pt-3">
              <div className="text-xs text-slate-400">Total Engines</div>
              <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-cyan-400">
                {stats.totalEngines}
              </div>
            </div>
          </div>

          {/* Transparent Scoring Formula */}
          <div className="mt-6 border-t border-slate-800/80 pt-5">
            <h5 className="text-xs font-semibold text-slate-300">
              Scoring Formula Breakdown
            </h5>
            <ul className="mt-2.5 space-y-1.5 text-xs text-slate-400">
              {scan.scoreBreakdown.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-slate-500" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Recommended Actions & Threat Intelligence Notice */}
      <div className="grid grid-cols-1 divide-y divide-slate-800/80 border-t border-slate-800/80 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        <div className="p-6 lg:col-span-7">
          <h4 className="text-sm font-semibold text-slate-100">
            Recommended Safety Actions
          </h4>
          <ul className="mt-3 space-y-2.5">
            {scan.recommendedActions.map((action, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 text-sm text-slate-300"
              >
                <CheckCircle2
                  className={`mt-0.5 h-4 w-4 shrink-0 ${theme.textClass}`}
                  aria-hidden="true"
                />
                <span>{action}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col justify-between gap-4 p-6 lg:col-span-5">
          <div
            className={`rounded-lg border p-4 ${theme.borderTintClass} ${theme.surfaceTintClass}`}
          >
            <div className="flex items-start gap-2.5">
              <Info
                className="mt-0.5 h-4 w-4 shrink-0 text-slate-300"
                aria-hidden="true"
              />
              <div className="text-xs leading-relaxed text-slate-300">
                <span className="font-semibold text-slate-100">
                  Threat Intelligence Limitation:
                </span>{' '}
                {scan.sourceNotice}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
            {scan.reputation !== null && (
              <span className="font-mono tabular-nums">
                VT Community Reputation: {scan.reputation}
              </span>
            )}
            <a
              href={`https://www.virustotal.com/gui/url/${encodeURIComponent(scan.vtUrlId)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-medium text-cyan-400 hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Inspect on VirusTotal</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>

      {scan.classification === 'UNKNOWN' && (
        <div className="flex items-center gap-2.5 border-t border-slate-800/80 bg-slate-900/60 px-6 py-3 text-xs text-slate-300">
          <ShieldAlert className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          <span>
            This URL is currently classified as UNKNOWN because engine analysis has not completed. Do not treat pending scans as safe.
          </span>
        </div>
      )}
    </div>
  );
}
