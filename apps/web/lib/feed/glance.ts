/**
 * The place line and the figures the phone prints above a feed card
 * (phase378) — what a film cannot show: what homes cost, how the schools
 * stand, how far Atlanta is from a city and, for a community, when its homes
 * were built and what its association asks a month (phase1103).
 *
 * A community's third figure was the drive to the nearest highway until
 * phase1096 (owner, 2026-12-21: 「几分钟上高速确实不是一个很有用的数据 有没有别
 * 的选择」, then of the drive to downtown, the HOA fee and the year built:
 * 「建造年份吧」). The score and the parts of the metro read a community's
 * highway from that label; since phase1096 they read the pool's own
 * `highway` field (`communityItem`), which a phone has from its phase1096
 * bundle on.
 *
 * Owner 2026-11-23, of the header that used to sit above the card: "感觉还是以
 * 填充为主 信息本身也和卡片有重合". It repeated the card's name; this says what the
 * card does not. Every figure is one the place's Explore page already shows,
 * read from the same stored profile, so the card and the page cannot disagree.
 *
 * Worded here rather than on the phone so a figure can be swapped or reworded
 * without an app release. Real or absent: a place with no value for a slot
 * gets fewer cells.
 *
 * One number a figure, never a range (owner, 2026-11-26: 「卡片上三个数字不要
 * 区间 给一个数字平均值就行」). A community's schools are the range's top end,
 * not the mean (the same day: 「学校给区间上段 top 不要平均」): the best-standing
 * school nearby. A city's drive is the mean of off-peak and rush. The page
 * itself still shows each value.
 *
 * Schools were a letter from phase404.17 (owner 2026-11-27: 「用字母」) and are
 * its word since phase1100 (2026-12-21: 「学区用abcd感觉不好」) — "Top-rated",
 * "Excellent", "Great", "Good"; the scale and why it stops at the top half are
 * in `@percho/shared/school-grade`. A city's is for its typical school, where
 * it printed its top graduation rate: that read 94.8%–98.4% on all seven
 * cities.
 *
 * Pure — the callers hand in rows they have already read.
 */

import type { CityFundamentals } from '@percho/shared/city';
import {
  type CommunityProfile,
  PRICE_LABEL,
  communityPrice,
} from '@percho/shared/community-profile';
import type { GlanceCell, PlaceGlance } from '@percho/shared/glance';
import { usdShort } from '@percho/shared/money';
import { rankShare } from '@percho/shared/rank-share';
import { schoolWord, typicalShare } from '@percho/shared/school-grade';
import { peopleShort } from '../cities/population';

type Point = { lat?: number | null; lng?: number | null };

const SCHOOLS_GROUP = 'Schools';

/**
 * Every card's price is ONE figure worked out ONE way, under ONE word: the
 * middle of the homes sold there, "$623K" over "median price" (phase1101;
 * owner, 2026-12-21: 「一会儿median sale 一会儿median home price 太乱了」, then
 * 「好」; "median home price" until phase1110: 「median home price太长了」). A community's own FMLS sales (`profile.priceRange`, phase776); a
 * city's, every sale under its name (`city_home_facts`, `cityPriceCell`).
 *
 * One figure, not the range (owner, 2026-11-26: 「卡片上三个数字不要区间 给一个
 * 数字平均值就行」; asked again 2026-12-21: 「改！」, phase1098). The range is
 * on Search's and Saved's tiles and on the page.
 *
 * A community with too few sales of its own — nine of the 244 filmed: none,
 * or only homes for sale — prints its city's (「那9个如果没有就用城市的median
 * home price」). Only where FMLS has no city either (Fripp Island, another
 * state) the community's estimate stands, then the city's or ZIP's census
 * value — 「先给一个估值 不要空着」. Every one of them is "median price" on the
 * card since phase1110.5 (「全部都用median price」); they had been "city
 * median price", the estimate's own words ("median asking price") and
 * "<ZIP> homes". Where a figure comes from is on the page it opens.
 *
 * Until phase1098 the card printed estimates — a county appraisal, a
 * builder's start, an asking median looked up by hand on 2026-12-01 — and,
 * for 103 of 244, the city's typical value; 72 of 230 were more than a
 * quarter off the community's own sales.
 */
export function communityPriceCell(
  profile: Pick<CommunityProfile, 'priceRange' | 'cityPrice' | 'estimate' | 'homeValue'> | null,
): GlanceCell | null {
  const price = profile ? communityPrice(profile) : null;
  if (price) return { value: usdShort(price.mid), label: price.label, topic: 'potential' };
  if (profile?.estimate) {
    return { value: profile.estimate.display, label: PRICE_LABEL, topic: 'potential' };
  }
  const homeValue = profile?.homeValue;
  if (!homeValue) return null;
  return { value: homeValue.display, label: PRICE_LABEL, topic: 'potential' };
}

