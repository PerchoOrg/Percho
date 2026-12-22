/**
 * `percho.co/messages/<id>` — the link in a new-message email (phase1136). On
 * an iPhone with Percho it opens the conversation in the app; anywhere else
 * there is nothing to read here, so it goes the way of `percho.co/app`.
 */
export const GET = (req: Request) =>
  Response.redirect(new URL('/app?s=message-email', req.url), 307);
