/**
 * Dev builds: each step of making an agent's voice, in Metro's log (phase458).
 * The first try on 1.1.2 (23) restarted the app somewhere between the last
 * recording and the request, and nothing said where; these lines will.
 */
export function voiceLog(line: string): void {
	if (__DEV__) console.warn(`[voice] ${line}`);
}
