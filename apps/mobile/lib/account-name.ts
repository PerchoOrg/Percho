/** The account's own name, when sign-in gave one (Google and Apple do). */
export function accountName(meta: Record<string, unknown> | undefined): string {
	const n = meta?.full_name ?? meta?.name;
	return typeof n === "string" ? n.trim() : "";
}
