import {
  AlertTriangle,
  CheckCircle2,
  Info,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { EmailAnalysisResult } from '../types/scanner';
import {
  ClassificationBadge,
  formatTimestamp,
  getRiskTheme,
  ScoreGauge,
} from './RiskVisuals';

interface EmailAnalysisReportProps {
  analysis: EmailAnalysisResult;
}

export function EmailAnalysisReport({ analysis }: EmailAnalysisReportProps) {
  const theme = getRiskTheme(analysis.riskTier);

  const severityColor = (sev: 'LOW' | 'MEDIUM' | 'HIGH') => {
    if (sev === 'HIGH') return 'text-red-400';
    if (sev === 'MEDIUM') return 'text-yellow-400';
    return 'text-emerald-400';
  };

  return (
    <div className="rounded-xl border border-slate-800/90 bg-[#0B1220]">
      {/* Report Header */}
      <div className="flex flex-col gap-4 border-b border-slate-800/80 p-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
            <span>Gemini AI Content Assessment</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {formatTimestamp(analysis.analyzedAt)}
            </span>
            {analysis.contentLength && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {analysis.contentLength.toLocaleString()} chars
                </span>
              </>
            )}
          </div>

          <h3 className="mt-2 break-words text-base font-semibold text-slate-100 sm:text-lg">
            {analysis.targetLabel}
          </h3>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <ClassificationBadge
            classification={analysis.classification}
            tier={analysis.riskTier}
          />
        </div>
      </div>

      {/* Unified Score & AI Confidence Separation */}
      <div className="grid grid-cols-1 divide-y divide-slate-800/80 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        <div className="p-6 lg:col-span-5">
          <ScoreGauge
            score={analysis.riskScore}
            label="Phishing Risk Score (0 = safe, 100 = malicious)"
            sublabel={`Verdict: ${analysis.verdict ?? analysis.classification} · Security score: ${analysis.securityScore}/100`}
            tier={analysis.riskTier}
          />

          {/* Separate AI Confidence block */}
          <div className="mt-6 border-t border-slate-800/80 pt-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-300">
                AI Assessment Confidence
              </span>
              <span className="font-mono text-xs font-semibold text-cyan-400">
                {analysis.confidence}
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              {analysis.confidenceNote}
            </p>
          </div>

          <div className="mt-5 border-t border-slate-800/80 pt-5">
            <h4 className="text-xs font-semibold text-slate-300">
              Explanation
            </h4>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              {analysis.explanation}
            </p>
          </div>
        </div>

        {/* Detected Indicators & Suspicious Phrases */}
        <div className="p-6 lg:col-span-7">
          <div className="flex items-center justify-between gap-4">
            <h4 className="text-sm font-semibold text-slate-100">
              Detected Phishing Indicators
            </h4>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {analysis.phishingIndicators.length} signal(s)
            </span>
          </div>

          {analysis.phishingIndicators.length === 0 ? (
            <div className="mt-5 flex items-start gap-3 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.04] p-4">
              <ShieldCheck
                className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400"
                aria-hidden="true"
              />
              <div className="text-sm text-slate-300">
                No clear phishing indicators were detected in the submitted email text. Continue verifying sender identity independently before taking sensitive actions.
              </div>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-slate-800/80 border-t border-slate-800/80">
              {analysis.phishingIndicators.map((indicator, idx) => (
                <div key={idx} className="py-4 first:pt-3 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-100">
                      {indicator.category}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-mono text-xs font-semibold ${severityColor(indicator.severity)}`}
                    >
                      {indicator.severity === 'HIGH' ? (
                        <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{indicator.severity} SEVERITY</span>
                    </span>
                  </div>
                  {indicator.description && (
                    <p className="mt-1.5 text-sm text-slate-300">
                      {indicator.description}
                    </p>
                  )}
                  {indicator.evidence && (
                    <div className="mt-2 rounded bg-[#060B14] px-3 py-2 font-mono text-xs text-slate-400 break-words">
                      &ldquo;{indicator.evidence}&rdquo;
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {analysis.suspiciousPhrases && analysis.suspiciousPhrases.length > 0 && (
            <div className="mt-6 border-t border-slate-800/80 pt-5">
              <h4 className="text-xs font-semibold text-slate-300">
                Suspicious Phrases Flagged
              </h4>
              <ul className="mt-2.5 space-y-2">
                {analysis.suspiciousPhrases.map((phrase, idx) => (
                  <li
                    key={idx}
                    className="rounded bg-[#060B14] px-3 py-2 font-mono text-xs text-slate-300 break-words"
                  >
                    &ldquo;{phrase}&rdquo;
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Recommended Actions & Limitations */}
      <div className="grid grid-cols-1 divide-y divide-slate-800/80 border-t border-slate-800/80 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        <div className="p-6 lg:col-span-7">
          <h4 className="text-sm font-semibold text-slate-100">
            Recommended Safety Actions
          </h4>
          <ul className="mt-3 space-y-2.5">
            {analysis.recommendedActions.map((action, idx) => (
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

        <div className="p-6 lg:col-span-5">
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
                  Analysis Scope Notice:
                </span>{' '}
                {analysis.limitationsNotice}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
