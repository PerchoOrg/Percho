/**
 * What a row's two pulls do (phase1151): archive it, or take it back out;
 * mark it unread, or read. Archived and unread-by-hand are the phone's own
 * marks (`state/inbox-marks.ts`). Read is also the server's where it keeps
 * it: a conversation is read by being opened, so that is what this asks for.
 */
import { useAgentStore } from "../../state/agent";
import { useInboxMarks } from "../../state/inbox-marks";
import { useMessagesStore } from "../../state/messages";
import { getClient } from "../agent/api";
import { getThread } from "./api";

export function setRowArchived(userId: string, mark: string, on: boolean) {
	useInboxMarks.getState().setArchived(userId, mark, on);
}

/** Out of this phone's lists, the archived one too, until the row moves again. */
export function deleteRow(userId: string, mark: string) {
	useInboxMarks.getState().setDeleted(userId, mark);
}

/** Where the server holds a row's unread message: a buyer's thread, or an agent's client. */
export type ReadThere = { thread: string } | { client: string } | null;

export function setRowUnread(
	userId: string,
	mark: string,
	on: boolean,
	/** Set when the server has it unread, to mark it read there too. */
	there: ReadThere,
) {
	useInboxMarks.getState().setUnread(userId, mark, on);
	if (on || !there) return;
	if ("thread" in there) {
		useMessagesStore.getState().read(there.thread);
		void getThread(there.thread);
	} else {
		useAgentStore.getState().readClient(there.client);
		void getClient(there.client);
	}
}
