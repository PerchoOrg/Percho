/**
 * A page kept for our own people for now (phase1632): an admin signed in sees
 * it, anyone else is sent to `elsewhere`. Call it first in the page and in its
 * `generateMetadata`, which runs beside it, so a visitor who may not see the
 * page costs none of its reads.
 */
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { requireAdmin } from './require-admin';

const admin = cache(requireAdmin);

export async function adminsOnly(elsewhere: string): Promise<void> {
  if (!(await admin())) redirect(elsewhere);
}
