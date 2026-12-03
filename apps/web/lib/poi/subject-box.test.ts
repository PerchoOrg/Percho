import { describe, expect, it } from 'vitest';
import {
  SUBJECT_MODEL_STRONG,
  SUBJECT_RULES,
  appliedBox,
  asSubjectBox,
  boxFromModel,
  centredFrameCuts,
  mayAskModel,
  normalizeBox,
  parseSubjectBox,
  subjectKeep,
  sweeps,
  uploadedBySomeoneElse,
} from './subject-box';
import { renderKey } from './tour-steps/generate';
import { SYSTEM as TAGGER_PROMPT } from './vision-tagger';

describe('parseSubjectBox', () => {
  it("reads the model's [ymin, xmin, ymax, xmax] in thousandths as [x, y, w, h]", () => {
    expect(parseSubjectBox('{"subject": "Publix sign", "box_2d": [475, 638, 900, 945]}')).toEqual([
      0.638, 0.475, 0.307, 0.425,
    ]);
  });

  it('reads through a code fence', () => {
    expect(parseSubjectBox('```json\n{"subject":"gate","box_2d":[100,200,300,400]}\n```')).toEqual([
      0.2, 0.1, 0.2, 0.2,
    ]);
  });

  it('is null when the model says there is no single subject', () => {
    expect(parseSubjectBox('{"subject": null, "box_2d": null}')).toBeNull();
  });

  it('is null for anything that is not a box', () => {
    expect(parseSubjectBox('I cannot see a subject.')).toBeNull();
    expect(parseSubjectBox('{"box_2d": [1, 2, 3]}')).toBeNull();
    expect(parseSubjectBox('{"box_2d": ["a", 2, 3, 4]}')).toBeNull();
  });
});

describe('normalizeBox', () => {
  it('takes the corners in either order and clamps to the photo', () => {
    expect(normalizeBox(0.9, 0.8, -0.1, 0.2)).toEqual([0, 0.2, 0.9, 0.6]);
  });

  it('refuses a sliver', () => {
    expect(normalizeBox(0.5, 0.2, 0.51, 0.8)).toBeNull();
  });

  it('refuses the whole photo — that is what no box already says', () => {
    expect(normalizeBox(0, 0, 1, 0.97)).toBeNull();
    // Full width but a band of the height is a real answer: a wide sign.
    expect(normalizeBox(0, 0.3, 1, 0.6)).not.toBeNull();
  });
});

describe('asSubjectBox', () => {
  it('passes a stored box and refuses anything else', () => {
    expect(asSubjectBox([0.1, 0.2, 0.3, 0.4])).toEqual([0.1, 0.2, 0.3, 0.4]);
    expect(asSubjectBox(null)).toBeNull();
    expect(asSubjectBox([0.1, 0.2, 0.3])).toBeNull();
    expect(asSubjectBox({ x: 1 })).toBeNull();
  });
});

describe('mayAskModel', () => {
  const photo = { footage: null, subject_box_at: null, subject_box_source: null };

  it('asks about a photo nobody has answered', () => {
    expect(mayAskModel(photo)).toBe(true);
  });

  it("does not ask twice — the tagger's answer counts — and never over a person's box", () => {
    expect(mayAskModel({ ...photo, subject_box_at: '2026-12-03T02:00:00Z' })).toBe(false);
    expect(mayAskModel({ ...photo, subject_box_source: 'manual' })).toBe(false);
  });

  it("leaves an agent's video alone", () => {
    expect(mayAskModel({ ...photo, footage: { cf_video_id: 'abc' } })).toBe(false);
  });
});

describe('the tagger asks for the box in its own call', () => {
  it('carries the subject rules and the key', () => {
    expect(TAGGER_PROMPT).toContain(SUBJECT_RULES);
    expect(TAGGER_PROMPT).toContain('"subject_box"');
  });

  it('reads the box the way the catch-up call does', () => {
    expect(boxFromModel([475, 638, 900, 945])).toEqual([0.638, 0.475, 0.307, 0.425]);
    expect(boxFromModel(null)).toBeNull();
  });
});

