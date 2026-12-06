'use client';

/**
 * The phase-one film targets on `/admin/fmls`: the cities, and under them the
 * communities, that get a film card first — and which already have one.
 * The list is `film_targets`, written by `scripts/admin/build-film-targets.ts`.
 */

import { useMemo, useState } from 'react';
import { type AdminColumn, AdminTable } from '../_components/AdminTable';
import { money, whole } from './format';

export interface FilmTargetRow {
  kind: 'city' | 'community';
  fmlsKey: string;
  name: string;
  county: string;
  city: string;
  form: string | null;
  rank: number;
  salesPerYear: number;
  volumePerYear: number;
  inPercho: boolean;
  filmed: boolean;
}

const selectClass = 'rounded-lg border border-line bg-surface px-2.5 py-1.5 text-sm';

const FORMS: Record<string, string> = {
  amenity: 'Amenity community',
  new: 'Selling new homes',
  plain: 'Neighbourhood, no amenities',
  building: 'Condominium building',
};

const state = (t: FilmTargetRow) =>
  t.filmed ? 'Has a film' : t.inPercho ? 'In Percho' : 'Not in Percho';

interface CityRow extends FilmTargetRow {
  communities: number;
  communitiesFilmed: number;
}

const CITY_COLUMNS: AdminColumn<CityRow>[] = [
  { key: 'rank', header: '#', render: (c) => c.rank, sortValue: (c) => c.rank },
  {
    key: 'name',
    header: 'City',
    render: (c) => <span className="font-semibold">{c.name}</span>,
    sortValue: (c) => c.name,
  },
  {
    key: 'film',
    header: 'City film',
    render: (c) => (
      <span className={c.filmed ? 'font-medium' : 'text-ink2'}>{c.filmed ? 'Yes' : 'No'}</span>
    ),
    sortValue: (c) => (c.filmed ? 1 : 0),
  },
  {
    key: 'communities',
    header: 'Communities',
    align: 'right',
    render: (c) => c.communities,
    sortValue: (c) => c.communities,
  },
  {
    key: 'filmed',
    header: 'With a film',
    align: 'right',
    render: (c) => c.communitiesFilmed,
    sortValue: (c) => c.communitiesFilmed,
  },
  {
    key: 'sales',
    header: 'Sales / yr',
    align: 'right',
    render: (c) => whole(c.salesPerYear),
    sortValue: (c) => c.salesPerYear,
  },
  {
    key: 'volume',
    header: 'Volume / yr',
    align: 'right',
    render: (c) => money(c.volumePerYear),
    sortValue: (c) => c.volumePerYear,
  },
];

const COMMUNITY_COLUMNS: AdminColumn<FilmTargetRow>[] = [
  { key: 'rank', header: '#', render: (t) => t.rank, sortValue: (t) => t.rank },
  {
    key: 'name',
    header: 'Community',
    render: (t) => (
      <>
        <div className="font-semibold">{t.name}</div>
        <div className="text-ink2 text-xs">
          {t.city} · {t.county}
        </div>
      </>
    ),
    sortValue: (t) => t.name,
  },
  {
    key: 'form',
    header: 'Form',
    render: (t) => <span className="text-ink2">{FORMS[t.form ?? ''] ?? '—'}</span>,
    sortValue: (t) => t.form,
  },
  {
    key: 'sales',
    header: 'Sales / yr',
    align: 'right',
    render: (t) => t.salesPerYear.toFixed(1),
    sortValue: (t) => t.salesPerYear,
  },
  {
    key: 'volume',
    header: 'Volume / yr',
    align: 'right',
    render: (t) => money(t.volumePerYear),
    sortValue: (t) => t.volumePerYear,
  },
  {
    key: 'percho',
    header: 'Percho',
    render: (t) => (
      <span className={t.filmed ? 'whitespace-nowrap font-medium' : 'whitespace-nowrap text-ink2'}>
        {state(t)}
      </span>
    ),
    sortValue: (t) => (t.filmed ? 2 : t.inPercho ? 1 : 0),
  },
];

export function TargetsView({ targets }: { targets: FilmTargetRow[] }) {
  const [city, setCity] = useState('');
  const [form, setForm] = useState('');
  const [percho, setPercho] = useState('');
  const communities = useMemo(() => targets.filter((t) => t.kind === 'community'), [targets]);
  const cities = useMemo<CityRow[]>(
    () =>
      targets
        .filter((t) => t.kind === 'city')
        .map((c) => {
          const own = communities.filter((t) => t.city === c.name);
          return {
            ...c,
            communities: own.length,
            communitiesFilmed: own.filter((t) => t.filmed).length,
          };
        }),
    [targets, communities],
  );
  const rows = useMemo(
    () =>
      communities.filter(
        (t) =>
          (!city || t.city === city) &&
          (!form || t.form === form) &&
          (!percho || state(t) === percho),
      ),
    [communities, city, form, percho],
  );

  if (targets.length === 0) {
    return (
      <p className="text-ink2 text-sm">
        No targets are marked yet. On the Mac mini:{' '}
        <code>pnpm --filter @percho/web film:targets --apply</code>
      </p>
    );
  }
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <p className="text-ink2 text-xs">
          Phase 1: {whole(cities.length)} cities, {whole(communities.length)} communities ·{' '}
          {whole(cities.filter((c) => c.filmed).length)} city films and{' '}
          {whole(communities.filter((t) => t.filmed).length)} community films made
        </p>
        <AdminTable
          rows={cities}
          columns={CITY_COLUMNS}
          searchable={(c) => c.name}
          rowKey={(c) => c.name}
          searchPlaceholder="Search a city…"
          pageSize={20}
          minWidth={720}
          emptyMessage="No city matches."
        />
      </div>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="City"
            className={selectClass}
            value={city}
            onChange={(e) => setCity(e.target.value)}
          >
            <option value="">All target cities</option>
            {cities.map((c) => (
              <option key={c.name}>{c.name}</option>
            ))}
          </select>
          <select
            aria-label="Form"
            className={selectClass}
            value={form}
            onChange={(e) => setForm(e.target.value)}
          >
            <option value="">All forms</option>
            {Object.entries(FORMS).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
          <select
            aria-label="In Percho"
            className={selectClass}
            value={percho}
            onChange={(e) => setPercho(e.target.value)}
          >
            <option value="">Any Percho state</option>
            <option>Has a film</option>
            <option>In Percho</option>
            <option>Not in Percho</option>
          </select>
          <span className="ml-auto text-ink2 text-xs">
            {whole(rows.length)} communities ·{' '}
            {money(rows.reduce((s, t) => s + t.volumePerYear, 0))} sold a year
          </span>
        </div>
        <AdminTable
          rows={rows}
          columns={COMMUNITY_COLUMNS}
          searchable={(t) => `${t.name} ${t.city}`}
          rowKey={(t) => `${t.fmlsKey}|${t.county}`}
          searchPlaceholder="Search a community or city…"
          pageSize={50}
          minWidth={820}
          emptyMessage="No community matches."
        />
      </div>
    </div>
  );
}
