/**
 * The share sheet with an agent's words, and whether they went (phase1179).
 *
 * A list or a home is sent only when it was: the owner found a list standing
 * as sent that he had not sent (「即使没有点击send link 这个message还是会在站内
 * 发出去 这是不准确的 存草稿就好」). Since phase914 any close of the sheet had
 * counted as a send, because iOS calls some real shares dismissed; now a sheet
 * that is closed, or said to be, leaves things as they were, and the page it
 * was opened from offers "Mark as sent" for the share iOS got wrong.
 */
import { Share } from "react-native";

export async function shareOut(message: string): Promise<boolean> {
	const result = await Share.share({ message }).catch(() => null);
	return result?.action === Share.sharedAction;
}
