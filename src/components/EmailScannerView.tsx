import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MailWarning,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type { EmailAnalysisResult, PersistenceStatus } from '../types/scanner';
import { analyzeEmailRequest, ApiClientError } from '../utils/api';
import { EmailAnalysisReport } from './EmailAnalysisReport';

interface EmailScannerViewProps {
  sessionId: string;
  onScanSaved: () => void;
  onNotify: (toast: {
    type: 'success' | 'warning' | 'error' | 'info';
    title: string;
    description?: string;
  }) => void;
}

const ANALYSIS_STAGES = [
  'Extracting email information',
  'Checking suspicious indicators',
  'Generating security verdict',
] as const;

const PHISHING_SAMPLE = {
  subject: 'URGENT: Your Payroll Account Will Be Suspended in 2 Hours',
  sender: 'hr-payroll-verify@company-portal-support.com',
  body: `Dear Employee,

Our automated security audit detected an unverified login attempt on your payroll direct-deposit profile. Your upcoming salary disbursement has been temporarily placed on hold.

To prevent permanent account suspension within the next 2 hours, confirm your corporate credentials and one-time verification code immediately at:
https://payroll-verify-session-update.com/auth/login

Failure to verify today will delay your paycheck until next month. Do not reply to this automated alert.

Regards,
Payroll & Security Operations`,
};

const SAFE_SAMPLE = {
  subject: 'Weekly Team Sync Notes — Q4 Roadmap',
  sender: 'alex.morgan@company.com',
  body: `Hi team,

Thanks everyone for joining today's sprint planning call. Here are the key action items we agreed on:
1. Finalize the API documentation draft by Thursday afternoon.
2. Review accessibility contrast checks on the dashboard components.
3. Share feedback in the shared project workspace before Friday's standup.

Let me know if anything needs adjustment before tomorrow morning.

Best,
Alex`,
};

