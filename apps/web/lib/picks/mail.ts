/**
 * The two emails about new homes in a Community Picks list (phase888), plain
 * text like the request email. Sent by `scripts/admin/notify-community-picks.ts`.
 *
 *   · to the agent, when the list is followed by them (`watch_new`): which
 *     new homes are in budget, and where in the app to send them — the agent
 *     decides what the client gets (owner: 「agent subscribe 有更新再给clients发」).
 *   · to a client who followed the list themselves: the homes, the list's
 *     link, the agent's name, and the way to stop.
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
  return [
    h.price ? money(h.price) : 'Price on request',
    h.community,
    h.address,
    specs || null,
  ]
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

export function clientMail(p: {
  agentName: string;
  title: string;
  homes: readonly MailHome[];
  url: string;
  stopUrl: string;
}): { subject: string; text: string } {
  return {
    subject: `New in your picks: ${p.homes.length === 1 ? `a home in ${p.homes[0]?.community}` : `${p.homes.length} homes`}`,
    text: [
      `${capital(homesWord(p.homes.length))} listed in your budget in "${p.title}", the communities ${p.agentName} picked for you:`,
      '',
      ...p.homes.map((h) => `· ${homeLine(h)}`),
      '',
      `See them, with each community's video tour: ${p.url}`,
      '',
      `Reply to this email to reach ${p.agentName}.`,
      '',
      `You get this because you followed this list on Percho. Stop these emails: ${p.stopUrl}`,
    ].join('\n'),
  };
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
