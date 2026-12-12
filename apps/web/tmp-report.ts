import { readFileSync, writeFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { jsonIn } from './lib/cities/ask';

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', process.env.SUPABASE_SERVICE_ROLE_KEY ?? '');
const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const norm = (s: string) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ');
const key = (n: string) => n.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\b(the|of|at|super market|supermarket|school|park)\b/g, '').replace(/\s+/g, ' ').trim().split(' ').slice(0, 2).join(' ');
const pages = new Map<string, string | null>();
async function page(url: string) {
  if (!pages.has(url)) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { 'user-agent': 'Mozilla/5.0' } });
      pages.set(url, norm((await res.text()).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;|&#8217;/g, "'")));
    } catch { pages.set(url, null); }
  }
  return pages.get(url) ?? null;
}
async function quoteMark(url?: string, quote?: string) {
  if (!url || !quote) return '<span class="q none">无引文</span>';
  const p = await page(url);
  if (p === null) return '<span class="q unk">网页打不开</span>';
  return p.includes(norm(quote).slice(0, 60)) ? '<span class="q ok">✓ 原网页找到</span>' : '<span class="q no">✗ 原网页没找到</span>';
}
const link = (u?: string) => (u && /^https?:/.test(u) ? `<a href="${esc(u)}" target="_blank">${esc(u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 50))}</a>` : '');

type Col = { title: string; meta: string; v: Record<string, any> | null };
function file(name: string) {
  const r = JSON.parse(readFileSync(`/tmp/p1/compare/${name}.json`, 'utf8'));
  return { v: jsonIn(r.text) as Record<string, any>, meta: `$${r.cost.toFixed(2)} · ${Math.round(r.seconds / 60 * 10) / 10} 分钟 · 搜索 ${r.usage.searches} 次 · 读入 ${Math.round((r.usage.input + r.usage.cacheRead) / 1000)}k token` };
}

async function communitySection(name: string, id: string, city: string) {
  const { data } = await sb.from('community_tour_runs').select('created_at, step_results->agent_research').eq('community_id', id).order('created_at', { ascending: false });
  const g = (data ?? []).map((d: any) => d.agent_research?.agents?.gemini_a).find((x: any) => x?.ok);
  const op = file(`${name}--claude-opus-5-5`);
  const so = file(`${name}--claude-sonnet-5-5`);
  const cols: Col[] = [
    { title: 'Gemini（库里现有，gemini-3.7-flash）', meta: `约 $0.01 · 读入 ${Math.round((g?.usage?.input_tokens ?? 0) / 1000)}k token`, v: g?.parsed ?? null },
    { title: 'Claude Opus 5.5', meta: op.meta, v: op.v },
    { title: 'Claude Sonnet 5.5', meta: so.meta, v: so.v },
  ];
  const sets = cols.map((c) => new Set(((c.v?.pois ?? []) as any[]).map((p) => key(p.name))));
  const html = cols.map((c, i) => {
    const pois = (c.v?.pois ?? []) as any[];
    const others = sets.filter((_, j) => j !== i);
    const rows = pois.map((p) => {
      const k = key(p.name);
      const shared = others.filter((s) => s.has(k)).length;
      return `<li class="${shared === 2 ? 'all' : shared === 1 ? 'some' : 'only'}"><b>${esc(p.name)}</b> <span class="tag">${esc(p.bucket)}</span>${p.approx_miles != null ? ` <span class="mi">${esc(p.approx_miles)} mi</span>` : ''}<br><span class="why">${esc(p.why)}</span> ${link(p.source)}</li>`;
    }).join('');
    const skipped = ((c.v?.buckets_deliberately_skipped ?? []) as any[]).map((s) => `<li>${esc(s.bucket)}：${esc(s.why)}</li>`).join('');
    return `<div class="col"><h4>${esc(c.title)}</h4><div class="meta">${esc(c.meta)}</div>
      <p class="angle">${esc(c.v?.narrative_angle ?? '')}</p>
      <p class="site">官网：${link(c.v?.community_site) || '—'}</p>
      <div class="n">${pois.length} 个地点</div><ol>${rows}</ol>
      ${skipped ? `<details><summary>自述跳过 / 没查到</summary><ul class="sk">${skipped}</ul></details>` : ''}</div>`;
  }).join('');
  return `<section><h2>${esc(name)} <small>${esc(city)}</small></h2><div class="grid">${html}</div></section>`;
}

