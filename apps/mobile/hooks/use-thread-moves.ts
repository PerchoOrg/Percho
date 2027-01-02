/**
 * Reads the conversation on the screen again the moment the server says it has
 * something new (phase1659; owner, 2027-01-01: 「发送后 tia那边没有立刻显示 要
 * 退出到消息列表才看到」): a message showed when the phone next asked, up to ten
 * seconds later. That asking goes on (`use-conversation.ts`), for a phone the
 * call does not reach.
 *
 * Only while somebody can see it, as reading a conversation marks it read.
 */
import { THREAD_MOVED, threadTopic } from "@percho/shared/messages";
import { useNavigation } from "expo-router";
import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { supabase } from "../lib/supabase";

/** `threadId` is null while it is not known, and for a client with no account. */
export function useThreadMoves(
	threadId: string | null,
	reload: () => void,
): void {
	const navigation = useNavigation();
	const read = useRef(reload);
	read.current = reload;
	// For as long as the screen is there, and not by its focus: a channel left
	// and joined again at once is still being left, and hears nothing.
	useEffect(() => {
		if (!threadId) return;
		const channel = supabase()
			.channel(threadTopic(threadId))
			.on("broadcast", { event: THREAD_MOVED }, () => {
				if (navigation.isFocused() && AppState.currentState === "active")
					read.current();
			})
			.subscribe();
		return () => void supabase().removeChannel(channel);
	}, [threadId, navigation]);
}
