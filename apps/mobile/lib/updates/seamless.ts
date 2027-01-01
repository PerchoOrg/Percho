/**
 * The app takes a new version by itself (phase1654): the device's half of
 * `rules.ts`, which says when and why.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Updates from "expo-updates";
import { AppState, Image, Linking } from "react-native";
import { useShareVideo } from "../../state/share-video";
import { useUploadsStore } from "../../state/uploads";
import { colors } from "../../theme/tokens";
import { restarted } from "./restarted";
import {
	LOOK_EVERY_MS,
	type TabPath,
	type Taken,
	mayTake,
	readTaken,
	tabPath,
} from "./rules";

const KEY = "percho.update-taken.v1";

/**
 * A link or a notification that brought the app back opens its page a moment
 * after the app is in front. Looked at before that, the tab under it would pass
 * for where the person is.
 */
const SETTLE_MS = 500;

const kept = (): Promise<Taken | null> =>
	AsyncStorage.getItem(KEY).then(readTaken, () => null);

/**
 * What is on screen while the app starts over: the launch mark, drawn, where
 * `LaunchAnimation` has it (160 pt, in the middle of the paper). `scale` is a
 * multiplier of the size there, not the picture's density. It fades because the
 * native launch screen, whose paper is a shade darker, is under it for a moment.
 */
const BETWEEN = {
	backgroundColor: colors.bg,
	image: {
		url: Image.resolveAssetSource(require("../../assets/launch-mark.png")).uri,
		width: 160,
		height: 160,
		scale: 1,
	},
	fade: true,
	spinner: { enabled: false },
};

/** The tab the app was on when it started over. */
export const tabBefore = (): Promise<TabPath | null> =>
	kept().then((t) => t?.tab ?? null);

/** The update on the phone that is not running yet. A roll-back has no id, only its time. */
function ready(): string | null {
	const c = Updates.latestContext;
	if (!c.isUpdatePending) return null;
	return c.downloadedManifest?.id ?? c.rollback?.commitTime ?? null;
}

const busy = (): boolean =>
	useShareVideo.getState().label !== null ||
	Object.values(useUploadsStore.getState().jobs).some((j) => j.running);

/** Set from the moment the app is starting over: nothing else may begin. */
let going = false;

async function take(awayMs: number, path: () => string): Promise<boolean> {
	const id = ready();
	if (going || !id) return going;
	const taken = (await kept())?.id ?? null;
	const at = path();
	const tab = tabPath(at);
	if (AppState.currentState !== "active" || !tab) return false;
	if (!mayTake({ ready: id, taken, awayMs, path: at, busy: busy() }))
		return false;
	going = true;
	try {
		await AsyncStorage.setItem(
			KEY,
			JSON.stringify({ id, tab } satisfies Taken),
		);
		await Updates.reloadAsync({ reloadScreenOptions: BETWEEN });
	} catch (e) {
		going = false;
		throw e;
	}
	return true;
}

/**
 * As the app starts, once the launch mark is drawn and before it leaves: a new
 * version that has come by then runs now, and nobody has seen the old one.
 * True when the app is starting over, and the mark is to stay.
 *
 * Not when a link opened the app: started over, it is passed over
 * (`restarted.ts`). A notification's page is over the tabs by then.
 */
export async function takeAtStart(path: () => string): Promise<boolean> {
	if (__DEV__ || !Updates.isEnabled || restarted || !ready()) return false;
	if ((await Linking.getInitialURL()) !== null) return false;
	return take(Number.POSITIVE_INFINITY, path);
}

/** Look for an update and bring it onto the phone; it runs later. */
async function look(): Promise<void> {
	const { isAvailable, isRollBackToEmbedded } =
		await Updates.checkForUpdateAsync();
	if (isAvailable || isRollBackToEmbedded) await Updates.fetchUpdateAsync();
}

/**
 * Call once, from the root layout, with the way to read the path on screen.
 * Returns the unsubscribe. Nothing here may reach a person: no network, a full
 * phone or a refused update leaves the app as it is until the next return.
 */
export function startSeamlessUpdates(path: () => string): () => void {
	// A dev client, and the simulators our own tests run in, have updates off.
	if (__DEV__ || !Updates.isEnabled) return () => {};
	let leftAt: number | null = null;
	// The start itself has looked (`checkAutomatically` in app.json).
	let lookedAt = Date.now();
	const sub = AppState.addEventListener("change", (state) => {
		if (state === "background") leftAt = Date.now();
		if (state !== "active" || leftAt === null) return;
		const now = Date.now();
		const awayMs = now - leftAt;
		leftAt = null;
		const settled = ready()
			? new Promise((r) => setTimeout(r, SETTLE_MS))
			: Promise.resolve();
		void settled
			.then(() => take(awayMs, path))
			.then((taking) => {
				if (taking || now - lookedAt < LOOK_EVERY_MS) return;
				lookedAt = now;
				return look();
			})
			.catch(() => {});
	});
	return () => sub.remove();
}
