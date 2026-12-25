import { describe, expect, it } from 'vitest';
import {
  type FilmScript,
  carryForRetelling,
  draftOf,
  holdsCityPlan,
  pipelineWrote,
  rowOnCut,
  sameShots,
  tagMayPickShots,
  withDraft,
} from './film-draft';

const line = (say: string, ...photos: string[]) => ({
  say,
  shots: photos.map((photo) => ({ photo })),
});
/** Four lines: the fewest a film may have. */
const film = (first = 'Milltown began at a ferry.'): FilmScript => ({
  lines: [
    line(first, 'aaaaaaaa'),
    line('Its schools sit on one road.', 'bbbbbbbb'),
    line('Homes climb the ridge.', 'cccccccc', 'dddddddd'),
    line('The square fills on Fridays.', 'eeeeeeee'),
  ],
});
/** The page's parts, as short as they may be. */
const fundamentals = (summary = 'A river town north of Atlanta.') => ({
  tagline: 'A river town.',
  summary,
  locationNote: 'North of Atlanta',
  rankings: [],
  stats: [],
  compare: { against: 'Georgia', rows: [], source: { name: 'U.S. Census Bureau' } },
  history: [],
  growth: { series: [], takeaway: '', source: { name: 'U.S. Census Bureau' } },
  education: { schools: [], measure: 'Graduate in 4 years', rows: [], note: '' },
  gettingAround: [],
  planning: [],
  sources: [],
});

describe('a film’s script on its run', () => {
  it('is the film the script step kept, whole', () => {
    expect(draftOf({ script: { lines: 4, film: film() } })).toEqual(film());
  });

  it('is nothing on a run from before drafts, a refused script, or a film that no longer fits', () => {
    expect(draftOf({ script: { lines: 14, said: [] } })).toBeNull();
    expect(draftOf({ script: { error: 'script_refused', draft: { lines: [] } } })).toBeNull();
    expect(
      draftOf({ script: { film: { lines: [line('One line is no film.', 'aaaaaaaa')] } } }),
    ).toBeNull();
    expect(draftOf({})).toBeNull();
    expect(draftOf(null)).toBeNull();
  });

  it('is written again with everything else the step said kept', () => {
    const next = withDraft(
      { lines: 4, ran_at: '2026-12-25T10:00:00Z', film: film() },
      film('New.'),
      'now',
    );
    expect(next).toEqual({
      lines: 4,
      ran_at: '2026-12-25T10:00:00Z',
      film: film('New.'),
      edited_at: 'now',
    });
  });

  it('tells a script the pipeline wrote from a profile written by hand', () => {
    expect(pipelineWrote({ script: { lines: 14 } })).toBe(true);
    expect(pipelineWrote({ script: { error: 'script_refused' } })).toBe(true);
    expect(pipelineWrote({ photos: {} })).toBe(false);
  });
});

describe('a city film’s plan on a run', () => {
  const plan = { phase: 'done', plan: { city_film: { seconds: 104 } }, shots: [{ photo_id: 'a' }] };

  it('is known by what `plan` leaves: shots cut from the script', () => {
    expect(holdsCityPlan(plan)).toBe(true);
  });

  it('is not the pick of photographs a fetch or a tag leaves, nor an empty one', () => {
    expect(holdsCityPlan({ shots: [{ photo_id: 'a' }], resolved_poi_ids: ['p'] })).toBe(false);
    expect(holdsCityPlan({ ...plan, shots: [] })).toBe(false);
    expect(holdsCityPlan(undefined)).toBe(false);
  });

  it('is left alone by `tag`, which picks a community’s shots and no city’s or area’s once planned', () => {
    const picked = { shots: [{ photo_id: 'a' }], resolved_poi_ids: ['p'] };
    expect(tagMayPickShots('city', plan)).toBe(false);
    expect(tagMayPickShots('area', plan)).toBe(false);
    // Before the script is written the pick is all the run has.
    expect(tagMayPickShots('city', picked)).toBe(true);
    expect(tagMayPickShots('community', plan)).toBe(true);
    expect(tagMayPickShots('community', picked)).toBe(true);
  });

  it('is still the board’s when it shows the same photographs in the same order', () => {
    const shots = [{ photo_id: 'a' }, { photo_id: 'b' }, { photo_id: 'c' }];
    expect(sameShots(['a', 'b', 'c'], shots)).toBe(true);
    expect(sameShots(['a', 'c', 'b'], shots)).toBe(false);
    expect(sameShots(['a', 'b'], shots)).toBe(false);
    expect(sameShots(['a', 'b', 'c'], undefined)).toBe(false);
  });
});

