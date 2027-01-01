/**
 * BridgeClient — thin RESO Web API transport for Bridge Interactive
 * (bridgedataoutput.com), the official RESO endpoint for FMLS.
 *
 * This module is transport-only: it builds URLs, adds auth, retries on
 * 429/5xx, and returns parsed JSON. It does NOT touch Supabase and does
 * NOT know about Percho's normalized shape (see reso-types.ts).
 *
 * Auth: Bridge server-token, header `Authorization: Bearer <token>`.
 * The token identifies both the caller and which dataset(s) they can
 * read; we still pass a datasetId in the path per Bridge's URL scheme.
 *
 * Rate limits: Bridge documents ~200 req/min per token on the standard
 * plan. We handle 429 via Retry-After (seconds) with exponential
 * fallback if the header is missing, capped at 5 attempts total.
 */

import { type FeedAllowance, allowanceIn } from './feed-allowance';
import type { ODataFilter, ResoMedia, ResoProperty } from './reso-types';

interface BridgeConfig {
  serverToken: string;
  datasetId: string;
  baseUrl: string;
  timeoutMs: number;
}

interface ODataListResponse<T> {
  '@odata.context'?: string;
  '@odata.nextLink'?: string;
  '@odata.count'?: number;
  value: T[];
}

export class BridgeConfigError extends Error {}
export class BridgeApiError extends Error {
  public readonly status: number;
  public readonly requestId: string;
  constructor(message: string, status: number, requestId: string) {
    super(message);
    this.status = status;
    this.requestId = requestId;
  }
}

const DEFAULT_BASE_URL = 'https://api.bridgedataoutput.com/api/v2';
const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_ATTEMPTS = 5;

function readConfig(): BridgeConfig {
  const serverToken = process.env.BRIDGE_SERVER_TOKEN;
  const datasetId = process.env.BRIDGE_DATASET_ID;
  if (!serverToken) throw new BridgeConfigError('BRIDGE_SERVER_TOKEN is not set');
  if (!datasetId) throw new BridgeConfigError('BRIDGE_DATASET_ID is not set');
  return {
    serverToken,
    datasetId,
    baseUrl: process.env.BRIDGE_BASE_URL || DEFAULT_BASE_URL,
    timeoutMs: DEFAULT_TIMEOUT_MS,
  };
}

/** Public helper — lets callers avoid throwing before any API call. */
export function hasBridgeCredentials(): boolean {
  return Boolean(process.env.BRIDGE_SERVER_TOKEN && process.env.BRIDGE_DATASET_ID);
}

/**
 * Escape a string literal for OData `eq 'value'` comparisons per OData
 * v4: single quotes are doubled. No other escaping is required for
 * ASCII string filters.
 */
