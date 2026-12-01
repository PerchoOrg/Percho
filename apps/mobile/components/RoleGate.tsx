/**
 * Puts the "agent or buyer?" question in front of a signed-in account that
 * has not answered it (phase506) — see `lib/agent/role-ask.ts`. Draws nothing.
 *
 * It waits for the sign-in screen to leave (the path is part of the rule), so
 * the question is pushed over wherever sign-in was opened from, not under it.
 */
import { router, usePathname } from "expo-router";
import { useEffect } from "react";
import { shouldAskRole } from "../lib/agent/role-ask";
import { useAgentStore } from "../state/agent";
import { useAuthStore } from "../state/auth";
import { useRoleAsk } from "../state/role-ask";

export function RoleGate() {
	const pathname = usePathname();
	const userId = useAuthStore((s) => s.session?.user.id ?? null);
	const agentFor = useAgentStore((s) => s.userId);
	const agentKnown = useAgentStore((s) => s.known);
	const isAgent = useAgentStore((s) => !!s.agent);
	const loadAgent = useAgentStore((s) => s.load);
	const answered = useRoleAsk((s) => s.answered);
	const readAnswers = useRoleAsk((s) => s.read);

	// Whether this account is an agent — until now only the You tab asked.
	useEffect(() => {
		if (userId) void loadAgent(userId);
	}, [userId, loadAgent]);

	useEffect(() => {
		void readAnswers();
	}, [readAnswers]);

	useEffect(() => {
		if (
			shouldAskRole({
				userId,
				agentFor,
				agentKnown,
				isAgent,
				answered,
				pathname,
			})
		) {
			router.push("/welcome");
		}
	}, [userId, agentFor, agentKnown, isAgent, answered, pathname]);

	return null;
}
