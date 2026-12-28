import { describe, expect, it } from 'vitest';
import {
  type PhotoView,
  buildViewPrompt,
  faults,
  fromAbove,
  openingOrder,
  parseView,
  viewWords,
} from './photo-view';

const view = (over: Partial<PhotoView> = {}): PhotoView => ({
  vantage: 'street',
  light: 'day',
  shows: 'one_building',
  life: 'none',
  warped: false,
  opens: 'fair',
  ...over,
});

describe('buildViewPrompt', () => {
  const prompt = buildViewPrompt({ place: 'Depot Park', town: 'Kennesaw, GA' });
  it('names the place it is filed under and the town its film is about', () => {
    expect(prompt).toContain('filed under "Depot Park" in Kennesaw, GA');
    expect(prompt).toContain('a two-minute film about Kennesaw for someone');
    expect(prompt).toContain('says "this is Kennesaw" at a glance');
  });
  it('asks the six, and no number for how good a picture is', () => {
    for (const key of ['vantage', 'light', 'shows', 'life', 'warped', 'opens']) {
      expect(prompt).toContain(`"${key}"`);
    }
    expect(prompt).not.toMatch(/appeal|score|1 to 5/i);
  });
});

describe('parseView', () => {
  it('reads six answers, and nothing from five or from a word it was not offered', () => {
    expect(parseView(view())).toEqual(view());
    const { opens: _o, ...five } = view();
    expect(parseView(five)).toBeNull();
    expect(parseView({ ...view(), light: 'noon' })).toBeNull();
    expect(parseView({ ...view(), warped: 'no' })).toBeNull();
    expect(parseView(null)).toBeNull();
  });
});

describe('the orders code puts photographs in', () => {
  it('counts a room, the dark and a bent frame against a photograph, and nothing against one unread', () => {
    expect(faults(view())).toBe(0);
    expect(faults(view({ vantage: 'inside', light: 'night', warped: true }))).toBe(3);
    expect(faults(view({ light: 'golden' }))).toBe(0);
    expect(faults(undefined)).toBe(0);
  });
  it('knows a view from above', () => {
    expect(fromAbove(view({ vantage: 'air' }))).toBe(true);
    expect(fromAbove(view({ vantage: 'raised' }))).toBe(true);
    expect(fromAbove(view())).toBe(false);
  });

  const first = (...views: PhotoView[]) =>
    views.map((v, i) => ({ view: v, i })).sort(openingOrder)[0]?.i;
  it('opens on what was read as an opening', () => {
    expect(first(view(), view({ opens: 'strong' }))).toBe(1);
  });
  it('ranks a mural read as strong out by what it is', () => {
    // Conyers' patio: "opens: strong", and truthfully a mural, bent by the lens.
    const mural = view({ opens: 'strong', shows: 'sign_or_mural', warped: true });
    const street = view({ opens: 'strong', shows: 'street', life: 'some' });
    expect(first(mural, street)).toBe(1);
  });
  it('takes a concert on a lawn from the air before a roof from the air', () => {
    const roof = view({ opens: 'weak', vantage: 'air', shows: 'one_building', light: 'golden' });
    const concert = view({
      opens: 'strong',
      vantage: 'air',
      shows: 'event_or_crowd',
      life: 'crowd',
      light: 'dusk',
    });
    expect(first(roof, concert)).toBe(1);
  });
  it('takes the day before the night where both were read as openings', () => {
    const night = view({ opens: 'strong', shows: 'town_centre', vantage: 'air', light: 'night' });
    const day = view({ opens: 'strong', shows: 'street' });
    expect(first(night, day)).toBe(1);
  });
  it('lets the caller break a tie', () => {
    expect(
      [
        { view: view(), tie: 0.9 },
        { view: view(), tie: 1.9 },
      ].sort(openingOrder)[0]?.tie,
    ).toBe(1.9);
  });
});

describe('viewWords', () => {
  it('says a view in a few words for a writer who cannot see it', () => {
    expect(
      viewWords(view({ vantage: 'air', shows: 'event_or_crowd', life: 'crowd', light: 'dusk' })),
    ).toBe('from the air, dusk, an event, a crowd');
    expect(viewWords(view({ warped: true }))).toBe(
      'from the ground, by day, one building, bent by the lens',
    );
  });
});
