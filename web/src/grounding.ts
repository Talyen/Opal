// Coordinates in the trimmed sprite, left to right, measured up from its bottom.
// A contact can be a boot, a paw, or a piece of cloth resting on the floor.
type Contact = [name: string, x: number, rise: number, radius: number, opacity?: number];

export interface Footing {
  contacts: Contact[];
  castStrength?: number;
  softness?: number;
  spectral?: boolean;
}

export const FOOTING: Record<string, Footing> = {
  'assets/sprites/hero_duelist.webp': { contacts: [['leftBoot', 149, 28, 47], ['rightBoot', 331, 0, 32]] },
  'assets/sprites/hero_bodyguard.webp': { contacts: [['leftBoot', 138, 0, 31], ['rightBoot', 370, 39, 51]] },
  'assets/sprites/hero_crimson.webp': { contacts: [['hem', 136, 2, 58, 0.6], ['leftBoot', 234, 1, 27], ['rightBoot', 405, 1, 41]] },
  'assets/sprites/enemy_acolyte.webp': { contacts: [['leftBoot', 350, 13, 56], ['rightBoot', 681, 0, 39]] },
  'assets/sprites/enemy_stalker.webp': { contacts: [['frontFar', 78, 43, 54], ['frontNear', 302, 1, 53], ['rearFar', 444, 71, 36], ['rearNear', 680, 43, 52]] },
  // The Wraith trails cloth across the ground. Keep the lantern clear of the floor.
  'assets/sprites/enemy_wraith.webp': {
    contacts: [['leftHem', 371, 47, 40, 0.22], ['middleHem', 486, 9, 55, 0.42], ['rightHem', 623, 0, 60, 0.32]],
    spectral: true, castStrength: 0.48, softness: 1.6
  },
  // Small pointed greaves support a much wider wing silhouette.
  'assets/sprites/enemy_seraph.webp': {
    contacts: [['leftToe', 415, 46, 24, 0.7], ['rightToe', 554, 0, 26]],
    castStrength: 0.82, softness: 1.25
  }
};

// Names are screen-relative. Rise measures the painted sole in the frame,
// lift is its distance above the floor. Global elevation moves only the body.
export interface Pose {
  elevation?: number;
  contacts?: Record<string, { x: number; rise: number; lift?: number }>;
}

export function contactPoints(footing: Footing, pose?: Pose) {
  return footing.contacts.map(([name, x, rise, radius, opacity = 1]) => {
    const point = pose?.contacts?.[name];
    const lift = (point?.lift ?? 0) + (pose?.elevation ?? 0);
    const spread = 1 + lift / 45;
    return {
      x: point?.x ?? x,
      rise: (point?.rise ?? rise) - (point?.lift ?? 0),
      radius: radius * spread,
      opacity: Math.min(1, opacity / (spread * spread)),
      spread
    };
  });
}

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
export function projectShadow(width: number, height: number, contacts: Contact[], light: LandscapeLight, pose?: Pose) {
  const columns: number[][] = [];
  for (const [name, x, rise, radius] of contacts) {
    const point = pose?.contacts?.[name];
    const center = point?.x ?? x;
    const y = point?.rise ?? rise;
    const floor = y - (point?.lift ?? 0);
    columns.push([center - radius, y, floor], [center + radius, y, floor]);
  }
  const first = columns[0] ?? [0, 0, 0];
  const last = columns.at(-1) ?? first;
  columns.unshift([0, first[1], first[2]]);
  columns.push([width, last[1], last[2]]);

  const positions = new Float32Array(columns.length * 4);
  const uvs = new Float32Array(positions.length);
  columns.forEach(([x, rise, floor], i) => {
    const far = 2 * i;
    const near = far + 2 * columns.length;
    positions[far] = x - width / 2 + height * light.dx;
    positions[far + 1] = height * light.depth;
    positions[near] = x - width / 2;
    positions[near + 1] = -floor;
    uvs[far] = uvs[near] = x / width;
    uvs[near + 1] = 1 - rise / height;
  });
  return { positions, uvs };
}
