/**
 * The owner's review of films cut off air, and their release (phase841).
 *
 * `pnpm tour <slug> --steps … --off-air` cuts a film dated `OFF_AIR_AT`, so
 * the film on show stays on show. This script is the rest of that loop, which
 * until now lived in throwaway shell scripts:
 *
 *   pnpm film:review page <name> <slug…> [--city]
 *       writes apps/web/public/demos/<name>/index.html — each place's film on
 *       show beside the newest off-air cut, with shot order, narration and
 *       what to look at. Commit and push it; the owner reviews at
 *       https://www.percho.co/demos/<name>/index.html
 *   pnpm film:review live <slug…> [--city]
 *       puts each place's newest off-air cut on show (dates it now) and checks
 *       it is the one served. Only on the owner's word, film by film
 *       (2026-12-09: 「对每次渲染完先让我review」).
 *
 * The page's words are Chinese: it is the owner's own review page, like every
 * page under /demos, not product UI.
 *
 * Runs as service role from scripts/admin/, invoked by hand (CLAUDE.md §3).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { TOUR_XFADE_S } from '../../apps/web/lib/feed/tour-segments';
import { OFF_AIR_AT } from '../../apps/web/lib/poi/tour-steps/assemble';
import { COMMERCIAL_BUCKETS } from '../../apps/web/lib/poi/tour-steps/photos';
import { CITY_TOUR, COMMUNITY_TOUR } from '../../apps/web/lib/poi/tour-steps/scope';

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !KEY)
  throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
const sb = createClient(URL, KEY);

const argv = process.argv.slice(2);
const scope = argv.includes('--city') ? CITY_TOUR : COMMUNITY_TOUR;
const [command, ...rest] = argv.filter((a) => !a.startsWith('--'));

interface Clip {
  poi_id?: string;
  poi_name?: string;
  bucket?: string;
  duration_s?: number;
}
interface Film {
  id: string;
  cf_stream_uid: string | null;
  created_at: string;
  ordered_clips: Clip[] | null;
  narration: { segments?: Array<{ text?: string }> } | null;
}

const offAir = (f: Film) => Date.parse(f.created_at) === Date.parse(OFF_AIR_AT);
const onScreen = (clips: Clip[]) =>
  Math.round(
    clips.reduce((n, c) => n + (c.duration_s ?? 0), 0) -
      TOUR_XFADE_S * Math.max(0, clips.length - 1),
  );
const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

async function filmsOf(slug: string) {
  const { data: place } = await sb
    .from(scope.entityTable)
    .select('id, name')
    .eq('slug', slug)
    .maybeSingle();
  if (!place) throw new Error(`${slug}: no such ${scope.kind}`);
  let query = sb
    .from(scope.assembliesTable)
    .select('id, cf_stream_uid, created_at, updated_at, ordered_clips, narration')
    .eq(scope.idColumn, place.id)
    .eq('status', 'ready')
    .order('updated_at', { ascending: false });
  if (scope.kind === 'community') query = query.is('agent_film_id', null);
  const { data, error } = await query;
  if (error) throw new Error(`${slug}: ${error.message}`);
  const films = (data ?? []) as Array<Film & { updated_at: string }>;
  const live = [...films]
    .filter((f) => !offAir(f))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  return { place, live, pending: films.find(offAir) };
}

function column(title: string, note: string, film: Film, miles: Map<string, number>) {
  const clips = film.ordered_clips ?? [];
  const kind = (b?: string) =>
    b === 'amenities' ? 'own' : b && COMMERCIAL_BUCKETS.has(b) ? 'shop' : 'out';
  const label = { own: '社区内', shop: '商店', out: '周边' };
  const places: Array<{ name: string; kind: 'own' | 'shop' | 'out'; id?: string; n: number }> = [];
  for (const c of clips) {
    const last = places[places.length - 1];
    if (last && last.name === (c.poi_name ?? '')) last.n += 1;
    else places.push({ name: c.poi_name ?? '', kind: kind(c.bucket), id: c.poi_id, n: 1 });
  }
  const count = (k: string) => clips.filter((c) => kind(c.bucket) === k).length;
  const schools = [...new Set(clips.filter((c) => c.bucket === 'schools').map((c) => c.poi_name))];
  const rows = places
    .map((p) => {
      const m = p.id ? miles.get(p.id) : undefined;
      return `<li class="${p.kind}"><span>${esc(p.name)}${p.n > 1 ? ` ×${p.n}` : ''}</span><em>${label[p.kind]} · ${m == null ? '—' : `${(m / 1609.344).toFixed(1)} mi`}</em></li>`;
    })
    .join('');
  const lines = (film.narration?.segments ?? [])
    .map((s) => `<li>${esc(s.text ?? '')}</li>`)
    .join('');
  return `<div class="col"><h3>${title}</h3><p class="note">${note}</p><div class="player"><iframe src="https://iframe.videodelivery.net/${film.cf_stream_uid}" loading="lazy" allow="autoplay; fullscreen" allowfullscreen></iframe></div>
<p class="stat"><strong>${clips.length}</strong> 个镜头 · <strong>${onScreen(clips)}</strong> 秒<br>社区内 ${count('own')} · 周边 ${count('out')} · 商店 ${count('shop')}<br>学校：${schools.length ? esc(schools.join('、')) : '<b class="warn">片中没有学校镜头</b>'}</p>
<details><summary>镜头顺序与旁白</summary><ol class="seq">${rows}</ol><ol class="vo">${lines}</ol></details></div>`;
}

const CSS = `body{margin:0;font:15px/1.5 -apple-system,"PingFang SC",sans-serif;color:#141414;background:#fff}header{padding:20px 16px 4px;max-width:1100px;margin:auto}h1{font-size:22px;margin:0 0 6px;color:#0E4534}header p{margin:4px 0;color:#444}nav{display:flex;flex-wrap:wrap;gap:6px 12px;font-size:14px;margin:8px 0}nav a{color:#0E4534}
main{max-width:1100px;margin:auto;padding:0 12px 40px}section{border-top:1px solid #e5e5e5;padding:14px 0}h2{font-size:19px;margin:4px 0 8px}h3{font-size:15px;margin:0}.pair{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px}.note{margin:0 0 6px;color:#666;font-size:13px;min-height:1em}
.player{position:relative;width:100%;max-width:300px;aspect-ratio:9/16;background:#000;border-radius:12px;overflow:hidden}.player iframe{position:absolute;inset:0;width:100%;height:100%;border:0}.stat{margin:8px 0 4px;color:#333;font-size:14px}.warn{color:#B3261E}
summary{cursor:pointer;color:#0E4534;font-size:14px}ol{padding-left:22px;margin:6px 0}.seq li{margin:0 0 4px;font-size:13px;border-left:4px solid #ccc;padding-left:6px}.seq li span{display:block}.seq li em{font-style:normal;color:#666;font-size:12px}.seq li.own{border-color:#0E4534}.seq li.shop{border-color:#D9822B}.seq li.shop em{color:#D9822B}.vo li{font-size:13px;color:#333;margin:0 0 6px}
.key{font-size:13px;color:#444}.key span{display:inline-block;border-left:4px solid;padding:0 6px;margin-right:8px}@media(max-width:600px){.pair{grid-template-columns:1fr}.player{max-width:100%}}`;

async function page(name: string, slugs: string[]) {
  const sections: string[] = [];
  const nav: string[] = [];
  for (const slug of slugs) {
    const { place, live, pending } = await filmsOf(slug);
    if (!pending) {
      console.log(`${slug}: no off-air cut — skipped`);
      continue;
    }
    const ids = [
      ...new Set(
        [...(live?.ordered_clips ?? []), ...(pending.ordered_clips ?? [])]
          .map((c) => c.poi_id)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const miles = new Map<string, number>();
    for (let i = 0; i < ids.length; i += 100) {
      const { data } = await sb
        .from(scope.poisTable)
        .select('poi_id, distance_m')
        .eq(scope.idColumn, place.id)
        .in('poi_id', ids.slice(i, i + 100));
      for (const d of data ?? []) if (d.distance_m != null) miles.set(d.poi_id, d.distance_m);
    }
    nav.push(`<a href="#${slug}">${esc(place.name)}</a>`);
    sections.push(
      `<section id="${slug}"><h2>${esc(place.name)}</h2><div class="pair">${
        live
          ? column('现在线上', '', live, miles)
          : '<div class="col"><h3>现在线上</h3><p class="note">还没有影片</p></div>'
      }${column('新版本', '未上线', pending, miles)}</div></section>`,
    );
    console.log(
      `${slug}: ${pending.id.slice(0, 8)} — ${(pending.ordered_clips ?? []).length} shots, ${onScreen(pending.ordered_clips ?? [])} s`,
    );
  }
  if (sections.length === 0) throw new Error('nothing to review');
  const title = `影片审核 · ${name}`;
  const html = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${CSS}</style></head><body><header><h1>${title}</h1>
<p>每部左边是现在线上的影片，右边是管线新做的版本（<strong>都还没有上线</strong>）。全程按管线规则自动生成，没有人工修改。</p>
<p class="key"><span style="border-color:#0E4534">社区内</span><span style="border-color:#D9822B">商店</span><span style="border-color:#ccc">周边（学校、公园等）</span></p><nav>${nav.join('')}</nav></header><main>${sections.join('')}</main></body></html>`;
  const dir = resolve(__dirname, '../../apps/web/public/demos', name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(resolve(dir, 'index.html'), html);
  console.log(`\n${sections.length} film(s) → apps/web/public/demos/${name}/index.html`);
  console.log(`after the push: https://www.percho.co/demos/${name}/index.html`);
}

async function live(slugs: string[]) {
  for (const slug of slugs) {
    const { pending } = await filmsOf(slug);
    if (!pending) {
      console.log(`${slug}: no off-air cut — nothing to put on show`);
      continue;
    }
    const { error } = await sb
      .from(scope.assembliesTable)
      .update({ created_at: new Date().toISOString() })
      .eq('id', pending.id);
    if (error) throw new Error(`${slug}: ${error.message}`);
    const after = await filmsOf(slug);
    console.log(
      after.live?.id === pending.id
        ? `${slug}: on show — ${pending.id.slice(0, 8)}`
        : `${slug}: FAILED — ${after.live?.id.slice(0, 8)} is on show, not ${pending.id.slice(0, 8)}`,
    );
  }
}

async function main() {
  if (command === 'page' && rest.length >= 2) return page(rest[0] as string, rest.slice(1));
  if (command === 'live' && rest.length >= 1) return live(rest);
  console.error(
    'Usage: pnpm film:review page <name> <slug…> [--city]\n       pnpm film:review live <slug…> [--city]',
  );
  process.exit(1);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
