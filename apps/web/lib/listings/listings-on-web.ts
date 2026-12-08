/**
 * Whether the public site shows homes for sale at all.
 *
 * On since phase504 (owner, 2026-12-01), and kept on through the new site
 * (2026-12-08: 「先留着」): FMLS's agreement names percho.co as the system that
 * displays its listings, and FMLS reviewed the site with the Rule 13
 * disclosures showing before it granted the live feed. It was off from
 * phase311 to phase504 ("web上不要显示房子").
 *
 * Off means a neighborhood's page (`app/(site)/c/[slug]`) skips the homes for
 * sale and nothing links to a home's page. The iOS app has its own switch
 * (`apps/mobile/lib/listings-in-app.ts`). The page a home shared from the app
 * opens, `/watch/home/<id>`, is outside this switch (owner, 2026-11-27).
 */
export const LISTINGS_ON_WEB = true;
