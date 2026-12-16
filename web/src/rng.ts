/** A source of uniform random numbers in [0, 1), like Math.random. */
export type Rng = () => number;

/** Small, fast, seedable PRNG (mulberry32). Same seed, same sequence. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Reads `?seed=<int>` so a run can be replayed. Returns null when absent or invalid. */
export function seedFromQuery(search: string): number | null {
  const raw = new URLSearchParams(search).get('seed');
  if (raw === null || !/^\d+$/.test(raw)) return null;
  return Number(raw);
}

/** Keep pack draws independent of combat and reward rolls, including in the simulator. */
export function runRng(seed: number) {
  return { rng: seededRng(seed), packRng: seededRng(seed ^ 0x5041434b) };
}
