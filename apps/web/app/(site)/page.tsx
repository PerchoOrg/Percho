import { AgentsPage } from './_components/AgentsPage';
import { siteMetadata } from './_components/metadata';

/** Per request: the page's counts and the link card's picture are reads a prerender cannot make. */
export const dynamic = 'force-dynamic';

export const generateMetadata = () =>
  siteMetadata({
    title: 'Percho — The neighborhoods you sell, ready to send',
    description: 'Tours of the neighborhoods you sell, ready to send.',
    path: '/',
  });

/**
 * `/` — where the address lands: the Agents tab (owner, 2026-12-29: 「把 Agent
 * 作为一个默认的页面」). It was the Buyers page until then, now at `/buyers`.
 */
export default AgentsPage;
