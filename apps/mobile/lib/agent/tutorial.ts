/**
 * The Agent tab's first-visit walk-through (phase989; owner, 2026-12-12:
 * 「agent页面要教」, then 「可以」 on `/demos/questions-and-guide-v1`), as data.
 * `components/agent/AgentTutorial.tsx` draws it, one thing a step, as the
 * feed's.
 */

/** What a step lights: a control of the Agent tab, measured where it is drawn. */
export type AgentTutorialTarget =
	| "send"
	| "look"
	| "waiting"
	| "picks"
	| "spot";

export interface AgentTutorialStep {
	target: AgentTutorialTarget;
	title: string;
	body: string;
}

const STEPS: readonly AgentTutorialStep[] = [
	{
		target: "send",
		title: "Send picks to a client",
		body: "Choose neighborhoods for one client and send them one link. You’ll see what they open and like.",
	},
	{
		target: "look",
		title: "Look up a home",
		body: "Paste a Zillow, Redfin or Realtor.com link, or type an address, to see which community it’s in.",
	},
	{
		target: "waiting",
		title: "New homes for your clients",
		body: "When a home lists in a client’s budget, it waits here for you to send.",
	},
	{
		target: "picks",
		title: "Your clients’ lists",
		body: "Each list shows what the client opened, liked and passed on.",
	},
	{
		target: "spot",
		title: "Make a Spotlight",
		body: "Your own tour of a neighborhood, with you in it, to share anywhere.",
	},
];

/** The steps whose control is on the page: the new-homes notice only shows when there are some. */
export function agentTutorialSteps(
	shown: ReadonlySet<AgentTutorialTarget>,
): AgentTutorialStep[] {
	return STEPS.filter((s) => shown.has(s.target));
}
