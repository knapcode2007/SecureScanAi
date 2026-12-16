# SecureScan AI   link: https://securescanai-alpha.vercel.app/

AI-powered cybersecurity dashboard for scanning suspicious URLs via **VirusTotal** and analyzing potential phishing emails via **Google Gemini**, with anonymous session-scoped scan history persisted in **Supabase PostgreSQL**.

## Features

- **Dashboard Overview**: Live metrics for total scans, safe/suspicious/malicious URLs, phishing emails detected, risk distribution, and recent scan activity.
- **URL Security Scanner (VirusTotal API v3)**: Normalizes and validates URLs, checks existing VirusTotal reputation, submits new URLs when unindexed, polls pending analyses, computes a transparent 0–100 security score, and breaks down engine detections.
- **Email Phishing Detector (Google Gemini API)**: Evaluates pasted email text with structured JSON output (`classification`, `risk_score`, `confidence`, `phishing_indicators`, `explanation`, `recommended_actions`) while isolating untrusted email content from system instructions.
- **Scan History (Supabase PostgreSQL)**: Anonymous browser session IDs (`localStorage`) keep each user's scan history private without requiring login or signup. Supports search, type/classification filtering, detailed modal/drawer inspection, single-entry deletion, and full session history clearing.

## Tech Stack

- **Frontend**: React, TypeScript, Vite, Tailwind CSS, Lucide React
- **Backend**: Vercel Serverless Functions (`/api/*.ts`, Node.js + TypeScript)
- **Database**: Supabase PostgreSQL (`@supabase/supabase-js`)
- **Threat Intelligence & AI**: VirusTotal API v3 & Google Gemini (`@google/genai`)

## Project Structure

```text
├── api/
│   ├── _lib/
│   │   ├── gemini.ts        # Gemini phishing analysis & structured validation
│   │   ├── http.ts          # Rate limiting, session validation, error helpers
│   │   ├── supabase.ts      # Server-only Supabase client & queries
│   │   └── virustotal.ts    # VirusTotal v3 client & transparent URL scoring
│   ├── analyze-email.ts     # POST /api/analyze-email
│   ├── delete-history.ts    # DELETE /api/delete-history
│   ├── history.ts           # GET /api/history
│   └── scan-url.ts          # POST /api/scan-url
├── src/
│   ├── components/          # Modular dashboard, scanners, score card, history UI
│   ├── types/               # Frontend TypeScript interfaces
│   └── utils/               # Anonymous session helper & API client
├── supabase/migrations/
│   └── 001_create_scan_history.sql
├── server.ts                # Local/preview Express + Vite wrapper for /api/*
├── vercel.json              # Vercel SPA + serverless routing
└── .env.example             # Required environment variables template
```

## 1. Supabase Setup

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** in your Supabase Dashboard.
3. Copy and run the contents of `supabase/migrations/001_create_scan_history.sql`.
4. Go to **Project Settings > API** and copy:
   - **Project URL** (`SUPABASE_URL`)
   - **service_role** key (`SUPABASE_SERVICE_ROLE_KEY`) — keep this strictly server-side.

## 2. Environment Variables

Copy `.env.example` to `.env` for local development (never commit `.env`):

```bash
cp .env.example .env
```

Required variables:

| Variable | Description |
| --- | --- |
| `VIRUSTOTAL_API_KEY` | Free or standard VirusTotal API key from virustotal.com |
| `GEMINI_API_KEY` | Google Gemini API key from Google AI Studio |
| `SUPABASE_URL` | Your Supabase project URL (`https://<id>.supabase.co`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Your Supabase `service_role` key (server-side only) |

## 3. Local Development

```bash
npm install
npm run dev
```

The app runs on `http://localhost:3000`.

## 4. Deploy to Vercel

1. Push this repository to GitHub.
2. Import the repository in [vercel.com](https://vercel.com).
3. Keep the default Vite preset (`npm run build`, output directory `dist`).
4. In **Project Settings > Environment Variables**, add:
   - `VIRUSTOTAL_API_KEY`
   - `GEMINI_API_KEY`
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
5. Click **Deploy**. Vercel automatically deploys `/api/*.ts` as serverless functions.