describe('how hard a box is kept', () => {
  it("a person's box always, a model's by what it holds", () => {
    expect(subjectKeep({ subject_box_source: 'manual', subject_box_kind: null })).toBe('always');
    expect(subjectKeep({ subject_box_source: 'ai', subject_box_kind: 'text' })).toBe('text');
    expect(subjectKeep({ subject_box_source: 'ai', subject_box_kind: 'place' })).toBe('place');
    expect(subjectKeep({ subject_box_source: 'ai', subject_box_kind: null })).toBe('place');
  });

  // A 3:2 photo: the frame shows 45.7% of its width.
  it('pans across anything wider than the frame, whatever it holds', () => {
    expect(sweeps([0.2, 0.3, 0.6, 0.4], 'text', 1500, 1000)).toBe(true);
    expect(sweeps([0.2, 0.3, 0.6, 0.4], 'place', 1500, 1000)).toBe(true);
    expect(sweeps([0.25, 0.3, 0.5, 0.4], 'always', 1500, 1000)).toBe(true);
    expect(sweeps([0.4, 0.3, 0.2, 0.4], 'always', 1500, 1000)).toBe(false);
  });

  it('never pans a place up and down', () => {
    // A photo narrower than the frame: the height is what overflows.
    expect(sweeps([0.3, 0, 0.3, 1], 'place', 800, 1600)).toBe(false);
    expect(sweeps([0.3, 0, 0.3, 1], 'text', 800, 1600)).toBe(true);
  });

  it('asks the strong model about a photo only the tag call answered', () => {
    const tagged = {
      footage: null,
      subject_box_at: '2026-12-03T02:00:00Z',
      subject_box_source: 'ai',
      subject_box: [0.1, 0.1, 0.5, 0.5],
      subject_box_kind: 'place',
      subject_box_model: 'gemini-3.1-flash-lite',
    };
    expect(mayAskModel(tagged, SUBJECT_MODEL_STRONG)).toBe(true);
    expect(
      mayAskModel({ ...tagged, subject_box_model: SUBJECT_MODEL_STRONG }, SUBJECT_MODEL_STRONG),
    ).toBe(false);
    // What a person approved is not asked about again by any model.
    expect(mayAskModel({ ...tagged, subject_box_by: 'agent-1' }, SUBJECT_MODEL_STRONG)).toBe(false);
    expect(mayAskModel({ ...tagged, subject_box_source: 'manual' }, SUBJECT_MODEL_STRONG)).toBe(
      false,
    );
  });

  it('asks once more about a model box that has no kind yet', () => {
    const answered = { footage: null, subject_box_at: '2026-12-03T02:00:00Z' };
    expect(
      mayAskModel({ ...answered, subject_box_source: 'ai', subject_box: [0.1, 0.1, 0.5, 0.5] }),
    ).toBe(true);
    expect(
      mayAskModel({
        ...answered,
        subject_box_source: 'ai',
        subject_box: [0.1, 0.1, 0.5, 0.5],
        subject_box_kind: 'place',
      }),
    ).toBe(false);
    // "No subject" is a whole answer.
    expect(mayAskModel({ ...answered, subject_box_source: 'ai', subject_box: null })).toBe(false);
  });
});

describe('centredFrameCuts', () => {
  // A 3:2 photo: the 1080x1576 frame shows the middle 45.7% of its width.
  it('is false for a subject inside the middle of the photo', () => {
    expect(centredFrameCuts([0.4, 0.3, 0.2, 0.4], 1500, 1000)).toBe(false);
  });

  it('is true for a subject off to one side, or wider than the frame', () => {
    expect(centredFrameCuts([0.7, 0.3, 0.25, 0.4], 1500, 1000)).toBe(true);
    expect(centredFrameCuts([0.2, 0.3, 0.6, 0.4], 1500, 1000)).toBe(true);
  });

  it('is false for a photo already as narrow as the frame', () => {
    expect(centredFrameCuts([0.05, 0.3, 0.9, 0.4], 1080, 1576)).toBe(false);
  });
});

describe('renderKey with a subject box', () => {
  const clip = { engine: 'kenburns', move: 'push_in', duration_s: 2.5, photoVersion: '' };

  it('is unchanged for a photo with no box, so nothing rendered before goes stale', () => {
    expect(renderKey({ ...clip, subjectBox: null })).toBe(renderKey(clip));
  });

  it('moves when the box appears or changes', () => {
    const a = renderKey({ ...clip, subjectBox: [0.1, 0.2, 0.3, 0.4] });
    expect(a).not.toBe(renderKey(clip));
    expect(a).not.toBe(renderKey({ ...clip, subjectBox: [0.15, 0.2, 0.3, 0.4] }));
    expect(a).not.toBe(
      renderKey({ ...clip, subjectBox: [0.1, 0.2, 0.3, 0.4], subjectKeep: 'text' }),
    );
  });
});

describe('appliedBox', () => {
  const box = [0.1, 0.2, 0.3, 0.4];

  it('is the box once a person has ruled on it — approved, or drawn by hand', () => {
    expect(appliedBox({ subject_box: box, subject_box_by: 'agent-1' })).toEqual(box);
  });

  it("is nothing for a model's box nobody has looked at", () => {
    expect(appliedBox({ subject_box: box, subject_box_by: null })).toBeNull();
    expect(appliedBox({ subject_box: box })).toBeNull();
    expect(appliedBox({ subject_box: null, subject_box_by: 'agent-1' })).toBeNull();
  });
});

describe('uploadedBySomeoneElse', () => {
  it("refuses another agent's upload, whoever asks", () => {
    expect(
      uploadedBySomeoneElse({ source: 'agent_upload', attribution: { agent_id: 'a2' } }, 'owner'),
    ).toBe(true);
    // No name on it at all: still somebody's upload, not the caller's.
    expect(uploadedBySomeoneElse({ source: 'agent_upload', attribution: null }, 'owner')).toBe(
      true,
    );
  });

  it('lets a person take out their own upload, and what Percho gathered itself', () => {
    expect(
      uploadedBySomeoneElse(
        { source: 'agent_upload', attribution: { agent_id: 'owner' } },
        'owner',
      ),
    ).toBe(false);
    expect(uploadedBySomeoneElse({ source: 'google_places', attribution: {} }, 'owner')).toBe(
      false,
    );
    expect(uploadedBySomeoneElse({ source: 'community_site', attribution: {} }, 'owner')).toBe(
      false,
    );
  });
});
