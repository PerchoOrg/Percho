/**
 * The Community Picks an agent sent this buyer (phase912) — `GET
 * /api/mobile/picks`, found by the account's email: the lists they followed
 * with it on the page.
 */
import { placesWords } from "@percho/shared/picks";
import type { Result } from "../agent/api";
import { apiBase } from "../api/base";
import { supabase } from "../supabase";

export type BuyerPick = {
	code: string;
	url: string;
	title: string;
	agent: { name: string; photoUrl: string | null; brokerage: string | null };
	communities: number;
	/** Cities picked (phase916); absent from an older server. */
	cities?: number;
	liked: number;
	covers: string[];
	sentAt: string;
};

export async function listMyPicks(): Promise<Result<{ picks: BuyerPick[] }>> {
	const { data } = await supabase()
		.auth.getSession()
		.catch(() => ({ data: { session: null } }));
	const token = data.session?.access_token;
	if (!token) return { ok: false, status: 401, error: "sign_in_required" };
	try {
		const res = await fetch(`${apiBase()}/api/mobile/picks`, {
			headers: { Authorization: `Bearer ${token}` },
		});
		if (!res.ok)
			return { ok: false, status: res.status, error: String(res.status) };
		return { ok: true, data: (await res.json()) as { picks: BuyerPick[] } };
	} catch {
		return { ok: false, status: 0, error: "network" };
	}
}

/** "From Qiao · 3 communities · you liked 1". */
export function buyerPickLine(
	p: Pick<BuyerPick, "agent" | "communities" | "cities" | "liked">,
): string {
	const first = p.agent.name.split(/\s+/)[0] ?? p.agent.name;
	const parts = [`From ${first}`, placesWords(p.communities, p.cities ?? 0)];
	if (p.liked > 0) parts.push(`you liked ${p.liked}`);
	return parts.join(" · ");
}
