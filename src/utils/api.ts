import type {
  EmailAnalysisResult,
  HistorySummary,
  PersistenceStatus,
  ScanClassification,
  ScanHistoryRecord,
  UrlScanResult,
} from '../types/scanner';

export class ApiClientError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function parseApiResponse<T>(response: Response): Promise<T> {
  const text = await response.text();
  let json: Record<string, unknown> = {};
  if (text) {
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new ApiClientError(
        response.status,
        'INVALID_SERVER_RESPONSE',
        'Received an unexpected response format from the server.',
      );
    }
  }

  if (!response.ok || json.ok === false) {
    const errObj = json.error as Record<string, unknown> | undefined;
    const message =
      typeof errObj?.message === 'string'
        ? errObj.message
        : `Request failed with status ${response.status}.`;
    const code =
      typeof errObj?.code === 'string' ? errObj.code : 'REQUEST_FAILED';
    throw new ApiClientError(response.status, code, message);
  }

  return json as T;
}

export async function scanUrlRequest(params: {
  url: string;
  sessionId: string;
  analysisId?: string;
}): Promise<{ scan: UrlScanResult; persistence: PersistenceStatus }> {
  const response = await fetch('/api/scan-url', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-session-id': params.sessionId,
    },
    body: JSON.stringify(params),
  });
  return parseApiResponse<{
    ok: true;
    scan: UrlScanResult;
    persistence: PersistenceStatus;
  }>(response);
}

export async function analyzeEmailRequest(params: {
  emailContent: string;
  subject?: string;
  sender?: string;
  sessionId: string;
}): Promise<{ analysis: EmailAnalysisResult; persistence: PersistenceStatus }> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 27_000);

  try {
    const response = await fetch('/api/analyze-email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-session-id': params.sessionId,
      },
      body: JSON.stringify(params),
      signal: controller.signal,
    });
    return await parseApiResponse<{
      ok: true;
      analysis: EmailAnalysisResult;
      persistence: PersistenceStatus;
    }>(response);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiClientError(
        504,
        'REQUEST_TIMEOUT',
        'Email analysis timed out after 27 seconds. Please retry.',
      );
    }
    throw err;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function fetchHistoryRequest(params: {
  sessionId: string;
  type?: 'ALL' | 'URL' | 'EMAIL';
  classification?: 'ALL' | ScanClassification;
  search?: string;
}): Promise<{
  configured: boolean;
  records: ScanHistoryRecord[];
  summary: HistorySummary;
  warning?: string;
}> {
  const qs = new URLSearchParams({ sessionId: params.sessionId });
  if (params.type && params.type !== 'ALL') qs.set('type', params.type);
  if (params.classification && params.classification !== 'ALL') {
    qs.set('classification', params.classification);
  }
  if (params.search && params.search.trim()) {
    qs.set('search', params.search.trim());
  }

  const response = await fetch(`/api/history?${qs.toString()}`, {
    method: 'GET',
    headers: {
      'x-session-id': params.sessionId,
    },
  });

  return parseApiResponse<{
    ok: true;
    configured: boolean;
    records: ScanHistoryRecord[];
    summary: HistorySummary;
    warning?: string;
  }>(response);
}

export async function deleteHistoryRequest(params: {
  sessionId: string;
  id?: string;
}): Promise<{ deletedCount: number }> {
  const response = await fetch('/api/delete-history', {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      'x-session-id': params.sessionId,
    },
    body: JSON.stringify(params),
  });

  return parseApiResponse<{ ok: true; deletedCount: number }>(response);
}
