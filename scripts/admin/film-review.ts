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
import { CITY_FILM_SECTIONS } from '../../apps/web/lib/cities/chapters';
import { isOffAir, putOnShow } from '../../apps/web/lib/poi/tour-steps/assemble';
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

const STORY_CSS = `body{margin:0;font:15px/1.55 -apple-system,"PingFang SC",sans-serif;color:#141414;background:#fff}main{max-width:900px;margin:auto;padding:20px 16px 48px}h1{font-size:22px;margin:0 0 4px;color:#0E4534}h2{font-size:18px;margin:28px 0 8px;color:#0E4534}p{margin:6px 0}.sub{color:#555;font-size:13px}.card{border:1px solid #e5e5e5;border-radius:12px;padding:12px 14px;margin:8px 0}.beat{display:grid;grid-template-columns:64px 1fr;gap:10px}.t{color:#0E4534;font-weight:600;font-size:13px}.t small{display:block;color:#777;font-weight:400}.say{font-size:16px}.shots{margin:6px 0 0;padding-left:18px;color:#444;font-size:13px}.fig{display:inline-block;margin-top:6px;font-size:13px;background:#F1F5F3;border-radius:6px;padding:2px 8px}.tag{display:inline-block;font-size:12px;border:1px solid #ccc;border-radius:10px;padding:0 7px;margin-right:4px;color:#555}.ok{color:#0E7A3E}.no{color:#B3261E}.un{color:#A15C00}a{color:#0E4534}`;

const SECTION_OF: Record<string, string> = Object.fromEntries(
	CITY_FILM_SECTIONS.flatMap((s) => s.chapters.map((c) => [c, s.label])),
);

/** The review page of a city's direction, from its newest run's `story` step. */
async function storyPage(name: string, slug: string) {
	const { data: place } = await sb
		.from("cities")
		.select("id, name")
		.eq("slug", slug)
		.maybeSingle();
	if (!place) throw new Error(`${slug}: no such city`);
	const { data: runs } = await sb
		.from("city_tour_runs")
		.select("id, step_results")
		.eq("city_id", place.id)
		.order("created_at", { ascending: false })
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
		throw new Error(
			`${slug}: no run has a story — run \`pnpm tour ${slug} --city --steps story\``,
		);
	const story = (run.step_results as { story: Story }).story;
	const nameOf = new Map(story.highlights.map((h) => [h.id, h.name]));
	const CHECK: Record<string, [string, string]> = {
		"on its page": ["ok", "出处页面上有这句话"],
		"not on its page": ["no", "出处页面上没有这句话"],
		"page unreadable": ["un", "出处页面打不开（挡脚本或已失效）"],
		"no page": ["no", "没给出处"],
	};
	let at = 0;
	const beats = story.beats
		.map((b) => {
			const from = at;
			at += b.seconds;
			return `<div class="card beat"><div class="t">${from}–${at}s<small>${esc(b.chapter)}</small></div><div><div class="say">${esc(b.say)}</div>${
				(b.figures ?? (b.figure ? [b.figure] : []))
					.map(
						(f) =>
							`<div class="fig">字幕 <strong>${esc(f.value)}</strong> ${esc(f.label)}${f.source ? ` · ${esc(f.source)}` : ""}</div> `,
					)
					.join("")
			}<ul class="shots">${b.shots.map((x) => `<li>${esc(x)}</li>`).join("")}</ul><p class="sub">${b.highlights.map((h) => `<span class="tag">${esc(nameOf.get(h) ?? h)}</span>`).join("")}</p></div></div>`;
		})
		.join("");
	const highlights = story.highlights
		.map(
			(h) =>
				`<div class="card"><strong>${esc(h.id)} · ${esc(h.name)}</strong> <span class="tag">${esc(h.chapter)}</span><p>${esc(h.why)}</p>${h.facts
					.map((f) => {
						const [cls, label] = CHECK[f.checked ?? "no page"] ?? [
							"no",
							f.checked ?? "",
						];
						return `<p class="sub">· ${esc(f.text)} — <span class="${cls}">${label}</span>${f.url ? ` <a href="${esc(f.url)}">出处</a>` : ""}</p>`;
					})
					.join(
						"",
					)}<p class="sub">要拍的画面：${h.shots.map(esc).join("；")}</p></div>`,
		)
		.join("");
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
			: ""
	}${story.signature ? `<p><strong>招牌章节名：</strong>${esc(story.signature)}</p>` : ""}</div>
<h2>各部分时长</h2><div class="card">${[...sectionSeconds]
		.map(([label, n]) => `<p>${esc(label)} ${n} 秒（${Math.round((n / story.seconds) * 100)}%）</p>`)
		.join("")}${
		story.problems?.length
			? `<p class="no">还没过的规则：${story.problems.map(esc).join("；")}</p>`
			: '<p class="ok">所有规则都通过了</p>'
	}</div>
<h2>故事线</h2>${beats}
<h2>Highlights 和事实</h2>${highlights}
<h2>考虑过但没用</h2>${story.left_out.map((l) => `<div class="card"><strong>${esc(l.name)}</strong><p class="sub">${esc(l.why)}</p></div>`).join("")}
</main></body></html>`;
	const dir = resolve(__dirname, "../../apps/web/public/demos", name);
	mkdirSync(dir, { recursive: true });
	writeFileSync(resolve(dir, "index.html"), html);
	console.log(
		`run ${run.id.slice(0, 8)} → apps/web/public/demos/${name}/index.html`,
	);
	console.log(`after the push: https://www.percho.co/demos/${name}/index.html`);
}

