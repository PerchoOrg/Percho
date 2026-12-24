/**
 * CardVideo — expo-video wrapper enforcing the §0.7 video rules.
 *
 *   - mounts paused + looped with a poster behind it, and the poster itself,
 *     sharp, until the film's first frame is drawn (phase844),
 *   - only the top card plays; on becoming top it resets to currentTime=0 then
 *     plays, everything else pauses,
 *   - `suspended` (the feed screen lost focus) pauses the top card
 *     WITHOUT rewinding, and resumes it when the screen comes back,
 *   - audio follows the global soundOn store, and nothing else writes `muted`
 *     (`lib/media/mute.ts` — two opposite writes close together break the sound),
 *   - playback error → mute-and-retry once (§0.7's "play() reject" rule; on
 *     native, `play()` returns void and failures surface via `statusChange`),
 *   - fires `onNearEnd` once when playback reaches 82–99%; the latch resets on
 *     every card swap so the next top card can fire again,
 *   - writes 0..1 playback progress into the caller's `progress` shared value,
 *     for a caller that wants to draw a progress bar (see `CommunityFace`),
 *   - a card that is not on top leaves the network to a top card that is
 *     still starting cold (`lib/media/front-film.ts`),
 *   - a film is started only once it is loaded (`ready`): the first card of
 *     a deck starts the way every later card does.
 *
 * A no-video card is a first-class state elsewhere (task-1 renders a static
 * hero); this component assumes a real `url`.
 *
 * ── FIT: always `contain`, never `cover` ────────────────────────────────────
 *
 * Owner's rule, stated twice (2026-07-27): "横屏视频只横向占满不要纵向拉伸 不要
 * zoom in" — a landscape video fills the card's WIDTH, is not stretched
 * vertically, and is never zoomed.
 *
 * `contain` is exactly that rule, for every aspect ratio, with no measurement:
 * the video is scaled to fit INSIDE the card, so a landscape source ends up
 * full-width with bands above and below, and a portrait source fills. Nothing is
 * ever cropped or magnified.
 *
 * Two earlier attempts got this wrong and both are worth remembering:
 *   1. `contentFit="cover"` — fills by CROPPING. On a 16:9 source in a ~9:16
 *      card it discards ~2/3 of the width and magnifies what is left, which is
 *      the "占满整个card 像素很差" the owner reported: not a resolution problem,
 *      an upscaling one.
 *   2. Measuring the track and switching fit per orientation. The measurement
 *      read `videoSource.videoTracks`, which does not exist — the payload field
 *      is `availableVideoTracks` — so the size was NEVER learned and every card
 *      silently kept the `cover` fallback. A conditional whose condition never
 *      fires is worse than no conditional: it looks handled and is not.
 *
 * So there is no dimension detection here at all. `contain` needs none.
 */
