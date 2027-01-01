/**
 * Universal links in (phase335). iOS opens `www.percho.co/c/<slug>` and
 * `/city/<slug>` in the app when it is installed (`associatedDomains` in
 * `app.json`, the association file on the site); this turns the web's paths
 * into the app's routes. Anything else — the app's own scheme, sign-in
 * callbacks — passes through untouched.
 *
 * The app started over for an update is handed the link the process was last
 * opened by, however long ago: it opens on its own first screen (phase1654).
 */
import { appPathForSharedPath } from "../lib/share/share-link";
import { restarted } from "../lib/updates/restarted";
import { trackUsage } from "../lib/usage/track";

export function redirectSystemPath({
	path,
	initial,
}: { path: string; initial: boolean }): string {
	if (initial && restarted) return "/";
	const appPath = appPathForSharedPath(path);
	// Only the site's links: the app's own scheme carries sign-in callbacks.
	if (appPath) trackUsage({ type: "link_open", path, initial });
	return appPath ?? path;
}