/** A city's own middle sale (phase1101); absent, the census figure below. */
function cityPriceCell(price: { mid: number } | undefined): GlanceCell | null {
  if (!price) return null;
  return { value: usdShort(price.mid), label: PRICE_LABEL, topic: 'cost' };
}

/**
 * What a schools word is, under it — the same words on a city and a
 * community. "schools" since phase831 (owner, off `/demos/card-figures-v1`:
 * 「做a」), so the row reads "Top-rated schools"; it was "school grade".
 */
const GRADE_LABEL = 'schools';

/**
 * Where the nearby schools stand among Georgia's, as the Explore tile words
 * each one — "Top 1%", "Top 2%", "Top 7%" — and the figure is for the best of
 * them, as a word (a letter from 2026-11-27, 「用字母」, to phase1100; the scale
 * is `@percho/shared/school-grade`): "Top-rated" over "schools".
 *
 * The word alone and one plain word under it. The label carried the standing
 * ("best school, top 1%") and for a day the figure was "Grade A+"; he took
 * both back: 「改回去 简单点 地下小字可以写school grade 啥的」. Which school and
 * where it stands are on the page the figure opens. The phone reads the step
 * back from the word (`gradeIndexOf`), from its phase1100 update on.
 *
 * Past the top half there is no word, and the cell reads as it did before
 * the letters: "Top 62%" over "best school" — "best school nearby" until
 * phase1103, cut short in a row of four.
 */
function schoolsCell(ranks: CommunityProfile['ranks'] | undefined): GlanceCell | null {
  const rows = (ranks?.rows ?? []).filter((r) => r.group === SCHOOLS_GROUP).slice(0, 3);
  if (rows.length === 0) return null;
  const best = Math.min(...rows.map(rankShare));
  const word = schoolWord(best);
  return word
    ? { value: word, label: GRADE_LABEL, topic: 'schools' }
    : {
        value: `Top ${best}%`,
        label: rows.length === 1 ? 'school nearby' : 'best school',
        topic: 'schools',
      };
}

/**
 * A place's own figure in the schools slot — "3 mi" over "of beach" on Fripp
 * Island, where the owner did not want a school grade (2026-12-01). Text, not
 * a way in: no Explore tile is about it.
 */
function featureCell(feature: CommunityProfile['feature'] | undefined): GlanceCell | null {
  if (!feature) return null;
  return { value: feature.display, label: feature.label };
}

/**
 * An age-restricted community's rule in the schools slot — "55+" over
 * "age-restricted" (phase1245; owner, of three ways drawn on
 * `/demos/fifty-five-plus-v1`: 「做」 to this one). Who may buy there comes
 * before how its schools score; the schools stay on its page.
 */
function ageCell(age: CommunityProfile['age'] | undefined): GlanceCell | null {
  if (!age) return null;
  return { value: `${age.min}+`, label: 'age-restricted' };
}

/**
 * When a community's homes were built — the middle sale's year, "2004" over
 * "year built" (phase1096). A figure of the homes, not a way into the page:
 * no topic. With nothing sold there is no such figure, and no third cell.
 */
// It replaced the drive to the nearest highway ("6 min" over "to I-85"),
// which had replaced the straight-line distance from downtown ("25 mi" over
// "north of Atlanta") in phase404.20.
function builtCell(homeFacts: CommunityProfile['homeFacts'] | undefined): GlanceCell | null {
  if (!homeFacts?.built) return null;
  return { value: String(homeFacts.built.mid), label: 'year built' };
}

/**
 * What the association asks a month — "$125/mo" over "HOA fee", to the $5 as
 * the Explore page says it ("about $125 a month"); "$0/mo" where the homes
 * pay none (`paysDues`: under half the sales list a fee). The fourth figure
 * since phase1103 (owner, 2026-12-21: 「社区卡上方 加一个hoa fee 一共四个数据」,
 * then 「17」 off `/demos/card-hoa-figure-v1` and 「没有hoa为啥不是0？」). No
 * sales counted, no figure — and no "$0" off fewer than five (phase1574):
 * listings that leave the fee out are then as likely an agent's omission.
 *
 * "/mo" keeps it off the price: a phone reads a card's price as its first
 * figure that is "$" and a number alone (`dollarsOf`).
 */