export function odataEscape(v: string): string {
  return v.replace(/'/g, "''");
}

function newRequestId(): string {
  // Short, log-friendly. Not cryptographic.
  return Math.random().toString(36).slice(2, 10);
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export class BridgeClient {
  private readonly config: BridgeConfig;
  /** What the feed's last answer said is left of the hour; a batch waits by it. */
  allowance: FeedAllowance | null = null;

  constructor(config?: Partial<BridgeConfig>) {
    const base = readConfig();
    this.config = { ...base, ...config };
  }

  /**
   * "Authenticate" is a no-op for server-token auth (Bridge has no
   * OAuth handshake for server tokens). Kept as a method so callers can
   * treat auth uniformly and so we can add a token-probe request later.
   */
  authenticate(): Promise<void> {
    if (!this.config.serverToken) {
      throw new BridgeConfigError('BRIDGE_SERVER_TOKEN is not set');
    }
    return Promise.resolve();
  }

  async listProperties(
    filter?: ODataFilter,
    top = 100,
    skip = 0,
    orderby?: string,
  ): Promise<ODataListResponse<ResoProperty>> {
    const params = new URLSearchParams();
    if (filter?.raw) params.set('$filter', filter.raw);
    if (orderby) params.set('$orderby', orderby);
    params.set('$top', String(top));
    params.set('$skip', String(skip));
    return this.get<ODataListResponse<ResoProperty>>(
      `/OData/${this.config.datasetId}/Property`,
      params,
    );
  }

  /** A few rows a filter matches, carrying only the named fields (phase981: one house by its address). */
  async findProperties<T>(
    filter: ODataFilter,
    select: readonly string[],
    top = 5,
    orderby?: string,
  ): Promise<T[]> {
    const params = new URLSearchParams();
    params.set('$filter', filter.raw);
    params.set('$select', select.join(','));
    params.set('$top', String(top));
    if (orderby) params.set('$orderby', orderby);
    const res = await this.get<ODataListResponse<T>>(
      `/OData/${this.config.datasetId}/Property`,
      params,
    );
    return res.value;
  }

  async getProperty(listingKey: string): Promise<ResoProperty | null> {
    const filter: ODataFilter = { raw: `ListingKey eq '${odataEscape(listingKey)}'` };
    const res = await this.listProperties(filter, 1, 0);
    return res.value[0] ?? null;
  }

  /**
   * Up to 200 whole listings by their keys in one request (measured
   * 2027-01-01: 100 in 0.3 s). One the feed no longer has is simply not
   * there; a short answer throws, so it is never read as homes that are gone.
   */
  async getPropertiesByKeys(listingKeys: readonly string[]): Promise<ResoProperty[]> {
    const keys = listingKeys.map((k) => `'${odataEscape(k)}'`).join(',');
    const res = await this.listProperties({ raw: `ListingKey in (${keys})` }, 200, 0);
    const expected = res['@odata.count'];
    if (expected !== undefined && res.value.length !== expected) {
      throw new BridgeApiError(
        `Bridge returned ${res.value.length} of ${expected} rows`,
        0,
        'keys',
      );
    }
    return res.value;
  }

  async getMedia(listingKey: string): Promise<ResoMedia[]> {
    const params = new URLSearchParams();
    params.set('$filter', `ResourceRecordKey eq '${odataEscape(listingKey)}'`);
    params.set('$top', '100');
    const res = await this.get<ODataListResponse<ResoMedia>>(
      `/OData/${this.config.datasetId}/Media`,
      params,
    );
    return res.value;
  }

  /**
   * Address search. Bridge's dataset uses discrete street fields — we
   * combine them with `and`. City/state/zip are filtered too when
   * provided (they are cheap and dramatically reduce false positives on
   * common street names). All comparisons are exact — Bridge does not
   * reliably support case-insensitive OData functions across datasets.
   */
  async searchByAddress(
    streetNumber: string,
    streetName: string,
    city: string,
    state: string,
    zip: string,
  ): Promise<ResoProperty[]> {
    const parts: string[] = [
      `StreetNumber eq '${odataEscape(streetNumber)}'`,
      `StreetName eq '${odataEscape(streetName)}'`,
    ];
    if (city) parts.push(`City eq '${odataEscape(city)}'`);
    if (state) parts.push(`StateOrProvince eq '${odataEscape(state)}'`);
    if (zip) parts.push(`PostalCode eq '${odataEscape(zip)}'`);
    const filter: ODataFilter = { raw: parts.join(' and ') };
    const res = await this.listProperties(filter, 5, 0);
    return res.value;
  }

  /**
   * Every row a filter matches, carrying only the named fields — for counting
   * over many thousands of listings, where the full 295-field record is ~40×
   * the bytes. Pages are the feed's maximum (200) and are walked by its own
   * `@odata.nextLink`. Throws if the feed hands back fewer rows than it
   * counted: a short read would be summed as if it were whole.
   *
   * `beforeRequest` is awaited ahead of every page, so a caller running
   * several of these at once can keep the total under the feed's burst limit
   * (334 requests a minute, measured 2026-12-04).
   */
  async selectProperties<T>(
    filter: ODataFilter,
    select: readonly string[],
    beforeRequest?: () => Promise<void>,
  ): Promise<T[]> {
    const params = new URLSearchParams();
    params.set('$filter', filter.raw);
    params.set('$select', select.join(','));
    params.set('$orderby', 'ListingKey');
    params.set('$top', '200');
    return this.walk<T>(
      `${this.config.baseUrl}/OData/${this.config.datasetId}/Property?${params.toString()}`,
      beforeRequest,
    );
  }

  /** Every page from `first` on, by the feed's own link to the next. */
  private async walk<T>(first: string, beforeRequest?: () => Promise<void>): Promise<T[]> {
    let url: string | undefined = first;
    const rows: T[] = [];
    let expected: number | undefined;
    while (url) {
      await beforeRequest?.();
      const page: ODataListResponse<T> = await this.getUrl<ODataListResponse<T>>(url);
      expected = page['@odata.count'] ?? expected;
      rows.push(...page.value);
      url = page['@odata.nextLink'];
    }
    if (expected !== undefined && rows.length !== expected) {
      throw new BridgeApiError(`Bridge returned ${rows.length} of ${expected} rows`, 0, 'paged');
    }
    return rows;
  }

  /**
   * `selectProperties` through the feed's bulk door, 2,000 rows a page where
   * that has 200 (measured 2026-12-31): for a read of every sale since 2012,
   * 600 requests and not 6,000. It takes no `$orderby`; the rows come in the
   * feed's own order. Counted and checked the same way.
   */
  async replicateProperties<T>(
    filter: ODataFilter,
    select: readonly string[],
    beforeRequest?: () => Promise<void>,
  ): Promise<T[]> {
    const params = new URLSearchParams();
    params.set('$filter', filter.raw);
    params.set('$select', select.join(','));
    params.set('$top', '2000');
    return this.walk<T>(
      `${this.config.baseUrl}/OData/${this.config.datasetId}/Property/replication?${params.toString()}`,
      beforeRequest,
    );
  }

  private get<T>(pathname: string, params: URLSearchParams): Promise<T> {
    return this.getUrl<T>(`${this.config.baseUrl}${pathname}?${params.toString()}`);
  }

  private async getUrl<T>(url: string): Promise<T> {
    const requestId = newRequestId();

    let attempt = 0;
    let lastError: unknown = null;

    while (attempt < MAX_ATTEMPTS) {
      attempt += 1;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);

      try {
        const res = await fetch(url, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${this.config.serverToken}`,
            Accept: 'application/json',
          },
          signal: controller.signal,
        });
        clearTimeout(timer);
        this.allowance = allowanceIn(res.headers) ?? this.allowance;

        if (res.status === 429 || (res.status >= 500 && res.status < 600)) {
          const retryAfterHdr = res.headers.get('retry-after');
          const retryAfter = retryAfterHdr === null ? Number.NaN : Number(retryAfterHdr);
          const waitMs =
            Number.isFinite(retryAfter) && retryAfter >= 0
              ? retryAfter * 1000
              : Math.min(30_000, 2 ** attempt * 500);
          console.error(
            `[bridge] retryable status=${res.status} attempt=${attempt} wait=${waitMs}ms rid=${requestId}`,
          );
          if (attempt >= MAX_ATTEMPTS) {
            throw new BridgeApiError(
              `Bridge ${res.status} after ${attempt} attempts`,
              res.status,
              requestId,
            );
          }
          await sleep(waitMs);
          continue;
        }

        if (!res.ok) {
          const body = await res.text().catch(() => '');
          console.error(
            `[bridge] non-retryable status=${res.status} rid=${requestId} body=${body.slice(0, 200)}`,
          );
          throw new BridgeApiError(`Bridge ${res.status}`, res.status, requestId);
        }

        return (await res.json()) as T;
      } catch (err) {
        clearTimeout(timer);
        lastError = err;
        if (err instanceof BridgeApiError) throw err;
        // Network / abort — retry with backoff.
        console.error(
          `[bridge] fetch error attempt=${attempt} rid=${requestId} err=${(err as Error).message}`,
        );
        if (attempt >= MAX_ATTEMPTS) break;
        await sleep(Math.min(30_000, 2 ** attempt * 500));
      }
    }

    throw new BridgeApiError(
      `Bridge request failed: ${(lastError as Error)?.message ?? 'unknown'}`,
      0,
      requestId,
    );
  }
}
