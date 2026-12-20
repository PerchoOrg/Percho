/**
 * The first film's sound (phase1074).
 *
 * On iOS expo-video owns the app's audio session and rewrites it whenever a
 * player starts or stops playing or is muted (`VideoManager.setAudioSession`):
 * with no player playing it makes the session mixable and does not activate
 * it; the moment one plays it makes it non-mixable and activates it. So the
 * first film the app plays is the film the session is first activated and
 * rewritten under, and only that one.
 *
 * And only that one stutters. Owner, 2026-11-29: 「feed里第一个视频声音总是
 * 卡顿」; 2026-12-10 after a reinstall; 2026-12-20 filmed — Acworth's film,
 * the first of a fresh install, 56 s in: 22 drops of 25–130 ms in ten
 * seconds, a quarter of the narration gone, while the picture ran smooth and
 * the film's clock never stopped (one copy of the sound, in time: not the
 * network, not two films). What drops is the sound's way out, and the session
 * is the only part of it the app touches (DEVLOG phase1074).
 *
 * So the first film does not start alone. Before it loads, a silent clip
 * plays (`assets/media/session-hold.mp4`) and the session is activated and
 * set for the clip; the film then loads and starts with nothing about the
 * session changing under it. Once a film has played a moment the clip is
 * stopped and released — a film that is playing keeps the session where it
 * is, so stopping the clip changes nothing.
 *
 * Pure: no react, no react-native. The clip is made by the caller
 * (`session-hold-clip.ts`).
 */

/** A silent clip that plays while the session is held. */
export interface HoldClip {
	play(): void;
	pause(): void;
	release(): void;
}

export interface HoldDeps {
	/** Make the clip. `onPlaying` is called each time it starts playing. */
	makeClip(onPlaying: () => void): HoldClip;
	/** Call `fn` after `ms`; returns what cancels it. */
	after(fn: () => void, ms: number): () => void;
}

/**
 * The longest a film waits for the clip — a local 17 KB file — so that a clip
 * that cannot play never keeps films from loading.
 */
export const HOLD_WAIT_MS = 1000;

/** How far into a film it is under way, and the clip can go. */
export const UNDER_WAY_S = 1.5;

type Phase = "idle" | "holding" | "ready" | "done";

export interface SessionHold {
	/** Whether a film may load: the clip is playing, or is no longer needed. */
	ready(): boolean;
	/** A film is about to load. The first call starts the clip. */
	request(): void;
	/** The film in front has played to `seconds`: once under way, the clip goes. */
	playedTo(seconds: number): void;
	/** `useSyncExternalStore`-shaped: returns the unsubscribe. */
	subscribe(listener: () => void): () => void;
}

export function createSessionHold(deps: HoldDeps): SessionHold {
	let phase: Phase = "idle";
	let clip: HoldClip | null = null;
	let cancelWait: (() => void) | null = null;
	const listeners = new Set<() => void>();

	const tell = () => {
		for (const listener of listeners) listener();
	};
	const toReady = () => {
		if (phase !== "holding") return;
		phase = "ready";
		cancelWait?.();
		cancelWait = null;
		tell();
	};

	return {
		ready: () => phase === "ready" || phase === "done",
		request() {
			if (phase !== "idle") return;
			phase = "holding";
			cancelWait = deps.after(toReady, HOLD_WAIT_MS);
			try {
				clip = deps.makeClip(toReady);
				clip.play();
			} catch {
				clip = null;
				toReady();
			}
		},
		playedTo(seconds) {
			if (phase === "done" || seconds < UNDER_WAY_S) return;
			const wasReady = phase === "ready";
			phase = "done";
			cancelWait?.();
			cancelWait = null;
			if (clip) {
				const done = clip;
				clip = null;
				try {
					done.pause();
					done.release();
				} catch {}
			}
			if (!wasReady) tell();
		},
		subscribe(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
	};
}
