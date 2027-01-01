/**
 * How much of a market a city is, 0–1: what the phone orders the filmed cities
 * by, beside how near they are (phase1636; owner, 2026-12-31: 「要考虑一定的
 * 热度」). Until then a buyer who had shown nothing got them by the alphabet.
 *
 * It is the homes sold there in two years (`city_home_facts`) against
 * Atlanta's, under a square root, so that Atlanta does not drown every other.
 * Where no feed of ours counts sales (Greater Seattle) it is read off the
 * people who live there. Never shown to anyone: it only orders cards.
 *
 * PURE.
 */

/** Homes sold in two years for each person: the middle of the cities counted both ways. */
const SALES_PER_PERSON = 0.021;
/** As many sales as Atlanta, and a city is as much of a market as one can be. */
const MOST_SALES = 20_000;

export function cityHeat(city: {
  sales?: number | undefined;
  people?: number | undefined;
}): number | undefined {
  const sales = city.sales || (city.people ?? 0) * SALES_PER_PERSON;
  if (sales <= 0) return undefined;
  return Math.round(Math.sqrt(Math.min(1, sales / MOST_SALES)) * 1000) / 1000;
}
