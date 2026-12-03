/**
 * `trackUsage` — puts one usage event on the device queue (phase586).
 *
 * An event raised before the queue has read itself back from disk waits for
 * it: numbering from the unhydrated counter would reuse a `seq` the server
 * already holds (and drop the event as a duplicate), and the rehydrate would
 * then overwrite the queue it was put on. `app_open` is always that early.
 */
import { useEventQueue } from "../../state/event-queue";
import type { UsageEvent, UsageEventBody } from "./events";

const waiting: { body: UsageEventBody; at: number }[] = [];

function put(body: UsageEventBody, at: number): void {
	const q = useEventQueue.getState();
	q.enqueue({ ...body, seq: q.takeSeq(), at } as UsageEvent);
}

export function trackUsage(body: UsageEventBody): void {
	const at = Date.now();
	if (useEventQueue.getState().hydrated) put(body, at);
	else waiting.push({ body, at });
}

useEventQueue.subscribe((s) => {
	if (!s.hydrated || waiting.length === 0) return;
	for (const w of waiting.splice(0)) put(w.body, w.at);
});
