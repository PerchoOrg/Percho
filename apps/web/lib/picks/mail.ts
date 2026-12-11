/**
 * The two emails about new homes in a Community Picks list (phase888), plain
 * text like the request email. Sent by `scripts/admin/notify-community-picks.ts`.
 *
 *   · to the agent, when the list is followed by them (`watch_new`): which
 *     new homes are in budget, and where in the app to send them — the agent
 *     decides what the client gets (owner: 「agent subscribe 有更新再给clients发」).
 *   · to a client who followed the list themselves: the homes, the list's
 *     link, the agent's name, and the way to stop. Since phase950 (owner:
 *     「给他发送的邮件也要重新设计 要和community关联」) it is HTML too: the homes
 *     stand under their community — its cover, name, figures, how many are in
 *     budget, NEW in its top right (phase952) — with a button to that
 *     community's card on the list. No listing
 *     photos: FMLS media stays on percho.co (contract §3.1(vii)).
 *
 * Pure.
 */
export interface MailHome {
  price: number | null;
  beds: number | null;
  baths: number | null;
  address: string | null;
  community: string;
}

const money = (n: number) => `$${n.toLocaleString('en-US')}`;

export function homeLine(h: MailHome): string {
  const specs = [h.beds ? `${h.beds} bd` : null, h.baths ? `${h.baths} ba` : null]
    .filter(Boolean)
    .join(' · ');
  return [h.price ? money(h.price) : 'Price on request', h.community, h.address, specs || null]
    .filter(Boolean)
    .join(' — ');
}

const homesWord = (n: number) => (n === 1 ? 'a new home' : `${n} new homes`);

export function agentMail(p: { clientName: string; title: string; homes: readonly MailHome[] }): {
  subject: string;
  text: string;
} {
  return {
    subject: `${capital(homesWord(p.homes.length))} for ${p.clientName}`,
    text: [
      `${capital(homesWord(p.homes.length))} listed in budget in "${p.title}", the picks you made for ${p.clientName}:`,
      '',
      ...p.homes.map((h) => `· ${homeLine(h)}`),
      '',
      `To send them: open Percho, then You → Community Picks → ${p.clientName}.`,
      'They are not sent until you do.',
      '',
      'Percho',
    ].join('\n'),
  };
}

/** A community of the list as its card on the page shows it, for the client's mail. */
export interface MailPlace {
  id: string;
  slug: string;
  name: string;
  /** "Johns Creek, GA" */
  place: string;
  cover: string;
  /** "$610K–$750K · A+ schools · 10 min to GA-400" */
  figures: string;
  /** Homes for sale there in the list's budget now. */
  inBudget: number;
}

/** "in Hillbrooke", "in Hillbrooke and Windward", "in 3 of your communities". */
export function wherePhrase(names: readonly string[]): string {
  const named = [...new Set(names.filter(Boolean))];
  if (named.length === 0) return 'in your picks';
  if (named.length === 1) return `in ${named[0]}`;
  if (named.length === 2) return `in ${named[0]} and ${named[1]}`;
  return `in ${named.length} of your communities`;
}

type ClientHome = MailHome & { communityId?: string };

