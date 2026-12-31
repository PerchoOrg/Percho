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
 *   pnpm film:review story <name> <city-slug> --city
 *       writes the review page of a city's DIRECTION (phase850): the angle, the
 *       storyline beat by beat, its highlights with their facts and whether
 *       each fact's page says it — before anything is fetched.
 *   pnpm film:review materials <name> <city-slug> --city
 *       writes the page of what the fetch found for each beat of a city's
 *       direction (phase856): the pictures it wants beside the photos its
 *       places hold — before the script is written.
 *   pnpm film:review board <name> <city-slug…> --city
 *       writes the storyboard of each city's written film (phase1012): every
 *       shot's photo in film order with its line and card, before rendering.
 *   pnpm film:review board <name> <area-slug…> --area
 *       the same for a metro area's (phase1303), from its own tables.
 *   pnpm film:review board <name> <slug…>
 *       the same for communities (phase1029): the shots of each one's newest
 *       plan, after `pnpm tour:batch <slug…> --board`. Both also put the
 *       film on the /review queue (phase1032).
 *   pnpm film:review live <slug…> [--city | --area]
 *       puts each place's newest off-air cut on show (dates it now) and checks
 *       it is the one served. Only on the owner's word, film by film
 *       (2026-12-09: 「对每次渲染完先让我review」). A city's page after the
 *       film goes with it (phase964, `lib/cities/page-check.ts`): a city whose
 *       Tools or limits are missing is not put on show; once on show, a
 *       highlight without a sentence gets one (`city:around`), and a page
 *       still not whole is reported and the command fails.
 *
 * The page's words are Chinese: it is the owner's own review page, like every
 * page under /demos, not product UI.
 *
 * Runs as service role from scripts/admin/, invoked by hand (CLAUDE.md §3).
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { CITY_FILM_SECTIONS } from '../../apps/web/lib/cities/chapters';
import { cityLinks } from '../../apps/web/lib/cities/links';
import { cityPageGaps } from '../../apps/web/lib/cities/page-check';
import { videoState } from '../../apps/web/lib/cloudflare/stream';
import { fetchCityAround } from '../../apps/web/lib/communities/around';
import { readFoundLinks } from '../../apps/web/lib/communities/found-links';
import { TOUR_XFADE_S } from '../../apps/web/lib/feed/tour-segments';
import { isOffAir, putOnShow } from '../../apps/web/lib/poi/tour-steps/assemble';
import { COMMERCIAL_BUCKETS } from '../../apps/web/lib/poi/tour-steps/photos';
import {
  AREA_TOUR,
  CITY_TOUR,
  COMMUNITY_TOUR,
  cityTablesOf,
  filmedAsCity,
} from '../../apps/web/lib/poi/tour-steps/scope';
import { openBoard } from '../../apps/web/lib/review/boards';
import { coverFollowsFilm } from './community-explore-step';
import { translateLines } from './translate-new';

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !KEY)
  throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
const sb = createClient(URL, KEY);

const argv = process.argv.slice(2);
// `--area`: a metro area's films, in its own tables (phase1303).
const scope = argv.includes('--area')
  ? AREA_TOUR
  : argv.includes('--city')
    ? CITY_TOUR
    : COMMUNITY_TOUR;
// `live <slug> --assembly <id>`: that cut and no other (phase1069.17 — the
// Mac names the cut its render made; the newest off-air cut of the place can
// be an older run's, never reviewed).
const assemblyArg = argv.includes('--assembly') ? argv[argv.indexOf('--assembly') + 1] : undefined;
const [command, ...rest] = argv.filter(
  (a, i) => !a.startsWith('--') && argv[i - 1] !== '--assembly',
);

