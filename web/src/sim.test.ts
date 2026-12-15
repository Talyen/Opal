import { describe, expect, it } from 'vitest';
import { seededRng, seedFromQuery } from './rng';
import { simulateRun } from './sim';

describe('seeded RNG', () => {
  it('repeats the same sequence for the same seed and differs across seeds', () => {
    const a = seededRng(42);
    const b = seededRng(42);
    const c = seededRng(43);
    const seqA = Array.from({ length: 5 }, a);
    expect(Array.from({ length: 5 }, b)).toEqual(seqA);
    expect(Array.from({ length: 5 }, c)).not.toEqual(seqA);
    for (const v of seqA) expect(v >= 0 && v < 1).toBe(true);
  });

  it('reads ?seed= only when it is a whole number', () => {
    expect(seedFromQuery('?battle=1&seed=17')).toBe(17);
    expect(seedFromQuery('?seed=abc')).toBeNull();
    expect(seedFromQuery('')).toBeNull();
  });
});

describe('balance sim', () => {
  it('replays a run exactly from its seed', async () => {
    const first = await simulateRun(7, { eventChoice: 'reliquary' });
    const again = await simulateRun(7, { eventChoice: 'reliquary' });
    expect(again).toEqual(first);
  });

  it('reports the first battle\'s rounds however far the run goes', async () => {
    // The Shrine comes after the second battle, so every choice fights an identical first battle.
    for (let seed = 1; seed <= 30; seed++) {
      const rounds = new Set<number>();
      for (const eventChoice of ['brazier', 'rations', 'reliquary'] as const) {
        rounds.add((await simulateRun(seed, { eventChoice })).firstBattleRounds);
      }
      expect(rounds.size, `seed ${seed}`).toBe(1);
    }
  });

  it('finishes every seeded run for each event choice without stalling', async () => {
    for (const eventChoice of ['brazier', 'rations', 'reliquary'] as const) {
      for (let seed = 1; seed <= 15; seed++) {
        const r = await simulateRun(seed, { eventChoice });
        expect(r.outcome, `${eventChoice} seed ${seed}`).not.toBe('stalled');
      }
    }
  });
});