/** The homes under their communities, in the list's order; a home with no known place last. */
export function homesByPlace(
  homes: readonly ClientHome[],
  places: readonly MailPlace[],
): { place: MailPlace | null; name: string; homes: ClientHome[] }[] {
  const known = places.map((place) => ({
    place,
    name: place.name,
    homes: homes.filter((h) => h.communityId === place.id),
  }));
  const rest = homes.filter((h) => !places.some((p) => p.id === h.communityId));
  const loose = [...new Set(rest.map((h) => h.community))].map((name) => ({
    place: null,
    name,
    homes: rest.filter((h) => h.community === name),
  }));
  return [...known, ...loose].filter((g) => g.homes.length > 0);
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const specsOf = (h: MailHome) =>
  [h.beds ? `${h.beds} bd` : null, h.baths ? `${h.baths} ba` : null].filter(Boolean).join(' · ');

const GREEN = '#0E4534';
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";

export function clientMail(p: {
  agentName: string;
  agentBrokerage?: string | null;
  title: string;
  homes: readonly ClientHome[];
  /** The list's communities as its page shows them; empty, the homes go by name alone. */
  places?: readonly MailPlace[];
  url: string;
  stopUrl: string;
}): { subject: string; text: string; html: string } {
  const groups = homesByPlace(p.homes, p.places ?? []);
  const head = `${capital(homesWord(p.homes.length))} ${wherePhrase(groups.map((g) => g.name))}`;
  const first = p.agentName.split(' ')[0] || p.agentName;
  const lead = `Just listed in your budget, in "${p.title}", the communities ${p.agentName} picked for you.`;
  const linkOf = (g: (typeof groups)[number]) => (g.place ? `${p.url}#${g.place.slug}` : p.url);

  const text = [
    `${head}.`,
    lead,
    '',
    ...groups.flatMap((g) => [
      g.place ? `${g.name}, ${g.place.place}` : g.name,
      ...(g.place?.figures ? [g.place.figures] : []),
      ...g.homes.map(
        (h) =>
          `· ${[h.price ? money(h.price) : 'Price on request', h.address, specsOf(h) || null]
            .filter(Boolean)
            .join(' — ')}`,
      ),
      `See ${g.name} and its tour: ${linkOf(g)}`,
      '',
    ]),
    `Reply to this email to reach ${p.agentName}.`,
    '',
    `You get this because you followed this list on Percho. Stop these emails: ${p.stopUrl}`,
  ].join('\n');

  const homeRow = (h: ClientHome) => `
          <tr><td style="padding:12px 0;border-top:1px solid #E2E2E2;font-family:${FONT}">
            <div style="font-size:17px;font-weight:700;color:#111">${h.price ? money(h.price) : 'Price on request'}</div>
            ${specsOf(h) ? `<div style="font-size:14px;color:#5E5E5E">${esc(specsOf(h))}</div>` : ''}
            ${h.address ? `<div style="font-size:14px;color:#5E5E5E">${esc(h.address)}</div>` : ''}
          </td></tr>`;

  const card = (g: (typeof groups)[number]) => {
    const pl = g.place;
    // Worded as the buyer's button in the app (phase952).
    const count = pl
      ? `${Math.max(pl.inBudget, g.homes.length)} for sale in your budget · ${g.homes.length} new`
      : `${g.homes.length} new`;
    return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border:1px solid #E2E2E2;border-radius:16px;border-collapse:separate;overflow:hidden">
      ${pl?.cover ? `<tr><td><a href="${esc(linkOf(g))}"><img src="${esc(pl.cover)}" alt="${esc(g.name)}" width="560" style="display:block;width:100%;height:auto;border:0;border-radius:16px 16px 0 0"></a></td></tr>` : ''}
      <tr><td style="padding:14px 16px 4px;font-family:${FONT}">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td style="font-family:Georgia,'Times New Roman',serif;font-size:22px;font-weight:700;color:#111">${esc(g.name)}</td>
          <td align="right" valign="top" style="padding-left:8px"><span style="display:inline-block;padding:3px 8px;border-radius:6px;background:${GREEN};color:#fff;font-family:${FONT};font-size:13px;font-weight:800;letter-spacing:0.6px">NEW</span></td>
        </tr></table>
        ${pl ? `<div style="font-size:14px;color:#5E5E5E">${esc(pl.place)}</div>` : ''}
        ${pl?.figures ? `<div style="margin-top:6px;font-size:14px;font-weight:600;color:#111">${esc(pl.figures)}</div>` : ''}
        <div style="margin-top:12px;font-size:12px;font-weight:700;letter-spacing:0.8px;text-transform:uppercase;color:${GREEN}">${esc(count)}</div>
      </td></tr>
      <tr><td style="padding:0 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${g.homes.map(homeRow).join('')}
      </table></td></tr>
      <tr><td style="padding:4px 16px 16px">
        <a href="${esc(linkOf(g))}" style="display:block;padding:13px 0;border-radius:12px;background:${GREEN};color:#fff;text-align:center;text-decoration:none;font-family:${FONT};font-size:16px;font-weight:600">See ${esc(g.name)} and its tour ›</a>
      </td></tr>
    </table>`;
  };

  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#F2F2F2">
<div style="display:none;max-height:0;overflow:hidden">${esc(lead)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F2F2F2"><tr><td align="center" style="padding:24px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-radius:20px"><tr><td style="padding:24px 20px 8px;font-family:${FONT}">
    <div style="font-size:12px;font-weight:600;letter-spacing:0.8px;text-transform:uppercase;color:#737373">${esc([p.agentName, p.agentBrokerage].filter(Boolean).join(' · '))}</div>
    <h1 style="margin:6px 0 6px;font-size:26px;line-height:31px;color:#111">${esc(head)}</h1>
    <p style="margin:0 0 20px;font-size:16px;line-height:23px;color:#5E5E5E">${esc(lead)}</p>
    ${groups.map(card).join('')}
    <p style="margin:4px 0 20px;font-size:15px;color:#111">Reply to this email to reach ${esc(first)}.</p>
  </td></tr></table>
  <p style="max-width:560px;margin:16px auto 0;font-family:${FONT};font-size:12px;line-height:17px;color:#737373">You get this because you followed this list on Percho. <a href="${esc(p.stopUrl)}" style="color:#737373">Stop these emails</a></p>
</td></tr></table>
</body></html>`;

  return { subject: head, text, html };
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
