/**
 * Puts "agent or buyer?", and the steps it owes, in front of a phone that has
 * not finished them (phase876) — see `lib/agent/role-ask.ts`. Draws nothing.
 *
 * It waits for sign-in and the agent's screens to leave (the path is part of
 * the rule), so a step is pushed over wherever the phone was, not under it.
 * A step that is left without being finished (a kill, a swipe) is pushed
 * again the next time it can be.
 */
import { router, usePathname } from "expo-router";
import { useEffect } from "react";
import { isRoleBusy, roleRoute } from "../lib/agent/role-ask";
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
	const stage = useRoleAsk((s) => s.stage);
	const legacy = useRoleAsk((s) => s.legacy);
	const readRole = useRoleAsk((s) => s.read);
	const setStage = useRoleAsk((s) => s.set);

	// Whether this account is an agent — until phase506 only the You tab asked.
	useEffect(() => {
		if (userId) void loadAgent(userId);
	}, [userId, loadAgent]);

	useEffect(() => {
		void readRole();
	}, [readRole]);

	useEffect(() => {
		const next = roleRoute({
			stage,
			legacy,
			userId,
			agentFor,
			agentKnown,
			isAgent,
		});
		if (next === "done") setStage("done");
		else if (next && !isRoleBusy(pathname)) router.push(next);
	}, [
		stage,
		legacy,
		userId,
		agentFor,
		agentKnown,
		isAgent,
		pathname,
		setStage,
	]);

	return null;
}
