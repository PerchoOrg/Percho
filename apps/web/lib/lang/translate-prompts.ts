/**
 * What a film's subtitles and a page's lines are asked to be put into the four
 * other languages with (phase1123, phase1219–1220): the rules, how a subtitle
 * line is written in each language, and the three prompts. PURE.
 *
 * They were in `scripts/admin/translate-app.ts`, which asks and writes; a
 * script runs when it is read, so nothing could hold its wording to a version
 * there (`lib/content/versions.ts`, the `translation` track). Moved here word
 * for word in phase1310.
 */
import type { Lang } from '@percho/shared/lang';
import type { FilmSubtitle } from '@percho/shared/subtitles';

export type Other = Exclude<Lang, 'en'>;
const LANGUAGE: Record<Other, string> = {
  zh: 'Chinese (Simplified)',
  ko: 'Korean',
  es: 'Spanish (as spoken in the United States)',
  vi: 'Vietnamese',
};

const RULES = `The readers are people looking for a home near Atlanta who read Chinese (zh, Simplified), Korean (ko), Spanish (es, as spoken in the United States) or Vietnamese (vi). Write each language the way a person who grew up with it would say it, not word for word.

Keep exactly as written, in English letters: names of cities, counties, neighborhoods, streets, parks, shops, restaurants, companies, agencies and people. "Atlanta" is 亚特兰大 in Chinese and 애틀랜타 in Korean. A school keeps its name and its kind is said: "Lambert High" is "Lambert 高中", "Lambert 고등학교", "Lambert High", "Trường cấp ba Lambert". Keep "HOA", and money as "$725K".
Figures stay in digits. Miles stay miles (英里, 마일, millas, dặm).
Say only what the English says. Describe the place, never who lives in it or whom it suits: no "good for families", no "学区房".`;

/** The one place with a name of its own in these two. */
const ATLANTA: Record<Other, string> = {
  zh: ', but "Atlanta" is 亚特兰大',
  ko: ', but "Atlanta" is 애틀랜타',
  es: '',
  vi: '',
};

/** How a subtitle line is written in each language: its length, how one must not break, a school. */
const SUBTITLES: Record<Other, { line: string; school: string }> = {
  zh: {
    line: 'a phrase of 6 to 15 characters. A line never holds only the end of a phrase begun on another ("和跑道", "的长椅")',
    school:
      'A school is its name and its kind: "Lambert 高中". A fire pit is 火塘, a townhome 联排屋, a clubhouse 会所.',
  },
  ko: {
    line: 'a phrase of 8 to 17 syllables. A line never holds only the end of a phrase begun on another ("의 벤치")',
    school:
      'A school is its name and its kind: "Lambert 고등학교". Keep one polite ending throughout, and noun phrases where a caption would.',
  },
  es: {
    line: 'a phrase of 12 to 32 letters. A line does not end on "de", "y" or "la"',
    school: 'A school keeps its English name: "Lambert High".',
  },
  vi: {
    line: 'a phrase of 12 to 32 letters. A line does not end on "của" or "và"',
    school: 'A school is its kind and its name: "Trường cấp ba Lambert".',
  },
};

/**
 * One film in one language. The script is given whole: the English subtitles
 * are the narrator's sentences cut every few words, and put in another
 * language cut by cut they came back as cut — readable in Spanish, not in
 * Chinese (2026-12-22).
 */
export function filmPrompt(
  lang: Other,
  script: string,
  subtitles: readonly FilmSubtitle[],
  wrong: string | null,
): string {
  return `You write the ${LANGUAGE[lang]} subtitles of a short film about a neighborhood or a city near Atlanta. The voice is English; the viewer hears it and reads your line, one line at a time.

What the narrator says:
${script}

The same words as the English subtitles, numbered, a few words at a time:
${subtitles.map((s, i) => `${i} ${s.text}`).join('\n')}

First understand each sentence. Then say it the way a narrator who grew up with the language would: short, plain, in its own word order. Do not follow the English word by word or line by line; a sentence may take fewer lines than the English.
Say everything that is said and nothing more: no feeling, no praise and no detail the narrator does not give. Describe the place, never whom it suits.
Break a sentence where a reader pauses. A line is ${SUBTITLES[lang].line}.
Keep names of people, cities, parks, streets, shops, libraries and neighborhoods in English${ATLANTA[lang]}. ${SUBTITLES[lang].school} Figures in digits, money as "$437,000"; miles stay miles. No full stop or comma at a line's end.
${wrong ? `\nYour last answer was refused: ${wrong}.\n` : ''}
Write one row for each line, and nothing else:
number | the line
where number is the English subtitle the line comes up with. It stays until the next line. The first is 0; numbers go up, none twice, so there are ${subtitles.length} rows at most.`;
}

/** The few lines that are too long for the card, said shorter. */
export function shorterPrompt(lang: Other, lines: readonly string[]): string {
  return `These ${LANGUAGE[lang]} subtitle lines are too long for a phone. Say each one shorter: at most ${lang === 'zh' ? '17 characters' : lang === 'ko' ? '18 syllables' : '32 letters'}. Keep names of places and shops in English; leave out a detail if you must.

${lines.map((l, i) => `${i + 1} | ${l}`).join('\n')}

Answer with one row for each line, and nothing else:
number | the shorter line`;
}

/**
 * A film's lines whole, in Chinese, for whoever reviews its board (phase1395):
 * a board is read before the film is cut, and its subtitles come after.
 */
export function scriptPrompt(lines: readonly string[]): string {
  return `Put what the narrator of a short film about a neighborhood or a city near Atlanta says into Chinese (Simplified), for a person who reads it before the film is made.

Say each line the way a narrator who grew up with the language would: short, plain, in its own word order. Say everything that is said and nothing more.
Keep names of people, cities, parks, streets, shops, libraries and neighborhoods in English${ATLANTA.zh}. ${SUBTITLES.zh.school} Figures in digits; miles stay miles (英里).

${lines.map((l, i) => `${i + 1} | ${l}`).join('\n')}

Write one row for each line, and nothing else:
number | the Chinese`;
}

export function linePrompt(lines: readonly string[]): string {
  return `You translate lines from the pages of an app about neighborhoods and cities near Atlanta: headings, notes, a city's history, what a place is.

${RULES}
Keep a line about as long as the English. Keep "·" and the line's own punctuation style; a heading stays a heading.

${lines.map((l, i) => `${i + 1}. ${l}`).join('\n')}

Write a table, one row for each line, in this form and with nothing before or after it:
number | Chinese | Korean | Spanish | Vietnamese`;
}