async function citySection() {
  const { data: city } = await sb.from('cities').select('id').eq('name', 'Canton').eq('status', 'active').single();
  const { data: runs } = await sb.from('city_tour_runs').select('step_results->agent_research').eq('city_id', city?.id ?? '');
  const c = (runs ?? []).map((d: any) => d.agent_research?.agents?.gemini_a).find((a: any) => a?.ok && String(a.model).includes('carbon'));
  const op = file('Canton-city--claude-opus-5-5');
  const so = file('Canton-city--claude-sonnet-5-5');
  const carbon = { ...c.parsed, ...(c.parsed.context ?? {}), skipped: c.parsed.buckets_deliberately_skipped, research_status: c.parsed.context?.status };
  const cols: Col[] = [
    { title: 'Carbon（库里现有，gemini-4-carbon）', meta: `约 $0.64 · ${Math.round((c.seconds ?? 0) / 6) / 10} 分钟`, v: carbon },
    { title: 'Claude Opus 5.5', meta: op.meta, v: op.v },
    { title: 'Claude Sonnet 5.5', meta: so.meta, v: so.v },
  ];
  const parts: string[] = [];
  const tally: string[] = [];
  for (const col of cols) {
    const hs = (col.v?.highlights ?? []) as any[];
    let ok = 0, checked = 0;
    const rows: string[] = [];
    for (const h of hs) {
      const mark = await quoteMark(h.url, h.quote);
      if (mark.includes('✓')) ok++;
      if (h.url && h.quote) checked++;
      rows.push(`<li><b>${esc(h.name)}</b> <span class="tag">${esc(h.kind)}</span>${h.film_priority ? ` <span class="tag p">${esc(h.film_priority)}</span>` : ''}<br><span class="why">${esc(h.fact)}</span>${h.quote ? `<br><span class="quote">“${esc(h.quote)}”</span>` : ''}<br>${mark} ${link(h.url)}</li>`);
    }
    tally.push(`${col.title.split('（')[0]}：${ok}/${checked}`);
    const st = col.v?.storytelling?.hook?.story ?? '';
    const skipped = ((col.v?.skipped ?? []) as any[]).map((s) => `<li>${esc(s.kind ?? s.bucket)}：${esc(s.why)}</li>`).join('');
    parts.push(`<div class="col"><h4>${esc(col.title)}</h4><div class="meta">${esc(col.meta)}</div>
      <p class="status">自评完成度：<b>${esc(typeof col.v?.research_status === 'string' ? col.v.research_status : JSON.stringify(col.v?.research_status ?? '—'))}</b></p>
      <p class="angle">${esc(col.v?.narrative_angle ?? '')}</p>
      ${st ? `<p class="hook"><b>开场钩子：</b>${esc(st)}</p>` : ''}
      <div class="n">${hs.length} 条 highlights · 引文在原网页找到 ${ok}/${checked}</div><ol>${rows.join('')}</ol>
      ${skipped ? `<details open><summary>自述跳过 / 没查到</summary><ul class="sk">${skipped}</ul></details>` : ''}</div>`);
  }
  return { html: `<section><h2>Canton <small>城市 research</small></h2><div class="grid">${parts.join('')}</div></section>`, tally };
}

(async () => {
  const comm = [
    await communitySection('Woodmont', '548efb20-f97e-476c-b414-5136232ede86', 'Canton · 高尔夫社区'),
    await communitySection('Harlow', 'df72f7ff-d847-4e61-b984-e29a0040e521', 'Roswell · amenity'),
    await communitySection('Hemingway', 'df7c27ec-2605-4b48-8e8b-c3721bdb8889', 'Cumming · 新房'),
  ];
  const city = await citySection();
  const analysis = readFileSync('/tmp/p1/analysis.html', 'utf8').replace('{{TALLY}}', city.tally.join('，'));
  writeFileSync('/tmp/p1/research-compare.html', `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Research 模型对比 — 2026-12-12</title><style>
body{font:15px/1.5 -apple-system,system-ui,sans-serif;margin:0;padding:16px;color:#1a1a1a;background:#fafaf8}
h1{font-size:22px;margin:0 0 4px}h2{font-size:19px;margin:28px 0 8px;border-top:2px solid #0E4534;padding-top:12px}h2 small{font-weight:400;color:#666;font-size:14px}
.box{background:#fff;border:1px solid #ddd;border-radius:10px;padding:12px 16px;margin:12px 0}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}@media(max-width:900px){.grid{grid-template-columns:1fr}}
.col{background:#fff;border:1px solid #ddd;border-radius:10px;padding:10px 12px;min-width:0}
h4{margin:0;font-size:16px;color:#0E4534}.meta{font-size:12px;color:#666;margin-bottom:6px}
.angle{font-size:13px;color:#333;background:#f3f5f2;padding:6px 8px;border-radius:6px}.hook{font-size:13px}.status,.site{font-size:13px;margin:4px 0}
.n{font-weight:600;font-size:13px;margin-top:6px}ol{padding-left:20px;margin:4px 0}li{margin:6px 0;font-size:13.5px}
li.all{border-left:3px solid #9bc4a8;padding-left:6px}li.some{border-left:3px solid #e4cf7a;padding-left:6px}li.only{border-left:3px solid #e39b9b;padding-left:6px}
.tag{font-size:11px;background:#eee;border-radius:4px;padding:0 5px;color:#444}.tag.p{background:#dfeee4}.mi{font-size:11px;color:#777}
.why{color:#444}.quote{color:#555;font-style:italic;font-size:12.5px}a{color:#0E4534;font-size:12px;word-break:break-all}
.q{font-size:11.5px;font-weight:600}.q.ok{color:#1c7a3c}.q.no{color:#b3261e}.q.unk,.q.none{color:#888}
.sk li{font-size:12.5px;color:#7a4a00}table{border-collapse:collapse;font-size:13.5px}td,th{border:1px solid #ddd;padding:4px 8px;text-align:left}
.legend span{display:inline-block;padding:0 6px;margin-right:6px;font-size:12px}
</style></head><body><h1>Research 模型对比</h1><div class="meta">2026-12-12 · 3 个社区 + Canton 城市 · 同一个问题分别问 Gemini/Carbon、Claude Opus 5.5、Claude Sonnet 5.5</div>
${analysis}
<div class="legend box">社区地点左边的颜色：<span style="border-left:3px solid #9bc4a8">三家都有</span><span style="border-left:3px solid #e4cf7a">另一家也有</span><span style="border-left:3px solid #e39b9b">只有这一家</span>（按名字前两个词粗配，可能有少量错配）</div>
${comm.join('')}${city.html}</body></html>`);
  console.log('tally', city.tally.join(' | '));
})();
