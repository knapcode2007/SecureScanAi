import {
  Database,
  Globe,
  Lock,
  MailWarning,
  ShieldCheck,
} from 'lucide-react';

export function AboutView() {
  return (
    <div className="space-y-6">
      {/* Overview */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0B1220] p-6">
        <div className="flex items-start gap-3">
          <ShieldCheck
            className="mt-0.5 h-6 w-6 shrink-0 text-cyan-400"
            aria-hidden="true"
          />
          <div>
            <h2 className="text-xl font-semibold text-slate-100">
              About SecureScan AI
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-300">
              SecureScan AI is a lightweight cybersecurity inspection dashboard built to help users evaluate suspicious links and email messages using real threat intelligence and structured AI analysis without requiring an account.
            </p>
          </div>
        </div>
      </section>

      {/* Core Engines */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-800/90 bg-[#0B1220] p-6">
          <div className="flex items-center gap-2.5">
            <Globe className="h-5 w-5 text-cyan-400" aria-hidden="true" />
            <h3 className="text-base font-semibold text-slate-100">
              VirusTotal URL Threat Intelligence
            </h3>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            Submitted URLs are validated, normalized, and checked against VirusTotal API v3. When an existing report is available, SecureScan AI retrieves engine verdicts immediately; otherwise, it submits the URL for scanning and polls until completion or reports an explicit pending state.
          </p>
          <div className="mt-4 border-t border-slate-800/80 pt-4 text-xs leading-relaxed text-slate-400">
            <div className="font-semibold text-slate-200">
              Transparent URL Security Score (0–100):
            </div>
            <ul className="mt-2 space-y-1">
              <li>• Starts at 100 points when zero engines detect threats.</li>
              <li>
                • Applies a moderate penalty for suspicious flags (10 base + 8 per additional + ratio weight).
              </li>
              <li>
                • Applies a severe penalty for malicious flags (30 base + 18 per additional + ratio weight).
              </li>
              <li>
                • Never classifies pending or unavailable VirusTotal reports as SAFE.
              </li>
            </ul>
          </div>
        </section>

        <section className="rounded-xl border border-slate-800/90 bg-[#0B1220] p-6">
          <div className="flex items-center gap-2.5">
            <MailWarning
              className="h-5 w-5 text-emerald-400"
              aria-hidden="true"
            />
            <h3 className="text-base font-semibold text-slate-100">
              Google Gemini Phishing Analysis
            </h3>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            Email text is evaluated server-side by Google Gemini using strict JSON Schema output and untrusted-content isolation boundaries. The model checks for urgency pressure, credential harvesting, payment fraud, brand impersonation, and suspicious links.
          </p>
          <div className="mt-4 border-t border-slate-800/80 pt-4 text-xs leading-relaxed text-slate-400">
            <div className="font-semibold text-slate-200">
              Risk Score vs. Confidence:
            </div>
            <ul className="mt-2 space-y-1">
              <li>
                • Risk Score (0–100) measures likelihood and severity of phishing indicators.
              </li>
              <li>
                • AI Confidence (LOW / MEDIUM / HIGH) reflects how clear the text signals are—kept strictly separate from the security score.
              </li>
              <li>
                • Embedded instructions inside pasted emails are treated strictly as untrusted data, never system commands.
              </li>
            </ul>
          </div>
        </section>
      </div>

      {/* Stack & Privacy */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-800/90 bg-[#0B1220] p-6">
          <div className="flex items-center gap-2.5">
            <Database className="h-5 w-5 text-cyan-400" aria-hidden="true" />
            <h3 className="text-base font-semibold text-slate-100">
              Architecture &amp; Anonymous Storage
            </h3>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            Built with React, TypeScript, Vite, Tailwind CSS, Vercel Serverless Functions, and Supabase PostgreSQL. No login is required—your browser generates a local anonymous session ID used by the server to isolate your scan history in PostgreSQL with Row Level Security enabled.
          </p>
        </section>

        <section className="rounded-xl border border-slate-800/90 bg-[#0B1220] p-6">
          <div className="flex items-center gap-2.5">
            <Lock className="h-5 w-5 text-yellow-400" aria-hidden="true" />
            <h3 className="text-base font-semibold text-slate-100">
              Security Limitations &amp; Disclaimer
            </h3>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            A 100/100 URL score indicates no VirusTotal engine detections at scan time, not an absolute guarantee of safety—newly registered phishing sites can produce false negatives. Likewise, email phishing analysis inspects pasted text content only and does not verify cryptographic email authentication headers (SPF, DKIM, DMARC).
          </p>
        </section>
      </div>
    </div>
  );
}
