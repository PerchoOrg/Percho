/**
 * "Places people asked for" on the Requests page (phase1684; owner 2027-01-02:
 * 「这些是重要request 应该放到醒目的地方」). One tile a place with no film on
 * show: what it is, who asked and when, and where its film stands. A place
 * leaves by itself once its film is on show, and is named in the line under
 * the tiles.
 */
import type { Asked, AskedTile } from '@/lib/usage/asked-read';
import { MapPin } from 'lucide-react';
import Link from 'next/link';
import { when } from './words';

/** People named on a tile; the rest are counted. */
const NAMED = 2;

function Tile({ tile }: { tile: AskedTile }) {
  const more = tile.askers.length - NAMED;
  return (
    <li className="flex min-w-0 gap-3 rounded-2xl border border-line bg-surface p-3">
      {tile.photo ? (
        <img
          src={tile.photo}
          alt=""
          className="h-[76px] w-[76px] shrink-0 rounded-lg object-cover"
        />
      ) : (
        <span className="flex h-[76px] w-[76px] shrink-0 items-center justify-center rounded-lg bg-bg text-muted">
          <MapPin size={20} />
        </span>
      )}
      <div className="min-w-0 flex-1 text-xs leading-snug">
        <div className="truncate font-semibold text-[15px]">
          {tile.href ? (
            <Link href={tile.href} className="hover:underline">
              {tile.name}
            </Link>
          ) : (
            tile.name
          )}
        </div>
        <div className="truncate text-ink2">{tile.detail}</div>
        <div className="mt-1 text-ink2">
          {tile.askers.slice(0, NAMED).map((a, i) => (
            <span key={a.key}>
              {i > 0 ? ', ' : ''}
              <Link href={a.href} className="text-ink hover:underline">
                {a.name}
              </Link>
              {a.team ? ' (team)' : ''}
            </span>
          ))}
          {more > 0 ? ` and ${more} more` : ''} · {when(tile.lastAt)}
        </div>
        <div className="mt-1 font-medium">
          {tile.stands.href ? (
            <Link href={tile.stands.href} className="text-green hover:underline">
              {tile.stands.words} →
            </Link>
          ) : (
            tile.stands.words
          )}
        </div>
      </div>
    </li>
  );
}

export function AskedPlaces({ waiting, onShow }: Asked) {
  return (
    <section className="space-y-2">
      <h2 className="font-semibold text-base">Places people asked for</h2>
      <p className="text-ink2 text-xs">
        {waiting.length} with no film on show. A place leaves once its film is on show. Times are
        Eastern.
      </p>
      {waiting.length > 0 ? (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {waiting.map((t) => (
            <Tile key={t.key} tile={t} />
          ))}
        </ul>
      ) : null}
      {onShow.length > 0 ? (
        <p className="text-ink2 text-xs">Asked for, and on show now: {onShow.join(', ')}.</p>
      ) : null}
    </section>
  );
}