interface Clip {
  photo_id?: string;
  label?: string;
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

const offAir = (f: Film) => isOffAir(f.created_at);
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
  return {
    place,
    live,
    pending: assemblyArg
      ? films.find((f) => f.id === assemblyArg && offAir(f))
      : films.find(offAir),
  };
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

const STORY_CSS = `body{margin:0;font:15px/1.55 -apple-system,"PingFang SC",sans-serif;color:#141414;background:#fff}main{max-width:900px;margin:auto;padding:20px 16px 48px}h1{font-size:22px;margin:0 0 4px;color:#0E4534}h2{font-size:18px;margin:28px 0 8px;color:#0E4534}p{margin:6px 0}.sub{color:#555;font-size:13px}.card{border:1px solid #e5e5e5;border-radius:12px;padding:12px 14px;margin:8px 0}.beat{display:grid;grid-template-columns:64px 1fr;gap:10px}.t{color:#0E4534;font-weight:600;font-size:13px}.t small{display:block;color:#777;font-weight:400}.say{font-size:16px}.shots{margin:6px 0 0;padding-left:18px;color:#444;font-size:13px}.fig{display:inline-block;margin-top:6px;font-size:13px;background:#F1F5F3;border-radius:6px;padding:2px 8px}.tag{display:inline-block;font-size:12px;border:1px solid #ccc;border-radius:10px;padding:0 7px;margin-right:4px;color:#555}.ok{color:#0E7A3E}.no{color:#B3261E}.un{color:#A15C00}a{color:#0E4534}`;

const SECTION_OF: Record<string, string> = Object.fromEntries(
  CITY_FILM_SECTIONS.flatMap((s) => s.chapters.map((c) => [c, s.label])),
);

/** The review page of a city's direction, from its newest run's `story` step. */
async function storyPage(name: string, slug: string) {
  const { data: place } = await sb.from('cities').select('id, name').eq('slug', slug).maybeSingle();
  if (!place) throw new Error(`${slug}: no such city`);
  const { data: runs } = await sb
    .from('city_tour_runs')
    .select('id, step_results')
    .eq('city_id', place.id)
    .order('created_at', { ascending: false })
    .limit(10);
  type Fact = { text: string; url?: string; checked?: string };
  type Story = {
    model: string;
    angle: string;
    tone: string;
    spine: { name: string; why: string };
    opening: string;
    order: string;
    seconds: number;
    highlights: Array<{
      id: string;
      name: string;
      chapter: string;
      why: string;
      facts: Fact[];
      shots: string[];
    }>;
    beats: Array<{
      chapter: string;
      seconds: number;
      say: string;
      highlights: string[];
      shots: string[];
      figure?: { value: string; label: string; source?: string };
      figures?: Array<{ value: string; label: string; source?: string }>;
    }>;
    left_out: Array<{ name: string; why: string }>;
    hook?: { story: string; highlight: string };
    signature?: string;
    problems?: string[];
  };
  const run = (runs ?? []).find(
    (r) => (r.step_results as { story?: { beats?: unknown } }).story?.beats,
  );
  if (!run)
    throw new Error(`${slug}: no run has a story — run \`pnpm tour ${slug} --city --steps story\``);
  const story = (run.step_results as { story: Story }).story;
  const nameOf = new Map(story.highlights.map((h) => [h.id, h.name]));
  const CHECK: Record<string, [string, string]> = {
    'on its page': ['ok', '出处页面上有这句话'],
    'not on its page': ['no', '出处页面上没有这句话'],
    'page unreadable': ['un', '出处页面打不开（挡脚本或已失效）'],
    'no page': ['no', '没给出处'],
  };
  let at = 0;
  const beats = story.beats
    .map((b) => {
      const from = at;
      at += b.seconds;
      return `<div class="card beat"><div class="t">${from}–${at}s<small>${esc(b.chapter)}</small></div><div><div class="say">${esc(b.say)}</div>${(
        b.figures ?? (b.figure ? [b.figure] : [])
      )
        .map(
          (f) =>
            `<div class="fig">字幕 <strong>${esc(f.value)}</strong> ${esc(f.label)}${f.source ? ` · ${esc(f.source)}` : ''}</div> `,
        )
        .join(
          '',
        )}<ul class="shots">${b.shots.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p class="sub">${b.highlights.map((h) => `<span class="tag">${esc(nameOf.get(h) ?? h)}</span>`).join('')}</p></div></div>`;
    })
    .join('');
  const highlights = story.highlights
    .map(
      (h) =>
        `<div class="card"><strong>${esc(h.id)} · ${esc(h.name)}</strong> <span class="tag">${esc(h.chapter)}</span><p>${esc(h.why)}</p>${h.facts
          .map((f) => {
            const [cls, label] = CHECK[f.checked ?? 'no page'] ?? ['no', f.checked ?? ''];
            return `<p class="sub">· ${esc(f.text)} — <span class="${cls}">${label}</span>${f.url ? ` <a href="${esc(f.url)}">出处</a>` : ''}</p>`;
          })
          .join('')}<p class="sub">要拍的画面：${h.shots.map(esc).join('；')}</p></div>`,
    )
    .join('');
  const sectionSeconds = new Map<string, number>();
  for (const b of story.beats) {
    const label = SECTION_OF[b.chapter] ?? b.chapter;
    sectionSeconds.set(label, (sectionSeconds.get(label) ?? 0) + b.seconds);
  }
  const title = `${place.name} · 影片定调（research）`;
  const html = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${STORY_CSS}</style></head><body><main>
<h1>${title}</h1><p class="sub">${esc(story.model)} 带搜索写出，数字只用核实过的 · ${story.seconds} 秒 · ${story.beats.length} 段 · ${story.highlights.length} 个 highlights · 顺序 ${esc(story.order)}。这是取素材之前的方向，还没有取任何照片。旁白是草稿，最后的词由写稿步骤定。</p>
<h2>基调</h2>
<div class="card"><p><strong>一句话：</strong>${esc(story.angle)}</p><p><strong>主线：</strong>${esc(story.spine.name)} — ${esc(story.spine.why)}</p><p><strong>感觉：</strong>${esc(story.tone)}</p><p><strong>开场：</strong>${esc(story.opening)}</p>${
    story.hook?.story
      ? `<p><strong>故事钩子：</strong>${esc(story.hook.story)}（${esc(nameOf.get(story.hook.highlight) ?? story.hook.highlight)}）</p>`
      : ''
  }${story.signature ? `<p><strong>招牌章节名：</strong>${esc(story.signature)}</p>` : ''}</div>
<h2>各部分时长</h2><div class="card">${[...sectionSeconds]
    .map(
      ([label, n]) => `<p>${esc(label)} ${n} 秒（${Math.round((n / story.seconds) * 100)}%）</p>`,
    )
    .join('')}${
    story.problems?.length
      ? `<p class="no">还没过的规则：${story.problems.map(esc).join('；')}</p>`
      : '<p class="ok">所有规则都通过了</p>'
  }</div>
<h2>故事线</h2>${beats}
<h2>Highlights 和事实</h2>${highlights}
<h2>考虑过但没用</h2>${story.left_out.map((l) => `<div class="card"><strong>${esc(l.name)}</strong><p class="sub">${esc(l.why)}</p></div>`).join('')}
</main></body></html>`;
  const dir = resolve(__dirname, '../../apps/web/public/demos', name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(resolve(dir, 'index.html'), html);
  console.log(`run ${run.id.slice(0, 8)} → apps/web/public/demos/${name}/index.html`);
  console.log(`after the push: https://www.percho.co/demos/${name}/index.html`);
}

/**
 * What the fetch found for each beat of a city's direction (phase856), each
 * photo given to ONE beat (phase859: the owner saw the same pictures under
 * three beats and asked whether that was after dedupe). A beat takes its
 * own places' photos — the direction's and those its wanted pictures were
 * found at — at most two of a scene; a beat with no place, the city's views.
 */
async function materialsPage(name: string, slug: string) {
  const { readCityPhotoPool } = await import('../../apps/web/lib/cities/photo-pool');
  const { highlightsOf } = await import('../../apps/web/lib/cities/highlights');
  const { offeredPhotos } = await import('../../apps/web/lib/poi/tour-steps/city-script');
  const { data: place } = await sb.from('cities').select('id, name').eq('slug', slug).maybeSingle();
  if (!place) throw new Error(`${slug}: no such city`);
  const { data: runs } = await sb
    .from('city_tour_runs')
    .select('id, step_results')
    .eq('city_id', place.id)
    .order('created_at', { ascending: false })
    .limit(10);
  type Beat = {
    chapter: string;
    seconds: number;
    say: string;
    highlights: string[];
    shots: string[];
  };
  const run = (runs ?? []).find((r) => {
    const st = r.step_results as { story?: { beats?: unknown }; resolve?: unknown };
    return st.story?.beats && st.resolve;
  });
  if (!run) throw new Error(`${slug}: no run has a story and its fetch`);
  const steps = run.step_results as {
    story: { beats: Beat[] };
    shots?: {
      beat_places?: Record<string, string[]>;
      searches?: Array<{
        beat: number;
        shot: string;
        maps?: string;
        place?: string;
        photos?: number;
        skipped?: string;
        commons?: string;
        commons_added?: number;
      }>;
    };
  };
  const story = steps.story;
  const highlights = highlightsOf(run.step_results);
  // biome-ignore lint/suspicious/noExplicitAny: the lib takes TourDb
  const pool = await readCityPhotoPool(
    // biome-ignore lint/suspicious/noExplicitAny: the lib takes TourDb
    sb as any,
    place.id,
    place.name,
    (
      run.step_results as {
        fingerprint?: { scenes?: Record<string, { scene: string; rank: number }> };
      }
    ).fingerprint?.scenes,
  );
  const ids = pool.map((p) => p.id);
  const paths = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await sb
      .from('poi_photos')
      .select('id, storage_path')
      .in('id', ids.slice(i, i + 200));
    for (const r of data ?? []) paths.set(r.id, r.storage_path);
  }
  const SOURCE: Record<string, string> = {
    google_places: 'Google',
    city_site: '市政府/旅游局网站',
    wikimedia_commons: 'Commons',
    community_site: 'FMLS',
    school_site: '学校官网',
  };
  const thumb = (p: (typeof pool)[number]) =>
    `<figure><img loading="lazy" src="${URL}/storage/v1/object/public/listing-photos/${esc(paths.get(p.id) ?? '')}"><figcaption>${esc(p.place)} · ${esc(SOURCE[p.source] ?? p.source)}${(p.sceneRank ?? 1) > 1 ? ' · 同场景第 2 张' : ''}<br>${esc(p.description.slice(0, 90))}</figcaption></figure>`;
  const usableAt = (poiId: string) => pool.filter((p) => p.poiId === poiId && p.usable);
  const poiOfPlace = new Map(pool.map((p) => [p.placeId, p.poiId]));
  const general = pool.filter(
    (p) => p.usable && p.placeType === 'city_view' && p.place === place.name,
  );
  // What a beat short of its own photos borrows, by its chapter: a Homes beat
  // the neighbourhoods' footage, a Schools beat other schools — never the
  // river or City Hall (phase859: the first page put both under Schools).
  const neighbourhoods = pool.filter((p) => p.usable && p.placeType === 'community_amenity');
  const schools = pool.filter((p) => p.usable && p.bucket === 'schools');
  // A Commute beat's views are roads and bridges first.
  const roads = general.filter((p) =>
    /\b(road|street|highway|bridge|intersection|avenue|parkway|overpass)\b/i.test(p.description),
  );
  const borrow = (chapter: string) =>
    chapter === 'homes'
      ? [...neighbourhoods, ...general]
      : chapter === 'schools'
        ? schools
        : chapter === 'commute'
          ? roads
          : general;
  const given = new Set<string>();
  const PER_BEAT = 6;
  let at = 0;
  let thin = 0;
  const beats = story.beats
    .map((b, i) => {
      const from = at;
      at += b.seconds;
      const ownPlaces = [
        ...b.highlights.flatMap((id) => {
          const h = highlights.find((x) => x.story_id === id);
          const poi = h?.place_id ? poiOfPlace.get(h.place_id) : undefined;
          return poi ? [poi] : [];
        }),
        ...(steps.shots?.beat_places?.[String(i)] ?? []),
      ];
      const places = [...new Set(ownPlaces)];
      const candidates = places.flatMap((poi) => offeredPhotos(usableAt(poi), 12));
      const fallback = places.length === 0 || candidates.length < 2;
      const own = candidates.filter((p) => !given.has(p.id)).sort((x, y) => y.score - x.score);
      const lent = fallback
        ? offeredPhotos(
            borrow(b.chapter).filter((p) => !given.has(p.id) && !own.includes(p)),
            40,
          )
            .sort((x, y) => y.score - x.score)
            // Kept in the order borrowed: what fits the chapter first.
            .sort((x, y) => borrow(b.chapter).indexOf(x) - borrow(b.chapter).indexOf(y))
        : [];
      const chosen = [...own, ...lent].slice(0, PER_BEAT);
      for (const p of chosen) given.add(p.id);
      if (chosen.length < 2) thin += 1;
      const searched = (steps.shots?.searches ?? [])
        .filter((x) => x.beat === i + 1)
        .map(
          (x) =>
            `${esc(x.shot)} → ${x.place ? `地图找到「${esc(x.place)}」${typeof x.photos === 'number' ? `（${x.photos} 张）` : ''}` : x.skipped ? `地图没用上（${esc(x.skipped)}）` : '地图未搜'}${x.commons_added ? ` · Commons ${x.commons_added} 张` : ''}`,
        )
        .join('<br>');
      const names = places
        .map((poi) => pool.find((p) => p.poiId === poi)?.place ?? '')
        .filter(Boolean);
      return `<section class="card"><div class="t">${i + 1} · ${from}–${at}s · ${esc(b.chapter)}</div><p class="say">${esc(b.say)}</p><p class="sub"><b>要的画面</b><br>${searched || b.shots.map(esc).join('；')}</p><p class="sub"><b>这段的地点</b>：${names.map(esc).join('、') || '没有'}${fallback ? ` <span class="un">· 自己的照片不够，补了${b.chapter === 'homes' ? '社区画面' : b.chapter === 'schools' ? '其他学校的照片' : '城市通用画面'}</span>` : ''}${chosen.length < 2 ? ' <span class="no">· 少于 2 张</span>' : ''}</p><div class="grid">${chosen.map(thumb).join('')}</div></section>`;
    })
    .join('');
  const title = `${place.name} · 素材（按定调取，第 2 版）`;
  const total = pool.length;
  const usable = pool.filter((p) => p.usable).length;
  const copies = pool.filter((p) => p.why?.startsWith('another copy')).length;
  const css = `${STORY_CSS}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin-top:8px}figure{margin:0}img{width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:8px;background:#eee}figcaption{font-size:11px;color:#555;line-height:1.35;margin-top:3px}`;
  const html = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${css}</style></head><body><main>
<h1>${title}</h1><p class="sub">定调里每段"要的画面"都单独搜过（Google 地图上能拍到它的地点 + Commons）。相同的照片按图片指纹去掉（${copies} 张）；文字描述只把同一场景的照片归成一组，每组最多给 2 张、按质量排。每张照片只分给一段。共 ${total} 张，${usable} 张可用；${thin} 段少于 2 张。还没有写稿。</p>
${beats}
</main></body></html>`;
  const dir = resolve(__dirname, '../../apps/web/public/demos', name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(resolve(dir, 'index.html'), html);
  console.log(
    `run ${run.id.slice(0, 8)}: ${usable} usable of ${total}, ${copies} copies, ${thin} beat(s) thin → apps/web/public/demos/${name}/index.html`,
  );
}

/**
 * The storyboard of each city's written film (phase1012): every shot's photo
 * as the film will show it (the enhanced file), in film order, with its line
 * and card — sent BEFORE `generate,assemble`. Owner 2026-12-12: 「以后给我
 * review照片和编排 这样更快 不要等视频出来 字幕一般没啥问题 主要是照片」.
 */
async function boardPage(name: string, slugs: string[]) {
  const { readCityPhotoPool } = await import('../../apps/web/lib/cities/photo-pool');
  const SOURCE: Record<string, string> = {
    google_places: 'Google',
    city_site: '市政府网站',
    wikimedia_commons: 'Commons',
    community_site: 'FMLS/社区网站',
    school_site: '学校官网',
  };
  type Shot = { label?: string; photo?: string; callout?: { big?: string; label?: string } };
  type Line = { say: string; chapter?: string; shots?: Shot[] };
  const sections: string[] = [];
  const nav: string[] = [];
  // A city's tables, or a metro area's own (`--area`).
  const of = cityTablesOf(scope);
  for (const slug of slugs) {
    const { data: place } = await sb
      .from(of.place)
      .select('id, name, profile')
      .eq('slug', slug)
      .maybeSingle();
    if (!place) throw new Error(`${slug}: no such ${scope.kind}`);
    // The newest run's plan is what goes on /review below, so its script is
    // the one drawn: the draft that run keeps (phase1308), or the row's for a
    // run from before drafts.
    const { data: cityRun } = await sb
      .from(of.runs)
      .select('id, film:step_results->script->film')
      .eq(of.id, place.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    const draft = (cityRun as { film?: { lines?: Line[] } | null } | null)?.film;
    const lines = (draft?.lines ??
      (place.profile as { film?: { lines?: Line[] } } | null)?.film?.lines ??
      []) as Line[];
    if (lines.length === 0) throw new Error(`${slug}: no script written`);
    // biome-ignore lint/suspicious/noExplicitAny: the lib takes TourDb
    const pool = await readCityPhotoPool(sb as any, place.id, place.name, undefined, scope);
    const full = (prefix: string) => pool.find((p) => p.id.startsWith(prefix));
    const ids = lines.flatMap((l) =>
      (l.shots ?? []).flatMap((s) => (s.photo ? [full(s.photo)?.id ?? ''] : [])),
    );
    const rows = new Map<string, { path: string; pins: number; words: number; cleaned: boolean }>();
    const { data } = await sb
      .from('poi_photos')
      .select('id, storage_path, enhanced_path, ai_tags, enhanced_meta')
      .in('id', ids.filter(Boolean));
    for (const r of data ?? []) {
      const tags = (r.ai_tags ?? {}) as { pins?: unknown[]; text?: unknown[] };
      const meta = (r.enhanced_meta ?? {}) as Record<string, unknown>;
      rows.set(r.id, {
        path: r.enhanced_path ?? r.storage_path,
        pins: tags.pins?.length ?? 0,
        words: tags.text?.length ?? 0,
        cleaned: 'pins_removed' in meta || 'text_removed' in meta,
      });
    }
    let n = 0;
    const body = lines
      .map((l, i) => {
        const shots = (l.shots ?? []).map((s) => {
          n += 1;
          const p = s.photo ? full(s.photo) : undefined;
          const r = p ? rows.get(p.id) : undefined;
          const flags = [
            r && (r.pins || r.words)
              ? `<span class="${r.cleaned ? 'ok' : 'no'}">${r.pins ? '定位针' : '叠字'}${r.cleaned ? '已去掉' : '未去掉'}</span>`
              : '',
          ].join('');
          const card = s.callout?.big
            ? `<div class="fig">${esc(s.callout.big)} · ${esc(s.callout.label ?? '')}</div>`
            : '';
          return `<figure><img loading="lazy" src="${URL}/storage/v1/object/public/listing-photos/${esc(r?.path ?? '')}"><figcaption><b>${n}</b> · ${esc(s.label ?? p?.place ?? '')} · ${esc(p ? (SOURCE[p.source] ?? p.source) : '找不到照片')} · ${esc(s.photo ?? '')} ${flags}${card}</figcaption></figure>`;
        });
        return `<section class="card"><div class="t">第 ${i + 1} 句 · ${esc(SECTION_OF[l.chapter ?? ''] ?? l.chapter ?? '')}</div><p class="say">${esc(l.say)}</p><div class="grid">${shots.join('')}</div></section>`;
      })
      .join('');
    nav.push(`<a href="#${slug}">${esc(place.name)}</a>`);
    sections.push(
      `<h2 id="${slug}">${esc(place.name)} · ${lines.length} 句 · ${n} 个镜头</h2>${body}`,
    );
    console.log(`${slug}: ${lines.length} lines, ${n} shots`);
    // On the /review queue too (phase1032), from the newest run's plan.
    if (cityRun) {
      // biome-ignore lint/suspicious/noExplicitAny: lib/review takes TourDb
      await openBoard(sb as any, scope.kind, place.id, cityRun.id).catch((e: Error) =>
        console.log(`  not on /review: ${e.message}`),
      );
    }
  }
  const title = `照片与编排 · ${name}`;
  const css = `${STORY_CSS}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin-top:8px}figure{margin:0}img{width:100%;aspect-ratio:9/16;object-fit:cover;border-radius:8px;background:#eee}figcaption{font-size:11px;color:#555;line-height:1.35;margin-top:3px}nav a{margin-right:12px}`;
  const html = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${css}</style></head><body><main>
<h1>${title}</h1><p class="sub">还没有渲染。每个镜头是片子里会用的那张照片（增强后的文件），按片中顺序，竖屏裁切预览；绿色卡片是这个镜头上的数字卡。看照片和顺序，有要换的告诉我编号。</p><nav>${nav.join('')}</nav>
${sections.join('')}
</main></body></html>`;
  const dir = resolve(__dirname, '../../apps/web/public/demos', name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(resolve(dir, 'index.html'), html);
  console.log(`→ apps/web/public/demos/${name}/index.html`);
}

/**
 * The storyboard of each community's planned film (phase1029): the shots of
 * its newest run's plan, each one's photo as the film will show it, in film
 * order, with its line — sent BEFORE `generate,assemble`. Owner 2026-12-13:
 * 「每次我批量review 照片和编排 在渲染视频之前 approve之后再出视频加配音」.
 */
async function communityBoardPage(name: string, slugs: string[]) {
  const SOURCE: Record<string, string> = {
    google_places: 'Google',
    google_streetview: 'Google 街景',
    community_site: '社区网站',
    school_site: '学校官网',
    agent_upload: '上传的',
  };
  type Shot = {
    photo_id: string;
    poi_name?: string;
    label?: string;
    bucket?: string;
    engine?: string;
    vo_line?: string | null;
    duration_s?: number;
    label_distance?: string;
  };
  type Plan = { shots?: Shot[]; plan?: { warnings?: Array<{ code: string; detail?: string }> } };
  const sections: string[] = [];
  const nav: string[] = [];
  for (const slug of slugs) {
    const { data: place } = await sb
      .from('communities')
      .select('id, name, city')
      .eq('slug', slug)
      .maybeSingle();
    if (!place) throw new Error(`${slug}: no such community`);
    const { data: run } = await sb
      .from('community_tour_runs')
      .select('id, step_results')
      .eq('community_id', place.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    const results = (run?.step_results ?? {}) as {
      photos?: Plan;
      board?: { photo_ids?: string[] };
    };
    const planned = (results.photos ?? {}) as Plan;
    // What the owner saw on the last board (phase1031): a re-plan re-ranks the
    // surroundings, so the shots it brought in are marked 新.
    const seen = results.board?.photo_ids ? new Set(results.board.photo_ids) : null;
    const shots = [...(planned.shots ?? [])];
    if (shots.length === 0) throw new Error(`${slug}: its newest run has no plan`);
    const rows = new Map<string, { path: string; source: string; flag: string }>();
    const { data } = await sb
      .from('poi_photos')
      .select('id, source, attribution, storage_path, enhanced_path, ai_tags, enhanced_meta')
      .in('id', [...new Set(shots.map((s) => s.photo_id))]);
    for (const r of data ?? []) {
      const tags = (r.ai_tags ?? {}) as { pins?: unknown[]; text?: unknown[] };
      const meta = (r.enhanced_meta ?? {}) as Record<string, unknown>;
      const marked = (tags.pins?.length ?? 0) > 0 || (tags.text?.length ?? 0) > 0;
      const cleaned = 'pins_removed' in meta || 'text_removed' in meta;
      rows.set(r.id, {
        path: r.enhanced_path ?? r.storage_path,
        // A listing gallery's photo is filed as the community's site, with its listing.
        source: (r.attribution as { fmls?: unknown } | null)?.fmls
          ? 'FMLS'
          : (SOURCE[r.source] ?? r.source),
        flag: marked
          ? `<span class="${cleaned ? 'ok' : 'no'}">${tags.pins?.length ? '定位针' : '叠字'}${cleaned ? '已去掉' : '未去掉'}</span>`
          : '',
      });
    }
    const own = shots.filter((s) => s.bucket === 'amenities').length;
    const seconds = Math.round(shots.reduce((n, s) => n + (s.duration_s ?? 0), 0));
    const figures = shots.map((s, i) => {
      const r = rows.get(s.photo_id);
      const kind =
        s.bucket === 'amenities'
          ? '社区内'
          : s.bucket && COMMERCIAL_BUCKETS.has(s.bucket)
            ? '商业'
            : '周边';
      const line = s.vo_line ? `<div class="vo">${esc(s.vo_line)}</div>` : '';
      const fresh = seen && !seen.has(s.photo_id) ? '<span class="no">新</span> ' : '';
      return `<figure><img loading="lazy" src="${URL}/storage/v1/object/public/listing-photos/${esc(r?.path ?? '')}"><figcaption>${fresh}<b>${i + 1}</b> · ${esc(s.label ?? s.poi_name ?? '')} · <span class="tag">${kind}</span>${esc(s.label_distance ?? '')} · ${esc(r?.source ?? '找不到照片')}${s.engine === 'seedance' ? ' · <span class="un">AI 动效</span>' : ''} · ${s.photo_id.slice(0, 8)} ${r?.flag ?? ''}${line}</figcaption></figure>`;
    });
    const notes = (planned.plan?.warnings ?? []).map(
      (w) => `<li>${esc(w.code)}${w.detail ? ` — ${esc(w.detail)}` : ''}</li>`,
    );
    const gone = seen ? [...seen].filter((id) => !shots.some((s) => s.photo_id === id)).length : 0;
    const changes = seen
      ? ` · 和上次看的比：新 ${shots.filter((s) => !seen.has(s.photo_id)).length} 张，去掉 ${gone} 张`
      : '';
    if (run) {
      // On the /review queue too (phase1032); the same plan already there is left as it is.
      // biome-ignore lint/suspicious/noExplicitAny: lib/review takes TourDb
      await openBoard(sb as any, 'community', place.id, run.id).catch((e: Error) =>
        console.log(`  not on /review: ${e.message}`),
      );
      await sb
        .from('community_tour_runs')
        .update({
          step_results: {
            ...results,
            board: {
              photo_ids: shots.map((s) => s.photo_id),
              page: name,
              at: new Date().toISOString(),
            },
          },
        })
        .eq('id', run.id);
    }
    nav.push(`<a href="#${slug}">${esc(place.name)}</a>`);
    sections.push(
      `<h2 id="${slug}">${esc(place.name)} · ${esc(place.city ?? '')}</h2><p class="sub">${shots.length} 个镜头（社区内 ${own}）${changes}· 画面约 ${seconds} 秒 · <code>${slug}</code></p><div class="grid">${figures.join('')}</div>${notes.length ? `<details><summary>管线自己记下的 ${notes.length} 条备注</summary><ul class="shots">${notes.join('')}</ul></details>` : ''}`,
    );
    console.log(`${slug}: ${shots.length} shots, ${own} in the community, ~${seconds} s`);
  }
  const title = `照片与编排 · ${name}`;
  const css = `${STORY_CSS}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin-top:8px}figure{margin:0}img{width:100%;aspect-ratio:9/16;object-fit:cover;border-radius:8px;background:#eee}figcaption{font-size:11px;color:#555;line-height:1.35;margin-top:3px}.vo{color:#141414;font-size:12px;margin-top:2px}nav a{display:inline-block;margin:0 12px 4px 0}details{margin-top:6px;font-size:13px;color:#555}`;
  const html = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><style>${css}</style></head><body><main>
<h1>${title}</h1><p class="sub">${slugs.length} 个社区，都还没有渲染、没有配音。每个镜头是片子里会用的那张照片，按片中顺序，竖屏裁切预览，下面是这个镜头上要说的话。看照片和顺序：整部可以就回社区名 + 可以；要换的告诉我社区名和镜头编号。</p><nav>${nav.join('')}</nav>
${sections.join('')}
</main></body></html>`;
  const dir = resolve(__dirname, '../../apps/web/public/demos', name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(resolve(dir, 'index.html'), html);
  console.log(`→ apps/web/public/demos/${name}/index.html`);
}

/** A city's Tools and limits — what does not wait on the film. */
async function cityToolsGaps(slug: string): Promise<string[]> {
  const { data: city, error } = await sb
    .from('cities')
    .select('name, state, county, lat, lng, website, boundary')
    .eq('slug', slug)
    .single();
  if (error) throw new Error(`${slug}: ${error.message}`);
  const links = cityLinks(city, await readFoundLinks(sb, city));
  return cityPageGaps({ links, hasLimits: !!city.boundary }).blocking;
}

/** The page after the film, as the app reads it, once the film is on show. */
async function cityPageAfterFilm(slug: string) {
  const page = await fetchCityAround(slug);
  const { data: city } = await sb.from('cities').select('boundary').eq('slug', slug).single();
  const kinds = page?.kinds ?? [];
  const silent = kinds.flatMap((k) => k.places.flatMap((p) => (p.summary ? [] : [p.id])));
  // The page leaves out an empty note as it does one never asked for; only the row tells them apart.
  const { data: asked, error } = await sb.from('pois').select('id').in('id', silent).eq('note', '');
  if (error) throw new Error(`${slug}: notes read failed: ${error.message}`);
  const nothing = new Set((asked ?? []).map((p) => p.id as string));
  return cityPageGaps({
    links: page?.links ?? [],
    hasLimits: !!city?.boundary,
    kinds: kinds.map((k) => ({
      ...k,
      places: k.places.map((p) => ({ ...p, nothingToSay: nothing.has(p.id) })),
    })),
  });
}

/**
 * Until Stream can play the film: some twelve seconds after its upload. Put on
 * show at once, it was a black card for them (phase1402).
 */
async function playable(slug: string, uid: string | null) {
  if (!uid) throw new Error(`${slug}: its cut has no video`);
  for (let i = 0; i < 60; i++) {
    if ((await videoState(uid)) === 'ready') return;
    await new Promise((r) => setTimeout(r, 5000));
  }
  throw new Error(`${slug}: FAILED — Stream cannot play its video yet`);
}

async function live(slugs: string[]) {
  // An area's too since phase1461: its film is checked and put on show —
  // `putOnShow` refuses one whose card's figures are not stored — and the
  // steps below that look at a city's page are a city's alone.
  let incomplete = false;
  for (const slug of slugs) {
    const { place, live: onShow, pending } = await filmsOf(slug);
    // Asked again for a cut that is on show already: only its page is looked at.
    const again = !!assemblyArg && onShow?.id === assemblyArg;
    if (!pending && !again) {
      console.log(
        assemblyArg
          ? `${slug}: FAILED — ${assemblyArg.slice(0, 8)} is no ready off-air cut of it`
          : `${slug}: no off-air cut — nothing to put on show`,
      );
      if (assemblyArg) process.exitCode = 1;
      continue;
    }
    if (scope.kind === 'city') {
      const gaps = await cityToolsGaps(slug);
      if (gaps.length) {
        console.log(`${slug}: NOT put on show — its page is not whole: ${gaps.join('; ')}`);
        incomplete = true;
        continue;
      }
    }
    if (pending) {
      await playable(slug, pending.cf_stream_uid);
      // biome-ignore lint/suspicious/noExplicitAny: the lib takes TourDb
      const shown = await putOnShow(sb as any, scope, pending.id);
      if ('error' in shown) throw new Error(`${slug}: ${shown.message}`);
      const after = await filmsOf(slug);
      console.log(
        after.live?.id === pending.id
          ? `${slug}: on show — ${pending.id.slice(0, 8)}`
          : `${slug}: FAILED — ${after.live?.id.slice(0, 8)} is on show, not ${pending.id.slice(0, 8)}`,
      );
      if (scope.kind === 'community') {
        const cover = await coverFollowsFilm(sb, place.id, pending.ordered_clips ?? []);
        if (cover) console.log(`${slug}: cover chosen again — ${cover}`);
      }
    } else console.log(`${slug}: on show already — ${onShow?.id.slice(0, 8)}`);
    // Its page's lines in the other languages: facts asked for while it was off show have none.
    if (scope.kind === 'area') translateLines([slug], 'area');
    if (scope.kind !== 'city') continue;
    let gaps = await cityPageAfterFilm(slug);
    if (gaps.blocking.some((g) => g.startsWith('highlights without a sentence'))) {
      // One model call writes the missing sentences (a few cents); nothing searched.
      const out = spawnSync('pnpm', ['--silent', 'city:around', slug, '--notes'], {
        cwd: resolve(__dirname, '../../apps/web'),
        encoding: 'utf8',
        env: process.env,
      });
      console.log(`${slug}: sentences written — ${(out.stdout ?? '').trim().split('\n').at(-1)}`);
      gaps = await cityPageAfterFilm(slug);
    }
    if (gaps.notes.some((n) => n.startsWith('thin kinds'))) {
      // A kind with fewer than four places is asked for again — one model call
      // and at most 25 Google lookups (about four cents a place). It needs the
      // city on show (`fetchCityAround` reads only an active city with a film),
      // so it runs here, not in the film's `page` step. Owner 2026-12-12:
      // 「为啥要我人工批准补？这不在管线里吗？」
      const out = spawnSync('pnpm', ['--silent', 'city:around', slug, '--fill'], {
        cwd: resolve(__dirname, '../../apps/web'),
        encoding: 'utf8',
        env: process.env,
      });
      for (const l of (out.stdout ?? '')
        .trim()
        .split('\n')
        .filter((x) => /^(fill|known|tag|notes) …/.test(x)))
        console.log(`${slug}: ${l}`);
      gaps = await cityPageAfterFilm(slug);
    }
    // The places' sentences in the other languages: the page is read only once
    // the city is on show, so the film's own translation went without them.
    translateLines([slug], 'city');
    for (const n of gaps.notes) console.log(`${slug}: note — ${n}`);
    if (gaps.blocking.length) {
      console.log(`${slug}: page after the film NOT whole — ${gaps.blocking.join('; ')}`);
      incomplete = true;
    } else {
      console.log(
        `${slug}: page after the film whole — Tools, limits, every highlight with a photo and a sentence`,
      );
    }
  }
  if (incomplete) process.exitCode = 1;
}

async function main() {
  if (command === 'page' && rest.length >= 2) return page(rest[0] as string, rest.slice(1));
  if (command === 'live' && rest.length >= 1) return live(rest);
  if (command === 'materials' && rest.length === 2)
    return materialsPage(rest[0] as string, rest[1] as string);
  if (command === 'story' && rest.length === 2)
    return storyPage(rest[0] as string, rest[1] as string);
  if (command === 'board' && rest.length >= 2)
    return filmedAsCity(scope)
      ? boardPage(rest[0] as string, rest.slice(1))
      : communityBoardPage(rest[0] as string, rest.slice(1));
  console.error(
    'Usage: pnpm film:review page <name> <slug…> [--city | --area]\n       pnpm film:review live <slug…> [--city | --area]',
  );
  process.exit(1);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
