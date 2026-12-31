/**
 * Cloudflare Stream API wrapper.
 *
 * All calls require `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_STREAM_API_TOKEN`.
 * Never call from the browser — these env vars are server-only.
 */

const CF_API_BASE = 'https://api.cloudflare.com/client/v4';

function authHeaders(): HeadersInit {
  const token = process.env.CLOUDFLARE_STREAM_API_TOKEN;
  if (!token) throw new Error('CLOUDFLARE_STREAM_API_TOKEN not set');
  return { Authorization: `Bearer ${token}` };
}

function accountId(): string {
  const id = process.env.CLOUDFLARE_ACCOUNT_ID;
  if (!id) throw new Error('CLOUDFLARE_ACCOUNT_ID not set');
  return id;
}

/**
 * Create a TUS direct upload URL.
 *
 * The browser uses tus-js-client to upload directly to Cloudflare; the
 * server never sees the video bytes.
 *
 * @param uploadLength - file size in bytes (TUS Upload-Length header)
 * @param maxDurationSeconds - cap on video duration (cost guard); default 600s (10min)
 */
export async function createDirectUpload(opts: {
  uploadLength: number;
  maxDurationSeconds?: number;
  meta?: Record<string, string>;
}): Promise<{ uploadUrl: string; videoId: string }> {
  const meta = {
    maxDurationSeconds: String(opts.maxDurationSeconds ?? 600),
    ...opts.meta,
  };
  const uploadMetadata = Object.entries(meta)
    .map(([k, v]) => `${k} ${Buffer.from(v).toString('base64')}`)
    .join(',');

  const res = await fetch(`${CF_API_BASE}/accounts/${accountId()}/stream?direct_user=true`, {
    method: 'POST',
    headers: {
      ...authHeaders(),
      'Tus-Resumable': '1.0.0',
      'Upload-Length': String(opts.uploadLength),
      'Upload-Metadata': uploadMetadata,
    },
  });

  if (!res.ok) {
    throw new Error(`Cloudflare Stream create upload failed: ${res.status} ${await res.text()}`);
  }

  const videoId = res.headers.get('stream-media-id');
  const uploadUrl = res.headers.get('location');
  if (!videoId || !uploadUrl) {
    throw new Error('Cloudflare Stream did not return videoId or uploadUrl');
  }
  return { videoId, uploadUrl };
}

/**
 * Create a one-shot direct upload URL: the client POSTs the whole file to it
 * as multipart/form-data (field `file`). Cloudflare takes up to 200 MB this
 * way. The iOS app uses it (phase426) because a phone's file-upload API
 * sends one request from disk, which TUS's chunked PATCHes do not fit.
 */
export async function createBasicDirectUpload(opts: {
  maxDurationSeconds: number;
  meta?: Record<string, string>;
}): Promise<{ uploadUrl: string; videoId: string }> {
  const res = await fetch(`${CF_API_BASE}/accounts/${accountId()}/stream/direct_upload`, {
    method: 'POST',
    headers: { ...authHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ maxDurationSeconds: opts.maxDurationSeconds, meta: opts.meta }),
  });
  if (!res.ok) {
    throw new Error(`Cloudflare Stream direct_upload failed: ${res.status} ${await res.text()}`);
  }
  const json = (await res.json()) as { result?: { uploadURL?: string; uid?: string } };
  const uploadUrl = json.result?.uploadURL;
  const videoId = json.result?.uid;
  if (!uploadUrl || !videoId) throw new Error('Cloudflare Stream did not return uploadURL or uid');
  return { uploadUrl, videoId };
}

/**
 * HLS playback URL for hls.js / video.js.
 *
 * Requires the customer subdomain — exposed publicly via
 * NEXT_PUBLIC_CLOUDFLARE_STREAM_CUSTOMER_SUBDOMAIN.
 */
export function hlsUrl(videoId: string): string {
  return `https://${streamHost()}/${videoId}/manifest/video.m3u8`;
}