import { VideoView, useVideoPlayer } from "expo-video";
import {
	useCallback,
	useEffect,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import { Image, Platform, StyleSheet, View } from "react-native";
import {
	type SharedValue,
	runOnJS,
	useAnimatedReaction,
} from "react-native-reanimated";
import { androidFilmBuffer } from "../lib/media/buffer";
import { type MediaSize, mediaFit } from "../lib/media/fit";
import { frontFilm } from "../lib/media/front-film";
import { setMuted } from "../lib/media/mute";
import { letGo, takeOver } from "../lib/media/one-player";
import { markFilmStart } from "../lib/usage/timing";
import { useFilmWatch } from "../lib/usage/use-film-watch";
import { useSoundStore } from "../state/sound";
import { colors } from "../theme/tokens";

const NEAR_END_RATIO = 0.82;
/** How far under `stopAt` playback must go before the stop can fire again. */
const STOP_REARM = 0.02;
const TIME_UPDATE_INTERVAL_S = 0.25;
/**
 * How close (in seconds) a `timeUpdate` has to land to the seek we asked for
 * before the bar goes back to following playback. One tick interval plus a
 * little: a seek that has landed reports within a tick of the target, and
 * anything further away is still the OLD position on its way out.
 */
const SEEK_SETTLE_S = TIME_UPDATE_INTERVAL_S + 0.15;
/** Give up waiting for a seek to land, so a refused one cannot freeze the bar. */
const SEEK_TIMEOUT_MS = 2000;
/** How far into a film that started cold the cards around it may load theirs. */
const UNDER_WAY_S = 1.5;
/** The longest a card waits on a film in front that is not getting there. */
const FRONT_FIRST_MS = 4000;

interface CardVideoProps {
	url: string;
	poster?: string;
	isTop: boolean;
	/**
	 * The screen this card sits on is not the one the buyer is looking at —
	 * the feed pushed an explore page (or another tab took over). Pauses
	 * WITHOUT rewinding, and resumes where it left off when cleared.
	 *
	 * A separate flag from `isTop` on purpose: `isTop` going false-then-true
	 * is a card swap and restarts the film from 0, which is wrong for a buyer
	 * coming back from Explore to the card they were watching. Owner,
	 * 2026-08-25: "the card music does not stop and overlaps with the explore
	 * page one".
	 */
	suspended?: boolean;
	onNearEnd?: () => void;
	/**
	 * 2026-07-28 card redesign: the video lives in a 1:1 inline block and the
	 * source is rendered 1080x1080, so the media already fills its box exactly.
	 * `cover` is correct there — there is nothing to crop (aspect matches) and
	 * `contain` would hairline-letterbox on fractional layout widths.
	 *
	 * Everywhere else keeps `contain` (the owner's standing rule below).
	 */
	fit?: "contain" | "cover";
	/**
	 * The card's REAL `width / height`. When supplied, the fit is DERIVED from
	 * the video's measured track size instead of taken from `fit` — see
	 * `lib/media/fit.ts` for the two rules it satisfies at once.
	 *
	 * Owner, 2026-08-02: 「视频宽度不够 没有占满card 有黑色空隙」. The community
	 * cover is 1080×1920 (0.5625) in a 2:3 card (0.667), i.e. NARROWER than the
	 * frame, so the standing `contain` rule pillarboxed it. A source narrower
	 * than the frame must fill; only a source WIDER than the frame may band.
	 *
	 * Absent → the `fit` prop is used verbatim, so `ListingFace`'s 1:1 block and
	 * `AreaFace` behave exactly as before.
	 */
	frameAspect?: number;
	/**
	 * The fit to use until (or unless) the video's track size is measured.
	 * Only consulted when `frameAspect` is supplied.
	 *
	 * Pass `"cover"` when the caller KNOWS its source is portrait. The owner
	 * reported the community card's black side-gaps twice — the second time
	 * AFTER the measured fix shipped (「视频黑色空隙 还在!」) — and the reason a
	 * measured fix can fail silently is that `availableVideoTracks` on an iOS HLS
	 * source only populates when the manifest exposes them. No error, no log, the
	 * card just sits on the `contain` fallback forever. A known-portrait surface
	 * must not be waiting on a measurement to look right.
	 */
	unknownFit?: "contain" | "cover";
	/**
	 * Playback position as 0..1, written on every `timeUpdate` tick.
	 *
	 * A shared value rather than a callback ON PURPOSE: `timeUpdateEventInterval`
	 * is 0.25s, so a `(ratio: number) => void` prop would re-render the top card
	 * four times a second for a 2px bar. Writing a shared value touches no React
	 * state at all — the same reason `tapSlot` is one on the card faces.
	 *
	 * The bar is NOT drawn here. On a full-bleed card this component sits under
	 * the face's bottom scrim (which reaches 0.92 black), so a bar painted inside
	 * this frame would be dimmed by it. The caller owns the layer.
	 */
	progress?: SharedValue<number>;
	/**
	 * Set by the caller while the buyer is dragging a scrubber.
	 *
	 * While true this component stops writing `progress` — the bar has to follow
	 * the FINGER, and a `timeUpdate` tick from the still-playing video would
	 * yank it back to wherever playback actually is, four times a second.
	 */
	scrubbing?: SharedValue<boolean>;
	/**
	 * A seek request as 0..1 of the duration; `-1` means none.
	 *
	 * The caller writes a fraction, this component performs the seek and writes
	 * `-1` back — the reset is what makes the channel re-armable, and doing it
	 * here rather than in the caller means one owner for the whole handshake.
	 *
	 * A shared value rather than an imperative handle because the player is
	 * private to this component and the scrubber lives on the card face; the
	 * alternative is lifting `useVideoPlayer` out, which would put the player's
	 * lifecycle in a component that does not render it.
	 */
	seekTo?: SharedValue<number>;
	/**
	 * The card's id. Given one, the film time that runs while this card is on
	 * top is reported as a `film_watch` event when it leaves (phase586).
	 */
	watchId?: string;
	/**
	 * A fraction of the film past which the caller takes over (phase663): the
	 * community film's name card starts there, and the card shows the places
	 * around it instead. `onStop` fires once each time playback crosses it;
	 * the caller pauses the film (through `suspended`). Rewinding below it
	 * re-arms.
	 */
	stopAt?: number;
	onStop?: () => void;
}

export function CardVideo({
	url,
	poster,
	isTop,
	suspended = false,
	onNearEnd,
	fit = "contain",
	frameAspect,
	unknownFit = "contain",
	progress,
	scrubbing,
	seekTo,
	watchId,
	stopAt,
	onStop,
}: CardVideoProps) {
	const soundOn = useSoundStore((s) => s.soundOn);
	const nearEndFired = useRef(false);
	const mutedRetried = useRef(false);
	/**
	 * The seek we asked for and are still waiting to see land: the target time
	 * in seconds, and the moment we stop waiting for it. `null` when playback
	 * owns the bar. See `applySeek`.
	 */
	const pendingSeek = useRef<{
		/** Where we asked playback to go, in seconds. */
		time: number;
		/** Where it was when we asked — the reading that means "did not move". */
		from: number;
		/** When to stop waiting. */
		until: number;
	} | null>(null);
	const onNearEndRef = useRef(onNearEnd);
	onNearEndRef.current = onNearEnd;
	const onStopRef = useRef(onStop);
	onStopRef.current = onStop;
	const stopFired = useRef(false);
	/**
	 * The video's real track size, once the player reports one.
	 *
	 * `null` until then, and `mediaFit` treats null as `contain` — never `cover`,
	 * or a landscape video would flash a zoomed crop for a frame.
	 */
	const [size, setSize] = useState<MediaSize | null>(null);

	/**
	 * The film has drawn a frame. Until then the card shows its poster, sharp
	 * — under `cover` there was nothing but the dark frame, so a cold open
	 * faded from the launch mark onto an empty card for the seconds a stream
	 * takes to start, though the launch had waited for this very picture
	 * (phase844).
	 */
	const [framed, setFramed] = useState(false);
	/**
	 * When this card came to the front with no frame drawn yet — what a person
	 * waits through before the film moves (phase1054). Null once filed.
	 */
	const waitingSince = useRef<number | null>(null);
	/** `framed`, readable by the play gate the moment a new player arrives. */
	const framedNow = useRef(false);

	/**
	 * Whether this card's film is loaded. The top card's always is; a card
	 * behind it waits while the one in front is starting cold, so the two do
	 * not share the connection through the first seconds of sound
	 * (`lib/media/front-film.ts`). Decided in an effect, not in render: on a
	 * deck's first commit the top card's play-gate has to have spoken first.
	 */
	const frontStarting = useSyncExternalStore(
		frontFilm.subscribe,
		frontFilm.starting,
	);
	const [load, setLoad] = useState(isTop);
	// biome-ignore lint/correctness/useExhaustiveDependencies: `frontStarting` is the trigger; the effect reads the store itself, because the snapshot this render took predates the top card's effect in the same commit
	useEffect(() => {
		if (load) return;
		if (isTop || !frontFilm.starting()) {
			setLoad(true);
			return;
		}
		const timer = setTimeout(() => setLoad(true), FRONT_FIRST_MS);
		return () => clearTimeout(timer);
	}, [load, isTop, frontStarting]);

	const player = useVideoPlayer(load || isTop ? url : null, (p) => {
		p.loop = true;
		p.timeUpdateEventInterval = TIME_UPDATE_INTERVAL_S;
	});
	useFilmWatch(player, watchId, "feed", isTop);
	// Android holds a player's buffer on a heap with a ceiling (`buffer.ts`).
	useEffect(() => {
		if (Platform.OS !== "android") return;
		player.bufferOptions = androidFilmBuffer(isTop);
	}, [player, isTop]);
	// A new source is a new player, and it starts unframed.
	// biome-ignore lint/correctness/useExhaustiveDependencies: a new player is the trigger
	useEffect(() => {
		setFramed(false);
		framedNow.current = false;
	}, [player]);

	/**
	 * Jump to a fraction of the duration, for the scrubber (see `seekTo`).
	 *
	 * Two things here are load-bearing and both were learned on device
	 * (DEVLOG 2026-08-23):
	 *
	 * `seekBy`, NOT `player.currentTime = target`. They are different calls in
	 * expo-video's iOS code: the setter seeks with ZERO tolerance, which on an
	 * HLS source means decoding forward from a keyframe, and a slow AVPlayer
	 * seek that gets interrupted is abandoned silently — no error, playback just
	 * carries on where it was. `seekBy` seeks with the default tolerance:
	 * nearest keyframe, promptly. For a scrubber that is the right trade — a
	 * second of imprecision is invisible, a seek that never happens is the whole
	 * feature.
	 *
	 * And the bar has to be HELD at the target afterwards, because a seek is a
	 * request rather than a jump: for a tick or two `timeUpdate` still reports
	 * the position the film was at when the finger landed, which would yank the
	 * fill straight back to where the buyer just moved it away from. The
	 * `timeUpdate` listener does the holding; this records what to hold at.
	 *
	 * The ratio is clamped short of the very end: seeking to exactly `duration`
	 * on a looping player lands on the wrap boundary, which restarts the film —
	 * the opposite of what dragging the bar to its right edge is asking for.
	 */
	const applySeek = useCallback(
		(ratio: number) => {
			const dur = player.duration;
			if (!dur || dur <= 0) return;
			const clamped = Math.max(0, Math.min(ratio, 0.999));
			const target = clamped * dur;
			const from = player.currentTime;
			player.seekBy(target - from);
			pendingSeek.current = {
				time: target,
				from,
				until: Date.now() + SEEK_TIMEOUT_MS,
			};
			if (progress) progress.value = clamped;
		},
		[player, progress],
	);

	/**
	 * This player's film is loaded (`readyToPlay`), or has had long enough.
	 *
	 * Nothing starts a film before this (phase1076). A deck's first card used
	 * to be told to rewind, unmute and play while its film was still loading —
	 * the only card that was: every later one loads paused behind another and
	 * is started when it comes to the front. And the first card was the only
	 * one whose sound dropped out, all the way through and again on coming
	 * back to it (owner on a phone, 2026-12-20: 「只有第一个卡 第二个不卡 滑回
	 * 第一个还是接着卡」, 「explore里也不卡 就feed卡」 — the same film, fine on its
	 * Explore page, which never seeks while loading). expo-video keeps a seek
	 * asked for during loading and runs it, zero tolerance, the moment the
	 * item is attached, with play already asked for.
	 *
	 * A latch per player: a stall later in the film does not unset it.
	 */
	const [readyPlayer, setReadyPlayer] = useState<object | null>(null);
	const ready = readyPlayer === player;
	useEffect(() => {
		if (player.status === "readyToPlay") {
			setReadyPlayer(player);
			return;
		}
		const sub = player.addListener("statusChange", ({ status }) => {
			if (status === "readyToPlay") setReadyPlayer(player);
		});
		// A film that never says it is ready is started anyway.
		const timer = setTimeout(() => setReadyPlayer(player), FRONT_FIRST_MS);
		return () => {
			sub.remove();
			clearTimeout(timer);
		};
	}, [player]);

	// Play-gate + reset. Reset the 82% latch on every top-change (= card swap).
	// biome-ignore lint/correctness/useExhaustiveDependencies: soundOn read once here on purpose — the effect below tracks it without restarting playback
	useEffect(() => {
		nearEndFired.current = false;
		mutedRetried.current = false;
		// The play-gate rewinds to 0 below; the bar has to rewind with it, or a
		// card swapped back to the top shows the previous card's fill for a tick.
		// That rewind is a seek of its own, so a request left over from the
		// previous card must not be left holding the bar against it.
		pendingSeek.current = null;
		if (progress) progress.value = 0;
		waitingSince.current = null;
		if (isTop) {
			if (framedNow.current) markFilmStart(0);
			else waitingSince.current = Date.now();
			if (player.status !== "readyToPlay") {
				// Still loading, so still at 0: the focus gate below starts it
				// once it is `ready`.
				frontFilm.start(player);
			} else {
				player.currentTime = 0;
				setMuted(player, !soundOn);
				takeOver(player, "feed card");
				player.play();
			}
		} else {
			frontFilm.settle(player);
			player.pause();
		}
	}, [isTop, player]);

	// Screen-focus gate. Declared AFTER the play-gate so that on a top-change
	// while suspended (deck recomposed under an explore page) the pause here
	// is the last word. No rewind: the film resumes where the buyer left it.
	// biome-ignore lint/correctness/useExhaustiveDependencies: soundOn read once here on purpose — the effect below tracks it without restarting playback
	useEffect(() => {
		if (!isTop) return;
		if (suspended) {
			player.pause();
		} else if (ready) {
			setMuted(player, !soundOn);
			takeOver(player, "feed card");
			player.play();
		}
	}, [suspended, isTop, player, ready]);

	// Let `one-player` and `front-film` forget it when `useVideoPlayer` releases it.
	useEffect(
		() => () => {
			letGo(player);
			frontFilm.settle(player);
		},
		[player],
	);

	/**
	 * Development only: when the top card's film stops and starts, to Metro's
	 * log. A stall reads `stopped at 2.3s (loading)`; a pause somebody asked
	 * for reads `(readyToPlay)`. The first card's sound was reported twice and
	 * never heard on this host — this is what tells a starved buffer from
	 * anything else.
	 */
	useEffect(() => {
		if (!__DEV__ || !isTop) return;
		const sub = player.addListener("playingChange", ({ isPlaying }) => {
			console.warn(
				`[film] ${isPlaying ? "playing" : "stopped"} at ${player.currentTime.toFixed(1)}s (${player.status})`,
			);
		});
		return () => sub.remove();
	}, [player, isTop]);

	// Live audio follow without disturbing playback position.
	useEffect(() => {
		if (isTop && !suspended && ready) setMuted(player, !soundOn);
	}, [soundOn, isTop, suspended, player, ready]);

	// §0.7 mute-and-retry: an unmuted play can be refused (audio session, silent
	// switch). Fall back to muted once, then give up so we don't spin.
	useEffect(() => {
		const sub = player.addListener("statusChange", ({ status, error }) => {
			if (status !== "error" || !error) return;
			if (!isTop || mutedRetried.current) return;
			mutedRetried.current = true;
			setMuted(player, true);
			player.play();
		});
		return () => sub.remove();
	}, [player, isTop]);

	// 82% breathing-CTA trigger, once-latched per card (§0.7 / owner-approved #7).
	useEffect(() => {
		const sub = player.addListener("timeUpdate", ({ currentTime }) => {
			if (!isTop) return;
			if (currentTime >= UNDER_WAY_S) frontFilm.settle(player);
			const dur = player.duration;
			if (!dur || dur <= 0) return;
			const ratio = currentTime / dur;

			// ── The bar ──────────────────────────────────────────────────────
			// Two things can own it instead of playback: the finger, while it is
			// down (`scrubbing`), and a seek that has been asked for but has not
			// arrived yet (`pendingSeek`, see `applySeek`).
			if (!scrubbing?.value) {
				const pending = pendingSeek.current;
				// Raw, not eased. Ticks land every 0.25s, which on a 90s tour is a
				// 0.28%-of-width step — invisible. `withTiming` between ticks would
				// buy nothing and would animate the loop's rewind BACKWARDS over a
				// quarter second, which is a visible artefact where none exists now.
				let shown = Math.min(ratio, 1);
				if (pending) {
					/*
					 * "Has the seek landed?" is not "is playback at the target": a
					 * tolerant seek lands on the nearest KEYFRAME, up to a second or
					 * two short of where the finger pointed. So: landed if the
					 * reading is near the target, or at least nearer to the target
					 * than to where playback was when we asked. A tick still sitting
					 * next to `from` is the pre-seek position on its way out, and
					 * the bar stays where the buyer put it until it is gone.
					 */
					const toTarget = Math.abs(currentTime - pending.time);
					const landed =
						toTarget <= SEEK_SETTLE_S ||
						toTarget < Math.abs(currentTime - pending.from) ||
						Date.now() > pending.until;
					if (landed) pendingSeek.current = null;
					else shown = Math.min(pending.time / dur, 1);
				}
				if (progress) progress.value = shown;
			}

			// ── The caller's stop (phase663) ─────────────────────────────────
			if (stopAt !== undefined) {
				if (ratio < stopAt - STOP_REARM) stopFired.current = false;
				else if (!stopFired.current && ratio >= stopAt) {
					stopFired.current = true;
					onStopRef.current?.();
				}
			}

			// ── The 82% nudge ────────────────────────────────────────────────
			// Outside the block above ON PURPOSE: playback has genuinely reached
			// 82% whether or not anyone is dragging, and the CTA's breath is about
			// the film, not the bar.
			if (nearEndFired.current) return;
			if (ratio >= NEAR_END_RATIO && ratio < 1) {
				nearEndFired.current = true;
				onNearEndRef.current?.();
			}
		});
		return () => sub.remove();
	}, [player, isTop, progress, scrubbing, stopAt]);

	/**
	 * Perform a seek the caller asked for, then disarm the channel.
	 *
	 * `useAnimatedReaction` rather than an effect: the request is written from a
	 * gesture worklet on the UI thread, and a shared value write does not
	 * re-render React. This is the documented hop back.
	 */
	useAnimatedReaction(
		() => seekTo?.value ?? -1,
		(requested) => {
			if (requested < 0) return;
			if (seekTo) seekTo.value = -1;
			runOnJS(applySeek)(requested);
		},
		// `applySeek` belongs in the deps: it closes over the player, and a face
		// reused for the next card gets a NEW player. Without it this reaction
		// keeps the first card's `applySeek` and every later scrub seeks a player
		// nothing is showing.
		[seekTo, applySeek],
	);

	/**
	 * Learn the real track size, so `mediaFit` can decide fill-vs-letterbox.
	 *
	 * Two listeners, not one, and that is deliberate. `sourceLoad` carries the
	 * size directly but does NOT re-fire for a cached or looping source, so a card
	 * remounted onto a URL the player already holds would never learn its size and
	 * would silently keep the `contain` fallback forever — the exact failure mode
	 * this component's header records (an earlier attempt read a field that did not
	 * exist, so no card ever learned its size). `statusChange → readyToPlay` reads
	 * `player.videoTrack` as the backstop.
	 *
	 * Reset on source change, or a new portrait cover briefly inherits the
	 * previous landscape one's fit — visible as a jump on swipe. Done as the
	 * FIRST statement of this effect, keyed on `player`: `useVideoPlayer(url)`
	 * returns a new player when the url changes, so `player` already IS the
	 * source identity and listing `url` as well is a redundant dep (Biome says so
	 * and it is right — suppressing a correct rule is how the next person
	 * inherits a lie).
	 */
	useEffect(() => {
		if (frameAspect == null) return; // caller opted out; `fit` is used verbatim
		setSize(null);
		const commit = (s?: { width: number; height: number } | null) => {
			if (!s || s.width <= 0 || s.height <= 0) return;
			setSize((prev) =>
				prev && prev.width === s.width && prev.height === s.height
					? prev
					: { width: s.width, height: s.height },
			);
		};
		/**
		 * HLS delivers one `VideoTrack` per rendition (240p…1080p for our CF
		 * Stream sources) and they all share the source's aspect. The largest is
		 * taken so the numbers in a log read as the real render size rather than
		 * as a 240p thumbnail.
		 */
		const onLoad = player.addListener("sourceLoad", (payload) => {
			const tracks = payload?.availableVideoTracks ?? [];
			const best = tracks.reduce<{ width: number; height: number } | null>(
				(acc, t) =>
					t?.size && (!acc || t.size.width > acc.width) ? t.size : acc,
				null,
			);
			commit(best);
		});
		const onTrack = player.addListener("videoTrackChange", ({ videoTrack }) => {
			commit(videoTrack?.size ?? null);
		});
		const onStatus = player.addListener("statusChange", ({ status }) => {
			if (status !== "readyToPlay") return;
			commit(player.videoTrack?.size ?? null);
		});
		// A source already loaded before this effect ran emits nothing new.
		commit(player.videoTrack?.size ?? null);
		return () => {
			onLoad.remove();
			onTrack.remove();
			onStatus.remove();
		};
	}, [player, frameAspect]);

	/**
	 * The fit actually applied.
	 *
	 * `frameAspect` supplied → derived from the measured size (fill a source that
	 * is narrower than the card, letterbox one that is wider). Not supplied →
	 * the caller's own `fit`, unchanged.
	 */
	const appliedFit =
		frameAspect == null ? fit : mediaFit(size, frameAspect, unknownFit);

	return (
		<View style={styles.frame} pointerEvents="none">
			{/*
			 * Backdrop for whatever the video does not cover: a blurred, dimmed copy
			 * of the poster, so a letterbox area still belongs to this card.
			 *
			 * SKIPPED entirely under `cover`, where the video fills the frame and
			 * this layer can only ever be overdraw. Two reasons that matters rather
			 * than being a micro-optimisation: it is the layer the owner has been
			 * seeing as the "black band" whenever the fit resolved to `contain`
			 * (reported four times), so not painting it means a future fit
			 * regression shows as a visible gap instead of quietly looking like a
			 * design choice; and it saves a full-card blurred image decode per card.
			 */}
			{appliedFit !== "cover" && (
				<>
					{!!poster && (
						<Image
							resizeMethod="resize"
							source={{ uri: poster }}
							style={StyleSheet.absoluteFill}
							resizeMode="cover"
							blurRadius={16}
						/>
					)}
					<View style={styles.scrim} />
				</>
			)}
			{/*
			 * The poster until the first frame (`framed`). Under the film, whose
			 * view is see-through until it draws, and gone once it has — so it is
			 * not left behind the film to hide a fit that went wrong.
			 */}
			{!framed && !!poster && (
				<Image
					resizeMethod="resize"
					source={{ uri: poster }}
					style={StyleSheet.absoluteFill}
					resizeMode={appliedFit}
				/>
			)}
			<VideoView
				player={player}
				onFirstFrameRender={() => {
					setFramed(true);
					framedNow.current = true;
					if (waitingSince.current != null) {
						markFilmStart(Date.now() - waitingSince.current);
						waitingSince.current = null;
					}
				}}
				style={StyleSheet.absoluteFill}
				// The owner's rule, for every aspect ratio. Never `cover` —
				// EXCEPT when the caller knows the source aspect already matches
				// its box (the 1:1 inline block, see `fit` above).
				contentFit={appliedFit}
				nativeControls={false}
			/>
		</View>
	);
}

const styles = StyleSheet.create({
	frame: {
		...StyleSheet.absoluteFill,
		alignItems: "center",
		justifyContent: "center",
		// Behind the blurred poster, so a video with no poster still sits on the
		// dark card family (§0.3) rather than on white.
		backgroundColor: colors.cardPlainTo,
	},
	/** Dims the blurred backdrop so it reads as a frame, not a second image. */
	scrim: {
		...StyleSheet.absoluteFill,
		backgroundColor: colors.cardPlainTo,
		opacity: 0.55,
	},
});
