import { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Globe,
  History,
  Info,
  LayoutDashboard,
  MailWarning,
  Menu,
  Shield,
  X,
} from 'lucide-react';
import { AboutView } from './components/AboutView';
import { CyberStage3D } from './components/CyberStage3D';
import { DashboardView } from './components/DashboardView';
import { EmailAnalysisReport } from './components/EmailAnalysisReport';
import { EmailScannerView } from './components/EmailScannerView';
import { ScanHistoryView } from './components/ScanHistoryView';
import { ToastContainer } from './components/ToastContainer';
import { UrlScanReport } from './components/UrlScanReport';
import { UrlScannerView } from './components/UrlScannerView';
import type {
  EmailAnalysisResult,
  HistorySummary,
  NavPage,
  ScanHistoryRecord,
  ToastItem,
  UrlScanResult,
} from './types/scanner';
import {
  ApiClientError,
  deleteHistoryRequest,
  fetchHistoryRequest,
} from './utils/api';
import { getOrCreateSessionId } from './utils/session';

const EMPTY_SUMMARY: HistorySummary = {
  totalScans: 0,
  safeUrls: 0,
  suspiciousUrls: 0,
  maliciousUrls: 0,
  unknownUrls: 0,
  safeEmails: 0,
  suspiciousEmails: 0,
  phishingEmails: 0,
  averageRiskScore: 0,
};

const NAV_ITEMS: Array<{
  id: NavPage;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'url-scanner', label: 'URL Scanner', icon: Globe },
  { id: 'email-scanner', label: 'Email Scanner', icon: MailWarning },
  { id: 'history', label: 'Scan History', icon: History },
  { id: 'about', label: 'About', icon: Info },
];

const PAGE_TITLES: Record<NavPage, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Security Dashboard',
    subtitle: 'Monitor threat scans, risk distribution, and recent activity',
  },
  'url-scanner': {
    title: 'URL Security Scanner',
    subtitle: 'Evaluate web links using VirusTotal multi-engine intelligence',
  },
  'email-scanner': {
    title: 'Email Phishing Detector',
    subtitle: 'Analyze email content for social engineering and phishing cues',
  },
  history: {
    title: 'Scan History',
    subtitle: 'Review, filter, inspect, and manage your anonymous session logs',
  },
  about: {
    title: 'About SecureScan AI',
    subtitle: 'Scoring methodology, architecture, and security scope',
  },
};

