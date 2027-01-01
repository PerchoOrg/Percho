/**
 * Stable anonymous install id — the telemetry dedupe key.
 *
 * The event queue's `seq` is monotonic PER INSTALL; the server dedupes on
 * (install_id, seq), so re-sending a batch whose ack was lost is safe. This
 * id exists for that and nothing else: it is not identity (accounts are), it
 * is not persisted anywhere but this device, and a reinstall minting a new
 * one is correct behaviour (the new install's queue restarts at seq 1).
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { makeUuid } from "./uuid";

const KEY = "percho-v3:install-id:v1";

let cached: string | null = null;

export async function installId(): Promise<string> {
	if (cached) return cached;
	const stored = await AsyncStorage.getItem(KEY).catch(() => null);
	if (stored) {
		cached = stored;
		return stored;
	}
	const fresh = makeUuid();
	cached = fresh;
	await AsyncStorage.setItem(KEY, fresh).catch(() => {
		// Not persisted → next launch mints another id. Harmless: dedupe
		// only ever needs to hold within one install's queue lifetime.
	});
	return fresh;
}

/**
 * This install as a Community Picks link knows its readers (phase1636): the
 * same id without its dashes, as a browser's on the web page. Somebody signed
 * out in the app has a list of their own by it.
 */
export const readerId = async (): Promise<string> =>
	(await installId()).replace(/-/g, "").toLowerCase();
