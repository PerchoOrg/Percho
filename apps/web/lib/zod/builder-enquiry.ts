/**
 * Zod schema for POST /api/site/builder-enquiry (phase869) — the form on
 * `/builders`, which replaced a mailto: link that did nothing on a computer
 * with no mail app set up (owner 2026-12-09: 「talk to us没有用」).
 *
 * `website` is a field people never see; a form that arrives with it filled
 * was filled by a bot.
 */
import { z } from 'zod';

export const builderEnquirySchema = z.object({
  name: z.string().trim().min(1).max(120),
  company: z.string().trim().max(160).default(''),
  email: z.string().trim().email().max(254),
  communities: z.string().trim().max(2000).default(''),
  website: z.string().max(500).default(''),
});

export type BuilderEnquiry = z.infer<typeof builderEnquirySchema>;

/** The message as it is stored and emailed: who, then which communities. */
export function enquiryBody(f: BuilderEnquiry): string {
  const lines = [
    `Builder enquiry from percho.co/builders: ${f.company || f.name}`,
    '',
    `Name: ${f.name}`,
    `Company: ${f.company || '—'}`,
    `Email: ${f.email}`,
    `Communities: ${f.communities || '—'}`,
  ];
  return lines.join('\n');
}
