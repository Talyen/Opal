// Coordinates in the trimmed sprite, left to right, measured up from its bottom.
// A contact can be a boot, a paw, or a piece of cloth resting on the floor.
type Contact = [x: number, rise: number, radius: number, opacity?: number];

export interface Footing {
  contacts: Contact[];
  castStrength?: number;
  softness?: number;
}

export const FOOTING: Record<string, Footing> = {
  'assets/sprites/hero_duelist.webp': { contacts: [[149, 28, 47], [331, 0, 32]] },
  'assets/sprites/hero_bodyguard.webp': { contacts: [[138, 0, 31], [370, 39, 51]] },
  'assets/sprites/hero_crimson.webp': { contacts: [[136, 2, 58, 0.6], [234, 1, 27], [405, 1, 41]] },
  'assets/sprites/enemy_acolyte.webp': { contacts: [[350, 13, 56], [681, 0, 39]] },
  'assets/sprites/enemy_stalker.webp': { contacts: [[78, 43, 54], [302, 1, 53], [444, 71, 36], [680, 43, 52]] },
  // The Wraith trails cloth across the ground. Keep the lantern clear of the floor.
  'assets/sprites/enemy_wraith.webp': {
    contacts: [[371, 47, 40, 0.22], [486, 9, 55, 0.42], [623, 0, 60, 0.32]],
    castStrength: 0.48, softness: 1.6
  },
  // Small pointed greaves support a much wider wing silhouette.
  'assets/sprites/enemy_seraph.webp': {
    contacts: [[415, 46, 24, 0.7], [554, 0, 26]],
    castStrength: 0.82, softness: 1.25
  }
};

export interface LandscapeLight {
  key: number;
  ambient: number;
  shade: number;
  // Offset of the far end of a shadow as fractions of standing height.
  dx: number;
  depth: number;
  softness: number;
  opacity: number;
}

// Pin the near edge of a two-row mesh to the painted soles. Only the far
// edge moves with the light. Shared vertices bridge the gaps between feet.
export function projectShadow(width: number, height: number, contacts: Contact[], light: LandscapeLight) {
  const columns = [[0, contacts[0]?.[1] ?? 0]];
  for (const [x, rise, radius] of contacts) {
    columns.push([x - radius, rise], [x + radius, rise]);
  }
  columns.push([width, contacts.at(-1)?.[1] ?? 0]);

  const positions = new Float32Array(columns.length * 4);
  const uvs = new Float32Array(positions.length);
  columns.forEach(([x, rise], i) => {
    const far = 2 * i;
    const near = far + 2 * columns.length;
    positions[far] = x - width / 2 + height * light.dx;
    positions[far + 1] = height * light.depth;
    positions[near] = x - width / 2;
    positions[near + 1] = -rise;
    uvs[far] = uvs[near] = x / width;
    uvs[near + 1] = 1 - rise / height;
  });
  return { positions, uvs };
}
