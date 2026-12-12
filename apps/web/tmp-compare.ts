import { mkdirSync, writeFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { askClaude } from './lib/ai/claude';
import { buildResearchPrompt } from './lib/ai/community-tour-prompt';
import { buildCityResearchPrompt } from './lib/cities/city-research';
import { parseCityProfile } from './lib/zod/city-profile';

const OUT = '/tmp/p1/compare';
mkdirSync(OUT, { recursive: true });
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', process.env.SUPABASE_SERVICE_ROLE_KEY ?? '');
const MODELS = ['claude-opus-5-5', 'claude-sonnet-5-5'];
const COMMUNITIES = ['548efb20-f97e-476c-b414-5136232ede86', 'df72f7ff-d847-4e61-b984-e29a0040e521', 'df7c27ec-2605-4b48-8e8b-c3721bdb8889'];

async function main() {
  const jobs: Array<() => Promise<void>> = [];
  const { data: cs } = await sb.from('communities').select('id, name, city, state, zip, lat, lng').in('id', COMMUNITIES);
  for (const c of cs ?? []) {
    const prompt = buildResearchPrompt(c);
    for (const model of MODELS)
      jobs.push(async () => {
        const r = await askClaude(prompt, { model, label: `compare ${c.name}`, search: true, maxTokens: 32_000 });
        writeFileSync(`${OUT}/${c.name}--${model}.json`, JSON.stringify(r, null, 1));
        console.log(c.name, model, r.ok, `$${r.cost.toFixed(2)}`, `${r.seconds}s`, r.ok ? '' : r.error);
      });
  }
  const { data: city } = await sb.from('cities').select('name, state, lat, lng').eq('name', 'Canton').eq('status', 'active').single();
  const { data: rows } = await sb.from('cities').select('name, profile').neq('name', 'Canton').not('profile', 'is', null);
  const others = (rows ?? []).flatMap((x) => {
    const opening = parseCityProfile(x.profile)?.film.lines[0]?.say;
    return opening ? [{ city: x.name, opening }] : [];
  });
  if (city) {
    const prompt = buildCityResearchPrompt(city, others);
    for (const model of MODELS)
      jobs.push(async () => {
        const r = await askClaude(prompt, { model, label: 'compare Canton-city', search: true, maxTokens: 128_000 });
        writeFileSync(`${OUT}/Canton-city--${model}.json`, JSON.stringify(r, null, 1));
        console.log('Canton city', model, r.ok, `$${r.cost.toFixed(2)}`, `${r.seconds}s`, r.ok ? '' : r.error);
      });
  }
  await Promise.all(jobs.map((j) => j()));
}
main();
