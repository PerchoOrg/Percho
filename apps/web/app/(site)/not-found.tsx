import type { Metadata } from 'next';
import { MissingPage } from './_components/MissingPage';

export const metadata: Metadata = { title: 'Page not found' };

/** Inside the site's own bar and foot already. */
export default function SiteNotFound() {
  return <MissingPage />;
}
