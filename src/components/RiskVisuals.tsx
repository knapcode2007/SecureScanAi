import {
  AlertTriangle,
  HelpCircle,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
} from 'lucide-react';
import type { RiskTier, ScanClassification } from '../types/scanner';

export interface RiskTheme {
  tierLabel: string;
  textClass: string;
  accentBarClass: string;
  strokeColor: string;
  surfaceTintClass: string;
  borderTintClass: string;
}

export function deriveRiskTierFromRecord(
  classification: ScanClassification,
  riskScore: number,
): RiskTier {
  if (classification === 'UNKNOWN') return 'UNKNOWN';
  if (classification === 'MALICIOUS' || classification === 'PHISHING') {
    return riskScore >= 71 ? 'CRITICAL' : 'HIGH';
  }
  if (classification === 'SUSPICIOUS') {
    return riskScore >= 36 ? 'HIGH' : 'MODERATE';
  }
  return 'LOW';
}

export function getRiskTheme(tier: RiskTier): RiskTheme {
  switch (tier) {
    case 'LOW':
      return {
        tierLabel: 'Low Risk',
        textClass: 'text-emerald-400',
        accentBarClass: 'bg-emerald-500',
        strokeColor: '#10B981',
        surfaceTintClass: 'bg-emerald-500/[0.06]',
        borderTintClass: 'border-emerald-500/25',
      };
    case 'MODERATE':
      return {
        tierLabel: 'Moderate Risk',
        textClass: 'text-yellow-400',
        accentBarClass: 'bg-yellow-400',
        strokeColor: '#FACC15',
        surfaceTintClass: 'bg-yellow-500/[0.06]',
        borderTintClass: 'border-yellow-500/25',
      };
    case 'HIGH':
      return {
        tierLabel: 'High Risk',
        textClass: 'text-orange-400',
        accentBarClass: 'bg-orange-500',
        strokeColor: '#F97316',
        surfaceTintClass: 'bg-orange-500/[0.06]',
        borderTintClass: 'border-orange-500/25',
      };
    case 'CRITICAL':
      return {
        tierLabel: 'Critical Risk',
        textClass: 'text-red-400',
        accentBarClass: 'bg-red-500',
        strokeColor: '#EF4444',
        surfaceTintClass: 'bg-red-500/[0.06]',
        borderTintClass: 'border-red-500/25',
      };
    default:
      return {
        tierLabel: 'Unknown Risk',
        textClass: 'text-slate-300',
        accentBarClass: 'bg-slate-500',
        strokeColor: '#64748B',
        surfaceTintClass: 'bg-slate-800/40',
        borderTintClass: 'border-slate-700',
      };
  }
}

export function ClassificationBadge({
  classification,
  tier,
}: {
  classification: ScanClassification;
  tier?: RiskTier;
}) {
  const effectiveTier =
    tier ??
    (classification === 'SAFE'
      ? 'LOW'
      : classification === 'SUSPICIOUS'
        ? 'MODERATE'
        : classification === 'MALICIOUS' || classification === 'PHISHING'
          ? 'CRITICAL'
          : 'UNKNOWN');

  const theme = getRiskTheme(effectiveTier);

  const Icon =
    classification === 'SAFE'
      ? ShieldCheck
      : classification === 'SUSPICIOUS'
        ? AlertTriangle
        : classification === 'MALICIOUS'
          ? ShieldX
          : classification === 'PHISHING'
            ? ShieldAlert
            : HelpCircle;

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wide whitespace-nowrap shrink-0 ${theme.textClass}`}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{classification}</span>
    </span>
  );
}

export function ScoreGauge({
  score,
  label,
  sublabel,
  tier,
}: {
  score: number | null;
  label: string;
  sublabel: string;
  tier: RiskTier;
}) {
  const theme = getRiskTheme(tier);
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const clamped = score === null ? 0 : Math.max(0, Math.min(100, score));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex items-center gap-5">
      <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
        <svg
          className="h-28 w-28 -rotate-90"
          viewBox="0 0 104 104"
          aria-hidden="true"
        >
          <circle
            cx="52"
            cy="52"
            r={radius}
            fill="none"
            stroke="#1E293B"
            strokeWidth="8"
          />
          {score !== null && (
            <circle
              cx="52"
              cy="52"
              r={radius}
              fill="none"
              stroke={theme.strokeColor}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-[stroke-dashoffset] duration-500 ease-out"
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono text-2xl font-semibold tabular-nums text-slate-50">
            {score === null ? '—' : score}
          </span>
          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
            / 100
          </span>
        </div>
      </div>

      <div className="min-w-0">
        <div className="text-xs font-medium text-slate-400">{label}</div>
        <div className={`mt-1 text-lg font-semibold ${theme.textClass}`}>
          {theme.tierLabel}
        </div>
        <div className="mt-1 text-xs leading-relaxed text-slate-400">
          {sublabel}
        </div>
      </div>
    </div>
  );
}

export function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
