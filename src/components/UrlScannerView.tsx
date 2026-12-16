import { useEffect, useState } from 'react';
import { AlertCircle, Globe, Search } from 'lucide-react';
import type { PersistenceStatus, UrlScanResult } from '../types/scanner';
import { ApiClientError, scanUrlRequest } from '../utils/api';
import { UrlScanReport } from './UrlScanReport';

interface UrlScannerViewProps {
  sessionId: string;
  initialUrl?: string;
  onConsumeInitialUrl?: () => void;
  onScanSaved: () => void;
  onNotify: (toast: {
    type: 'success' | 'warning' | 'error' | 'info';
    title: string;
    description?: string;
  }) => void;
}

const SAMPLE_URLS = [
  'https://example.com',
  'https://www.wikipedia.org',
];

export function UrlScannerView({
  sessionId,
  initialUrl,
  onConsumeInitialUrl,
  onScanSaved,
  onNotify,
}: UrlScannerViewProps) {
  const [urlInput, setUrlInput] = useState(initialUrl ?? '');
  const [isScanning, setIsScanning] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<UrlScanResult | null>(null);
  const [persistence, setPersistence] = useState<PersistenceStatus | null>(null);

  const runScan = async (targetUrl: string, analysisId?: string) => {
    const trimmed = targetUrl.trim();
    if (!trimmed) {
      setErrorMsg('Please enter a URL to scan.');
      return;
    }

    if (analysisId) {
      setIsRefreshing(true);
    } else {
      setIsScanning(true);
      setResult(null);
      setPersistence(null);
    }
    setErrorMsg(null);

    try {
      const response = await scanUrlRequest({
        url: trimmed,
        sessionId,
        analysisId,
      });
      setResult(response.scan);
      setPersistence(response.persistence);

      if (response.scan.analysisStatus === 'completed') {
        if (response.persistence.saved) {
          onScanSaved();
          onNotify({
            type: 'success',
            title: `URL scan saved: ${response.scan.classification}`,
            description: 'Scan record stored in Supabase scan_history.',
          });
        } else {
          onNotify({
            type: 'error',
            title: 'URL scan completed, but failed to save to history',
            description:
              response.persistence.warning ||
              'Unable to insert record into Supabase scan_history.',
          });
        }
      } else {
        onNotify({
          type: 'warning',
          title: 'VirusTotal analysis is still running',
          description:
            'Click "Check Analysis Status" in a few seconds for completed engine verdicts.',
        });
      }
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : 'Unable to complete the URL scan right now.';
      setErrorMsg(message);
      onNotify({
        type: 'error',
        title: 'URL scan failed',
        description: message,
      });
    } finally {
      setIsScanning(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    if (initialUrl && initialUrl.trim()) {
      setUrlInput(initialUrl);
      void runScan(initialUrl);
      onConsumeInitialUrl?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialUrl]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runScan(urlInput);
  };

  return (
    <div className="space-y-6">
      {/* Scanner Form */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0B1220] p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">
              VirusTotal URL Reputation Scanner
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Submit a public <code className="text-slate-300">http://</code> or{' '}
              <code className="text-slate-300">https://</code> URL to inspect security vendor verdicts and calculate a transparent 0–100 security score.
            </p>
          </div>
          <Globe
            className="hidden h-6 w-6 shrink-0 text-cyan-400 sm:block"
            aria-hidden="true"
          />
        </div>

        <form onSubmit={handleSubmit} className="mt-5">
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://example.com/verify-account"
              aria-label="URL to scan"
              disabled={isScanning}
              className="min-w-0 flex-1 rounded-lg border border-slate-700/90 bg-[#060B14] px-4 py-3 font-mono text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={isScanning || !urlInput.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-6 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              <span>{isScanning ? 'Scanning URL...' : 'Scan URL'}</span>
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-400">
            <span>Quick test URLs:</span>
            {SAMPLE_URLS.map((sample) => (
              <button
                key={sample}
                type="button"
                disabled={isScanning}
                onClick={() => setUrlInput(sample)}
                className="font-mono text-cyan-400 underline-offset-4 hover:text-cyan-300 hover:underline disabled:opacity-50 cursor-pointer"
              >
                {sample}
              </button>
            ))}
          </div>
        </form>

        {errorMsg && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-3 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-red-400"
              aria-hidden="true"
            />
            <span>{errorMsg}</span>
          </div>
        )}
      </section>

      {/* Loading Skeleton */}
      {isScanning && (
        <div
          aria-label="Scanning URL"
          className="rounded-xl border border-slate-800/90 bg-[#0B1220] p-6"
        >
          <div className="h-4 w-48 animate-pulse rounded bg-slate-800" />
          <div className="mt-3 h-6 w-2/3 animate-pulse rounded bg-slate-800" />
          <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="h-32 animate-pulse rounded-lg bg-slate-800/70 lg:col-span-5" />
            <div className="h-32 animate-pulse rounded-lg bg-slate-800/70 lg:col-span-7" />
          </div>
        </div>
      )}

      {/* Results */}
      {result && !isScanning && (
        <div className="space-y-3">
          {persistence && !persistence.saved && persistence.warning && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-red-400"
                aria-hidden="true"
              />
              <div>
                <span className="font-semibold">
                  Scan succeeded, but saving to Supabase failed:
                </span>{' '}
                {persistence.warning}
              </div>
            </div>
          )}
          <UrlScanReport
            scan={result}
            isRefreshing={isRefreshing}
            onRefreshPending={
              result.analysisId
                ? () => void runScan(result.normalizedUrl, result.analysisId)
                : undefined
            }
          />
        </div>
      )}
    </div>
  );
}