/** What the fetch found for each beat of a city's direction (phase856). */
async function materialsPage(name: string, slug: string) {
  const { readCityPhotoPool } = await import('../../apps/web/lib/cities/photo-pool');
  const { highlightsOf } = await import('../../apps/web/lib/cities/highlights');
  const { data: place } = await sb.from('cities').select('id, name').eq('slug', slug).maybeSingle();
  if (!place) throw new Error(`${slug}: no such city`);
  const { data: runs } = await sb
    .from('city_tour_runs')
    .select('id, step_results')
    .eq('city_id', place.id)
    .order('created_at', { ascending: false })
    .limit(10);
  type Beat = { chapter: string; seconds: number; say: string; highlights: string[]; shots: string[] };
  const run = (runs ?? []).find((r) => {
    const st = r.step_results as { story?: { beats?: unknown }; resolve?: unknown };
    return st.story?.beats && st.resolve;
  });
  if (!run) throw new Error(`${slug}: no run has a story and its fetch`);
  const story = (run.step_results as { story: { beats: Beat[]; highlights: Array<{ id: string; name: string }> } })
    .story;
  const highlights = highlightsOf(run.step_results);
  // biome-ignore lint/suspicious/noExplicitAny: the lib takes TourDb
  const pool = await readCityPhotoPool(sb as any, place.id, place.name);
  const ids = pool.map((p) => p.id);
  const paths = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await sb.from('poi_photos').select('id, storage_path').in('id', ids.slice(i, i + 200));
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
    `<figure><img loading="lazy" src="${URL}/storage/v1/object/public/listing-photos/${esc(paths.get(p.id) ?? '')}"><figcaption>${esc(SOURCE[p.source] ?? p.source)} · ${esc(p.description.slice(0, 90))}</figcaption></figure>`;
  const usableOf = (placeId: string | null | undefined) =>
    placeId ? pool.filter((p) => p.placeId === placeId && p.usable).sort((a, b) => b.score - a.score) : [];
  const general = pool
    .filter((p) => p.usable && (p.placeType === 'city_view' || p.placeType === 'community_amenity'))
    .sort((a, b) => b.score - a.score);
  let at = 0;
  let thin = 0;
  const beats = story.beats
    .map((b, i) => {
      const from = at;
      at += b.seconds;
      const places = b.highlights.flatMap((id) => {
        const h = highlights.find((x) => x.story_id === id);
        return h ? [h] : [];
      });
      const own = places.flatMap((h) => usableOf(h.place_id));
      const shown = own.length > 0 ? own : general;
      if (places.length > 0 && own.length < 2) thin += 1;
      const placeLine = places
        .map((h) => `${esc(h.name)}：${usableOf(h.place_id).length} 张可用${h.place_id ? '' : '（地图上没找到）'}`)
        .join(' · ');
      return `<section class="card"><div class="t">${i + 1} · ${from}–${at}s · ${esc(b.chapter)}</div><p class="say">${esc(b.say)}</p><p class="sub">要的画面：${b.shots.map(esc).join('；')}</p><p class="sub">${
        placeLine || '这段没有指定地点 — 下面是城市通用画面和社区画面'
      }${own.length < 2 && places.length ? ' <span class="no">· 素材不够，会用通用画面</span>' : ''}</p><div class="grid">${shown.slice(0, 8).map(thumb).join('')}</div></section>`;
    })
    .join('');
  const title = `${place.name} · 素材（按定调取）`;
  const total = pool.length;
  const usable = pool.filter((p) => p.usable).length;
  const css = `${STORY_CSS}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin-top:8px}figure{margin:0}img{width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:8px;background:#eee}figcaption{font-size:11px;color:#555;line-height:1.35;margin-top:3px}`;
  const html = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${css}</style></head><body><main>
<h1>${title}</h1><p class="sub">定调认可后，管线按它的地点去取照片（Google、市政府和旅游局网站、Commons、FMLS 社区图集、学校官网），再按规则过滤（有人的、重复的、同一场景的、食物和室内的都去掉）。这里每段列出它要的画面和找到的可用照片（最多 8 张，按质量排）。还没有写稿。共 ${total} 张照片，${usable} 张可用；${thin} 段自己的地点不到 2 张可用照片。</p>
${beats}
</main></body></html>`;
  const dir = resolve(__dirname, '../../apps/web/public/demos', name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(resolve(dir, 'index.html'), html);
  console.log(`run ${run.id.slice(0, 8)}: ${usable} usable of ${total}, ${thin} beat(s) thin → apps/web/public/demos/${name}/index.html`);
}

async function live(slugs: string[]) {
  for (const slug of slugs) {
    const { pending } = await filmsOf(slug);
    if (!pending) {
      console.log(`${slug}: no off-air cut — nothing to put on show`);
      continue;
    }
    // biome-ignore lint/suspicious/noExplicitAny: the lib takes TourDb
    const shown = await putOnShow(sb as any, scope, pending.id);
    if ('error' in shown) throw new Error(`${slug}: ${shown.message}`);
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
  if (command === 'materials' && rest.length === 2)
    return materialsPage(rest[0] as string, rest[1] as string);
  if (command === 'story' && rest.length === 2) return storyPage(rest[0] as string, rest[1] as string);
  console.error(
    'Usage: pnpm film:review page <name> <slug…> [--city]\n       pnpm film:review live <slug…> [--city]',
  );
  process.exit(1);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
