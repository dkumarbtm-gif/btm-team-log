import { describe, expect, it } from 'vitest';
import { joinLatest } from '../../src/store/join';

describe('joinLatest', () => {
  it('waits until every part has answered, then passes on each update', () => {
    const out: number[][][] = [];
    const [a, b] = joinLatest<number>(2, (all) => out.push(all));
    a([1]);
    expect(out).toEqual([]);
    b([2]);
    expect(out).toEqual([[[1], [2]]]);
    a([1, 3]);
    expect(out.at(-1)).toEqual([[1, 3], [2]]);
  });
  it('counts an empty answer as an answer', () => {
    const out: number[][][] = [];
    const [a, b] = joinLatest<number>(2, (all) => out.push(all));
    a([]);
    b([]);
    expect(out).toEqual([[[], []]]);
  });
});
