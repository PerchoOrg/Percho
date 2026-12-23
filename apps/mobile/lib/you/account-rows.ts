/**
 * The rows of Settings' "Account" group, in order (phase1161).
 *
 * "Change password" and "Delete account" are always the last two, together
 * (owner, 2026-12-23: 「change password和delete account 永远放在一起」) — what
 * an account has besides them goes first: an agent's Personal Voice, or the
 * way to become one for an account that is not.
 *
 * Pure: the caller hands over what it knows of the account.
 */
export type AccountRow = "voice" | "claim" | "password" | "delete";

export function accountRows(account: {
	/** The account's agent card: `true` has one, `false` has none, `null` not known yet. */
	agent: boolean | null;
	/** Signed in with an address a password can be set for. */
	hasEmail: boolean;
}): AccountRow[] {
	return [
		...(account.agent === true ? (["voice"] as const) : []),
		...(account.agent === false ? (["claim"] as const) : []),
		...(account.hasEmail ? (["password"] as const) : []),
		"delete",
	];
}
