/**
 * An error as an event can hold it: short, and with no address in it. Pure,
 * apart from `errors.ts`, which needs the app round it.
 */
const MESSAGE_MAX = 300;
/** The server refuses an event over 4 KB. */
const STACK_MAX = 1500;

const EMAIL = /[^\s@"'<>]+@[^\s@"'<>]+\.[^\s@"'<>]+/g;
const plain = (text: string) => text.replace(EMAIL, "<email>");
/** A frame's file without the folders it lies in: they are the phone's own, and long. */
const FOLDERS = /(?:\/[^\s/()]+)+\/(?=[^\s/()]+:\d)/g;

export function errorFields(error: unknown): {
	name: string;
	message: string;
	stack: string | null;
} {
	const e = error instanceof Error ? error : null;
	return {
		name: (e?.name ?? typeof error).slice(0, 60),
		message: plain(e ? e.message : String(error)).slice(0, MESSAGE_MAX),
		stack: e?.stack
			? plain(e.stack).replace(FOLDERS, "").slice(0, STACK_MAX)
			: null,
	};
}
