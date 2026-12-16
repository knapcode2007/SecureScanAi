-- SecureScan AI — Supabase PostgreSQL Schema & Security Setup
-- Matches the scan_history table schema and locks down public/anon access
-- while ensuring the server-side service_role has required privileges.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.scan_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scan_type TEXT NOT NULL CHECK (scan_type IN ('URL', 'EMAIL')),
  target TEXT,
  sender TEXT,
  subject TEXT,
  verdict TEXT,
  risk_score INTEGER CHECK (risk_score >= 0 AND risk_score <= 100),
  security_score INTEGER CHECK (security_score >= 0 AND security_score <= 100),
  detection_stats JSONB,
  indicators JSONB,
  explanation TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for fast newest-first retrieval and type filtering
CREATE INDEX IF NOT EXISTS idx_scan_history_created_at
  ON public.scan_history (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_scan_history_scan_type
  ON public.scan_history (scan_type, created_at DESC);

-- Enable Row Level Security and block unrestricted public/anon access
ALTER TABLE public.scan_history ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.scan_history FROM anon, authenticated;

-- Grant privileges exclusively to service_role (used only by server-side API routes)
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON TABLE public.scan_history TO service_role;
