import { useMemo, useState } from 'react';
import {
  Eye,
  Globe,
  History,
  MailWarning,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  EmailAnalysisResult,
  ScanClassification,
  ScanHistoryRecord,
  UrlScanResult,
} from '../types/scanner';
import { EmailAnalysisReport } from './EmailAnalysisReport';
import {
  ClassificationBadge,
  deriveRiskTierFromRecord,
  formatTimestamp,
  getRiskTheme,
} from './RiskVisuals';
import { ConfirmModal } from './ToastContainer';
import { UrlScanReport } from './UrlScanReport';

interface ScanHistoryViewProps {
  records: ScanHistoryRecord[];
  isLoading: boolean;
  configured: boolean;
  onDeleteRecord: (id: string) => Promise<void>;
  onClearAll: () => Promise<void>;
  selectedRecord: ScanHistoryRecord | null;
  onSelectRecord: (record: ScanHistoryRecord | null) => void;
}

export function ScanHistoryView({
  records,
  isLoading,
  configured,
  onDeleteRecord,
  onClearAll,
  selectedRecord,
  onSelectRecord,
}: ScanHistoryViewProps) {
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'URL' | 'EMAIL'>('ALL');
  const [classFilter, setClassFilter] = useState<'ALL' | ScanClassification>(
    'ALL',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((rec) => {
      if (typeFilter !== 'ALL' && rec.scan_type !== typeFilter) return false;
      if (classFilter !== 'ALL' && rec.classification !== classFilter) {
        return false;
      }
      if (q) {
        const hay = `${rec.target} ${rec.subject ?? ''} ${rec.sender ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, typeFilter, classFilter, searchQuery]);

  const handleConfirmClearAll = async () => {
    setIsDeleting(true);
    try {
      await onClearAll();
      setConfirmClearOpen(false);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDeleteOne = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteRecord(id);
      if (selectedRecord?.id === id) {
        onSelectRecord(null);
      }
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Controls & Filters */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0B1220] p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 lg:max-w-md">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search scanned URLs or email subjects..."
              aria-label="Search scan history"
              className="w-full rounded-lg border border-slate-700/90 bg-[#060B14] py-2.5 pl-10 pr-4 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Segmented Type Filter */}
            <div
              role="group"
              aria-label="Filter by scan type"
              className="inline-flex rounded-lg border border-slate-800 bg-[#060B14] p-1"
            >
              {(['ALL', 'URL', 'EMAIL'] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setTypeFilter(type)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    typeFilter === type
                      ? 'bg-slate-800 text-slate-50'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {type === 'ALL' ? 'All Types' : type === 'URL' ? 'URLs' : 'Emails'}
                </button>
              ))}
            </div>

            {/* Classification Filter */}
            <select
              aria-label="Filter by risk classification"
              value={classFilter}
              onChange={(e) =>
                setClassFilter(e.target.value as 'ALL' | ScanClassification)
              }
              className="rounded-lg border border-slate-700/90 bg-[#060B14] px-3 py-2 text-xs font-medium text-slate-200 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500"
            >
              <option value="ALL">All Classifications</option>
              <option value="SAFE">SAFE</option>
              <option value="SUSPICIOUS">SUSPICIOUS</option>
              <option value="MALICIOUS">MALICIOUS</option>
              <option value="PHISHING">PHISHING</option>
            </select>

            {records.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmClearOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/20 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear History</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Table / Empty States */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0B1220]">
        {!configured && !isLoading ? (
          <div className="p-8 text-center">
            <History
              className="mx-auto h-9 w-9 text-slate-600"
              aria-hidden="true"
            />
            <h3 className="mt-3 text-base font-semibold text-slate-100">
              Supabase PostgreSQL Not Configured
            </h3>
            <p className="mx-auto mt-1.5 max-w-lg text-sm leading-relaxed text-slate-400">
              Configure <code className="text-cyan-300">SUPABASE_URL</code> and{' '}
              <code className="text-cyan-300">SUPABASE_SERVICE_ROLE_KEY</code> in your server environment and execute the SQL migration in{' '}
              <code className="text-slate-300">supabase/migrations/001_create_scan_history.sql</code> to store and browse scan history.
            </p>
          </div>
        ) : isLoading ? (
          <div className="divide-y divide-slate-800/80 p-4">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="flex h-12 items-center justify-between gap-4 px-2"
              >
                <div className="h-3.5 w-1/2 animate-pulse rounded bg-slate-800" />
                <div className="h-3.5 w-24 animate-pulse rounded bg-slate-800" />
              </div>
            ))}
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-10 text-center">
            <History
              className="mx-auto h-9 w-9 text-slate-600"
              aria-hidden="true"
            />
            <h3 className="mt-3 text-sm font-semibold text-slate-200">
              {records.length === 0
                ? 'No scan history yet'
                : 'No matching scan records'}
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              {records.length === 0
                ? 'Completed URL scans and email analyses for this browser session will appear here.'
                : 'Try adjusting your search term or active filters.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-800/80 text-xs font-medium text-slate-400">
                  <th className="px-5 py-3.5">Target / Email</th>
                  <th className="px-4 py-3.5">Type</th>
                  <th className="px-4 py-3.5">Verdict</th>
                  <th className="px-4 py-3.5 text-right">Security Score</th>
                  <th className="px-4 py-3.5">Scanned</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-sm">
                {filteredRecords.map((rec) => {
                  const tier = deriveRiskTierFromRecord(
                    rec.classification,
                    rec.risk_score,
                  );
                  const theme = getRiskTheme(tier);
                  const securityScore =
                    typeof rec.security_score === 'number'
                      ? rec.security_score
                      : 100 - rec.risk_score;
                  return (
                    <tr
                      key={rec.id}
                      className="transition-colors hover:bg-slate-800/35"
                    >
                      <td className="max-w-xs px-5 py-3.5 sm:max-w-md">
                        <div className="truncate font-mono text-xs text-slate-100 sm:text-sm">
                          {rec.scan_type === 'EMAIL' && rec.subject
                            ? rec.subject
                            : rec.target}
                        </div>
                        {rec.scan_type === 'EMAIL' && rec.sender && (
                          <div className="mt-0.5 truncate font-mono text-[11px] text-slate-400">
                            From: {rec.sender}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 ${
                            rec.scan_type === 'URL'
                              ? 'text-cyan-300'
                              : 'text-emerald-300'
                          }`}
                        >
                          {rec.scan_type === 'URL' ? (
                            <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          ) : (
                            <MailWarning className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          )}
                          <span>{rec.scan_type}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <ClassificationBadge
                          classification={rec.classification}
                          tier={tier}
                        />
                      </td>
                      <td
                        className={`px-4 py-3.5 text-right font-mono text-xs font-semibold tabular-nums ${theme.textClass}`}
                      >
                        {securityScore}/100
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-400 tabular-nums whitespace-nowrap">
                        {formatTimestamp(rec.created_at)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectRecord(rec)}
                            aria-label={`Inspect ${rec.target}`}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Inspect</span>
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === rec.id}
                            onClick={() => void handleDeleteOne(rec.id)}
                            aria-label={`Delete scan for ${rec.target}`}
                            className="inline-flex items-center rounded-md border border-slate-800 p-1.5 text-slate-400 transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Individual Scan Detail Modal */}
      {selectedRecord && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-xs sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Scan detail report"
        >
          <div className="my-4 w-full max-w-5xl rounded-xl border border-slate-800 bg-[#060B14] p-4 shadow-2xl sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold text-slate-100">
                  Saved Scan Report
                </h3>
                <p className="font-mono text-xs text-slate-400">
                  Record ID: {selectedRecord.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectRecord(null)}
                aria-label="Close scan report"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span>Close</span>
              </button>
            </div>

            {selectedRecord.scan_type === 'URL' ? (
              <UrlScanReport scan={selectedRecord.result as UrlScanResult} />
            ) : (
              <EmailAnalysisReport
                analysis={selectedRecord.result as EmailAnalysisResult}
              />
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={confirmClearOpen}
        title="Clear session scan history?"
        description="This permanently deletes all URL and email scan records stored for your current anonymous browser session from Supabase."
        confirmLabel="Delete All History"
        isBusy={isDeleting}
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={() => void handleConfirmClearAll()}
      />
    </div>
  );
}
