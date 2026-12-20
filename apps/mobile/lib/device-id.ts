/**
 * The phone's id — kept in the iOS keychain, so it outlives the app (phase1079;
 * owner 2026-12-20: 「我需要重装后还能认出是同一台手机」).
 *
 * `installId()` lives in the app's own storage and goes with it: a reinstall
 * read as a new person, and his test iPhone counted as four on Dec 20. That id
 * stays the event queue's dedupe key (its `seq` restarts with it); this one
 * rides beside it, and the server counts a person by it (`person_id`).
 *
 * The first time a phone runs a build with this, the keychain is empty and
 * takes the install's own id — so a phone already counted keeps its history.
 * `THIS_DEVICE_ONLY`: not carried to a new phone by a backup or iCloud. Null
 * when the keychain cannot be read; the server then counts the install.
 */
import * as SecureStore from "expo-secure-store";
import { installId } from "./install-id";

const KEY = "percho.device-id.v1";

const OPTIONS: SecureStore.SecureStoreOptions = {
	keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

let cached: Promise<string | null> | null = null;

async function read(): Promise<string | null> {
	try {
		const kept = await SecureStore.getItemAsync(KEY, OPTIONS);
		if (kept) return kept;
		const id = await installId();
		await SecureStore.setItemAsync(KEY, id, OPTIONS);
		return id;
	} catch {
		return null;
	}
}

export function deviceId(): Promise<string | null> {
	cached ??= read();
	return cached;
}
