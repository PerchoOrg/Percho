/**
 * One open conversation (phase1137), the buyer's or the agent's: read when the
 * screen is shown and every ten seconds while it stays up, with the message on
 * its way drawn before the server has it. What the other side sends is not
 * waited for so long: `use-thread-moves.ts`.
 */
import type { ThreadItem } from "@percho/shared/messages";
import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Alert } from "react-native";
import { useTx } from "../components/Text";
import { type Result, problem } from "../lib/agent/api";
import { messageProblem } from "../lib/messages/api";
import { makeUuid } from "../lib/uuid";

const POLL_MS = 10_000;

export type Conversing<P> = {
	page: P | null;
	/** Why there is no page: what to say, and whether it is gone for good. */
	failed: { line: string; gone: boolean } | null;
	reload: () => void;
	draft: string;
	setDraft: (text: string) => void;
	/** The message on its way. */
	pending: ThreadItem | null;
	send: () => Promise<void>;
	/**
	 * Something sent that is not the field's words (phase1174): drawn on its
	 * way as `item`, then sent by `post`, which may take a while — photos and
	 * videos are put up first. False when it did not go; the caller says why.
	 */
	carry: (
		item: (id: string) => ThreadItem,
		post: (id: string) => Promise<Result<P>>,
	) => Promise<boolean>;
};

export function useConversation<P>({
	fetch,
	post,
	onPage,
}: {
	/** Both kept stable by the caller: a new `fetch` reads again. */
	fetch: () => Promise<Result<P>>;
	post: (id: string, body: string) => Promise<Result<P>>;
	/** It is on the screen, so it is read. */
	onPage: (page: P) => void;
}): Conversing<P> {
	const say = useTx();
	const [page, setPage] = useState<P | null>(null);
	const [failed, setFailed] = useState<Conversing<P>["failed"]>(null);
	const [draft, setDraft] = useState("");
	const [pending, setPending] = useState<ThreadItem | null>(null);
	/** The newest request; an older one's answer is dropped. */
	const turn = useRef(0);
	const sending = useRef(false);
	/** A message that did not go keeps its id: sent again, it is the same one. */
	const unsent = useRef<{ id: string; body: string } | null>(null);

	const load = useCallback(async () => {
		if (sending.current) return;
		const mine = ++turn.current;
		const r = await fetch();
		if (mine !== turn.current) return;
		if (r.ok) {
			setPage(r.data);
			setFailed(null);
			onPage(r.data);
		} else setFailed({ line: problem(r), gone: r.status === 404 });
	}, [fetch, onPage]);

	useFocusEffect(
		useCallback(() => {
			void load();
			const timer = setInterval(() => void load(), POLL_MS);
			return () => clearInterval(timer);
		}, [load]),
	);

	const send = async () => {
		const body = draft.trim();
		if (!body || sending.current) return;
		sending.current = true;
		turn.current += 1;
		const id = unsent.current?.body === body ? unsent.current.id : makeUuid();
		unsent.current = { id, body };
		setDraft("");
		setPending({
			kind: "message",
			id,
			mine: true,
			body,
			question: null,
			community: null,
			at: new Date().toISOString(),
		});
		const r = await post(id, body);
		sending.current = false;
		setPending(null);
		if (r.ok) {
			unsent.current = null;
			setPage(r.data);
			onPage(r.data);
			return;
		}
		// Back in the field, before anything typed since.
		setDraft((d) => (d.trim() ? `${body}\n${d}` : body));
		Alert.alert(say(messageProblem(r)));
	};

	const carry: Conversing<P>["carry"] = async (item, sendIt) => {
		if (sending.current) return false;
		sending.current = true;
		turn.current += 1;
		const id = makeUuid();
		setPending(item(id));
		// Whatever the upload does, the conversation is let go of.
		const r = await sendIt(id).catch(() => null);
		sending.current = false;
		setPending(null);
		if (!r?.ok) return false;
		setPage(r.data);
		onPage(r.data);
		return true;
	};

	return {
		page,
		failed: page === null ? failed : null,
		reload: () => void load(),
		draft,
		setDraft,
		pending,
		send,
		carry,
	};
}
