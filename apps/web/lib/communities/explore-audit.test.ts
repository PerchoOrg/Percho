import { describe, expect, it } from 'vitest';
import { communityNameIssue, exploreIssues } from './explore-audit';

describe('communityNameIssue', () => {
  it('refuses a county plat and one side of a community', () => {
    expect(communityNameIssue('Vickery Land Company Phase 4a 5a')).toMatch(/plat/);
    expect(communityNameIssue('Chattahoochee River Club Phase 3a2')).toMatch(/plat/);
    expect(communityNameIssue('Windermere Unit 12')).toMatch(/plat/);
    expect(communityNameIssue('Heritage at Roswell North Townhomes')).toMatch(/one side/);
  });

  it('lets real names through', () => {
    for (const name of [
      'Rivermoore Park',
      'St. Ives',
      'Harlow East',
      'Iveybrooke Townhomes',
      'The River Club',
      'Towne Village at Suwanee Dam',
      'Del Webb at Chateau Elan',
    ]) {
      expect(communityNameIssue(name)).toBeNull();
    }
  });
});

describe('exploreIssues', () => {
  const link = (group: string, label: string) => ({
    group,
    label,
    url: `https://example.org/${group}/${encodeURIComponent(label)}`,
  });
  const profile = {
    asOf: '2026-12-02',
    verdict: { good: ['Top-5% middle school nearby'], watch: [] },
    ranks: {
      rows: [
        {
          group: 'Schools',
          label: 'Elementary',
          rank: '#5',
          of: 'of 1,220 in GA',
          percentile: 99.6,
        },
      ],
    },
    safety: { rows: [{ label: 'Hospital', name: 'Emory Johns Creek', note: '4.3 mi' }] },
    highway: { display: '10 min', label: 'to I-85', basis: 'Drive to the nearest I-85 on-ramp' },
    estimate: { display: '$790K', label: 'est. home value', basis: 'County appraisals' },
    links: [
      ...['Website', 'Nextdoor', 'Reddit', 'Google Maps', 'YouTube'].map((l) =>
        link('Community', l),
      ),
      ...['Zillow', 'Redfin', 'Trulia'].map((l) => link('Homes', l)),
      ...['ES', 'MS', 'HS'].map((l) => link('Schools', l)),
      ...['Crime map', 'FEMA flood map'].map((l) => link('Safety', l)),
    ],
    facts: {
      good: [
        {
          line: 'A lake only owners may use',
          why: 'It covers 200 acres and has two docks.',
          source: 'https://rivermoorepark.org/amenities',
        },
      ],
      watch: [],
    },
    sources: [{ name: 'Georgia Milestones' }],
  };
  const subject = { name: 'Rivermoore Park', city: 'Suwanee', cover_storage_path: 'a/b.jpg' };

  it('passes a complete page', () => {
    expect(exploreIssues({ ...subject, profile })).toEqual({ blocking: [], warnings: [] });
  });

  it('holds the page the batch shipped: one link, no Safety, no highway', () => {
    const stale = {
      ...profile,
      safety: undefined,
      highway: undefined,
      links: [{ label: 'Nextdoor', url: 'https://nextdoor.com/neighborhood/x/' }],
    };
    const { blocking } = exploreIssues({ ...subject, profile: stale });
    expect(blocking).toEqual([
      'no Safety',
      'no highway minutes',
      '1 links (under 12)',
      'no Community / Homes / Schools / Safety links',
    ]);
  });

  it('holds a plat name, a missing cover and a missing profile', () => {
    expect(
      exploreIssues({
        name: 'Vickery Land Company Phase 4a 5a',
        city: 'Cumming',
        cover_storage_path: null,
        profile: null,
      }).blocking,
    ).toEqual([expect.stringMatching(/plat/), 'no cover', 'no profile']);
    // The step that runs before the film is cut cannot ask for its cover.
    expect(
      exploreIssues({ ...subject, cover_storage_path: null, profile }, { cover: false }).blocking,
    ).toEqual([]);
  });

  it('holds a page with no facts when the community was never asked for them', () => {
    const { facts: _none, ...bare } = profile;
    const page = { ...subject, profile: bare };
    // The `facts` step has not run, or its ask failed: the film waits.
    expect(exploreIssues(page, { factsAsked: false }).blocking).toEqual([
      expect.stringMatching(/no facts, and never asked/),
    ]);
    // Asked, and nothing found or nothing fit to print: the page goes out.
    expect(exploreIssues(page, { factsAsked: true })).toEqual({
      blocking: [],
      warnings: ['no facts: asked, none to print'],
    });
    // A caller that has not read whether it was asked holds nothing.
    expect(exploreIssues(page)).toEqual({ blocking: [], warnings: ['no facts on the page'] });
    // A page that prints facts is never held for them.
    expect(exploreIssues({ ...subject, profile }, { factsAsked: false }).blocking).toEqual([]);
  });

  it('warns, without holding, on a missing estimate or an unlisted city', () => {
    const thin = {
      ...profile,
      estimate: undefined,
      links: profile.links.filter((l) => l.label !== 'Redfin'),
    };
    expect(exploreIssues({ ...subject, profile: thin })).toEqual({
      blocking: [],
      warnings: [
        'no own home-value estimate',
        'no Redfin page known for its city (local-links.ts, place_links)',
      ],
    });
  });
});
