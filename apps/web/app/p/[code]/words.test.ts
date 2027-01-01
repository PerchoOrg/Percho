import { LANGS } from '@percho/shared/lang';
import { tx } from '@percho/shared/lang-tx';
import { describe, expect, it } from 'vitest';
import { WORDS } from './words';

describe('the page’s words', () => {
  const w = WORDS.en;

  it('counts and names in English', () => {
    expect(w.homesFit(1, 0)).toBe('1 home for sale that fits');
    expect(w.homesFit(5, 2)).toBe('5 for sale that fit · 2 new');
    expect(w.homesInBudget(1, 0)).toBe('1 home for sale in your budget');
    expect(w.homesInBudget(5, 2)).toBe('5 for sale in your budget · 2 new');
    expect(w.shortlistCount(3, 2, 1)).toBe('3 liked · 2 maybe · 1 not for us');
    expect(w.send('Vivian')).toBe('Send my shortlist to Vivian');
  });

  it('writes a film’s length as a player does', () => {
    expect(w.filmLength(61.6)).toBe('1:02');
    expect(w.filmLength(59.6)).toBe('1:00');
    expect(w.filmLength(48)).toBe('0:48');
    expect(w.filmLength(127)).toBe('2:07');
  });

  it('keeps every figure and name in every language', () => {
    for (const lang of LANGS) {
      const l = WORDS[lang];
      for (const [line, held] of [
        [l.closed('Vivian'), ['Vivian']],
        [l.seeMap(9), ['9']],
        [l.homesFit(5, 2), ['5', '2']],
        [l.homesInBudget(5, 2), ['5', '2']],
        [l.moreOutside(4), ['4']],
        [l.moreOutsideBudget(4), ['4']],
        [l.beds(4), ['4']],
        [l.allFacts(5), ['5']],
        [l.sqft('2,805'), ['2,805']],
        [l.built(2019), ['2019']],
        [l.notePlaceholder('Windward'), ['Windward']],
        [l.shortlistCount(3, 2, 1), ['3', '2', '1']],
        [l.shortlistEmpty('Vivian'), ['Vivian']],
        [l.send('Vivian'), ['Vivian']],
        [l.sendChanges('Vivian'), ['Vivian']],
        [l.sentTo('Vivian'), ['Vivian']],
        [l.follow(3), ['3']],
        [l.followLine('Vivian'), ['Vivian']],
        [l.followLineBudget('Vivian'), ['Vivian']],
        [l.messageWaiting('Vivian'), ['Vivian']],
        [l.sentYou('Vivian', 4, 0), ['Vivian', '4']],
        [l.sentYou('Vivian', 0, 2), ['Vivian', '2']],
        [l.sentYou('Vivian', 3, 2), ['Vivian', '5']],
        [l.openLine('Vivian'), ['Vivian', 'Percho']],
        [l.answerInApp('Vivian'), ['Vivian']],
        [l.tapDots, ['···', 'Safari']],
        [l.areYou('Lily'), ['Lily']],
        [l.yesIAm('Lily'), ['Lily']],
        [l.openedBefore('Lily'), ['Lily']],
        [l.answeringAs('Lily'), ['Lily']],
        [l.nameFor('Vivian'), ['Vivian']],
        [l.keepTitle('Vivian'), ['Vivian']],
        [l.keepLine('Vivian'), ['Vivian', 'Percho']],
        [l.newPassword, ['8']],
        [l.signedInAs('a@b.co'), ['a@b.co']],
        [l.keptAs('a@b.co'), ['a@b.co', 'Percho']],
      ] as const) {
        for (const h of held) expect(line, `${lang}: ${line}`).toContain(h);
      }
    }
  });

  it('names in the send box the answers the buttons are called by', () => {
    for (const lang of LANGS) {
      const l = WORDS[lang];
      for (const word of [l.like, l.maybe, l.pass]) expect(l.shortlistEmpty('V')).toContain(word);
    }
  });

  it('says on the web what the app’s screen of the same page says', () => {
    const lines = (l: (typeof WORDS)['en']) => [
      l.text,
      l.call,
      l.closed('Vivian'),
      l.seeMap(9),
      l.exploreCommunity,
      l.exploreCity,
      l.medianPrice,
      l.homesFit(5, 0),
      l.homesFit(1, 0),
      l.homesFit(5, 2),
      l.homesInBudget(5, 0),
      l.homesInBudget(1, 0),
      l.homesInBudget(5, 2),
      l.noHomesFit,
      l.noHomesInBudget,
      l.moreOutside(4),
      l.moreOutsideBudget(4),
      l.priceOnRequest,
      l.beds(4),
      l.sqft('2,805'),
      l.built(2019),
      l.isNew,
      l.newBuild,
      l.updated,
      l.like,
      l.maybe,
      l.pass,
      l.note,
      l.saveNote,
      ...Object.values(l.passReason),
      l.facts,
      l.allFacts(5),
      l.less,
      l.perks,
      l.goodToKnow,
      l.headsUp,
      l.ourResearch,
      l.shortlist,
      l.shortlistEmpty('Vivian'),
      l.shortlistCount(3, 2, 4),
      l.sentTo('Vivian'),
      l.send('Vivian'),
      l.sendChanges('Vivian'),
      l.sendFailed,
      l.whoTitle,
      l.whoLine,
      l.areYou('Lily'),
      l.yesIAm('Lily'),
      l.openedBefore('Lily'),
      l.no,
      l.someoneElse,
      l.yourName,
      l.goOn,
      l.justLooking,
      l.notNow,
      l.everyoneSees,
      l.someone,
      l.notePlaceholder('Windward'),
      l.answeringAs('Lily'),
      l.notYou,
      l.nameTaken,
      l.nameFor('Vivian'),
      l.keepTitle('Vivian'),
      l.createAccount,
      l.signIn,
    ];
    for (const lang of LANGS) {
      expect(lines(WORDS.en).map((line) => tx(line, lang))).toEqual(lines(WORDS[lang]));
    }
  });
});
