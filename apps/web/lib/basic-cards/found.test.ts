import { describe, expect, it } from 'vitest';
import { oneACommunity } from './found';

const row = (
  id: string,
  name: string,
  city: string | null,
  lat: number | null = 34,
  lng = -84,
) => ({
  id,
  name,
  city,
  lat,
  lng: lat === null ? null : lng,
});
const ids = (rows: { id: string }[]) => rows.map((r) => r.id);

describe('each community once', () => {
  it('two plats of one name side by side are one, the first kept', () => {
    expect(
      ids(oneACommunity([row('a', 'Oak Hill', 'Cumming'), row('b', 'Oak Hill', 'Cumming')], [])),
    ).toEqual(['a']);
  });

  it('one name in two places is two communities', () => {
    expect(
      ids(oneACommunity([row('a', 'Camelot', 'Ellenwood'), row('b', 'Camelot', 'Rome', 34.9)], [])),
    ).toEqual(['a', 'b']);
  });

  it('a row whose community has its film on another row is left to the film', () => {
    const film = { name: 'Hamilton Mill', city: 'Dacula', lat: 34.01, lng: -84 };
    expect(ids(oneACommunity([row('a', 'Hamilton Mill', null)], [film]))).toEqual([]);
  });

  it('without a point the city decides', () => {
    const film = row('film', 'Oak Hill', 'Cumming', null);
    const rows = [row('a', 'Oak Hill', 'Cumming', null), row('b', 'Oak Hill', 'Rome', null)];
    expect(ids(oneACommunity(rows, [film]))).toEqual(['b']);
  });
});
