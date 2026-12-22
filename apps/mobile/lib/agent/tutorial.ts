/**
 * The Agent tab's first-visit walk-through (phase989; owner, 2026-12-12:
 * 「agent页面要教」, then 「可以」 on `/demos/questions-and-guide-v1`), as data.
 * `components/agent/AgentTutorial.tsx` draws it, one thing a step, as the
 * feed's.
 */

/** What a step lights: a control of the Agent tab, measured where it is drawn. */
export type AgentTutorialTarget = "new" | "made" | "clients";

export interface AgentTutorialStep {
	target: AgentTutorialTarget;
	title: string;
	body: string;
}

// The tab's three things, top to bottom (phase1148): the ＋, the two ways in,
// the clients. Send picks, Look up a home, the clients and New spotlight were
// a step each until then.
const STEPS: readonly AgentTutorialStep[] = [
	{
		target: "new",
		title: "Send picks, make a Spotlight",
		body: "Tap ＋ to choose neighborhoods for one client and send them one link, or to make your own tour of a neighborhood.",
	},
	{
		target: "made",
		title: "What you’ve made",
		body: "Every list you’ve sent and every Spotlight, each on its own page.",
	},
	{
		target: "clients",
		title: "Your clients",
		body: "A client’s messages, what they liked on the lists you sent, and new homes in their budget, all in one place.",
	},
];

/** The steps whose control is on the page. */
export function agentTutorialSteps(
	shown: ReadonlySet<AgentTutorialTarget>,
): AgentTutorialStep[] {
	return STEPS.filter((s) => shown.has(s.target));
}