export function thumbnailUrl(videoId: string): string {
  return `https://${streamHost()}/${videoId}/thumbnails/thumbnail.jpg`;
}

/**
 * Resolve the Cloudflare Stream host from env. Accepts either the bare
 * subdomain (`customer-xxx`) or the full host (`customer-xxx.cloudflarestream.com`)
 * — both formats appear in the wild depending on where the value was copied
 * from in the Cloudflare dashboard.
 */
export function streamIframeUrl(videoId: string): string {
  return `https://${streamHost()}/${videoId}/iframe`;
}

function streamHost(): string {
  const raw = process.env.NEXT_PUBLIC_CLOUDFLARE_STREAM_CUSTOMER_SUBDOMAIN;
  if (!raw) throw new Error('NEXT_PUBLIC_CLOUDFLARE_STREAM_CUSTOMER_SUBDOMAIN not set');
  const trimmed = raw
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/\/$/, '');
  return trimmed.endsWith('.cloudflarestream.com') ? trimmed : `${trimmed}.cloudflarestream.com`;
}

/** A Stream download as its API reports it (`result.default`). */
export function downloadState(json: unknown): { url: string | null; percent: number } {
  const d = (json as { result?: { default?: Record<string, unknown> } } | null)?.result?.default;
  const ready = d?.status === 'ready' && typeof d.url === 'string';
  const percent = typeof d?.percentComplete === 'number' ? d.percentComplete : 0;
  return {
    url: ready ? (d.url as string) : null,
    percent: ready ? 100 : Math.max(0, Math.min(99, Math.round(percent))),
  };
}

/**
 * The video as an MP4 file (Stream's downloads API). The POST is idempotent:
 * it starts the file being made, or answers with the one already there —
 * `url` is null until it is ready, so the caller asks again.
 *
 * Making and keeping the file is free; each download is billed as that
 * film's minutes delivered, like a play.
 */
export async function requestDownload(
  videoId: string,
): Promise<{ url: string | null; percent: number }> {
  const res = await fetch(`${CF_API_BASE}/accounts/${accountId()}/stream/${videoId}/downloads`, {
    method: 'POST',
    headers: authHeaders(),
  });
  if (!res.ok) {
    throw new Error(`Cloudflare Stream download failed: ${res.status} ${await res.text()}`);
  }
  return downloadState(await res.json());
}

/**
 * Take the MP4 away again (phase1627). The video itself stays and plays on.
 * The file `requestDownload` has made is public, to anyone who knows the
 * video's id, and every page that plays the film names it: left there, it is
 * the film without Percho's mark. A 404 is a video that has none.
 */
