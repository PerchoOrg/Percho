/**
 * A school's line under its picture, with no word on whose school it is
 * (phase1226; owner, 2026-12-24: 「改」 to 695 lines that said "zoned").
 *
 * Percho holds no attendance zones: a page's schools are the ones its listings
 * name or the nearest, and since phase1064 a page never says a school is
 * assigned. The lines come from research, which is told to find a community's
 * own schools and so writes "Zoned middle school for every Tuxford address".
 * What is true of the school stays — its grades, its programs, where it
 * stands; who it takes goes. PURE, and used where the lines are read, so what
 * is on file and what is written next are held to it alike.
 */

const LEVEL = 'elementary|primary|intermediate|middle|junior high|high';

/** Says which homes a school takes, one way or another. */
const CLAIMS =
  /\b(zoned?|zones|zoning|re-?zon\w+|assigned|districted|designated|feeder|feeds|attendance|addresses|listings?|listed|resale|HOA)\b|\b(serv(?:es|ing)|for) (?!(?:grades?|pre|K\b|PK)\b)/i;

/** Set before the school: "The neighborhood's assigned", "Builder lists it as the zoned". */
const BEFORE = [
  /^builder lists (?:it )?as (?:the )?/i,
  /\bbuilder-listed\s+/gi,
  /\blikely\s+(?=zoned|assigned)/gi,
  /^[^,;]{0,40}['’]s\s+(?=(?:own\s+)?(?:zoned|assigned|districted|designated)\b)/i,
  /\b(?:zoned|assigned|districted|designated)\s+(?!for\b|to\b)/gi,
  /\bfeeder\s+(?=(?:elementary|middle|high|school)\b)/gi,
];

/** "known for", "recognized for": what a school is good at, not who it takes. */
const PRAISED =
  '(?<!\\b(?:known|recogni[sz]ed|celebrated|noted|renowned|praised|acclaimed|famous|popular|awarded|ranked|named|statewide|enough|space|room|campus|site) )';
/** Whom it takes, to the end of the clause — but not which grades. */
const WHOM = new RegExp(
  `\\s*\\b(?:zoned |assigned )?${PRAISED}(?:for|serving|that serves)\\s+(?!(?:about |over |roughly |around )?(?:\\d|grades?\\b|pre-?k|prek|pk\\b|k[-–\\u2013 ]|kindergarten|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|students in grades))[^,;.(]*`,
  'gi',
);
/** A clause that is only about homes and who sells them. */
const OF_HOMES =
  /\b(listings?|listed|addresses|resale|buyers?|buy|sells?|builder|HOA|draw|zon(?:e|es|ed|ing)|rezon\w+|redraw\w*|attendance|assigned|districted|feeds?|feeder|go(?:es)? to|splits?|streets get|verify|confirm|matters?|earlier|explicitly|since the community)\b|^per\b/i;

const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * A school's line from the state's list, where research said nothing of it
 * (phase1430): "Public school, grades 3 to 5". Null for a range it cannot read. PURE.
 */
export function gradesLine(range: string | null, charter = false): string | null {
  const m = /^(PK|KG?|\d{1,2})\s*-\s*(KG?|\d{1,2})$/i.exec(range?.trim() ?? '');
  if (!m?.[1] || !m[2]) return null;
  const said = (g: string) =>
    /^pk$/i.test(g) ? 'pre-K' : /^k/i.test(g) ? 'kindergarten' : String(Number(g));
  const [from, to] = [said(m[1]), said(m[2])];
  const school = charter ? 'Public charter school' : 'Public school';
  if (from === to) return `${school}, ${/^\d+$/.test(from) ? `grade ${from}` : from} only`;
  return /^\d+$/.test(from)
    ? `${school}, grades ${from} to ${to}`
    : `${school}, ${from} to ${/^\d+$/.test(to) ? `grade ${to}` : to}`;
}

/** A name without its writer's habits: "Lake Hills Elementary", "Interlake Senior High School", "Woodinville HS". */
const nameKey = (name: string) =>
  name
    .toLowerCase()
    .replace(/\bhs\b/, 'high')
    .replace(/\bms\b/, 'middle')
    .replace(/\bsenior high\b/, 'high')
    .replace(/\bschool\b/, '')
    .replace(/[^a-z0-9]/g, '');

/**
 * The school of the state's list that a place on the map is: the same name in
 * the same city, as it is written or, failing that, however either is written
 * (phase1515). Null where the list holds none, or more than one. PURE.
 */
export function schoolOnList<T extends { name: string; city: string | null }>(
  place: { name: string; address: string },
  listed: readonly T[],
): T | null {
  const address = place.address.toLowerCase();
  const inCity = listed.filter((s) => !!s.city && address.includes(`, ${s.city.toLowerCase()}, `));
  const written = inCity.filter((s) => s.name.toLowerCase() === place.name.toLowerCase());
  const same =
    written.length > 0 ? written : inCity.filter((s) => nameKey(s.name) === nameKey(place.name));
  return same.length === 1 ? (same[0] ?? null) : null;
}

export function schoolNote(note: string): string {
  if (!CLAIMS.test(note)) return note;
  let s = note.trim();
  for (const before of BEFORE) s = s.replace(before, '');
  const clauses = s
    .split(/(?<=[,;])\s+|\s+[-–—]\s+/)
    .map((c) => c.replace(WHOM, '').trim())
    .filter((c) => c.replace(/[,;.\s]/g, '') !== '' && !OF_HOMES.test(c));
  s = clauses
    .join(' ')
    .replace(/\s+([,;.])/g, '$1')
    .replace(/(\w)\(/g, '$1 (')
    .replace(/[,;\s]+$/, '')
    .replace(/^the\s+/i, '')
    .trim();
  // "Elementary on Barnwell Road" → "Elementary school on Barnwell Road".
  if (!/\bschools?\b/i.test(s))
    s = s.replace(
      new RegExp(`\\b(${LEVEL})(?=$|[,;.]| \\(| (?!schools?\\b)[a-z])`, 'i'),
      '$1 school',
    );
  const kind = new RegExp(`\\b(${LEVEL})\\b`, 'i').exec(note)?.[1]?.toLowerCase();
  const school = kind ? `${upper(kind)} school` : 'School';
  // Nothing left but what it is.
  if (s === '' || new RegExp(`^(?:public )?(?:${LEVEL}) school\\.?$`, 'i').test(s))
    return `${school} nearby`;
  // The clause that named the school is gone: "Opened 2021".
  if (!new RegExp(`\\b(?:school|academy|campus|${LEVEL})\\b`, 'i').test(s))
    return `${school}, ${s.replace(/^(?:Opened|About|Rated|Walkable|Near|Under|Just|Next|An?|On|In|Close|Beside)\b(?!-)/, (w) => w.toLowerCase())}`;
  return upper(s);
}
