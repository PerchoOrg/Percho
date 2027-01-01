/**
 * The app's lines in the other four languages (phase1123), by where they are
 * drawn. A key is the English as the screen draws it, with holes where it
 * changes — the rules are in `../lang-tx.ts`.
 *
 * What stays as it is in every language: names of places, streets, shops and
 * schools (a school's kind is said: "Birmingham Falls 小学"), "HOA", and the
 * way a price is written ("$1.5M") — so a buyer and an agent say the same name
 * and the same figure (owner off `/demos/languages-v1`, 2026-12-21).
 *
 * The words describe the place and never who lives in it, in these languages
 * as in English (fair housing).
 */
import type { Said } from '../lang-tx';
import { ACCOUNT } from './account';
import { CARDS } from './cards';
import { COMPARE } from './compare';
import { DATES } from './dates';
import { HOMES } from './homes';
import { MESSAGES } from './messages';
import { PICKS } from './picks';
import { PLACES } from './places';
import { SEARCH } from './search';

export const PARTS = { ACCOUNT, CARDS, COMPARE, DATES, HOMES, MESSAGES, PICKS, PLACES, SEARCH };

export const WORDS: Readonly<Record<string, Said>> = {
  ...ACCOUNT,
  ...CARDS,
  ...COMPARE,
  ...DATES,
  ...HOMES,
  ...MESSAGES,
  ...PICKS,
  ...PLACES,
  ...SEARCH,
};