export function EmailScannerView({
  sessionId,
  onScanSaved,
  onNotify,
}: EmailScannerViewProps) {
  const [subject, setSubject] = useState('');
  const [sender, setSender] = useState('');
  const [emailContent, setEmailContent] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [activeStage, setActiveStage] = useState(0);
  const [errorState, setErrorState] = useState<{
    message: string;
    canRetry: boolean;
  } | null>(null);
  const [result, setResult] = useState<EmailAnalysisResult | null>(null);
  const [persistence, setPersistence] = useState<PersistenceStatus | null>(null);

  const submittingRef = useRef(false);

  useEffect(() => {
    if (!isAnalyzing) {
      setActiveStage(0);
      return;
    }
    setActiveStage(0);
    const t1 = window.setTimeout(() => setActiveStage(1), 600);
    const t2 = window.setTimeout(() => setActiveStage(2), 1600);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [isAnalyzing]);

  const charCount = emailContent.length;

  const runAnalysis = async () => {
    if (submittingRef.current || isAnalyzing) {
      return;
    }
    if (emailContent.trim().length < 15) {
      setErrorState({
        message: 'Please paste at least 15 characters of email content.',
        canRetry: false,
      });
      return;
    }

    submittingRef.current = true;
    setIsAnalyzing(true);
    setErrorState(null);
    setResult(null);
    setPersistence(null);

    try {
      const response = await analyzeEmailRequest({
        emailContent,
        subject: subject.trim() || undefined,
        sender: sender.trim() || undefined,
        sessionId,
      });

      setResult(response.analysis);
      setPersistence(response.persistence);

      const label = response.analysis.verdict ?? response.analysis.classification;

      if (response.persistence.saved) {
        onScanSaved();
        onNotify({
          type: 'success',
          title: `Email analysis saved: ${label}`,
          description: 'Analysis record stored in Supabase scan_history.',
        });
      } else {
        onNotify({
          type: 'error',
          title: 'Email analysis completed, but failed to save to history',
          description:
            response.persistence.warning ||
            'Unable to insert record into Supabase scan_history.',
        });
      }
    } catch (err) {
      const isTimeout =
        err instanceof ApiClientError &&
        (err.code === 'REQUEST_TIMEOUT' || err.code === 'GEMINI_TIMEOUT');
      const isRetryable =
        isTimeout ||
        (err instanceof ApiClientError && err.status >= 429) ||
        !(err instanceof ApiClientError);
      const message =
        err instanceof ApiClientError
          ? err.message
          : 'Unable to complete the email analysis right now.';

      setErrorState({ message, canRetry: isRetryable });
      onNotify({
        type: 'error',
        title: isTimeout ? 'Email analysis timed out' : 'Email analysis failed',
        description: message,
      });
    } finally {
      submittingRef.current = false;
      setIsAnalyzing(false);
    }
  };

  const handleAnalyze = (e: React.FormEvent) => {
    e.preventDefault();
    void runAnalysis();
  };

  const loadSample = (sample: typeof PHISHING_SAMPLE) => {
    if (isAnalyzing) return;
    setSubject(sample.subject);
    setSender(sample.sender);
    setEmailContent(sample.body);
    setErrorState(null);
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-800/90 bg-[#0B1220] p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">
              Gemini AI Email Phishing Detector
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Paste suspicious email text below to inspect social engineering tactics, urgency pressure, credential requests, and impersonation cues.
            </p>
          </div>
          <MailWarning
            className="hidden h-6 w-6 shrink-0 text-emerald-400 sm:block"
            aria-hidden="true"
          />
        </div>

        <form onSubmit={handleAnalyze} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="email-subject"
                className="block text-xs font-medium text-slate-300"
              >
                Email Subject (optional)
              </label>
              <input
                id="email-subject"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Action required: Verify your account"
                disabled={isAnalyzing}
                maxLength={300}
                className="mt-1.5 w-full rounded-lg border border-slate-700/90 bg-[#060B14] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-60"
              />
            </div>

            <div>
              <label
                htmlFor="email-sender"
                className="block text-xs font-medium text-slate-300"
              >
                Sender Address (optional)
              </label>
              <input
                id="email-sender"
                type="text"
                value={sender}
                onChange={(e) => setSender(e.target.value)}
                placeholder="e.g. support@example-security.com"
                disabled={isAnalyzing}
                maxLength={300}
                className="mt-1.5 w-full rounded-lg border border-slate-700/90 bg-[#060B14] px-3.5 py-2.5 font-mono text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-60"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="email-body"
                className="block text-xs font-medium text-slate-300"
              >
                Email Content
              </label>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {charCount.toLocaleString()} / 25,000
              </span>
            </div>
            <textarea
              id="email-body"
              rows={9}
              value={emailContent}
              onChange={(e) => setEmailContent(e.target.value)}
              placeholder="Paste the full email message body here..."
              disabled={isAnalyzing}
              maxLength={25000}
              className="mt-1.5 w-full rounded-lg border border-slate-700/90 bg-[#060B14] p-4 text-sm leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-60"
            />
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
              <span>Test samples:</span>
              <button
                type="button"
                disabled={isAnalyzing}
                onClick={() => loadSample(PHISHING_SAMPLE)}
                className="text-orange-400 underline-offset-4 hover:text-orange-300 hover:underline disabled:opacity-50 cursor-pointer"
              >
                Load Phishing Sample
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                disabled={isAnalyzing}
                onClick={() => loadSample(SAFE_SAMPLE)}
                className="text-emerald-400 underline-offset-4 hover:text-emerald-300 hover:underline disabled:opacity-50 cursor-pointer"
              >
                Load Legitimate Sample
              </button>
              {(subject || sender || emailContent) && (
                <>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    disabled={isAnalyzing}
                    onClick={() => {
                      setSubject('');
                      setSender('');
                      setEmailContent('');
                      setErrorState(null);
                    }}
                    className="text-slate-400 hover:text-slate-200 disabled:opacity-50 cursor-pointer"
                  >
                    Clear
                  </button>
                </>
              )}
            </div>

            <button
              type="submit"
              disabled={isAnalyzing || emailContent.trim().length < 15}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-6 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAnalyzing ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{isAnalyzing ? 'Analysing email...' : 'Analyze Email'}</span>
            </button>
          </div>
        </form>

        {errorState && (
          <div
            role="alert"
            className="mt-5 flex flex-col gap-3 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-red-400"
                aria-hidden="true"
              />
              <span>{errorState.message}</span>
            </div>
            {errorState.canRetry && (
              <button
                type="button"
                onClick={() => void runAnalysis()}
                disabled={isAnalyzing}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-400/40 bg-red-500/15 px-3.5 py-2 text-xs font-semibold text-red-100 transition-colors hover:bg-red-500/25 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retry Analysis</span>
              </button>
            )}
          </div>
        )}
      </section>

      {isAnalyzing && (
        <section
          aria-live="polite"
          aria-label="Analysing email progress"
          className="rounded-xl border border-slate-800/90 bg-[#0B1220] p-6"
        >
          <div className="flex items-center gap-3">
            <Loader2
              className="h-5 w-5 shrink-0 animate-spin text-cyan-400"
              aria-hidden="true"
            />
            <div>
              <h3 className="text-base font-semibold text-slate-100">
                Analysing email...
              </h3>
              <p className="text-xs text-slate-400">
                Running single-pass structured Gemini phishing inspection
              </p>
            </div>
          </div>

          <ol className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-800/80 pt-5 sm:grid-cols-3">
            {ANALYSIS_STAGES.map((stage, idx) => {
              const isDone = idx < activeStage;
              const isCurrent = idx === activeStage;
              return (
                <li
                  key={stage}
                  className={`flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs font-medium transition-colors ${
                    isCurrent
                      ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-200'
                      : isDone
                        ? 'border-emerald-500/30 bg-emerald-500/[0.06] text-emerald-300'
                        : 'border-slate-800/80 bg-[#060B14] text-slate-500'
                  }`}
                >
                  {isDone ? (
                    <CheckCircle2
                      className="h-4 w-4 shrink-0 text-emerald-400"
                      aria-hidden="true"
                    />
                  ) : isCurrent ? (
                    <Loader2
                      className="h-4 w-4 shrink-0 animate-spin text-cyan-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <span
                      className="h-2 w-2 shrink-0 rounded-full bg-slate-700"
                      aria-hidden="true"
                    />
                  )}
                  <span>{stage}</span>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {result && !isAnalyzing && (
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
                  Analysis succeeded, but saving to Supabase failed:
                </span>{' '}
                {persistence.warning}
              </div>
            </div>
          )}
          <EmailAnalysisReport analysis={result} />
        </div>
      )}
    </div>
  );
}
