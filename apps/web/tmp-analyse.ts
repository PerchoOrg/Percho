import { readFileSync, readdirSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { jsonIn } from './lib/cities/ask';
import { parseCityResearch } from './lib/cities/city-research';

const DIR = '/tmp/p1/compare';
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', process.env.SUPABASE_SERVICE_ROLE_KEY ?? '');
const norm = (s: string) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ');

async function quotesStand(hs: Array<{ url?: string; quote?: string }>) {
  const withQ = hs.filter((h) => h.url && h.quote).slice(0, 20);
  let stood = 0;
  await Promise.all(withQ.map(async (h) => {
    try {
      const res = await fetch(h.url ?? '', { signal: AbortSignal.timeout(20_000), headers: { 'user-agent': 'Mozilla/5.0' } });
      const page = norm((await res.text()).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'"));
      const q = norm(h.quote ?? '').slice(0, 60);
      if (page.includes(q)) stood++;
    } catch {}
  }));
  return `${stood}/${withQ.length} quotes found on their pages`;
}

async function main() {
  for (const f of readdirSync(DIR).sort()) {
    const r = JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8')) as { ok: boolean; text?: string; cost: number; seconds: number; usage: Record<string, number> };
    const head = `${f.replace('.json', '')}: $${r.cost.toFixed(2)} ${r.seconds}s searches ${r.usage.searches} in ${r.usage.input} out ${r.usage.output}`;
    if (!r.ok || !r.text) { console.log(head, 'FAILED'); continue; }
    const v = jsonIn(r.text) as Record<string, unknown> | null;
    if (f.startsWith('Canton-city')) {
      const res = parseCityResearch(v);
      const places = res.highlights.filter((h) => h.kind !== 'homes').length;
      console.log(head, `| highlights ${res.highlights.length} (places ${places}) | ${await quotesStand(res.highlights)} | opening: ${JSON.stringify((v as any)?.telling ?? (v as any)?.story ?? '').slice(0, 200)}`);
    } else {
      const pois = (v?.pois as Array<{ name: string; bucket: string }>) ?? [];
      console.log(head, `| pois ${pois.length} buckets ${new Set(pois.map((p) => p.bucket)).size} site ${v?.community_site ?? '-'}\n   ${pois.map((p) => p.name).join(' · ')}`);
    }
  }
  // the stored Gemini / Carbon answers
  const ids = { Woodmont: '548efb20-f97e-476c-b414-5136232ede86', Harlow: 'df72f7ff-d847-4e61-b984-e29a0040e521', Hemingway: 'df7c27ec-2605-4b48-8e8b-c3721bdb8889' };
  for (const [name, id] of Object.entries(ids)) {
    const { data } = await sb.from('community_tour_runs').select('step_results->agent_research').eq('community_id', id).order('created_at', { ascending: false });
    const g = (data ?? []).map((d: any) => d.agent_research?.agents?.gemini_a).find((a: any) => a?.ok);
    const pois = (g?.parsed?.pois ?? []) as Array<{ name: string; bucket: string }>;
    console.log(`${name}--gemini (stored): pois ${pois.length} buckets ${new Set(pois.map((p) => p.bucket)).size} site ${g?.parsed?.community_site ?? '-'}\n   ${pois.map((p) => p.name).join(' · ')}`);
  }
  const { data: city } = await sb.from('cities').select('id').eq('name', 'Canton').eq('status', 'active').single();
  const { data: runs } = await sb.from('city_tour_runs').select('step_results->agent_research').eq('city_id', city?.id ?? '');
  const c = (runs ?? []).map((d: any) => d.agent_research?.agents?.gemini_a).find((a: any) => a?.ok && String(a.model).includes('carbon'));
  const hs = (c?.parsed?.highlights ?? []) as Array<{ url?: string; quote?: string; kind: string }>;
  console.log(`Canton-city--carbon (stored): usage ${JSON.stringify(c?.usage)} | highlights ${hs.length} (places ${hs.filter((h) => h.kind !== 'homes').length}) | ${await quotesStand(hs)}`);
}
main();
