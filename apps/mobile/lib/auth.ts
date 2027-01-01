/**
 * Sign-in / sign-out actions. UI-free: screens call these and render the
 * returned error, the session itself lands in `state/auth.ts` via
 * `onAuthStateChange` — no action here writes the store directly.
 *
 * Ways in, none with a redirect leg:
 *   - Sign in with Apple: native sheet → identity token →
 *     `signInWithIdToken`. Requires the Apple provider enabled in Supabase
 *     Auth with client id `co.percho.app`.
 *   - Email + password, to sign in or to sign up. Web has always been email +
 *     password and both surfaces are the same `auth.users`, so a percho.co
 *     password works here (owner, 2026-09-08: 「我已经注册过的要允许密码登陆」).
 *     Sign-up is a plain `signUp` since phase311 (owner: the sign-in screen
 *     should have sign-up under it, not "New here? Email me a code");
 *     production auto-confirms email, so it returns a session at once.
 *   - Email OTP: 6-digit code typed into the app (`signInWithOtp` →
 *     `verifyOtp`), now only behind "Forgot password?" — sign in with the
 *     code, then `setPassword`. A magic LINK would round-trip through a
 *     browser and a `percho://` redirect for a worse phone UX than "type the
 *     code"; see `lib/auth-form.ts` for why there is no `resetPasswordForEmail`.
 *
 * Google's sheet was a way in from phase314 to phase1614 (owner, 2026-12-31:
 * 「我们现在只 target Apple，不需要支持 Google」). An account made with it still
 * gets in: its address takes a code by "Forgot password?", then a password.
 *
 * Account deletion is the one server-mediated call (`DELETE
 * /api/mobile/account`): removing an auth user takes the service role, which
 * never ships in this bundle.
 */
import * as AppleAuthentication from "expo-apple-authentication";
import { accountName } from "./account-name";
import { accountUrl } from "./api/base";
import { passwordFailureHint } from "./auth-form";
import { forgetPushDevice } from "./push/device";
import { supabase } from "./supabase";

export interface AuthResult {
	ok: boolean;
	/** User-facing message. Unset when `ok` or when the user just canceled. */
	error?: string;
	/** Why not, for the `auth` event: `canceled`, or what failed. */
	why?: string;
}

/** A result as the `auth` event says it. */
export const outcome = (r: AuthResult): { ok: boolean; why?: string } =>
	r.ok || !r.why ? { ok: r.ok } : { ok: false, why: r.why };

const CANCELED: AuthResult = { ok: false, why: "canceled" };

function fail(message: string, why?: string): AuthResult {
	return { ok: false, error: message, ...(why ? { why } : {}) };
}

/** The sign-in server's answer by its code: "invalid_credentials", or no answer at all. */
function serverSaid(error: { code?: string; status?: number }): string {
	return `server ${error.code ?? error.status ?? "unreachable"}`;
}

/**
 * Native Apple sheet. Resolves ok:false with no error if the user bails.
 * `known` is what their agent calls them (phase1643), for an account Apple
 * gives no name.
 */
export async function signInWithApple(known?: string): Promise<AuthResult> {
	let identityToken: string | null;
	let name = "";
	try {
		const credential = await AppleAuthentication.signInAsync({
			requestedScopes: [
				AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
				AppleAuthentication.AppleAuthenticationScope.EMAIL,
			],
		});
		identityToken = credential.identityToken;
		name = [credential.fullName?.givenName, credential.fullName?.familyName]
			.filter(Boolean)
			.join(" ");
	} catch (err) {
		const code = (err as { code?: string })?.code;
		if (code === "ERR_REQUEST_CANCELED") return CANCELED;
		return fail(
			"Apple sign-in didn't complete. Please try again.",
			`apple ${code ?? "unknown"}`,
		);
	}
	if (!identityToken) {
		return fail("Apple didn't return a sign-in token.", "apple no token");
	}

	const { data, error } = await supabase().auth.signInWithIdToken({
		provider: "apple",
		token: identityToken,
	});
	if (error) return fail(error.message, serverSaid(error));
	// Apple tells the app the name, not Supabase, and only the first time this
	// account signs in: kept now or never known (phase1137).
	const called = name || known;
	if (called && !accountName(data.user?.user_metadata)) {
		await setAccountName(called);
	}
	return { ok: true };
}

/** The name an agent sees on this account's messages (phase1137). */
export async function setAccountName(name: string): Promise<AuthResult> {
	const { error } = await supabase().auth.updateUser({
		data: { full_name: name },
	});
	return error ? fail(error.message) : { ok: true };
}

