import { gradeIndexOf, gradeWord } from '@percho/shared/glance';
import {
  rankState,
  schoolGrade,
  schoolGradeNote,
  schoolWord,
  typicalShare,
} from '@percho/shared/school-grade';
import { describe, expect, it } from 'vitest';

describe('schoolGrade', () => {
  it('is a letter for a standing in the top half, the edge included', () => {
    expect([1, 5, 6, 10, 11, 20, 21, 30, 40, 50].map(schoolGrade)).toEqual([
      'A+',
      'A+',
      'A',
      'A',
      'A−',
      'A−',
      'B+',
      'B+',
      'B',
      'B−',
    ]);
  });

  it('is no letter past it', () => {
    expect(schoolGrade(51)).toBeNull();
    expect(schoolGrade(100)).toBeNull();
  });
});

describe('schoolWord', () => {
  it("is the letter's word, the three B's one", () => {
    expect([1, 5, 6, 10, 11, 20, 21, 30, 40, 50].map(schoolWord)).toEqual([
      'Top-rated',
      'Top-rated',
      'Excellent',
      'Excellent',
      'Great',
      'Great',
      'Good',
      'Good',
      'Good',
      'Good',
    ]);
    expect(schoolWord(51)).toBeNull();
  });

  it('is read back to the step it prints, as a letter still is', () => {
    expect(['Top-rated', 'Excellent', 'Great', 'Good'].map(gradeIndexOf)).toEqual([0, 1, 2, 3]);
    expect(['A+', 'A−', 'B−'].map(gradeIndexOf)).toEqual([0, 2, 5]);
    expect(gradeIndexOf('Top 58%')).toBeNull();
    expect([0, 3, 4, 5, 6].map(gradeWord)).toEqual(['Top-rated', 'Good', 'Good', 'Good', null]);
  });

  it('is what the note explains', () => {
    expect(schoolGradeNote()).toBe(
      "Percho's rating for a standing among Georgia's schools: Top-rated is the top 5%, Excellent the top 10%, Great the top 20%, Good the top half.",
    );
  });
});

describe('typicalShare', () => {
  it("is the middle of a city's schools, as a whole percent", () => {
    expect(typicalShare([{ share: 43 }, { share: 1 }, { share: 6 }])).toBe(6);
    // Between two middles, rounded: Suwanee's twenty sit at 4 and 7.
    expect(typicalShare([{ share: 1 }, { share: 4 }, { share: 7 }, { share: 43 }])).toBe(6);
    expect(typicalShare([])).toBeNull();
  });
});

describe('rankState', () => {
  it("names the state a rank row counts within, Georgia when it doesn't say", () => {
    expect(rankState('of 676 in SC')).toBe('South Carolina');
    expect(rankState('of 1,220 in GA')).toBe('Georgia');
    expect(rankState('of 146 metro cities')).toBe('Georgia');
    expect(rankState(undefined)).toBe('Georgia');
    expect(schoolGradeNote('South Carolina')).toContain("South Carolina's schools");
  });
});