export default function App() {
  const [sessionId] = useState<string>(() => getOrCreateSessionId());
  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [is3DMode, setIs3DMode] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [records, setRecords] = useState<ScanHistoryRecord[]>([]);
  const [summary, setSummary] = useState<HistorySummary>(EMPTY_SUMMARY);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [supabaseConfigured, setSupabaseConfigured] = useState(true);

  const [pendingQuickUrl, setPendingQuickUrl] = useState<string | undefined>(
    undefined,
  );
  const [inspectedRecord, setInspectedRecord] =
    useState<ScanHistoryRecord | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 5000);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const data = await fetchHistoryRequest({ sessionId });
      setRecords(data.records);
      setSummary(data.summary);
      setSupabaseConfigured(data.configured);
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load scan history.';
      pushToast({
        type: 'error',
        title: 'History sync error',
        description: msg,
      });
    } finally {
      setHistoryLoading(false);
    }
  }, [sessionId, pushToast]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const handleNavigate = (page: NavPage) => {
    setActivePage(page);
    setIs3DMode(false);
    setMobileNavOpen(false);
  };

  const handleQuickUrlScan = (url: string) => {
    setPendingQuickUrl(url);
    setActivePage('url-scanner');
    setIs3DMode(false);
    setMobileNavOpen(false);
  };

  const handleDeleteRecord = async (id: string) => {
    try {
      await deleteHistoryRequest({ sessionId, id });
      await loadHistory();
      pushToast({
        type: 'success',
        title: 'Scan record deleted',
      });
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : 'Unable to delete scan record.';
      pushToast({
        type: 'error',
        title: 'Delete failed',
        description: msg,
      });
    }
  };

  const handleClearAllHistory = async () => {
    try {
      const res = await deleteHistoryRequest({ sessionId });
      await loadHistory();
      pushToast({
        type: 'success',
        title: 'Session history cleared',
        description: `${res.deletedCount} record(s) removed.`,
      });
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : 'Unable to clear session history.';
      pushToast({
        type: 'error',
        title: 'Clear history failed',
        description: msg,
      });
    }
  };

  const currentMeta = PAGE_TITLES[activePage];

  return (
    <div className="relative min-h-screen text-slate-100">
      {/* Persistent Full-Bleed Three.js 3D Stage */}
      <CyberStage3D
        records={records}
        summary={summary}
        interactiveMode={is3DMode}
        onInspectRecord={(rec) => setInspectedRecord(rec)}
      />

      {is3DMode ? (
        /* Unobstructed 3D Viewport Top Bar */
        <header className="pointer-events-auto fixed inset-x-0 top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-neutral-800 bg-black/92 bg-[radial-gradient(#1c1c1c_1px,transparent_1px)] [background-size:6px_6px] px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Shield className="h-5 w-5 shrink-0 text-neutral-200" aria-hidden="true" />
            <span className="font-display text-base font-semibold tracking-tight text-white whitespace-nowrap shrink-0">
              SecureScan AI
            </span>
            <span className="hidden text-xs text-neutral-600 sm:inline" aria-hidden="true">
              /
            </span>
            <span className="hidden truncate font-mono text-xs text-neutral-400 sm:inline">
              Interactive 3D Threat Core · Drag to orbit, scroll to zoom, click beacons to inspect
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleNavigate('url-scanner')}
              className="hidden sm:inline-flex items-center gap-1.5 border border-neutral-300 bg-neutral-100 px-3 py-1.5 font-mono text-xs font-semibold text-black transition-colors hover:bg-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Scan URL</span>
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('email-scanner')}
              className="hidden md:inline-flex items-center gap-1.5 border border-neutral-700 bg-black px-3 py-1.5 font-mono text-xs font-semibold text-neutral-200 transition-colors hover:bg-neutral-900 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MailWarning className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Analyze Email</span>
            </button>
            <button
              type="button"
              onClick={() => setIs3DMode(false)}
              className="inline-flex items-center gap-1.5 border border-neutral-600 bg-neutral-900 px-3 py-1.5 font-mono text-xs font-semibold text-neutral-100 transition-colors hover:bg-neutral-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Exit 3D View</span>
            </button>
          </div>
        </header>
      ) : (
        /* Standard Scanner Workspace Layout */
        <div className="relative z-10 min-h-screen bg-black/70 bg-[radial-gradient(#1a1a1a_1px,transparent_1px)] [background-size:6px_6px] lg:flex">
          {/* Desktop Sidebar */}
          <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-neutral-800 lg:bg-black/95">
            <div className="flex h-16 items-center gap-3 border-b border-neutral-800 px-6">
              <Shield className="h-5 w-5 shrink-0 text-neutral-200" aria-hidden="true" />
              <span className="font-display text-lg font-semibold tracking-tight text-white whitespace-nowrap">
                SecureScan AI
              </span>
            </div>

            <nav
              aria-label="Primary navigation"
              className="flex-1 space-y-1 px-3 py-5"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`flex w-full items-center gap-3 px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'border border-neutral-700 bg-neutral-900 text-white'
                        : 'text-neutral-400 hover:bg-neutral-900/70 hover:text-neutral-100'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive ? 'text-white' : 'text-neutral-500'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}

              <div className="pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setIs3DMode(true);
                    setMobileNavOpen(false);
                  }}
                  className="flex w-full items-center gap-3 border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 font-mono text-sm font-medium text-neutral-100 transition-colors hover:border-neutral-500 hover:bg-neutral-900 whitespace-nowrap cursor-pointer"
                >
                  <Box className="h-4 w-4 shrink-0 text-neutral-200" aria-hidden="true" />
                  <span>3D Threat Core</span>
                </button>
              </div>
            </nav>

            <div className="border-t border-neutral-800 px-5 py-4">
              <div className="text-[11px] font-medium text-neutral-500">
                Anonymous Session ID
              </div>
              <div className="mt-1 truncate font-mono text-xs text-neutral-400">
                {sessionId.slice(0, 12)}…
              </div>
            </div>
          </aside>

          {/* Mobile Slide-over Drawer */}
          {mobileNavOpen && (
            <div className="fixed inset-0 z-50 flex lg:hidden">
              <div
                className="fixed inset-0 bg-black/85"
                onClick={() => setMobileNavOpen(false)}
              />
              <aside className="relative z-10 flex w-64 max-w-[80vw] flex-col border-r border-neutral-800 bg-black">
                <div className="flex h-14 items-center justify-between border-b border-neutral-800 px-5">
                  <div className="flex items-center gap-2.5">
                    <Shield
                      className="h-5 w-5 shrink-0 text-neutral-200"
                      aria-hidden="true"
                    />
                    <span className="font-display text-base font-semibold text-white">
                      SecureScan AI
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileNavOpen(false)}
                    aria-label="Close navigation menu"
                    className="p-1.5 text-neutral-400 hover:bg-neutral-900 hover:text-neutral-100 cursor-pointer"
                  >
                    <X className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>

                <nav className="flex-1 space-y-1 px-3 py-4">
                  {NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const isActive = activePage === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavigate(item.id)}
                        className={`flex w-full items-center gap-3 px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          isActive
                            ? 'border border-neutral-700 bg-neutral-900 text-white'
                            : 'text-neutral-400 hover:bg-neutral-900/70 hover:text-neutral-100'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}

                  <div className="pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        setIs3DMode(true);
                        setMobileNavOpen(false);
                      }}
                      className="flex w-full items-center gap-3 border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 font-mono text-sm font-medium text-neutral-100 transition-colors hover:bg-neutral-900 whitespace-nowrap cursor-pointer"
                    >
                      <Box className="h-4 w-4 shrink-0 text-neutral-200" aria-hidden="true" />
                      <span>3D Threat Core</span>
                    </button>
                  </div>
                </nav>

                <div className="border-t border-neutral-800 px-5 py-4">
                  <div className="text-[11px] font-medium text-neutral-500">
                    Anonymous Session
                  </div>
                  <div className="mt-1 truncate font-mono text-xs text-neutral-400">
                    {sessionId.slice(0, 12)}…
                  </div>
                </div>
              </aside>
            </div>
          )}

          {/* Main Content Area */}
          <div className="flex min-w-0 flex-1 flex-col">
            {/* Top Contextual Header */}
            <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-neutral-800 bg-black/95 px-4 sm:px-8">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(true)}
                  aria-label="Open navigation menu"
                  className="border border-neutral-800 p-2 text-neutral-300 hover:bg-neutral-900 lg:hidden cursor-pointer"
                >
                  <Menu className="h-4 w-4" aria-hidden="true" />
                </button>
                <div className="min-w-0">
                  <h1 className="truncate text-base font-semibold text-white sm:text-lg">
                    {currentMeta.title}
                  </h1>
                  <p className="hidden truncate text-xs text-neutral-400 sm:block">
                    {currentMeta.subtitle}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIs3DMode(true)}
                  className="inline-flex items-center gap-1.5 border border-neutral-700 bg-neutral-950 px-3 py-2 font-mono text-xs font-semibold text-neutral-100 transition-colors hover:border-neutral-500 hover:bg-neutral-900 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Box className="h-3.5 w-3.5 text-neutral-200" aria-hidden="true" />
                  <span>3D View</span>
                </button>
                {activePage !== 'url-scanner' && (
                  <button
                    type="button"
                    onClick={() => handleNavigate('url-scanner')}
                    className="inline-flex items-center gap-1.5 border border-neutral-300 bg-neutral-100 px-3.5 py-2 text-xs font-semibold text-black transition-colors hover:bg-white whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Scan URL</span>
                  </button>
                )}
                {activePage !== 'email-scanner' && (
                  <button
                    type="button"
                    onClick={() => handleNavigate('email-scanner')}
                    className="hidden sm:inline-flex items-center gap-1.5 border border-neutral-700 bg-black px-3.5 py-2 text-xs font-semibold text-neutral-200 transition-colors hover:bg-neutral-900 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <MailWarning className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Analyze Email</span>
                  </button>
                )}
              </div>
            </header>

            {/* Main Viewport */}
            <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-8 sm:py-8">
              {activePage === 'dashboard' && (
                <DashboardView
                  summary={summary}
                  records={records}
                  isLoading={historyLoading}
                  supabaseConfigured={supabaseConfigured}
                  onNavigate={handleNavigate}
                  onQuickUrlScan={handleQuickUrlScan}
                  onInspectRecord={(rec) => setInspectedRecord(rec)}
                  onRefreshHistory={() => void loadHistory()}
                />
              )}

              {activePage === 'url-scanner' && (
                <UrlScannerView
                  sessionId={sessionId}
                  initialUrl={pendingQuickUrl}
                  onConsumeInitialUrl={() => setPendingQuickUrl(undefined)}
                  onScanSaved={() => void loadHistory()}
                  onNotify={pushToast}
                />
              )}

              {activePage === 'email-scanner' && (
                <EmailScannerView
                  sessionId={sessionId}
                  onScanSaved={() => void loadHistory()}
                  onNotify={pushToast}
                />
              )}

              {activePage === 'history' && (
                <ScanHistoryView
                  records={records}
                  isLoading={historyLoading}
                  configured={supabaseConfigured}
                  onDeleteRecord={handleDeleteRecord}
                  onClearAll={handleClearAllHistory}
                  selectedRecord={inspectedRecord}
                  onSelectRecord={setInspectedRecord}
                />
              )}

              {activePage === 'about' && <AboutView />}
            </main>
          </div>
        </div>
      )}

      {/* Global Detail Inspection Modal when inspecting from Dashboard or 3D Beacons */}
      {inspectedRecord && (activePage !== 'history' || is3DMode) && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/85 p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Scan detail report"
        >
          <div className="my-4 w-full max-w-5xl border border-neutral-800 bg-black p-4 shadow-2xl sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold text-neutral-100">
                  Saved Scan Report
                </h3>
                <p className="font-mono text-xs text-neutral-400">
                  Record ID: {inspectedRecord.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedRecord(null)}
                aria-label="Close scan report"
                className="inline-flex items-center gap-1.5 border border-neutral-700 px-3 py-1.5 text-xs font-medium text-neutral-300 transition-colors hover:bg-neutral-900 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span>Close</span>
              </button>
            </div>

            {inspectedRecord.scan_type === 'URL' ? (
              <UrlScanReport scan={inspectedRecord.result as UrlScanResult} />
            ) : (
              <EmailAnalysisReport
                analysis={inspectedRecord.result as EmailAnalysisResult}
              />
            )}
          </div>
        </div>
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
