/**
 * The app's calls to `/api/mobile/contributions` (phase516) — a user's
 * photos and videos of a community, material for Percho's own video of it
 * and never a Spotlight. The uploads themselves go the way an agent's do
 * (`lib/agent/device.ts` `uploadAll`), to the targets the server hands back.
 */
import type { NewMedia, Result, UploadTarget } from "../agent/api";
import { apiBase } from "../api/base";
import { supabase } from "../supabase";

export type Contribution = {
	id: string;
	/** The community it was placed in, when the server could tell. */
	place: { name: string; city: string | null } | null;
	uploads: UploadTarget[];
};

async function send<T>(
	path: string,
	method: "POST" | "PATCH",
	body: unknown,
): Promise<Result<T>> {
	const { data } = await supabase()
		.auth.getSession()
		.catch(() => ({ data: { session: null } }));
	const token = data.session?.access_token;
	if (!token) return { ok: false, status: 401, error: "sign_in_required" };
	try {
		const res = await fetch(`${apiBase()}/api/mobile/contributions${path}`, {
			method,
			headers: {
				Authorization: `Bearer ${token}`,
				"Content-Type": "application/json",
			},
			body: JSON.stringify(body),
		});
		const json = (await res.json().catch(() => ({}))) as Record<
			string,
			unknown
		>;
		if (!res.ok) {
			return {
				ok: false,
				status: res.status,
				error: String(json.error ?? res.status),
			};
		}
		return { ok: true, data: json as T };
	} catch {
		return { ok: false, status: 0, error: "offline" };
	}
}

export const createContribution = (body: {
	items: NewMedia[];
	communityId?: string;
	/** A city's Explore page (phase646): the material is the city's. */
	cityId?: string;
	q?: string;
	/** null: the user chose not to be named. */
	creditName: string | null;
}) => send<Contribution>("", "POST", { rightsConfirmed: true, ...body });

export const markContributionUploaded = (id: string, mediaIds: string[]) =>
	send<{ uploaded: number }>(`/${encodeURIComponent(id)}`, "PATCH", {
		mediaIds,
	});
