import { AgentsPage } from '../_components/AgentsPage';
import { siteMetadata } from '../_components/metadata';

export const dynamic = 'force-dynamic';

/** The page `/` opens on, at the address agents were given before; `/` is the one search engines keep. */
export const generateMetadata = () =>
  siteMetadata({
    title: 'Percho for agents',
    description: 'Tours of the neighborhoods you sell, ready to send.',
    path: '/',
  });

export default AgentsPage;
