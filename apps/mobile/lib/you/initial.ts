/**
 * The letter in the You tab's corner and on the Account page (phase670):
 * the email's first, or a dot for an Apple account that shared none.
 */
export function accountInitial(email: string | null | undefined): string {
	return (email?.trim().charAt(0) ?? "").toUpperCase() || "•";
}

/** "Qiao Xue" → "QX": an agent without a photo, in the same places. */
export function nameInitials(name: string): string {
	return (
		name
			.split(/\s+/)
			.map((w) => w[0] ?? "")
			.join("")
			.slice(0, 2)
			.toUpperCase() || "•"
	);
}
