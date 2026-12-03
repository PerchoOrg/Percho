/**
 * The words on an agent's share panel (phase637; owner 2026-12-03, on
 * `/demos/agent-share-sheet-v1`: 「Send link / Download video 没有问题」, the
 * small print "how it is used" joined with "what the other side sees").
 *
 * What each button carries differs by `shareCard` — whether the agent's
 * account has their card (the paid part). With it: the shared page shows
 * their card and the film's last page is theirs. Without it: the page names
 * them in one line, and the film ends on Percho alone — so neither line
 * promises a card.
 */
export type PanelWords = {
	link: { title: string; note: string };
	video: { title: string; note: string };
};

export function panelWords(shareCard: boolean): PanelWords {
	return {
		link: {
			title: "Send link",
			note: shareCard
				? "Anyone can watch. Shows your card."
				: "Anyone can watch. Shows your name.",
		},
		video: {
			title: "Download video",
			note: shareCard
				? "Post it as a Reel. Ends on your card."
				: "Post it as a Reel.",
		},
	};
}
