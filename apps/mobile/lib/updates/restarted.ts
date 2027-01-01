/**
 * Whether this is the app started over for an update, not opened by a person
 * (phase1654). Known at once, before the first screen.
 *
 * iOS still holds the link and the notification the process was last opened by,
 * and hands both to the new JS as if they had just been tapped: whoever reads
 * one asks here first (`app/+native-intent.tsx`, `lib/push/device.ts`).
 */
import * as Updates from "expo-updates";

export const restarted = (Updates.latestContext?.restartCount ?? 0) > 0;
