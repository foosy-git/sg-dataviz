/**
 * Single entry point for all server-side calls to data.gov.sg.
 *
 * - Always attaches the API key (AGENTS.md §5D) when DATAGOV_API_KEY is set.
 * - Opts every request into the Next.js Data Cache via `next.revalidate`, so
 *   pages marked `force-dynamic` no longer hit data.gov.sg on every page view.
 * - Applies a timeout and retries 429 / 5xx responses with exponential backoff.
 *
 * Server-only: never import this from a client component (it reads the API key).
 */

export const DATASTORE_SEARCH_URL = 'https://data.gov.sg/api/action/datastore_search';
export const OPEN_API_BASE = 'https://api-open.data.gov.sg/v1/public/api';

/** Common revalidation windows (seconds). */
export const REVALIDATE = {
  hourly: 3600,
  daily: 86400,
  fifteenMinutes: 900,
} as const;

export function dataGovHeaders(): Record<string, string> {
  const key = process.env.DATAGOV_API_KEY?.trim();
  if (!key) return {};
  // `api-key` is what the legacy datastore endpoint expects; `x-api-key` is used
  // by the api-open v1 endpoints. Sending both is harmless.
  return { 'api-key': key, 'x-api-key': key };
}

export interface DataGovFetchOptions {
  /** Seconds to keep the response in the Next.js Data Cache. Default: 1 hour. */
  revalidate?: number | false;
  /** Per-attempt timeout in ms. Default: 10s. */
  timeoutMs?: number;
  /** Number of retries for 429 / 5xx / network errors. Default: 2. */
  retries?: number;
  /** Bypass the Next.js Data Cache entirely (e.g. responses > 2 MB or live data). */
  noStore?: boolean;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Fetch JSON from any data.gov.sg endpoint. Returns `null` on failure instead
 * of throwing, so callers can render graceful fallbacks.
 */
export async function dataGovFetchJson<T = unknown>(
  url: string,
  { revalidate = REVALIDATE.hourly, timeoutMs = 10_000, retries = 2, noStore = false }: DataGovFetchOptions = {}
): Promise<T | null> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: dataGovHeaders(),
        signal: AbortSignal.timeout(timeoutMs),
        ...(noStore ? { cache: 'no-store' as const } : { next: { revalidate } }),
      });

      if (res.ok) return (await res.json()) as T;

      const retryable = res.status === 429 || res.status >= 500;
      if (!retryable || attempt === retries) {
        console.warn(`[data.gov.sg] ${res.status} for ${url}`);
        return null;
      }
      const retryAfter = Number(res.headers.get('retry-after'));
      await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 500 * 2 ** attempt);
    } catch (err) {
      if (attempt === retries) {
        console.warn(`[data.gov.sg] request failed for ${url}:`, err);
        return null;
      }
      await sleep(500 * 2 ** attempt);
    }
  }
  return null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface DatastoreResult<R = any> {
  success: boolean;
  result?: { records: R[]; total?: number; fields?: { id: string; type: string }[] };
}

/** Build a datastore_search URL for a resource ID with optional query params. */
export function datastoreUrl(resourceId: string, params: Record<string, string | number> = {}): string {
  const qs = new URLSearchParams({ resource_id: resourceId });
  for (const [k, v] of Object.entries(params)) qs.set(k, String(v));
  return `${DATASTORE_SEARCH_URL}?${qs.toString()}`;
}

/**
 * Convenience wrapper for the datastore_search endpoint. Returns the raw
 * response (with `success` + `result.records`) or `null`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function fetchDatastore<R = any>(
  resourceId: string,
  params: Record<string, string | number> = {},
  options?: DataGovFetchOptions
): Promise<DatastoreResult<R> | null> {
  const json = await dataGovFetchJson<DatastoreResult<R>>(datastoreUrl(resourceId, params), options);
  return json?.success ? json : null;
}

/** Same as fetchDatastore but returns just the records array (empty on failure). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function fetchDatastoreRecords<R = any>(
  resourceId: string,
  params: Record<string, string | number> = {},
  options?: DataGovFetchOptions
): Promise<R[]> {
  const json = await fetchDatastore<R>(resourceId, params, options);
  return json?.result?.records ?? [];
}

/**
 * Download a full dataset as CSV text via the initiate-download / poll-download
 * flow. Bypasses the Data Cache (files are far larger than its 2 MB limit).
 */
export async function downloadDatasetCsv(datasetId: string, { timeoutMs = 90_000 } = {}): Promise<string | null> {
  const deadline = Date.now() + timeoutMs;
  type DownloadResp = { code: number; data?: { url?: string; status?: string } };

  const initiated = await dataGovFetchJson<DownloadResp>(
    `${OPEN_API_BASE}/datasets/${datasetId}/initiate-download`,
    { noStore: true, timeoutMs: 15_000 }
  );
  let fileUrl = initiated?.data?.url;

  while (!fileUrl && Date.now() < deadline) {
    await sleep(2000);
    const polled = await dataGovFetchJson<DownloadResp>(
      `${OPEN_API_BASE}/datasets/${datasetId}/poll-download`,
      { noStore: true, timeoutMs: 15_000 }
    );
    if (polled?.data?.status === 'DOWNLOAD_SUCCESS' && polled.data.url) fileUrl = polled.data.url;
  }
  if (!fileUrl) {
    console.warn(`[data.gov.sg] download for ${datasetId} did not become ready in time`);
    return null;
  }

  try {
    // Pre-signed S3 URL: no API key header needed.
    const res = await fetch(fileUrl, {
      cache: 'no-store',
      signal: AbortSignal.timeout(Math.max(10_000, deadline - Date.now())),
    });
    if (!res.ok) {
      console.warn(`[data.gov.sg] CSV download for ${datasetId} returned ${res.status}`);
      return null;
    }
    return await res.text();
  } catch (err) {
    console.warn(`[data.gov.sg] CSV download for ${datasetId} failed:`, err);
    return null;
  }
}
