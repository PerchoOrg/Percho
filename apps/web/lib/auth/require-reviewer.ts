/**
 * requireReviewer — the gate for /review and its routes (phase1032).
 *
 * A reviewer judges film storyboards and nothing else of the admin: the
 * owner's design gave reviewers a role apart from `is_admin`, which would
 * also open leads, the FMLS market and the Dashboard. An admin is a reviewer.
 * The same RLS-scoped read of the caller's own `agents` row as
 * `requireAdmin`; null for no session or no right.
 */
import { createClient } from '@/lib/supabase/server';

export interface ReviewerAgent {
  id: string;
  user_id: string;
  name: string;
  is_admin: boolean;
}

export async function requireReviewer(): Promise<ReviewerAgent | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from('agents')
    .select('id, user_id, name, is_admin, is_reviewer')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!data || !(data.is_admin || data.is_reviewer)) return null;
  return { id: data.id, user_id: data.user_id, name: data.name, is_admin: data.is_admin };
}
