'use client';

/**
 * The Music tab's list and its one player (phase610).
 *
 * Every track is a row — what it is, whether films may use it, how many do —
 * and one player sits above them, so reviewing is: listen, press A or R, the
 * next one starts. Thirty-six tracks had waited unheard behind three stacked
 * sections of per-row players.
 *
 * Keys, when not typing: space play / pause · ↓ or J next · ↑ or K previous ·
 * A approve · R reject. A verdict posts to `/api/admin/bgm/reject` (the one
 * endpoint for both; either clears "to review").
 */

import type { LibraryCounts, LibraryTrack, TrackStatus } from '@/lib/bgm/library';
import { Check, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export type MusicRow = LibraryTrack & { url: string; lastUsedLabel: string };

type Filter = TrackStatus | 'all' | 'flagged';
type SortKey = 'status' | 'title' | 'uses' | 'seconds';

const STATUS_LABEL: Record<TrackStatus, string> = {
  review: 'To review',
  approved: 'In use',
  rejected: 'Rejected',
};
const STATUS_CLASS: Record<TrackStatus, string> = {
  review: 'bg-amber-50 text-amber-700 border-amber-200',
  approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  rejected: 'bg-surface text-ink2 border-line',
};
const STATUS_RANK: Record<TrackStatus, number> = { review: 0, approved: 1, rejected: 2 };

const clock = (sec: number | null) =>
  sec === null ? '—' : `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;

export function MusicLibrary({ rows, counts }: { rows: MusicRow[]; counts: LibraryCounts }) {
  const router = useRouter();
  const audio = useRef<HTMLAudioElement>(null);
  // Verdicts given in this sitting, ahead of the server's answer.
  const [verdicts, setVerdicts] = useState<Record<string, TrackStatus>>({});
  const [filter, setFilter] = useState<Filter>(counts.review > 0 ? 'review' : 'all');
  const [palette, setPalette] = useState<string>('all');
  const [sort, setSort] = useState<SortKey>('status');
  const [current, setCurrent] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const statusOf = useCallback((r: MusicRow) => verdicts[r.path] ?? r.status, [verdicts]);

  // The list is fixed while reviewing: a track that was just approved stays
  // where it is (its badge changes) instead of vanishing from under the pointer.
  const shown = useMemo(() => {
    const list = rows.filter(
      (r) =>
        (palette === 'all' || r.palette === palette) &&
        (filter === 'all' || (filter === 'flagged' ? r.flags.length > 0 : r.status === filter)),
    );
    const by: Record<SortKey, (a: MusicRow, b: MusicRow) => number> = {
      status: (a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || b.uses - a.uses,
      title: (a, b) => a.title.localeCompare(b.title),
      uses: (a, b) => b.uses - a.uses,
      seconds: (a, b) => (a.seconds ?? 0) - (b.seconds ?? 0),
    };
    return [...list].sort((a, b) => by[sort](a, b) || a.path.localeCompare(b.path));
  }, [rows, filter, palette, sort]);

  const track = rows.find((r) => r.path === current) ?? null;

  const play = useCallback((path: string) => {
    setCurrent(path);
    setPlaying(true);
  }, []);

  useEffect(() => {
    const el = audio.current;
    if (!el || !track) return;
    if (playing) void el.play().catch(() => setPlaying(false));
    else el.pause();
  }, [playing, track]);

  const step = useCallback(
    (by: number) => {
      if (shown.length === 0) return;
      const i = shown.findIndex((r) => r.path === current);
      const next = shown[Math.min(shown.length - 1, Math.max(0, i + by))];
      if (next) play(next.path);
    },
    [shown, current, play],
  );

  const decide = useCallback(
    async (path: string, rejected: boolean) => {
      setError(null);
      setVerdicts((v) => ({ ...v, [path]: rejected ? 'rejected' : 'approved' }));
      try {
        const res = await fetch('/api/admin/bgm/reject', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path, rejected }),
        });
        if (!res.ok) {
          const json = await res.json().catch(() => ({}));
          throw new Error(json?.error ?? 'could not save');
        }
        router.refresh();
      } catch (e) {
        setVerdicts((v) => {
          const { [path]: _undone, ...rest } = v;
          return rest;
        });
        setError(e instanceof Error ? e.message : String(e));
      }
    },
    [router],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === ' ') {
        e.preventDefault();
        if (current) setPlaying((p) => !p);
        else step(1);
      } else if (key === 'arrowdown' || key === 'j') {
        e.preventDefault();
        step(1);
      } else if (key === 'arrowup' || key === 'k') {
        e.preventDefault();
        step(-1);
      } else if ((key === 'a' || key === 'r') && current) {
        void decide(current, key === 'r');
        step(1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current, step, decide]);

  const palettes = [...new Set(rows.map((r) => r.palette))];
  const chips: [Filter, string, number][] = [
    ['review', 'To review', counts.review],
    ['approved', 'In use', counts.approved],
    ['rejected', 'Rejected', counts.rejected],
    ['flagged', 'Worth a look', rows.filter((r) => r.flags.length > 0).length],
    ['all', 'All', counts.total],
  ];
  const chip = (on: boolean) =>
    `rounded-full border px-3 py-1 text-xs transition ${
      on ? 'border-green bg-green text-white' : 'border-line bg-surface text-ink2 hover:text-ink'
    }`;

  return (
    <div className="space-y-3">
      <div className="sticky top-[45px] z-10 rounded-2xl border border-line bg-surface/95 px-4 py-3 backdrop-blur">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => step(-1)}
              className="rounded-full p-2 hover:bg-bg"
              aria-label="Previous"
            >
              <SkipBack size={16} />
            </button>
            <button
              type="button"
              onClick={() => (current ? setPlaying((p) => !p) : step(1))}
              className="rounded-full bg-green p-2.5 text-white"
              aria-label={playing ? 'Pause' : 'Play'}
            >
              {playing ? <Pause size={16} /> : <Play size={16} />}
            </button>
            <button
              type="button"
              onClick={() => step(1)}
              className="rounded-full p-2 hover:bg-bg"
              aria-label="Next"
            >
              <SkipForward size={16} />
            </button>
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold text-sm">
              {track ? track.title : 'Nothing playing'}
            </div>
            <div className="truncate text-ink2 text-xs">
              {track
                ? `${track.palette}${track.energy ? ` · ${track.energy}` : ''} · ${STATUS_LABEL[statusOf(track)]} · in ${track.uses} film${track.uses === 1 ? '' : 's'}`
                : 'Space plays the first track. A approves, R rejects, and the next one starts.'}
            </div>
          </div>
          {track && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  void decide(track.path, false);
                  step(1);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-medium text-emerald-700 text-xs"
              >
                <Check size={13} /> Approve <kbd className="opacity-60">A</kbd>
              </button>
              <button
                type="button"
                onClick={() => {
                  void decide(track.path, true);
                  step(1);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3 py-1.5 font-medium text-red-700 text-xs"
              >
                <X size={13} /> Reject <kbd className="opacity-60">R</kbd>
              </button>
            </div>
          )}
        </div>
        {/* biome-ignore lint/a11y/useMediaCaption: instrumental music — there are no words to caption */}
        <audio
          ref={audio}
          src={track?.url}
          controls
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => step(1)}
          className={`mt-2 h-8 w-full ${track ? '' : 'hidden'}`}
        />
      </div>

      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-red-700 text-xs">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {chips.map(([value, label, n]) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            className={chip(filter === value)}
          >
            {label} {n}
          </button>
        ))}
        <span className="mx-1 h-4 w-px bg-line" />
        {['all', ...palettes].map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPalette(p)}
            className={chip(palette === p)}
          >
            {p === 'all' ? 'Every palette' : p}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full border-collapse text-left text-[13px]" style={{ minWidth: 900 }}>
          <thead className="text-ink2 text-xs">
            <tr className="border-line border-b">
              <th className="w-10 px-3 py-2" />
              {(
                [
                  ['title', 'Track'],
                  [null, 'Palette'],
                  [null, 'Energy'],
                  ['seconds', 'Length'],
                  ['status', 'Status'],
                  ['uses', 'In films'],
                  [null, 'Last used'],
                ] as [SortKey | null, string][]
              ).map(([key, label]) => (
                <th key={label} className="px-2 py-2 font-medium">
                  {key ? (
                    <button
                      type="button"
                      onClick={() => setSort(key)}
                      className={sort === key ? 'font-semibold text-ink' : 'hover:text-ink'}
                    >
                      {label}
                      {sort === key ? ' ↓' : ''}
                    </button>
                  ) : (
                    label
                  )}
                </th>
              ))}
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={9} className="px-3 py-8 text-center text-ink2">
                  Nothing here.
                </td>
              </tr>
            )}
            {shown.map((r) => {
              const status = statusOf(r);
              const on = r.path === current;
              return (
                <tr
                  key={r.path}
                  className={`border-line/60 border-b align-top ${on ? 'bg-bg/70' : ''} ${
                    status === 'rejected' ? 'opacity-60' : ''
                  }`}
                >
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      onClick={() => (on ? setPlaying((p) => !p) : play(r.path))}
                      className="rounded-full border border-line p-1.5 hover:border-ink2"
                      aria-label={`Play ${r.title}`}
                    >
                      {on && playing ? <Pause size={13} /> : <Play size={13} />}
                    </button>
                  </td>
                  <td className="px-2 py-2">
                    <div className="font-medium">{r.title}</div>
                    <div className="font-mono text-[10.5px] text-ink2">{r.file}</div>
                    {r.flags.length > 0 && (
                      <div className="mt-0.5 text-[11px] text-amber-700">{r.flags.join(' · ')}</div>
                    )}
                  </td>
                  <td className="px-2 py-2 text-ink2">{r.palette}</td>
                  <td className="px-2 py-2 text-ink2">{r.energy ?? '—'}</td>
                  <td className="px-2 py-2 tabular-nums">{clock(r.seconds)}</td>
                  <td className="px-2 py-2">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] ${STATUS_CLASS[status]}`}
                    >
                      {STATUS_LABEL[status]}
                    </span>
                  </td>
                  <td className="px-2 py-2 font-semibold tabular-nums">{r.uses || '—'}</td>
                  <td className="px-2 py-2 text-ink2">{r.lastUsedLabel}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    {status !== 'approved' && (
                      <button
                        type="button"
                        onClick={() => void decide(r.path, false)}
                        className="mr-1 rounded-full border border-emerald-200 px-2.5 py-0.5 text-emerald-700 text-xs hover:bg-emerald-50"
                      >
                        Approve
                      </button>
                    )}
                    {status !== 'rejected' && (
                      <button
                        type="button"
                        onClick={() => void decide(r.path, true)}
                        className="rounded-full border border-red-200 px-2.5 py-0.5 text-red-700 text-xs hover:bg-red-50"
                      >
                        Reject
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