const MIN_FOR_NO_DUES = 5;
function duesCell(homeFacts: CommunityProfile['homeFacts'] | undefined): GlanceCell | null {
  if (!homeFacts || (!homeFacts.duesMonthly && homeFacts.sales < MIN_FOR_NO_DUES)) return null;
  const monthly = Math.round((homeFacts.duesMonthly ?? 0) / 5) * 5;
  return { value: `$${monthly}/mo`, label: 'HOA fee' };
}

const present = (cells: Array<GlanceCell | null>): GlanceCell[] =>
  cells.filter((c): c is GlanceCell => c !== null);

/**
 * "Suwanee, GA" — the city as an address writes it (owner, 2026-11-27, on the
 * line above a card: 「加ga」). The city alone for a row with no state.
 */
const cityState = (city: string, state: string | null | undefined) =>
  state ? `${city}, ${state}` : city;

/** What a community's figures are read from, of its whole profile. */
export type GlanceProfile = Pick<
  CommunityProfile,
  'priceRange' | 'cityPrice' | 'estimate' | 'homeValue' | 'homeFacts' | 'feature' | 'age' | 'ranks'
>;

export function communityGlance(
  c: Point & {
    city: string;
    state?: string | null;
    county?: string | null;
    profile: GlanceProfile | null;
  },
): PlaceGlance | undefined {
  if (!c.city) return undefined;
  // The schools last since phase1106 (owner, 2026-12-21: 「school放到最后一列」):
  // price, year built, HOA fee, schools.
  const figures = present([
    communityPriceCell(c.profile),
    builtCell(c.profile?.homeFacts),
    duesCell(c.profile?.homeFacts),
    featureCell(c.profile?.feature) ?? ageCell(c.profile?.age) ?? schoolsCell(c.profile?.ranks),
  ]);
  return {
    place: {
      lead: cityState(c.city, c.state),
      ...(c.county ? { rest: `${c.county} County` } : {}),
    },
    cells: figures,
    // The same figures, under the name a phone from phase795 on draws the
    // feed card's block from — sent twice because a phone before it reads
    // `cells` alone. Two lists were built until phase1101 (the block's held
    // the price as a range); one changed without the other (phase1098) and
    // the owner saw no change: 「为啥两套 能统一吗」.
    named: figures,
  };
}

/**
 * What a home is worth in the city, as the city's own page prints it under
 * Cost: the first "Median home value" row of its comparison with the state,
 * "$649,000" shortened to the figure's width, under "median price" like
 * every card's price (phase1110.5); it kept the row's words ("median home
 * value", "median home · county") before.
 *
 * Not the typical value its communities' cards carry: that is Zillow's and
 * this is the Census Bureau's, and a card's figure has to be the one its own
 * page shows.
 */
function medianHomeCell(compare: CityFundamentals['compare']): GlanceCell | null {
  const row = compare.rows.find((r) => /median home value/i.test(r.label));
  if (!row) return null;
  // "$2,000,000+" is the Census Bureau's open top bracket: "$2M+" here too.
  const more = row.city.display.endsWith('+') ? '+' : '';
  return { value: `${usdShort(row.city.value)}${more}`, label: PRICE_LABEL, topic: 'cost' };
}

/** A city's median price as its card prints it, for a page that names the city (phase1579). */
export function cityCardPrice(
  price: { mid: number } | undefined,
  compare: CityFundamentals['compare'] | null,
): string | undefined {
  return (cityPriceCell(price) ?? (compare ? medianHomeCell(compare) : null))?.value;
}

/** "Graduate in 4 years · class of 2025" → "graduate in 4 years". */
function measureLabel(measure: string): string {
  const head = (measure.split('·')[0] ?? '').trim();
  return head.charAt(0).toLowerCase() + head.slice(1);
}

/**
 * The city's own schools by its page's headline measure — the district and
 * state rows it is drawn against are left out. The figure is the highest
 * school's, as the page prints it — and where the city has several, a
 * graduation rate is labelled as the top one rather than as the city's.
 *
 * "grad rate" / "top grad rate" since phase1113: "graduate in 4 years" and
 * "top graduation rate" did not fit a quarter of the row once the city card
 * had four figures.
 */
function graduationCell(education: CityFundamentals['education']): GlanceCell | null {
  const own = education.rows.filter((r) => !r.baseline);
  const label = measureLabel(education.measure);
  const best = own.reduce<(typeof own)[number] | undefined>(
    (top, r) => (top === undefined || r.pct > top.pct ? r : top),
    undefined,
  );
  if (!best || !label) return null;
  const graduation = /^graduate\b/.test(label);
  const topOfSeveral = own.length > 1 && graduation;
  return {
    value: best.display,
    label: topOfSeveral ? 'top grad rate' : graduation ? 'grad rate' : label,
    topic: 'schools',
  };
}