export async function deleteDownload(videoId: string): Promise<void> {
  const res = await fetch(`${CF_API_BASE}/accounts/${accountId()}/stream/${videoId}/downloads`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  if (!res.ok && res.status !== 404) {
    throw new Error(`Cloudflare Stream download not deleted: ${res.status} ${await res.text()}`);
  }
}

/**
 * Verify a Cloudflare Stream webhook signature.
 *
 * Header format:  `time=1234567890,sig1=hexhmac`
 * Signature is HMAC-SHA256 over `${time}.${rawBody}` with the webhook secret.
 *
 * Raw body is required — JSON.stringify(parsed) won't reproduce the signed bytes.
 */
export async function verifyWebhookSignature(opts: {
  rawBody: string;
  signatureHeader: string | null;
  toleranceSec?: number;
}): Promise<boolean> {
  const { rawBody, signatureHeader } = opts;
  const tolerance = opts.toleranceSec ?? 300;
  if (!signatureHeader) return false;

  const secret = process.env.CLOUDFLARE_STREAM_WEBHOOK_SECRET;
  if (!secret) throw new Error('CLOUDFLARE_STREAM_WEBHOOK_SECRET not set');

  const parts = Object.fromEntries(
    signatureHeader.split(',').map((kv) => {
      const i = kv.indexOf('=');
      return [kv.slice(0, i), kv.slice(i + 1)];
    }),
  );
  const time = parts.time;
  const sig = parts.sig1;
  if (!time || !sig) return false;

  const skew = Math.abs(Math.floor(Date.now() / 1000) - Number(time));
  if (skew > tolerance) return false;

  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const expectedBuf = await crypto.subtle.sign('HMAC', key, enc.encode(`${time}.${rawBody}`));
  const expected = Array.from(new Uint8Array(expectedBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  // Constant-time compare
  if (expected.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Whether a direct upload's file reached Stream, from the video's state.
 * `pendingupload` is a target nothing was sent to; `error` is a file Stream
 * could not use — both need sending again.
 */
export function uploadArrived(state: string | null | undefined): boolean {
  return state === 'queued' || state === 'inprogress' || state === 'ready';
}

/** One video's state (`pendingupload`, `queued`, `inprogress`, `ready`, `error`), or null when Stream has none by that id. */
export async function videoState(uid: string): Promise<string | null> {
  const res = await fetch(`${CF_API_BASE}/accounts/${accountId()}/stream/${uid}`, {
    headers: authHeaders(),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Cloudflare Stream video failed: ${res.status}`);
  const json = (await res.json()) as { result?: { status?: { state?: string } } };
  return json.result?.status?.state ?? null;
}

/**
 * Every video in the account. Stream's list endpoint caps at 1000 per call and
 * pages by `created` — `asc=false` plus `before` walks backwards from newest.
 */
export async function listVideos(): Promise<
  Array<{
    uid: string;
    created: string;
    duration: number | null;
    status: { state: string };
    /** What the uploader said about it; the render worker stamps `scope` on its own. */
    meta?: Record<string, unknown> | null;
  }>
> {
  type Video = {
    uid: string;
    created: string;
    duration: number | null;
    status: { state: string };
    meta?: Record<string, unknown> | null;
  };
  const out: Video[] = [];
  let before: string | undefined;
  // 20 pages of 1000 is far beyond anything this account will hold; the bound
  // exists so a malformed cursor cannot spin forever.
  for (let page = 0; page < 20; page += 1) {
    const qs = new URLSearchParams({ limit: '1000', asc: 'false' });
    if (before) qs.set('before', before);
    const res = await fetch(`${CF_API_BASE}/accounts/${accountId()}/stream?${qs}`, {
      headers: authHeaders(),
    });
    if (!res.ok) {
      throw new Error(`Cloudflare Stream list failed: ${res.status} ${await res.text()}`);
    }
    const body = (await res.json()) as { result: Video[] };
    const batch = body.result ?? [];
    out.push(...batch);
    if (batch.length < 1000) break;
    before = batch[batch.length - 1]?.created;
    if (!before) break;
  }
  return out;
}

/** Minutes of video kept on Stream, and how many the account may keep. */
export async function streamStorage(): Promise<{ usedMin: number; limitMin: number }> {
  const res = await fetch(`${CF_API_BASE}/accounts/${accountId()}/stream/storage-usage`, {
    headers: authHeaders(),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Cloudflare Stream storage failed: ${res.status}`);
  const { result } = (await res.json()) as {
    result: { totalStorageMinutes: number; totalStorageMinutesLimit: number };
  };
  return { usedMin: result.totalStorageMinutes, limitMin: result.totalStorageMinutesLimit };
}

/**
 * Delete one video. A 404 counts as success — the asset is gone, which is what
 * the caller asked for, and re-running a cleanup must not error on the work it
 * already did.
 */
export async function deleteVideo(uid: string): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch(`${CF_API_BASE}/accounts/${accountId()}/stream/${uid}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  if (res.ok || res.status === 404) return { ok: true };
  return { ok: false, error: `${res.status} ${(await res.text()).slice(0, 200)}` };
}
