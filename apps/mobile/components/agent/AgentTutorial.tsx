/**
 * The Agent tab's first-visit walk-through (phase989; data in
 * `lib/agent/tutorial.ts`): one control a step — Send picks, Look up a home,
 * the new-homes notice when there is one, the lists, New spotlight — over the
 * tab, the first time an agent opens it. Skip or the last step ends it for
 * good (`useTutorialStore`'s `agentDone`).
 *
 * Its controls are measured where they are drawn (`app/(tabs)/agent.tsx`), as
 * the Search tab's are. The tab bar dims with it (`TabBar`'s `spot`).
 */
import { useEffect, useState } from "react";
import {
	type AgentTutorialTarget,
	agentTutorialSteps,
} from "../../lib/agent/tutorial";
import { useTutorialStore } from "../../state/tutorial";
import { type TutorialBox, TutorialOverlay, padded } from "../TutorialOverlay";

export type AgentTutorialBoxes = Partial<
	Record<AgentTutorialTarget, TutorialBox>
>;

export function AgentTutorial({
	boxes,
	onDone,
}: {
	/** Each control's box, in the coordinates of the view this fills. */
	boxes: AgentTutorialBoxes;
	onDone: () => void;
}) {
	const [steps] = useState(() =>
		agentTutorialSteps(new Set(Object.keys(boxes) as AgentTutorialTarget[])),
	);
	const [index, setIndex] = useState(0);
	const setBarSpot = useTutorialStore((s) => s.setBarSpot);
	useEffect(() => {
		setBarSpot([]);
		return () => setBarSpot(null);
	}, [setBarSpot]);

	const step = steps[Math.min(index, steps.length - 1)];
	const box = step ? boxes[step.target] : undefined;
	if (!step || !box) return null;
	const last = index >= steps.length - 1;
	return (
		<TutorialOverlay
			holes={[padded(box)]}
			title={step.title}
			body={step.body}
			dots={steps.map((s) => s.target)}
			index={index}
			lastLabel="Done"
			skipLabel="Skip the tour"
			skipInFoot
			onNext={() => (last ? onDone() : setIndex(index + 1))}
			onSkip={onDone}
		/>
	);
}
