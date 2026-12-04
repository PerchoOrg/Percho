/**
 * The letter in the You tab's corner and on the Account page (phase670):
 * the email's first, or a dot for an Apple account that shared none.
 */
export function accountInitial(email: string | null | undefined): string {
	return (email?.trim().charAt(0) ?? "").toUpperCase() || "•";
}
