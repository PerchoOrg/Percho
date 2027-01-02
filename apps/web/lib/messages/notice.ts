/**
 * The words a new message arrives in (phase1137): the push, and the email
 * that stands in for it when no phone of theirs takes one. Pure;
 * `./notify.ts` sends.
 *
 * The email carries the message itself, so it can be read where it lands, and
 * one link that opens the thread in the app. The agent is told a buyer's
 * address nowhere (the buyer wrote inside the app): theirs says that a reply
 * to it goes nowhere.
 */
import type { PushMessage } from '../push/payload';

export type Mail = {
  /** "Emily via Percho" */
  fromName: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
};

export type Notice = { push: PushMessage; mail: Mail };

/** Where an email's button goes; the app opens it, `/messages/…` on the web hands out the app. */
export const threadLink = (origin: string, side: 'buyer' | 'agent', threadId: string) =>
  side === 'buyer' ? `${origin}/messages/${threadId}` : `${origin}/messages/client/${threadId}`;

/** A buyer's message, to the agent. */
export function toAgent(p: {
  origin: string;
  threadId: string;
  name: string;
  community: string | null;
  body: string;
}): Notice {
  const about = p.community ? ` about ${p.community}` : '';
  return {
    push: {
      title: p.community ? `${p.name} · ${p.community}` : p.name,
      body: p.body,
      path: `/agent/clients/${p.threadId}`,
      thread: p.threadId,
    },
    mail: letter({
      fromName: p.name,
      subject: `${p.name} sent you a message${about}`,
      lead: `${p.name} wrote to you in Percho${about}:`,
      body: p.body,
      button: 'Answer in Percho',
      link: threadLink(p.origin, 'agent', p.threadId),
      foot: 'A reply to this email does not reach them. You get one email until you open the conversation.',
    }),
  };
}

/** An agent's message, to the buyer. */
export function toBuyer(p: {
  origin: string;
  threadId: string;
  agentName: string;
  agentEmail: string;
  body: string;
}): Notice {
  return {
    push: {
      title: p.agentName,
      body: p.body,
      path: `/messages/${p.threadId}`,
      thread: p.threadId,
    },
    mail: {
      ...letter({
        fromName: p.agentName,
        subject: `${p.agentName} sent you a message`,
        lead: `${p.agentName} wrote to you in Percho:`,
        body: p.body,
        button: 'Answer in Percho',
        link: threadLink(p.origin, 'buyer', p.threadId),
        foot: 'You get one email until you open the conversation.',
      }),
      replyTo: p.agentEmail,
    },
  };
}

/** A list, or new homes in one, sent to a client who has the app. */
export function picksToBuyer(p: {
  origin: string;
  pickId: string;
  code: string;
  title: string;
  agentName: string;
  agentEmail: string;
  /** New homes sent in a list they already have; 0 for a new list. */
  homes: number;
}): Notice {
  const what =
    p.homes === 0 ? 'Community Picks' : p.homes === 1 ? 'a new home' : `${p.homes} new homes`;
  return {
    push: {
      title: `${p.agentName} sent you ${what}`,
      body: p.title,
      path: `/picks/${p.code}`,
      thread: p.pickId,
    },
    mail: {
      ...letter({
        fromName: p.agentName,
        subject: `${p.agentName} sent you ${what}`,
        lead: `${p.agentName} sent you ${what} in Percho:`,
        body: p.title,
        button: 'Open in Percho',
        link: `${p.origin}/p/${p.code}`,
        foot: `Reply to this email to reach ${p.agentName}.`,
      }),
      replyTo: p.agentEmail,
    },
  };
}

/**
 * New homes of a list, sent into its conversation with the agent's line
 * (phase1672): one notice for the line and the homes, where there had been one
 * for each. The push opens the conversation, where the homes stand; the email
 * the list, which has them without the app.
 */
export function homesToThem(
  p: Parameters<typeof picksToBuyer>[0] & {
    threadId: string;
    /** The conversation, as the one who is told opens it. */
    path: string;
    line: string;
  },
): Notice {
  const told = picksToBuyer({ ...p, title: p.line || p.title });
  return {
    push: {
      title: p.line ? p.agentName : told.push.title,
      body: told.push.body,
      path: p.path,
      thread: p.threadId,
    },
    mail: told.mail,
  };
}

/** A letter of plain lines, from Percho itself. */
export const plainMail = (p: { subject: string; text: string }): Mail => ({
  fromName: 'Percho',
  subject: p.subject,
  text: p.text,
  html: `<pre style="margin:0;font-family:${FONT};font-size:15px;line-height:22px;white-space:pre-wrap">${esc(p.text)}</pre>`,
});

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
const GREEN = '#0E4534';

function letter(p: {
  fromName: string;
  subject: string;
  lead: string;
  body: string;
  button: string;
  link: string;
  foot: string;
}): Mail {
  return {
    fromName: `${p.fromName} via Percho`,
    subject: p.subject,
    text: [p.lead, '', p.body, '', `${p.button}: ${p.link}`, '', p.foot, '', 'Percho'].join('\n'),
    html: `<!doctype html><html><head>
<meta name="format-detection" content="telephone=no,address=no,email=no,date=no">
</head><body style="margin:0;padding:0;background:#F2F2F2">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F2F2F2"><tr><td align="center" style="padding:20px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:20px"><tr><td style="padding:24px 20px;font-family:${FONT}">
    <p style="margin:0 0 12px;font-size:15px;line-height:21px;color:#5E5E5E">${esc(p.lead)}</p>
    <p style="margin:0 0 20px;font-size:18px;line-height:26px;color:#111;white-space:pre-line">${esc(p.body)}</p>
    <a href="${esc(p.link)}" style="display:block;padding:13px 0;border-radius:12px;background:${GREEN};color:#fff;text-align:center;text-decoration:none;font-size:16px;font-weight:600">${esc(p.button)}</a>
    <p style="margin:16px 0 0;font-size:13px;line-height:18px;color:#737373">${esc(p.foot)}</p>
  </td></tr></table>
</td></tr></table>
</body></html>`,
  };
}
