/**
 * A player's `muted` is written once, and only for the sound switch (phase1078).
 *
 * expo-video on iOS cannot take two opposite writes of `muted` a few
 * milliseconds apart: each write is answered by a notification from the
 * native player some moments later, the answer to the first arrives after the
 * second write and is written back, and the two values then chase each other
 * for as long as the player lives — `mutedChange` about twice a MILLISECOND,
 * the sound cut to pieces, the audio session rewritten on every flip. Seen in
 * the players' own trace (owner's phone, 2026-12-20: 1,200 flips in 0.6 s on
 * the feed's first film, begun by unmute → mute → unmute within 5 ms). That
 * was the first film's broken sound, reported since 2026-11-26: only the
 * first film of a launch is told to play and then at once held (the tutorial
 * over it, or the screen not yet in focus), and holding it used to mute it.
 *
 * So:
 *   - a player that is paused is silent — nothing mutes a player to silence it;
 *   - `muted` says only what the buyer's sound switch says, for a film that
 *     is playing; and
 *   - it is written only when it differs, through here.
 *
 * Pure: no react, no react-native.
 */
export function setMuted(player: { muted: boolean }, muted: boolean): void {
	if (player.muted !== muted) player.muted = muted;
}
