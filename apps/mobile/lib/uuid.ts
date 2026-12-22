/**
 * An RFC-4122-shaped v4 uuid (the server validates the shape). Math.random is
 * fine for what it is used for — an install's id, a message's: they must not
 * repeat, not be hard to guess.
 */
export function makeUuid(): string {
	return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
		const r = (Math.random() * 16) | 0;
		const v = c === "x" ? r : (r & 0x3) | 0x8;
		return v.toString(16);
	});
}