/**
 * A city's schools as one word: where its typical school stands among
 * Georgia's, every scored school in and around it counted (the list its page
 * prints under Schools) — "Great" over "schools".
 *
 * The typical one, not the best: five of the first seven cities have a school
 * in Georgia's top 1%, and a figure that is the same on every card is the
 * fault the graduation rate was replaced for (94.8%–98.4% across the seven,
 * high schools only). Nothing for a city with no scored school or one past
 * the scale — the graduation rate is printed then, as before.
 */
function citySchoolsCell(schools: ReadonlyArray<{ share: number }> | undefined): GlanceCell | null {
  const typical = typicalShare(schools ?? []);
  const word = typical === null ? null : schoolWord(typical);
  return word ? { value: word, label: GRADE_LABEL, topic: 'schools' } : null;
}

/**
 * The drive to downtown, between off-peak and rush hour as the city's
 * Convenience tile prints them. The off-peak figure alone would be the
 * flattering half.
 *
 * One number and no second one: the label carried the road miles ("33 mi to
 * downtown") until phase404.20, and beside a community's straight-line "28 mi"
 * the two read as a contradiction (owner 2026-11-27: 「city card上的距离dt和进入
 * community后的这个数字不一致」).
 *
 * The label names Atlanta: "drive to downtown" on Smyrna's card read as
 * Smyrna's own downtown (owner 2026-12-14: 「不清楚是哪个dt」). "to Atlanta"
 * since phase1104: "to downtown Atlanta" did not fit its column and was cut
 * short on every city card (owner 2026-12-21: 「to Atlanta就好了」). Atlanta's
 * own "to airport" since phase1113, in a row of four ("drive to the airport"
 * did not fit).
 */
function driveCell(gettingAround: CityFundamentals['gettingAround']): GlanceCell | null {
  // Atlanta is downtown and is not measured to it (`anchorsAway`): its card
  // gives the drive to the airport.
  // Downtown Seattle and Sea-Tac are Washington's (phase1454).
  const downtown = gettingAround.find((g) => /^downtown (atlanta|seattle)/i.test(g.label));
  const airport = gettingAround.find((g) => /^(hartsfield-jackson|sea-tac)/i.test(g.label));
  const row = downtown ?? airport;
  if (!row?.minutes) return null;
  const { min, max } = row.minutes;
  return {
    value: `${Math.round((min + max) / 2)} min`,
    label: downtown
      ? /^downtown seattle/i.test(downtown.label)
        ? 'to Seattle'
        : 'to Atlanta'
      : 'to airport',
    topic: 'convenience',
  };
}

/**
 * How many people live there (phase1113; owner off `/demos/card-city-size-v1`:
 * 「人口 或者类似的城市规模」, then 「按你推荐的」): "86K" over "people" — the larger
 * of its ZIP codes' count and its own (`lib/cities/population.ts`). It opens
 * the page's Potential sheet, where the city's people are.
 */
function peopleCell(people: number | undefined): GlanceCell | null {
  if (!people || people <= 0) return null;
  return { value: peopleShort(people), label: 'people', topic: 'potential' };
}

/**
 * A city's line is `City, ST · County`, the same things in the same order as
 * a community's (owner, 2026-11-26: 「左上角一会儿是county 一会儿是city很乱」).
 * It led with the county — a city's card already says the city — and that read
 * as a different line on every other card. How far and which way from Atlanta
 * is the second figure's to say.
 */
export function cityGlance(c: {
  name: string;
  state?: string | null;
  county?: string | null;
  profile: Pick<CityFundamentals, 'compare' | 'education' | 'gettingAround'> | null;
  /** Every scored school in and around the city (`citySchools`). */
  schools?: ReadonlyArray<{ share: number }> | undefined;
  /** The city's own middle sale (`city_home_facts`, phase1101). */
  price?: { mid: number } | undefined;
  /** How many people live there (`cityPeople`, phase1113). */
  people?: number | undefined;
}): PlaceGlance | undefined {
  if (!c.name) return undefined;
  return {
    place: {
      lead: cityState(c.name, c.state),
      ...(c.county ? { rest: `${c.county} County` } : {}),
    },
    // The schools last, as on a community's card (owner, 2026-12-21: 「学校放最后」).
    cells: c.profile
      ? present([
          cityPriceCell(c.price) ?? medianHomeCell(c.profile.compare),
          driveCell(c.profile.gettingAround),
          peopleCell(c.people),
          citySchoolsCell(c.schools) ?? graduationCell(c.profile.education),
        ])
      : [],
  };
}
