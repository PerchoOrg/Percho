/**
 * Photos and videos in messages (phase1174; owner, 2026-12-22: 「对话框打开应该
 * 有个加号啥的 可以发送照片视频」, 「做」 on `/demos/client-chat-v2`).
 *
 * The phone asks for a place to put each file, PUTs it there, then sends the
 * message that names the paths. The bucket is private: a file is read through
 * `/api/mobile/messages/media/<path>`, which answers the two people of the
 * thread its message is in — and the sender, before there is a message — with
 * a short-lived signed address. That address of ours stays the same from one
 * read of a conversation to the next, so the phone keeps the picture it has.
 *
 * A file is never deleted here but with its sender's account (`forgetUploads`):
 * a person's upload is theirs (CLAUDE.md §3 rule 8).
 */
import type { Json } from '@/lib/supabase/database.types';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import type { MessageMedia } from '@percho/shared/messages';

export const MEDIA_BUCKET = 'message-media';

/** A signed address lasts this long: the phone asks again when it needs the file again. */
const SIGNED_S = 600;

/** What `agent_messages.media` holds for one file. */
export type StoredMedia = {
  path: string;
  kind: 'photo' | 'video';
  w: number | null;
  h: number | null;
  /** A video's length, in seconds. */
  s: number | null;
};

const EXT = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
} as const;
export type MediaMime = keyof typeof EXT;
export const MEDIA_MIMES = Object.keys(EXT) as [MediaMime, ...MediaMime[]];

const PATH = /^u\/([0-9a-f-]{36})\/[0-9a-f-]{36}\.(jpg|png|mp4|mov)$/;

/** Whether a path is one this account was given to upload to. */
export const ownPath = (userId: string, path: string): boolean => PATH.exec(path)?.[1] === userId;

const db = createUncachedServiceClient;

/** Files one account may put up in a day: far over what a conversation needs, far under what would cost. */
const A_DAY = 150;

/** Whether the account has put up a day's worth already. */
async function overTheDay(userId: string): Promise<boolean> {
  const { data, error } = await db()
    .storage.from(MEDIA_BUCKET)
    .list(`u/${userId}`, { limit: A_DAY, sortBy: { column: 'created_at', order: 'desc' } });
  if (error) throw new Error(`message-media list: ${error.message}`);
  const since = Date.now() - 24 * 60 * 60 * 1000;
  return (data ?? []).filter((f) => Date.parse(f.created_at ?? '') > since).length >= A_DAY;
}

/**
 * A place to PUT each file, under the sender's own folder. Null when storage
 * would not give one; `"over"` when the account has put up a day's worth.
 */
export async function uploadSlots(
  userId: string,
  mimes: readonly MediaMime[],
): Promise<{ path: string; url: string }[] | 'over' | null> {
  if (await overTheDay(userId)) return 'over';
  const slots: { path: string; url: string }[] = [];
  for (const mime of mimes) {
    const path = `u/${userId}/${crypto.randomUUID()}.${EXT[mime]}`;
    const { data, error } = await db().storage.from(MEDIA_BUCKET).createSignedUploadUrl(path);
    if (error || !data) return null;
    slots.push({ path, url: data.signedUrl });
  }
  return slots;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** The column, read safely: anything that is not a file of ours is left out. */
export function storedMedia(value: Json | undefined): StoredMedia[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v): StoredMedia[] => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return [];
    const { path, kind } = v;
    if (typeof path !== 'string' || !PATH.test(path)) return [];
    if (kind !== 'photo' && kind !== 'video') return [];
    return [{ path, kind, w: num(v.w), h: num(v.h), s: num(v.s) }];
  });
}

/** The files as a conversation shows them: each at our own address for it. */
export const shownMedia = (origin: string, value: Json | undefined): MessageMedia[] =>
  storedMedia(value).map((m) => ({
    kind: m.kind,
    url: `${origin}/api/mobile/messages/media/${m.path}`,
    width: m.w,
    height: m.h,
    seconds: m.s,
  }));

/** How many of each a message carries, for its line on a row. */
export function mediaCount(value: Json | undefined): { photos: number; videos: number } | null {
  const all = storedMedia(value);
  if (all.length === 0) return null;
  const videos = all.filter((m) => m.kind === 'video').length;
  return { photos: all.length - videos, videos };
}

/**
 * A signed address for a file, for an account that may see it: its sender, or
 * either person of the thread the message that carries it is in. Null for
 * anybody else, and for a path that is not a file of ours.
 */
export async function signedFor(userId: string, path: string): Promise<string | null> {
  if (!PATH.test(path)) return null;
  if (!ownPath(userId, path)) {
    const { data, error } = await db()
      .from('agent_messages')
      .select('agent_threads(buyer_id, agents(user_id))')
      .contains('media', [{ path }])
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(`agent_messages media: ${error.message}`);
    const thread = data?.agent_threads;
    if (!thread || (thread.buyer_id !== userId && thread.agents?.user_id !== userId)) return null;
  }
  const { data, error } = await db().storage.from(MEDIA_BUCKET).createSignedUrl(path, SIGNED_S);
  return error || !data ? null : data.signedUrl;
}

/**
 * An account is being deleted: what it sent goes with it. The person has asked
 * for exactly this, on a page that says so.
 */
export async function forgetUploads(userId: string): Promise<void> {
  const bucket = db().storage.from(MEDIA_BUCKET);
  for (;;) {
    const { data, error } = await bucket.list(`u/${userId}`, { limit: 100 });
    if (error) throw new Error(`message-media list: ${error.message}`);
    if (!data || data.length === 0) return;
    const { error: gone } = await bucket.remove(data.map((f) => `u/${userId}/${f.name}`));
    if (gone) throw new Error(`message-media remove: ${gone.message}`);
  }
}
