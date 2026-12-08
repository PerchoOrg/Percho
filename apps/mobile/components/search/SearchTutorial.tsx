/**
 * The Search tab's first-visit walk-through (phase758; data in
 * `lib/search/tutorial.ts`). Shown once, over the list, the first time the
 * tab is open on it; Skip or the last step's button ends it for good. Three
 * steps since phase785, each lighting the controls it is about together.
 *
 * Its controls are measured where they are drawn (`Finder`'s rows and first
 * tile, the search box, the Map button) rather than worked out from
 * constants: the slots row grows with what is chosen and the box sits under
 * the status bar. The tab bar dims with it (`TabBar`'s `spot`).
 */
import { useEffect, useState } from "react";
import { type Box, union } from "../../lib/feed/tutorial";
import {
	type SearchTutorialTarget,
	searchTutorialSteps,
} from "../../lib/search/tutorial";
import { trackUsage } from "../../lib/usage/track";
import { useTutorialStore } from "../../state/tutorial";
import { type TutorialBox, TutorialOverlay, padded } from "../TutorialOverlay";

export type SearchTutorialBoxes = Partial<
	Record<SearchTutorialTarget, TutorialBox>
>;

/** Rows closer than this are lit as one window (the slots and the kinds). */
const ONE_WINDOW_GAP = 24;

/** A step's controls as windows: rows that touch become one. */
function windowsOf(boxes: readonly Box[]): TutorialBox[] {
	const merged: Box[] = [];
	for (const b of [...boxes].sort((p, q) => p.y - q.y)) {
		const prev = merged[merged.length - 1];
		if (prev && b.y - (prev.y + prev.height) < ONE_WINDOW_GAP) {
			merged[merged.length - 1] = union(prev, b);
		} else merged.push(b);
	}
	return merged.map(padded);
}

export function SearchTutorial({
	boxes,
	onDone,
}: {
	/** Each control's box, in the coordinates of the view this fills. */
	boxes: SearchTutorialBoxes;
	onDone: () => void;
}) {
	const [steps] = useState(() => searchTutorialSteps(boxes));
	const [index, setIndex] = useState(0);
	const setBarSpot = useTutorialStore((s) => s.setBarSpot);
	useEffect(() => {
		setBarSpot([]);
		return () => setBarSpot(null);
	}, [setBarSpot]);

	const step = steps[Math.min(index, steps.length - 1)];
	if (!step) return null;
	const lit = step.targets.flatMap((t) => {
		const b = boxes[t];
		return b ? [b] : [];
	});
	const last = index >= steps.length - 1;
	const end = (skipped: boolean) => {
		trackUsage({
			type: "tutorial_end",
			page: "search",
			step: index,
			steps: steps.length,
			skipped,
		});
		onDone();
	};

	return (
		<TutorialOverlay
			holes={windowsOf(lit)}
			title={step.title}
			body={step.body}
			dots={steps.map((s) => s.targets.join("+"))}
			index={index}
			lastLabel="Start searching"
			skipLabel="Skip the Search tutorial"
			skipInFoot
			onNext={() => (last ? end(false) : setIndex(index + 1))}
			onSkip={() => end(true)}
		/>
	);
}