describe('the row when a cut is asked for', () => {
  const onShow = { ...fundamentals('As the page says today.'), film: film('The film on show.') };

  it('takes the draft’s film and keeps its own fundamentals on a re-telling', () => {
    const got = rowOnCut({
      row: onShow,
      stepResults: {
        // Carried from the run it re-tells: not asked for this time.
        profile: {
          fundamentals: fundamentals('From an older run.'),
          ran_at: '2026-12-13T00:00:00Z',
          carried_from: 'run-1',
        },
        script: { film: film('Told again.') },
      },
    });
    expect(got).toMatchObject({ ok: true, fundamentals: 'row' });
    if (!got?.ok) throw new Error('no row');
    expect(got.profile.film.lines[0]?.say).toBe('Told again.');
    expect(got.profile.summary).toBe('As the page says today.');
    expect(got.description).toBeUndefined();
  });

  it('takes the run’s fundamentals for a city’s first film, with the description', () => {
    const got = rowOnCut({
      row: null,
      stepResults: {
        profile: { fundamentals: fundamentals('Its first page.'), ran_at: '2026-12-25T10:00:00Z' },
        script: { film: film() },
      },
    });
    expect(got).toMatchObject({ ok: true, fundamentals: 'run', description: 'Its first page.' });
  });

  it('takes them when the profile step was run for this telling, and not again after', () => {
    const steps = {
      profile: { fundamentals: fundamentals('Researched anew.'), ran_at: '2026-12-25T10:00:00Z' },
      script: { film: film() },
    };
    expect(rowOnCut({ row: onShow, stepResults: steps })).toMatchObject({ fundamentals: 'run' });
    // The same run cut once more, the script already on the row since.
    const again = { ...steps, script: { ...steps.script, adopted_at: '2026-12-25T11:00:00Z' } };
    expect(rowOnCut({ row: onShow, stepResults: again })).toMatchObject({ fundamentals: 'row' });
    // …and after `profile` was asked for again.
    const anew = { ...again, profile: { ...steps.profile, ran_at: '2026-12-25T12:00:00Z' } };
    expect(rowOnCut({ row: onShow, stepResults: anew })).toMatchObject({ fundamentals: 'run' });
  });

  it('takes an area’s stand-in parts from beside its script, having no profile step', () => {
    const got = rowOnCut({
      row: null,
      stepResults: { script: { film: film(), fundamentals: fundamentals('Greater Milltown.') } },
    });
    expect(got).toMatchObject({ ok: true, fundamentals: 'run', description: 'Greater Milltown.' });
  });

  it('is left alone by a run with no draft: the row already is its script', () => {
    expect(rowOnCut({ row: onShow, stepResults: { script: { lines: 14 } } })).toBeNull();
    expect(rowOnCut({ row: onShow, stepResults: {} })).toBeNull();
  });

  it('says why when neither the row nor the run has the page’s parts', () => {
    expect(rowOnCut({ row: null, stepResults: { script: { film: film() } } })).toMatchObject({
      ok: false,
    });
  });
});

describe('what a re-telling’s run starts with', () => {
  const cut = '2026-12-20T00:00:00Z';
  const told = {
    agent_research: { ran_at: '2026-12-10T00:00:00Z' },
    resolve: { resolved: ['p1'] },
    profile: { fundamentals: fundamentals(), ran_at: '2026-12-11T00:00:00Z' },
    photos: { plan: { city_film: {} }, shots: [{ photo_id: 'a' }], narration: { segments: [] } },
    script: { lines: 4, film: film(), adopted_at: '2026-12-19T00:00:00Z' },
    cards: { before: 4, after: 6 },
    generate: { clips: 20 },
    assemble: { approved: true },
    page: { ok: true },
    active: null,
  };

  it('is everything the first run holds but its cut, marked with where it came from', () => {
    const got = carryForRetelling({ stepResults: told, from: 'run-1', cutAt: cut, rowFilm: null });
    expect(Object.keys(got).sort()).toEqual(
      ['agent_research', 'carried_from', 'photos', 'profile', 'resolve', 'script'].sort(),
    );
    expect(got.carried_from).toBe('run-1');
    expect(got.photos).toEqual(told.photos);
    expect(got.script).toEqual({ lines: 4, film: film() });
  });

  it('marks the profile as carried, so its fundamentals do not go on the row again', () => {
    const got = carryForRetelling({ stepResults: told, from: 'run-1', cutAt: cut, rowFilm: null });
    expect(got.profile).toMatchObject({ carried_from: 'run-1' });
    expect(
      rowOnCut({ row: { ...fundamentals('On the page.'), film: film() }, stepResults: got }),
    ).toMatchObject({
      fundamentals: 'row',
    });
  });

  it('leaves a profile asked for again after the cut as asked for', () => {
    const asked = { ...told, profile: { ...told.profile, ran_at: '2026-12-22T00:00:00Z' } };
    const got = carryForRetelling({ stepResults: asked, from: 'run-1', cutAt: cut, rowFilm: null });
    expect(got.profile).not.toHaveProperty('carried_from');
  });

  it('takes the script from the row for a run that only ever wrote it there', () => {
    const before = { ...told, script: { lines: 4, said: [] } };
    const got = carryForRetelling({
      stepResults: before,
      from: 'run-1',
      cutAt: cut,
      rowFilm: film('On the row.'),
    });
    expect(draftOf(got)?.lines[0]?.say).toBe('On the row.');
  });

  it('gives a profile written by hand no draft: its script’s home is the row', () => {
    const { script: _s, ...byHand } = told;
    const got = carryForRetelling({
      stepResults: byHand,
      from: 'run-1',
      cutAt: cut,
      rowFilm: film(),
    });
    expect(got).not.toHaveProperty('script');
    expect(pipelineWrote(got)).toBe(false);
  });

  it('drops a refusal’s notes from a script it gives a film to', () => {
    const refused = {
      ...told,
      script: { error: 'script_refused', problems: ['x'], draft: {}, attempts: 2 },
    };
    const got = carryForRetelling({
      stepResults: refused,
      from: 'run-1',
      cutAt: cut,
      rowFilm: film(),
    });
    expect(got.script).toEqual({ attempts: 2, film: film() });
  });
});