/** Whether the Apple sheet exists on this device (false on Android/simulators). */
export function appleSignInAvailable(): Promise<boolean> {
	return AppleAuthentication.isAvailableAsync().catch(() => false);
}

/**
 * Email + password. The path a returning buyer takes.
 *
 * The error is deliberately NOT passed through from Supabase: it answers a
 * password attempt against a passwordless (OTP-created) account with the same
 * "Invalid login credentials" as a wrong password, and telling the two apart
 * would leak which addresses are registered. `passwordFailureHint` names the
 * way out instead of guessing the cause.
 */
export async function signInWithPassword(
	email: string,
	password: string,
): Promise<AuthResult> {
	const { error } = await supabase().auth.signInWithPassword({
		email,
		password,
	});
	return error ? fail(passwordFailureHint(), serverSaid(error)) : { ok: true };
}

/**
 * Sets (or replaces) the signed-in user's password.
 *
 * This is what makes the OTP path a recovery path: sign in with a code, then
 * come here. It requires a live session by construction — `updateUser` acts on
 * whoever the client is authenticated as — so there is no way to use it to set
 * a password on an account you cannot already get into.
 */
export async function setPassword(password: string): Promise<AuthResult> {
	const { data } = await supabase().auth.getSession();
	if (!data.session) return fail("You're not signed in.");
	const { error } = await supabase().auth.updateUser({ password });
	return error ? fail(error.message) : { ok: true };
}

/**
 * New account, email + password. Production auto-confirms email, so success
 * comes with a session and `onAuthStateChange` does the rest; a session-less
 * success (confirmation switched back on) asks the user to check their inbox.
 */
export async function signUpWithPassword(
	email: string,
	password: string,
	name?: string,
): Promise<AuthResult> {
	const { data, error } = await supabase().auth.signUp({
		email,
		password,
		...(name ? { options: { data: { full_name: name } } } : {}),
	});
	if (error) {
		return fail(
			/already registered/i.test(error.message)
				? "That email already has an account — sign in instead."
				: error.message,
			serverSaid(error),
		);
	}
	if (!data.session) {
		return fail(
			"Check your inbox to confirm your email, then sign in.",
			"unconfirmed",
		);
	}
	return { ok: true };
}

/**
 * Forgot password, step 1: email in, 6-digit code out. Never creates an
 * account — sign-up is `signUpWithPassword`. The error is not passed through:
 * Supabase answers an unknown address differently, which would tell anyone
 * which emails are registered.
 */
export async function requestEmailCode(email: string): Promise<AuthResult> {
	const { error } = await supabase().auth.signInWithOtp({
		email,
		options: { shouldCreateUser: false },
	});
	return error ? fail("Couldn’t send a code to that address.") : { ok: true };
}

/** Forgot password, step 2: the typed code. Success fires `onAuthStateChange`. */
export async function verifyEmailCode(
	email: string,
	code: string,
): Promise<AuthResult> {
	const { error } = await supabase().auth.verifyOtp({
		email,
		token: code.trim(),
		type: "email",
	});
	return error ? fail(error.message) : { ok: true };
}

export async function signOut(): Promise<void> {
	// This phone stops getting the account's pushes (phase945) — asked while
	// the session that may ask still exists.
	await forgetPushDevice();
	// Local scope is enough — and it cannot strand the user in a half-state
	// the way a failed network round-trip on global sign-out can.
	await supabase().auth.signOut({ scope: "local" });
}

/**
 * Deletes the auth user server-side (App Review 5.1.1(v) requires this to be
 * reachable in-app), then clears the local session. The user's saves go with
 * the account — `saved_*.user_id` references `auth.users on delete cascade`.
 */
export async function deleteAccount(): Promise<AuthResult> {
	const { data } = await supabase().auth.getSession();
	const token = data.session?.access_token;
	if (!token) return fail("You're not signed in.");

	try {
		const res = await fetch(accountUrl(), {
			method: "DELETE",
			headers: { Authorization: `Bearer ${token}` },
		});
		if (!res.ok) {
			return fail("Couldn't delete the account. Please try again.");
		}
	} catch {
		return fail(
			"Couldn't reach the server. Check your connection and try again.",
		);
	}

	// The server already revoked the user; this just clears local storage.
	await supabase()
		.auth.signOut({ scope: "local" })
		.catch(() => {});
	return { ok: true };
}
